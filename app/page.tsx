import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// アプリを開くと家計簿へ。ログインしていなければ middleware がログイン画面へ案内する。
export default function Home() {
  redirect("/kakeibo");
}
