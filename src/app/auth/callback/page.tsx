"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const params = new URLSearchParams(window.location.search);
    const urlError = params.get("error_description") || params.get("error");
    if (urlError) {
      setError(urlError);
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && session && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        router.replace("/");
      }
    });

    async function checkSession() {
      // detectSessionInUrl: true в client.ts сам обменивает ?code=... на сессию.
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;

      if (sessionError) {
        setError(sessionError.message);
        return;
      }

      if (data.session) {
        router.replace("/");
      }
    }

    checkSession();

    const timeout = setTimeout(async () => {
      if (!active) return;
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        router.replace("/");
      } else {
        setError("Не удалось завершить вход. Попробуй войти ещё раз.");
      }
    }, 6000);

    return () => {
      active = false;
      clearTimeout(timeout);
      subscription.unsubscribe();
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
