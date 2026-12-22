import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { readReceiptWithGemini } from "@/lib/kakeibo/receiptReader";

// 写真は長辺1600pxのJPEGに縮めてから送るので、ふつうは1MB前後に収まる
const MAX_IMAGE_CHARS = 4_000_000;

// 読み取りに時間がかかることがあるので、待てる時間を延ばす
export const maxDuration = 60;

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

  let body: { image?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 });
  }

  const image = typeof body.image === "string" ? body.image : "";
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!match || image.length > MAX_IMAGE_CHARS) {
    return NextResponse.json({ ok: false, error: "invalid image" }, { status: 400 });
  }

  const outcome = await readReceiptWithGemini(match[1], match[2]);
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
