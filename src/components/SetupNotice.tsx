export function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center p-6">
      <div className="w-full rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 dark:bg-zinc-900 dark:ring-zinc-800">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-xl font-bold text-white">
            Ж
          </div>
          <div>
            <h1 className="text-xl font-bold">Живан почти готов</h1>
            <p className="text-sm text-gray-500 dark:text-zinc-400">Осталось подключить бесплатный Supabase</p>
          </div>
        </div>

        <ol className="space-y-3 text-sm text-gray-700 dark:text-zinc-300">
          <li>
            <strong>1.</strong> Создай бесплатный проект на{" "}
            <a
              href="https://supabase.com"
              target="_blank"
              rel="noreferrer"
              className="text-blue-600 underline dark:text-blue-400"
            >
              supabase.com
            </a>
            .
          </li>
          <li>
            <strong>2.</strong> В Supabase открой <code>SQL Editor</code>, вставь и запусти файл{" "}
            <code>supabase/schema.sql</code>.
          </li>
          <li>
            <strong>3.</strong> Скопируй <code>.env.local.example</code> в <code>.env.local</code>{" "}
            и вставь <code>Project URL</code> и <code>anon key</code> из{" "}
            <code>Settings → API</code>.
          </li>
          <li>
            <strong>4.</strong> Перезапусти <code>npm run dev</code>.
          </li>
        </ol>
      </div>
    </main>
  );
}
