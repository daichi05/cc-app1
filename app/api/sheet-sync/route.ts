import { NextRequest, NextResponse } from "next/server";

/** Shared proxy for both the kakeibo and schedule apps' Google Sheets backup writes. */
export async function POST(request: NextRequest) {
  const webAppUrl = process.env.GOOGLE_SHEETS_WEBAPP_URL;
  if (!webAppUrl) {
    return NextResponse.json({ ok: false, error: "GOOGLE_SHEETS_WEBAPP_URL is not set" }, { status: 501 });
  }

  const body = await request.json();

  try {
    // Apps Script側のCORSプリフライト回避のため text/plain で送る(Google側でJSON.parseする)
    const response = await fetch(webAppUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
      redirect: "follow",
    });
    const text = await response.text();

    if (!response.ok) {
      console.error("sheet-sync: Apps Script returned an error", response.status, text);
      return NextResponse.json({ ok: false, error: text }, { status: 502 });
    }

    return NextResponse.json({ ok: true, googleResponse: text });
  } catch (err) {
    console.error("sheet-sync: failed to reach Google Sheets", err);
    return NextResponse.json({ ok: false, error: "failed to reach Google Sheets" }, { status: 502 });
  }
}
