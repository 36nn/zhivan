import { notFound } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { ProfileClient } from "@/components/ProfileClient";
import { SetupNotice } from "@/components/SetupNotice";
import type { PostItem, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: targetProfile }, { data: currentProfile }, { data: rawPosts }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", id).single(),
      user
        ? supabase.from("profiles").select("*").eq("id", user.id).single()
        : Promise.resolve({ data: null }),
      supabase
        .from("posts")
        .select("id, author_id, content, image_url, visibility, created_at, author:profiles(*)")
        .eq("author_id", id)
        .order("created_at", { ascending: false }),
    ]);

  if (!targetProfile) {
    notFound();
  }

  const posts: PostItem[] = (rawPosts || []).map((p: Record<string, unknown>) => ({
    id: p.id as string,
    author_id: p.author_id as string,
    content: p.content as string,
    image_url: p.image_url as string | null,
    visibility: p.visibility as "public" | "friends",
    created_at: p.created_at as string,
    author: (Array.isArray(p.author) ? p.author[0] : p.author) as Profile,
    likes: [],
    comments: [],
  }));

  return (
    <div className="min-h-screen pb-20 sm:pb-10">
      <Navbar profile={currentProfile as Profile | null} />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <ProfileClient
          profile={targetProfile as Profile}
          isOwn={user?.id === id}
          posts={posts}
        />
      </main>
    </div>
  );
}
