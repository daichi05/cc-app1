import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "@/lib/kakeibo/constants";
import type { PaymentMethod } from "@/lib/kakeibo/types";

/**
 * External insert endpoint for the Gmail-parsing automation. Secured by a
 * shared secret (not user login, since the caller is a server-side script with no
 * browser session) and writes via the service role key, which bypasses RLS.
 * Mirrors what the app's own addExpense does: insert the row, adjust the
 * balance (skipped for credit card, same as manual entry), and best-effort
 * sync to the Google Sheets backup.
 */
export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-import-secret");
  if (!secret || secret !== process.env.KAKEIBO_IMPORT_SECRET) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const userId = process.env.KAKEIBO_USER_ID;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!userId || !supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ ok: false, error: "not configured" }, { status: 501 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  // Apps Script の checkKakeiboConnection から呼ばれる接続確認。
  // 合言葉が正しいこと(ここまで来た時点で確認済み)と、Supabaseに届くことだけを確かめる。
  if (body.ping) {
    const { error: pingError } = await supabase.from("expenses").select("id").limit(1);
    if (pingError) {
      return NextResponse.json({ ok: false, error: "supabase: " + pingError.message }, { status: 503 });
    }
    return NextResponse.json({ ok: true, ping: "pong" });
  }

  const { date, category, amount, paymentMethod, billingDate, memo } = body as {
    date: string;
    category: string;
    amount: number;
    paymentMethod: PaymentMethod;
    billingDate?: string;
    memo?: string;
  };

  if (!date || !category || !amount || !paymentMethod) {
    return NextResponse.json({ ok: false, error: "missing fields" }, { status: 400 });
  }
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    return NextResponse.json({ ok: false, error: "unknown paymentMethod" }, { status: 400 });
  }

  // Gmail側のラベル管理だけに頼ると、ラベルの不整合(誤って処理済みになった/
  // 外れてしまった等)で再取込み時に重複登録される恐れがあるため、同じ内容の
  // 支出がすでに存在する場合はここで弾く(何度re-runしても安全にするため)。
  let duplicateQuery = supabase
    .from("expenses")
    .select("id")
    .eq("user_id", userId)
    .eq("date", date)
    .eq("amount", amount)
    .eq("payment_method", paymentMethod);
  duplicateQuery = memo ? duplicateQuery.eq("memo", memo) : duplicateQuery.is("memo", null);
  // 同じ内容がすでに2件以上ある場合に maybeSingle() はエラーになり、重複判定が
  // すり抜けてしまうため、1件だけ取ってきて有無を見る。
  const { data: existing, error: duplicateError } = await duplicateQuery.limit(1);
  if (duplicateError) {
    return NextResponse.json({ ok: false, error: "supabase: " + duplicateError.message }, { status: 503 });
  }
  if (existing && existing.length > 0) {
    return NextResponse.json({ ok: true, skipped: "duplicate" });
  }

  const { error: insertError } = await supabase.from("expenses").insert({
    id: crypto.randomUUID(),
    user_id: userId,
    date,
    category,
    amount,
    payment_method: paymentMethod,
    billing_date: billingDate ?? null,
    memo: memo ?? null,
  });
  if (insertError) {
    return NextResponse.json({ ok: false, error: insertError.message }, { status: 500 });
  }

  // クレジットカードは実際の引き落としまで残高に影響しないため対象外(アプリ本体と同じルール)
  if (paymentMethod !== "credit") {
    const { data: balanceRow } = await supabase
      .from("balances")
      .select("cash, paypay, suica, rakutenpay, debit")
      .eq("user_id", userId)
      .maybeSingle();

    if (balanceRow) {
      const current = balanceRow as Record<string, number>;
      await supabase
        .from("balances")
        .update({ [paymentMethod]: (current[paymentMethod] ?? 0) - amount })
        .eq("user_id", userId);
    }
  }

  const webAppUrl = process.env.GOOGLE_SHEETS_WEBAPP_URL;
  if (webAppUrl) {
    try {
      await fetch(webAppUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          app: "kakeibo",
          type: "支出",
          date,
          category,
          amount,
          paymentMethod: PAYMENT_METHOD_LABELS[paymentMethod],
          billingDate: billingDate ?? "",
          memo: memo ?? "",
        }),
      });
    } catch {
      // シート同期の失敗はメイン処理をブロックしない
    }
  }

  return NextResponse.json({ ok: true });
}
