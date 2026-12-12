"use client";

import { useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Navbar } from "@/components/Navbar";
import { FeedClient } from "@/components/FeedClient";
import { SetupNotice } from "@/components/SetupNotice";
import type { PostItem, Profile } from "@/lib/types";

export default function HomePage() {
  const [loading, setLoading] = useState(true);
  const [currentProfile, setCurrentProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [friendIds, setFriendIds] = useState<string[]>([]);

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

      let prof: Profile | null = null;
      let friends: string[] = [];

      if (user) {
        const [{ data: p }, { data: friendships }] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
          supabase
            .from("friendships")
            .select("requester_id, addressee_id")
            .eq("status", "accepted")
            .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
        ]);

        prof = (p as Profile | null) ?? null;

        if (!prof) {
          const emailPrefix = (user.email || "user").split("@")[0];
          const clean = emailPrefix.toLowerCase().replace(/[^a-z0-9_]+/g, "") || "user";
          const fallbackName =
            (user.user_metadata?.full_name as string | undefined) ||
            (user.user_metadata?.name as string | undefined) ||
            emailPrefix;
          const fallbackAvatar =
            (user.user_metadata?.avatar_url as string | undefined) ||
            (user.user_metadata?.picture as string | undefined) ||
            null;

          const { data: createdProf } = await supabase
            .from("profiles")
            .upsert(
              {
                id: user.id,
                username: `${clean}_${user.id.replace(/-/g, "").slice(0, 5)}`,
                full_name: fallbackName,
                avatar_url: fallbackAvatar,
              },
              { onConflict: "id" }
            )
            .select("*")
            .maybeSingle();

          prof = (createdProf as Profile | null) ?? null;
        }

        friends = (friendships || []).map((f) =>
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
          author:profiles!posts_author_id_fkey(*),
          likes(user_id),
          comments(id, post_id, author_id, content, created_at, author:profiles!comments_author_id_fkey(*))
        `
        )
        .order("created_at", { ascending: false })
        .limit(50);

      const parsed: PostItem[] = (rawPosts || []).map(
        (p: Record<string, unknown>) => ({
          id: p.id as string,
          author_id: p.author_id as string,
          content: p.content as string,
          image_url: p.image_url as string | null,
          visibility: p.visibility as "public" | "friends",
          created_at: p.created_at as string,
          author: (Array.isArray(p.author) ? p.author[0] : p.author) as Profile,
          likes: (p.likes as { user_id: string }[]) || [],
          comments: ((p.comments as Record<string, unknown>[]) || []).map(
            (c) => ({
              id: c.id as string,
              post_id: c.post_id as string,
              author_id: c.author_id as string,
              content: c.content as string,
              created_at: c.created_at as string,
              author: (Array.isArray(c.author)
                ? c.author[0]
                : c.author) as Profile,
            })
          ),
        })
      );

      if (active) {
        setCurrentProfile(prof);
        setFriendIds(friends);
        setPosts(parsed);
        setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  return (
    <div className="min-h-screen pb-20 sm:pb-10">
      <Navbar profile={currentProfile} />
      <main className="mx-auto max-w-2xl px-4 py-6">
        {loading ? (
          <div className="space-y-4">
            <div className="h-32 animate-pulse rounded-2xl bg-white ring-1 ring-gray-200/80" />
            <div className="h-44 animate-pulse rounded-2xl bg-white ring-1 ring-gray-200/80" />
          </div>
        ) : (
          <FeedClient
            currentProfile={currentProfile}
            initialPosts={posts}
            friendIds={friendIds}
          />
        )}
      </main>
    </div>
  );
}
