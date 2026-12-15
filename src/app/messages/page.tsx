"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Navbar } from "@/components/Navbar";
import { MessagesClient } from "@/components/MessagesClient";
import { SetupNotice } from "@/components/SetupNotice";
import type { MessageItem, Profile } from "@/lib/types";

export default function MessagesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [currentProfile, setCurrentProfile] = useState<Profile | null>(null);
  const [contacts, setContacts] = useState<Profile[]>([]);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [initialPeerId, setInitialPeerId] = useState<string | null>(null);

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

      const peerParam = new URLSearchParams(window.location.search).get("user");

      const [{ data: prof }, { data: rawMessages }, { data: allProfiles }] =
        await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).single(),
          supabase
            .from("messages")
            .select("*")
            .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
            .order("created_at", { ascending: true }),
          supabase
            .from("profiles")
            .select("*")
            .neq("id", user.id)
            .order("full_name", { ascending: true })
            .limit(100),
        ]);

      const list = (allProfiles as Profile[]) || [];
      const peer =
        peerParam && list.some((c) => c.id === peerParam) ? peerParam : null;

      if (active) {
        setUserId(user.id);
        setCurrentProfile((prof as Profile | null) ?? null);
        setContacts(list);
        setMessages((rawMessages as MessageItem[]) || []);
        setInitialPeerId(peer);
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
    <div className="min-h-screen pb-16 sm:pb-4">
      <Navbar profile={currentProfile} />
      <main className="mx-auto max-w-4xl px-4 py-4">
        {loading || !userId ? (
          <div className="h-[70vh] animate-pulse rounded-2xl bg-white ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800" />
        ) : (
          <MessagesClient
            currentUserId={userId}
            contacts={contacts}
            initialMessages={messages}
            initialPeerId={initialPeerId}
          />
        )}
      </main>
    </div>
  );
}
