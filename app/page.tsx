import TodoApp from "./components/TodoApp";

export default function Home() {
  return (
    <main className="min-h-dvh bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex items-center justify-center px-4 py-12">
      <TodoApp />
    </main>
  );
}
