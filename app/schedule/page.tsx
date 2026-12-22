import type { Metadata } from "next";
import ScheduleApp from "../components/schedule/ScheduleApp";

// スケジュール機能は家計簿とは切り離し、このページ(/schedule)だけで開く。
// データはこれまでどおりブラウザの中(localStorage)に保存される。
export const metadata: Metadata = {
  title: "マイスケジュール",
  description: "週・日・月でスケジュールを管理する、iPhoneでも使えるスケジュールアプリ",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "マイスケジュール",
  },
};

export default function SchedulePage() {
  return <ScheduleApp />;
}
