import { redirect } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { FriendsClient } from "@/components/FriendsClient";
import { SetupNotice } from "@/components/SetupNotice";
import type { Friendship, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, { data: rawFriendships }, { data: users }] =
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

  const friendships: Friendship[] = (rawFriendships || []).map(
    (f: Record<string, unknown>) => ({
      id: f.id as string,
      requester_id: f.requester_id as string,
      addressee_id: f.addressee_id as string,
      status: f.status as "pending" | "accepted" | "declined",
      created_at: f.created_at as string,
      requester: (Array.isArray(f.requester) ? f.requester[0] : f.requester) as Profile,
      addressee: (Array.isArray(f.addressee) ? f.addressee[0] : f.addressee) as Profile,
    })
  );

  return (
    <div className="min-h-screen pb-20 sm:pb-10">
      <Navbar profile={profile as Profile | null} />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <FriendsClient
          currentUserId={user.id}
          initialFriendships={friendships}
          initialUsers={(users as Profile[]) || []}
        />
      </main>
    </div>
  );
}
