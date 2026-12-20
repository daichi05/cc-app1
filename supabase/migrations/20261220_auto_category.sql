-- 支出の自動カテゴリ分け用の追加分です。
-- SupabaseのSQL Editorに貼り付けて「Run」を押してください。
-- 既存のデータは消えません(列と表を「足す」だけです)。何度実行しても安全です。
-- ※ schema.sql はテーブルを作り直す(データが消える)ので、今回は実行しないでください。

-- 自動で入った支出のうち、カテゴリを確認してほしいものに印を付ける列
alter table expenses add column if not exists needs_review boolean not null default false;

-- 「このお店は次からこのカテゴリ」という自分用のルール
create table if not exists category_rules (
  user_id uuid not null references auth.users(id) on delete cascade,
  keyword text not null,
  category text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, keyword)
);

alter table category_rules enable row level security;

drop policy if exists "own category rules" on category_rules;
create policy "own category rules" on category_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- これまでにGmailから入って「その他」のままになっている支出を、確認待ちに並べる
-- (カード名から始まるメモのものだけ。手で入れた支出は対象外)
update expenses
set needs_review = true
where category = 'その他'
  and needs_review = false
  and (memo like 'デビットカード:%' or memo like 'クレジットカード:%' or memo like 'JALカード:%');
