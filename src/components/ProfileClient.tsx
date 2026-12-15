"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { Camera, MessageCircle, Pencil, Check, X, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { PostItem, Profile } from "@/lib/types";
import { Avatar } from "./Avatar";
import { formatTimeAgo } from "@/lib/format";

interface ProfileClientProps {
  profile: Profile;
  isOwn: boolean;
  ownerEmail?: string | null;
  posts: PostItem[];
}

export function ProfileClient({
  profile: initialProfile,
  isOwn,
  ownerEmail,
  posts,
}: ProfileClientProps) {
  const [profile, setProfile] = useState(initialProfile);
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(initialProfile.full_name);
  const [username, setUsername] = useState(initialProfile.username);
  const [bio, setBio] = useState(initialProfile.bio || "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanUsername = username.trim().toLowerCase().replace(/^@+/, "");
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setError("Ник должен быть от 3 до 24 символов: латиница, цифры и _");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: updErr } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim() || profile.full_name,
          username: cleanUsername,
          bio: bio.trim(),
        })
        .eq("id", profile.id);

      if (updErr) {
        if (updErr.code === "23505") {
          setError("Этот @ник уже занят, выбери другой.");
        } else {
          setError(updErr.message);
        }
        return;
      }

      setProfile((prev) => ({
        ...prev,
        full_name: fullName.trim() || prev.full_name,
        username: cleanUsername,
        bio: bio.trim(),
      }));
      setUsername(cleanUsername);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${profile.id}/avatar-${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("media")
        .upload(path, file);
      if (uploadErr) throw uploadErr;

      const { data: pub } = supabase.storage.from("media").getPublicUrl(path);
      const { error: updErr } = await supabase
        .from("profiles")
        .update({ avatar_url: pub.publicUrl })
        .eq("id", profile.id);
      if (updErr) throw updErr;

      setProfile((prev) => ({ ...prev, avatar_url: pub.publicUrl }));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Ошибка загрузки фото");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="relative">
            <Avatar name={profile.full_name} src={profile.avatar_url} size="xl" />
            {isOwn && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => fileRef.current?.click()}
                  title="Сменить аватар"
                  className="absolute right-0 bottom-0 rounded-full bg-blue-600 p-1.5 text-white shadow hover:bg-blue-700"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </>
            )}
          </div>

          <div className="flex-1">
            {editing ? (
              <form onSubmit={handleSave} className="space-y-2.5">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Имя и фамилия"
                  className="w-full rounded-xl border border-gray-300 px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
                <div className="relative">
                  <span className="pointer-events-none absolute top-1.5 left-3 text-sm text-gray-400 dark:text-zinc-500">
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="твой_ник"
                    className="w-full rounded-xl border border-gray-300 py-1.5 pr-3 pl-7 text-sm outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                </div>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="О себе..."
                  className="w-full resize-none rounded-xl border border-gray-300 px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
                {error && (
                  <p className="rounded-xl bg-red-50 px-3 py-1.5 text-xs text-red-600 dark:bg-red-500/15 dark:text-red-400">
                    {error}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Check className="h-3.5 w-3.5" /> Сохранить
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setError(null);
                      setUsername(profile.username);
                      setFullName(profile.full_name);
                      setBio(profile.bio || "");
                    }}
                    className="flex items-center gap-1 rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  >
                    <X className="h-3.5 w-3.5" /> Отмена
                  </button>
                </div>
              </form>
            ) : (
              <>
                <h1 className="text-xl font-bold">{profile.full_name}</h1>
                <p className="text-sm text-gray-500 dark:text-zinc-400">@{profile.username}</p>
                {isOwn && ownerEmail && (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-gray-400 dark:text-zinc-500">
                    <Lock className="h-3 w-3" />
                    <span>{ownerEmail} (видно только тебе)</span>
                  </p>
                )}
                {profile.bio && (
                  <p className="mt-2 text-sm text-gray-700 dark:text-zinc-300">{profile.bio}</p>
                )}
              </>
            )}
          </div>

          <div className="flex gap-2">
            {isOwn ? (
              !editing && (
                <button
                  onClick={() => setEditing(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-gray-100 px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <Pencil className="h-4 w-4" /> Редактировать
                </button>
              )
            ) : (
              <Link
                href={`/messages?user=${profile.id}`}
                className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <MessageCircle className="h-4 w-4" /> Написать
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-bold">Записи ({posts.length})</h2>
        {posts.length === 0 ? (
          <div className="rounded-2xl bg-white p-6 text-center text-sm text-gray-500 ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:text-zinc-400 dark:ring-zinc-800">
            Пока нет записей.
          </div>
        ) : (
          posts.map((post) => (
            <article
              key={post.id}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800"
            >
              <div className="text-xs text-gray-500 dark:text-zinc-400">
                {formatTimeAgo(post.created_at)}
              </div>
              {post.content && (
                <p className="mt-2 whitespace-pre-wrap text-sm text-gray-800 dark:text-zinc-200">
                  {post.content}
                </p>
              )}
              {post.image_url && (
                <img
                  src={post.image_url}
                  alt="Фото поста"
                  className="mt-3 max-h-[420px] w-full rounded-xl object-cover ring-1 ring-black/5 dark:ring-white/10"
                />
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
