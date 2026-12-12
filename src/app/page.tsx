import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { FeedClient } from "@/components/FeedClient";
import { SetupNotice } from "@/components/SetupNotice";
import type { PostItem, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let currentProfile: Profile | null = null;
  let friendIds: string[] = [];

  if (user) {
    const { data: prof } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    currentProfile = prof as Profile | null;

    const { data: friendships } = await supabase
      .from("friendships")
      .select("requester_id, addressee_id")
      .eq("status", "accepted")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    friendIds = (friendships || []).map((f) =>
      f.requester_id === user.id ? f.addressee_id : f.requester_id
    );
  }

  const { data: rawPosts } = await supabase
    .from("posts")
    .select(
      `
      id,
      author_id,
      content,
      image_url,
      visibility,
      created_at,
      author:profiles(*),
      likes(user_id),
      comments(id, post_id, author_id, content, created_at, author:profiles(*))
    `
    )
    .order("created_at", { ascending: false })
    .limit(50);

  const initialPosts: PostItem[] = (rawPosts || []).map((p: Record<string, unknown>) => ({
    id: p.id as string,
    author_id: p.author_id as string,
    content: p.content as string,
    image_url: p.image_url as string | null,
    visibility: p.visibility as "public" | "friends",
    created_at: p.created_at as string,
    author: (Array.isArray(p.author) ? p.author[0] : p.author) as Profile,
    likes: (p.likes as { user_id: string }[]) || [],
    comments: ((p.comments as Record<string, unknown>[]) || []).map((c) => ({
      id: c.id as string,
      post_id: c.post_id as string,
      author_id: c.author_id as string,
      content: c.content as string,
      created_at: c.created_at as string,
      author: (Array.isArray(c.author) ? c.author[0] : c.author) as Profile,
    })),
  }));

  return (
    <div className="min-h-screen pb-20 sm:pb-10">
      <Navbar profile={currentProfile} />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <FeedClient
          currentProfile={currentProfile}
          initialPosts={initialPosts}
          friendIds={friendIds}
        />
      </main>
    </div>
  );
}
