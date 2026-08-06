import type { Metadata } from "next";
import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "ログイン | 家計簿",
};

export default function LoginPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center bg-gradient-to-b from-emerald-50 via-white to-white px-6">
      <LoginForm />
    </div>
  );
}
