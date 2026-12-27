import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "@/lib/kakeibo/constants";
import type { Category, PaymentMethod } from "@/lib/kakeibo/types";
import { CATEGORIES } from "@/lib/kakeibo/categories";
import { guessCategory, type CategoryRule } from "@/lib/kakeibo/autoCategory";
import { isMissingSchemaError } from "@/lib/kakeibo/supabaseData";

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
    // 合言葉の値そのものはログに残さない
    console.warn("kakeibo-import: unauthorized", { hasSecret: Boolean(secret) });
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

  // iPhoneのショートカット(ウォレットの「取引」オートメーション)から送られる場合は、
  // 金額が「¥1,234」のような文字列で、日付が無いことがあるので、ここで形をそろえる。
  if (body.source === "wallet") {
    // 原因調査用に、ショートカットから届いた形だけを残す(金額とお店の名前の有無と型)
    console.info("kakeibo-import: wallet payload", {
      amountType: typeof body.amount,
      amountSample: typeof body.amount === "string" ? body.amount.slice(0, 20) : body.amount,
      hasMerchant: typeof body.merchant === "string" && body.merchant.length > 0,
      hasDate: Boolean(body.date),
    });
    body = normalizeWalletPayload(body);
  }

  // 本人認証メールのように、支払いが終わったかがまだ分からない支出は「支払い確認待ち」にする
  const paymentUnconfirmed = body.unconfirmed === true;

  const { date, category: requestedCategory, amount, paymentMethod, billingDate, memo } = body as {
    date: string;
    category?: string;
    amount: number;
    paymentMethod: PaymentMethod;
    billingDate?: string;
    memo?: string;
  };

  if (!date || !amount || !paymentMethod) {
    console.warn("kakeibo-import: missing fields", { hasDate: Boolean(date), hasAmount: Boolean(amount), paymentMethod });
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

  // Gmail取り込みのスクリプトはカテゴリが分からないので常に「その他」を送ってくる。
  // その場合(またはカテゴリなし)は、お店の名前から推測し、決めきれないものは「確認待ち」にする。
  // 「その他」以外がはっきり指定されたとき(将来のiPhoneショートカット等)はそれをそのまま使う。
  let category: Category;
  let needsReview: boolean;
  if (requestedCategory && requestedCategory !== "その他" && CATEGORIES.includes(requestedCategory as Category)) {
    category = requestedCategory as Category;
    needsReview = false;
  } else {
    const guess = guessCategory(memo, await loadCategoryRules(supabase, userId));
    category = guess.category;
    needsReview = !guess.confident;
  }

  const row = {
    id: crypto.randomUUID(),
    user_id: userId,
    date,
    category,
    amount,
    payment_method: paymentMethod,
    billing_date: billingDate ?? null,
    memo: memo ?? null,
  };
  let { error: insertError } = await supabase
    .from("expenses")
    .insert({ ...row, needs_review: needsReview, payment_unconfirmed: paymentUnconfirmed });
  if (insertError && isMissingSchemaError(insertError)) {
    // 支払い確認待ちの列をまだ足していないとき
    ({ error: insertError } = await supabase.from("expenses").insert({ ...row, needs_review: needsReview }));
  }
  if (insertError && isMissingSchemaError(insertError)) {
    // 追加のSQL(needs_review列)をまだ実行していないときは、以前と同じ形で入れる
    ({ error: insertError } = await supabase.from("expenses").insert(row));
  }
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

  return NextResponse.json({ ok: true, category, needsReview, paymentUnconfirmed });
}

async function loadCategoryRules(
  supabase: SupabaseClient,
  userId: string
): Promise<CategoryRule[]> {
  const { data, error } = await supabase.from("category_rules").select("keyword, category").eq("user_id", userId);
  // ルールの表がまだ無い・読めないときは、組み込みのルールだけで推測する
  if (error || !data) return [];
  return data as CategoryRule[];
}

/** 全角の数字などを半角にし、「¥1,234」「1,234円」「JP¥1,234」などから金額の数字だけを取り出す */
function parseAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  if (typeof value !== "string") return null;
  const digits = value.normalize("NFKC").replace(/[^0-9.]/g, "");
  const n = Math.round(Number(digits));
  return digits && Number.isFinite(n) && n > 0 ? n : null;
}

/** 今日の日付(日本時間)を YYYY-MM-DD で返す */
function todayInTokyo(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(new Date());
}

/**
 * ショートカットから届いた { source:"wallet", card, merchant, amount, date? } を、
 * メール取り込みと同じ { date, amount, paymentMethod, memo } の形に直す。
 * card はショートカット側で付けた呼び名(例: 「JALカード」)で、メモの頭に付ける。
 */
function normalizeWalletPayload(body: Record<string, unknown>): Record<string, unknown> {
  const merchant = typeof body.merchant === "string" ? body.merchant.normalize("NFKC").trim() : "";
  const card = typeof body.card === "string" && body.card.trim() ? body.card.trim() : "Apple Pay";
  const rawDate = typeof body.date === "string" ? body.date.normalize("NFKC").trim() : "";
  const dateMatch = rawDate.match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/);
  const date = dateMatch
    ? `${dateMatch[1]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[3].padStart(2, "0")}`
    : todayInTokyo();
  const paymentMethod =
    typeof body.paymentMethod === "string" && body.paymentMethod ? body.paymentMethod : "credit";
  return {
    date,
    amount: parseAmount(body.amount),
    paymentMethod,
    category: typeof body.category === "string" ? body.category : undefined,
    memo: merchant ? `${card}: ${merchant}` : card,
  };
}
