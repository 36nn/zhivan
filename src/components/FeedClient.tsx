"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import {
  Heart,
  MessageSquare,
  ImagePlus,
  Globe,
  Users,
  Trash2,
  Send,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { PostItem, Profile } from "@/lib/types";
import { Avatar } from "./Avatar";
import { formatTimeAgo } from "@/lib/format";

interface FeedClientProps {
  currentProfile: Profile | null;
  initialPosts: PostItem[];
  friendIds: string[];
}

export function FeedClient({
  currentProfile,
  initialPosts,
  friendIds,
}: FeedClientProps) {
  const [posts, setPosts] = useState<PostItem[]>(initialPosts);
  const [filter, setFilter] = useState<"all" | "friends">("all");
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<"public" | "friends">("public");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const friendSet = new Set(friendIds);

  const visiblePosts =
    filter === "friends" && currentProfile
      ? posts.filter(
          (p) => p.author_id === currentProfile.id || friendSet.has(p.author_id)
        )
      : posts;

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  function clearImage() {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!currentProfile) return;
    if (!content.trim() && !imageFile) return;

    setSubmitting(true);
    try {
      const supabase = createClient();
      let imageUrl: string | null = null;

      if (imageFile) {
        const ext = imageFile.name.split(".").pop() || "jpg";
        const filePath = `${currentProfile.id}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("media")
          .upload(filePath, imageFile);
        if (uploadError) throw uploadError;

        const { data: pub } = supabase.storage.from("media").getPublicUrl(filePath);
        imageUrl = pub.publicUrl;
      }

      const { data, error } = await supabase
        .from("posts")
        .insert({
          author_id: currentProfile.id,
          content: content.trim(),
          image_url: imageUrl,
          visibility,
        })
        .select(
          "id, author_id, content, image_url, visibility, created_at, author:profiles!posts_author_id_fkey(*)"
        )
        .single();

      if (error) throw error;

      const created: PostItem = {
        id: data.id,
        author_id: data.author_id,
        content: data.content,
        image_url: data.image_url,
        visibility: data.visibility,
        created_at: data.created_at,
        author: (Array.isArray(data.author) ? data.author[0] : data.author) as Profile,
        likes: [],
        comments: [],
      };

      setPosts((prev) => [created, ...prev]);
      setContent("");
      clearImage();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Не удалось опубликовать пост");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleLike(postId: string) {
    if (!currentProfile) return;
    const supabase = createClient();
    const target = posts.find((p) => p.id === postId);
    if (!target) return;

    const alreadyLiked = target.likes.some((l) => l.user_id === currentProfile.id);

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              likes: alreadyLiked
                ? p.likes.filter((l) => l.user_id !== currentProfile.id)
                : [...p.likes, { user_id: currentProfile.id }],
            }
          : p
      )
    );

    if (alreadyLiked) {
      await supabase
        .from("likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", currentProfile.id);
    } else {
      await supabase
        .from("likes")
        .insert({ post_id: postId, user_id: currentProfile.id });
    }
  }

  async function handleAddComment(e: React.FormEvent, postId: string) {
    e.preventDefault();
    if (!currentProfile) return;
    const text = (commentInputs[postId] || "").trim();
    if (!text) return;

    const supabase = createClient();
    const { data, error } = await supabase
      .from("comments")
      .insert({
        post_id: postId,
        author_id: currentProfile.id,
        content: text,
      })
      .select("id, post_id, author_id, content, created_at, author:profiles!comments_author_id_fkey(*)")
      .single();

    if (error || !data) return;

    const newComment = {
      id: data.id,
      post_id: data.post_id,
      author_id: data.author_id,
      content: data.content,
      created_at: data.created_at,
      author: (Array.isArray(data.author) ? data.author[0] : data.author) as Profile,
    };

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, comments: [...p.comments, newComment] } : p
      )
    );
    setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
  }

  async function handleDeletePost(postId: string) {
    if (!currentProfile) return;
    const supabase = createClient();
    const { error } = await supabase.from("posts").delete().eq("id", postId);
    if (!error) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    }
  }

  return (
    <div className="space-y-4">
      {currentProfile && (
        <form
          onSubmit={handleCreatePost}
          className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800"
        >
          <div className="flex gap-3">
            <Avatar
              name={currentProfile.full_name}
              src={currentProfile.avatar_url}
            />
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={`Что нового, ${currentProfile.full_name.split(" ")[0]}?`}
              className="w-full resize-none rounded-xl bg-gray-50 p-3 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 dark:bg-zinc-800/80 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-500/30"
            />
          </div>

          {imagePreview && (
            <div className="relative mt-3 overflow-hidden rounded-xl border border-gray-200 dark:border-zinc-700">
              <img
                src={imagePreview}
                alt="Предпросмотр"
                className="max-h-80 w-full object-cover"
              />
              <button
                type="button"
                onClick={clearImage}
                className="absolute top-2 right-2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <ImagePlus className="h-4 w-4 text-green-600 dark:text-green-400" />
                <span>Фото</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setVisibility(visibility === "public" ? "friends" : "public")
                }
                className="flex items-center gap-1.5 rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                {visibility === "public" ? (
                  <>
                    <Globe className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Видно всем</span>
                  </>
                ) : (
                  <>
                    <Users className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Только друзьям</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting || (!content.trim() && !imageFile)}
              className="rounded-xl bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? "Публикую..." : "Опубликовать"}
            </button>
          </div>
        </form>
      )}

      {currentProfile && (
        <div className="flex gap-2">
          <button
            onClick={() => setFilter("all")}
            className={`rounded-xl px-4 py-1.5 text-sm font-medium transition ${
              filter === "all"
                ? "bg-blue-600 text-white"
                : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800 dark:hover:bg-zinc-800"
            }`}
          >
            Вся лента
          </button>
          <button
            onClick={() => setFilter("friends")}
            className={`rounded-xl px-4 py-1.5 text-sm font-medium transition ${
              filter === "friends"
                ? "bg-blue-600 text-white"
                : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800 dark:hover:bg-zinc-800"
            }`}
          >
            Друзья
          </button>
        </div>
      )}

      {visiblePosts.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-gray-500 shadow-sm ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:text-zinc-400 dark:ring-zinc-800">
          Пока нет записей. Напиши первый пост!
        </div>
      ) : (
        visiblePosts.map((post) => {
          const liked =
            currentProfile &&
            post.likes.some((l) => l.user_id === currentProfile.id);
          const isOpen = Boolean(openComments[post.id]);

          return (
            <article
              key={post.id}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800"
            >
              <div className="flex items-start justify-between gap-2">
                <Link
                  href={`/profile?id=${post.author.id}`}
                  className="flex items-center gap-3"
                >
                  <Avatar
                    name={post.author.full_name}
                    src={post.author.avatar_url}
                  />
                  <div>
                    <div className="font-semibold text-sm text-gray-900 hover:underline dark:text-zinc-100">
                      {post.author.full_name}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-zinc-400">
                      <span>{formatTimeAgo(post.created_at)}</span>
                      <span>·</span>
                      {post.visibility === "friends" ? (
                        <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                          <Users className="h-3 w-3" /> Друзьям
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3 w-3" /> Всем
                        </span>
                      )}
                    </div>
                  </div>
                </Link>

                {currentProfile?.id === post.author_id && (
                  <button
                    onClick={() => handleDeletePost(post.id)}
                    title="Удалить пост"
                    className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:text-zinc-500 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {post.content && (
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-800 dark:text-zinc-200">
                  {post.content}
                </p>
              )}

              {post.image_url && (
                <img
                  src={post.image_url}
                  alt="Фото поста"
                  className="mt-3 max-h-[480px] w-full rounded-xl object-cover ring-1 ring-black/5 dark:ring-white/10"
                />
              )}

              <div className="mt-3 flex items-center gap-4 border-t border-gray-100 pt-2.5 text-sm dark:border-zinc-800">
                <button
                  onClick={() => handleToggleLike(post.id)}
                  disabled={!currentProfile}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-medium transition ${
                    liked
                      ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
                      : "text-gray-600 hover:bg-gray-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
                  <span>{post.likes.length}</span>
                </button>

                <button
                  onClick={() =>
                    setOpenComments((prev) => ({
                      ...prev,
                      [post.id]: !prev[post.id],
                    }))
                  }
                  className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-medium text-gray-600 transition hover:bg-gray-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <MessageSquare className="h-4 w-4" />
                  <span>{post.comments.length}</span>
                </button>
              </div>

              {isOpen && (
                <div className="mt-3 space-y-2.5 border-t border-gray-100 pt-3 dark:border-zinc-800">
                  {post.comments.map((c) => (
                    <div key={c.id} className="flex gap-2.5">
                      <Avatar
                        name={c.author?.full_name || "Пользователь"}
                        src={c.author?.avatar_url}
                        size="sm"
                      />
                      <div className="flex-1 rounded-2xl bg-gray-100 px-3 py-2 dark:bg-zinc-800">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/profile?id=${c.author_id}`}
                            className="text-xs font-semibold text-gray-900 hover:underline dark:text-zinc-100"
                          >
                            {c.author?.full_name || "Пользователь"}
                          </Link>
                          <span className="text-[11px] text-gray-400 dark:text-zinc-500">
                            {formatTimeAgo(c.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm text-gray-800 dark:text-zinc-200">{c.content}</p>
                      </div>
                    </div>
                  ))}

                  {currentProfile && (
                    <form
                      onSubmit={(e) => handleAddComment(e, post.id)}
                      className="flex items-center gap-2 pt-1"
                    >
                      <input
                        type="text"
                        value={commentInputs[post.id] || ""}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        placeholder="Написать комментарий..."
                        className="flex-1 rounded-full bg-gray-100 px-4 py-2 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-500/30"
                      />
                      <button
                        type="submit"
                        className="rounded-full bg-blue-600 p-2 text-white hover:bg-blue-700"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </form>
                  )}
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
