import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sanitizeReadResult, type ReceiptReadResult } from "@/lib/kakeibo/receipt";

// 写真は長辺1600pxのJPEGに縮めてから送るので、ふつうは1MB前後に収まる
const MAX_IMAGE_CHARS = 4_000_000;

/**
 * レシートの写真を受け取り、品名と金額の一覧を返す。
 * ログインしている人だけが使える(読み取りに費用がかかる場合があるため)。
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

  const result = await readReceipt(match[1], match[2]);
  if (result === "not_configured") {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 501 });
  }
  if (!result) {
    return NextResponse.json({ ok: false, error: "read_failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true, result });
}

/**
 * 写真を読む部分。どの方法で読むか(有料のAIか無料の方法か)が決まったら、ここに入れる。
 */
async function readReceipt(_mediaType: string, _base64: string): Promise<ReceiptReadResult | null | "not_configured"> {
  void sanitizeReadResult;
  return "not_configured";
}
