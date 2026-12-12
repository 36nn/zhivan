import { redirect } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { MessagesClient } from "@/components/MessagesClient";
import { SetupNotice } from "@/components/SetupNotice";
import type { MessageItem, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const { user: peerParam } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: currentProfile }, { data: rawMessages }, { data: allProfiles }] =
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

  const contacts = (allProfiles as Profile[]) || [];
  const initialPeerId =
    peerParam && contacts.some((c) => c.id === peerParam) ? peerParam : null;

  return (
    <div className="min-h-screen pb-16 sm:pb-4">
      <Navbar profile={currentProfile as Profile | null} />
      <main className="mx-auto max-w-4xl px-4 py-4">
        <MessagesClient
          currentUserId={user.id}
          contacts={contacts}
          initialMessages={(rawMessages as MessageItem[]) || []}
          initialPeerId={initialPeerId}
        />
      </main>
    </div>
  );
}
