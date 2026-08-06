import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

/**
 * External insert endpoint for the future Gmail-parsing automation. Secured by a
 * shared secret (not user login, since the caller is a server-side script with no
 * browser session) and writes via the service role key, which bypasses RLS.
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

  const body = await request.json();
  const { date, category, amount, paymentMethod, billingDate, memo } = body;

  if (!date || !category || !amount || !paymentMethod) {
    return NextResponse.json({ ok: false, error: "missing fields" }, { status: 400 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { error } = await supabase.from("expenses").insert({
    id: crypto.randomUUID(),
    user_id: userId,
    date,
    category,
    amount,
    payment_method: paymentMethod,
    billing_date: billingDate ?? null,
    memo: memo ?? null,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
