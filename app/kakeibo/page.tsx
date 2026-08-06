import type { Metadata } from "next";
import KakeiboApp from "./components/KakeiboApp";

// ログイン状態に依存するため、ビルド時の静的プリレンダリングは行わない
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "家計簿",
  description: "収支と残高を記録するモバイル向け家計簿アプリ",
};

export default function KakeiboPage() {
  return <KakeiboApp />;
}
