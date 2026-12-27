-- JALカードの本人認証(3Dセキュア)メールから入った支出は、支払いが本当に終わったか
-- メールだけでは分からないので、「払った/払っていない」を確かめるまで印を付けておく列。
-- 既存のデータは消えません(列を「足す」だけです)。何度実行しても安全です。
alter table expenses add column if not exists payment_unconfirmed boolean not null default false;
