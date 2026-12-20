-- Supabaseの SQL Editor でそのまま実行してください。
-- 家計簿アプリ(/kakeibo)専用のテーブルです。
-- 既存のテーブルがあれば先に削除してから作り直します(cascadeでポリシーも一緒に削除)。

drop table if exists expenses cascade;
drop table if exists incomes cascade;
drop table if exists balances cascade;
drop table if exists category_rules cascade;

create table balances (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cash integer not null default 0,
  paypay integer not null default 0,
  suica integer not null default 0,
  rakutenpay integer not null default 0,
  debit integer not null default 0
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  category text not null,
  amount integer not null,
  payment_method text not null,
  billing_date date,
  receipt_image text,
  memo text,
  needs_review boolean not null default false,
  created_at timestamptz not null default now()
);

create table incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  amount integer not null,
  payment_method text not null,
  memo text,
  created_at timestamptz not null default now()
);

create table category_rules (
  user_id uuid not null references auth.users(id) on delete cascade,
  keyword text not null,
  category text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, keyword)
);

alter table balances enable row level security;
alter table expenses enable row level security;
alter table incomes enable row level security;
alter table category_rules enable row level security;

create policy "own balance" on balances for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own expenses" on expenses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own category rules" on category_rules for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own incomes" on incomes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
