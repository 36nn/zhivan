"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function completeAuth() {
      try {
        const supabase = createClient();
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");

        if (code) {
          const { error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        } else {
          await supabase.auth.getSession();
        }

        if (active) {
          router.replace("/");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Не удалось завершить вход"
          );
        }
      }
    }

    completeAuth();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-gray-200">
        {error ? (
          <>
            <p className="text-sm font-medium text-red-600">{error}</p>
            <button
              onClick={() => router.replace("/login")}
              className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Вернуться ко входу
            </button>
          </>
        ) : (
          <p className="text-sm text-gray-600">Завершаем вход в Живан...</p>
        )}
      </div>
    </main>
  );
}
