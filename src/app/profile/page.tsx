"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Navbar } from "@/components/Navbar";
import { ProfileClient } from "@/components/ProfileClient";
import { SetupNotice } from "@/components/SetupNotice";
import type { PostItem, Profile } from "@/lib/types";

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [currentProfile, setCurrentProfile] = useState<Profile | null>(null);
  const [targetProfile, setTargetProfile] = useState<Profile | null>(null);
  const [isOwn, setIsOwn] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);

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

      const idParam = new URLSearchParams(window.location.search).get("id");
      const targetId = idParam || user?.id;

      if (!targetId) {
        router.replace("/login");
        return;
      }

      const [{ data: target }, { data: me }, { data: rawPosts }] =
        await Promise.all([
          supabase.from("profiles").select("*").eq("id", targetId).single(),
          user
            ? supabase.from("profiles").select("*").eq("id", user.id).single()
            : Promise.resolve({ data: null }),
          supabase
            .from("posts")
            .select(
              "id, author_id, content, image_url, visibility, created_at, author:profiles!posts_author_id_fkey(*)"
            )
            .eq("author_id", targetId)
            .order("created_at", { ascending: false }),
        ]);

      const parsedPosts: PostItem[] = (rawPosts || []).map(
        (p: Record<string, unknown>) => ({
          id: p.id as string,
          author_id: p.author_id as string,
          content: p.content as string,
          image_url: p.image_url as string | null,
          visibility: p.visibility as "public" | "friends",
          created_at: p.created_at as string,
          author: (Array.isArray(p.author) ? p.author[0] : p.author) as Profile,
          likes: [],
          comments: [],
        })
      );

      if (active) {
        setCurrentProfile((me as Profile | null) ?? null);
        setTargetProfile((target as Profile | null) ?? null);
        const own = user?.id === targetId;
        setIsOwn(own);
        setOwnerEmail(own ? (user?.email ?? null) : null);
        setPosts(parsedPosts);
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
      <Navbar profile={currentProfile} />
      <main className="mx-auto max-w-2xl px-4 py-6">
        {loading ? (
          <div className="h-44 animate-pulse rounded-2xl bg-white ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800" />
        ) : targetProfile ? (
          <ProfileClient
            profile={targetProfile}
            isOwn={isOwn}
            ownerEmail={ownerEmail}
            posts={posts}
          />
        ) : (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-gray-500 ring-1 ring-gray-200 dark:bg-zinc-900 dark:text-zinc-400 dark:ring-zinc-800">
            Профиль не найден.
          </div>
        )}
      </main>
    </div>
  );
}
