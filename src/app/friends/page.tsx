"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Navbar } from "@/components/Navbar";
import { FriendsClient } from "@/components/FriendsClient";
import { SetupNotice } from "@/components/SetupNotice";
import type { Friendship, Profile } from "@/lib/types";

export default function FriendsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    let active = true;

    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const [{ data: prof }, { data: rawFriendships }, { data: allUsers }] =
        await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).single(),
          supabase
            .from("friendships")
            .select(
              "id, requester_id, addressee_id, status, created_at, requester:profiles!friendships_requester_id_fkey(*), addressee:profiles!friendships_addressee_id_fkey(*)"
            )
            .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
          supabase
            .from("profiles")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(100),
        ]);

      const parsed: Friendship[] = (rawFriendships || []).map(
        (f: Record<string, unknown>) => ({
          id: f.id as string,
          requester_id: f.requester_id as string,
          addressee_id: f.addressee_id as string,
          status: f.status as "pending" | "accepted" | "declined",
          created_at: f.created_at as string,
          requester: (Array.isArray(f.requester)
            ? f.requester[0]
            : f.requester) as Profile,
          addressee: (Array.isArray(f.addressee)
            ? f.addressee[0]
            : f.addressee) as Profile,
        })
      );

      if (active) {
        setUserId(user.id);
        setProfile((prof as Profile | null) ?? null);
        setFriendships(parsed);
        setUsers((allUsers as Profile[]) || []);
        setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [router]);

  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  return (
    <div className="min-h-screen pb-20 sm:pb-10">
      <Navbar profile={profile} />
      <main className="mx-auto max-w-3xl px-4 py-6">
        {loading || !userId ? (
          <div className="h-56 animate-pulse rounded-2xl bg-white ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800" />
        ) : (
          <FriendsClient
            currentUserId={userId}
            initialFriendships={friendships}
            initialUsers={users}
          />
        )}
      </main>
    </div>
  );
}
