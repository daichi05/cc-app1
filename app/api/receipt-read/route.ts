import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { readReceiptWithGemini } from "@/lib/kakeibo/receiptReader";

// 写真は縮めてから送る(全体1枚と、縦に長いレシートは拡大した部分を最大3枚)。合わせてこの大きさまで
const MAX_IMAGE_CHARS = 4_200_000;
const MAX_PARTS = 3;
const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

// 読み取りと見直しに時間がかかることがあるので、待てる時間を延ばす
export const maxDuration = 120;

/**
 * レシートの写真を受け取り、品名と金額の一覧を返す(読み取りは Gemini API の無料枠)。
 * ログインしている人だけが使える(無料枠の回数を他人に使われないように)。
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let body: { image?: unknown; parts?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 });
  }

  const image = typeof body.image === "string" ? body.image : "";
  const parts = Array.isArray(body.parts) ? body.parts.slice(0, MAX_PARTS) : [];
  const dataUrls = [image, ...parts.filter((p): p is string => typeof p === "string")];
  const size = dataUrls.reduce((n, d) => n + d.length, 0);
  const images = dataUrls.map((d) => DATA_URL.exec(d)).filter((m): m is RegExpExecArray => !!m);
  if (!DATA_URL.test(image) || images.length !== dataUrls.length || size > MAX_IMAGE_CHARS) {
    return NextResponse.json({ ok: false, error: "invalid image" }, { status: 400 });
  }

  const outcome = await readReceiptWithGemini(images.map((m) => ({ mediaType: m[1], base64: m[2] })));
  switch (outcome.kind) {
    case "ok":
      return NextResponse.json({ ok: true, result: outcome.result });
    case "not_configured":
      return NextResponse.json({ ok: false, error: "not_configured" }, { status: 501 });
    case "rate_limited":
      return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
    default:
      return NextResponse.json({ ok: false, error: "read_failed" }, { status: 502 });
  }
}
