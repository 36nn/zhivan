"use client";

import { useState } from "react";
import Link from "next/link";
import { UserPlus, Check, X, MessageCircle, Search, UserMinus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Friendship, Profile } from "@/lib/types";
import { Avatar } from "./Avatar";

interface FriendsClientProps {
  currentUserId: string;
  initialFriendships: Friendship[];
  initialUsers: Profile[];
}

export function FriendsClient({
  currentUserId,
  initialFriendships,
  initialUsers,
}: FriendsClientProps) {
  const [friendships, setFriendships] = useState<Friendship[]>(initialFriendships);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const incoming = friendships.filter(
    (f) => f.status === "pending" && f.addressee_id === currentUserId
  );

  const accepted = friendships.filter((f) => f.status === "accepted");

  const relationMap = new Map<string, Friendship>();
  for (const f of friendships) {
    const otherId = f.requester_id === currentUserId ? f.addressee_id : f.requester_id;
    relationMap.set(otherId, f);
  }

  const filteredUsers = initialUsers.filter((u) => {
    if (u.id === currentUserId) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      u.full_name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q)
    );
  });

  async function sendRequest(targetId: string) {
    setBusyId(targetId);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("friendships")
        .insert({
          requester_id: currentUserId,
          addressee_id: targetId,
          status: "pending",
        })
        .select(
          "id, requester_id, addressee_id, status, created_at, requester:profiles!friendships_requester_id_fkey(*), addressee:profiles!friendships_addressee_id_fkey(*)"
        )
        .single();

      if (!error && data) {
        setFriendships((prev) => [
          ...prev,
          {
            id: data.id,
            requester_id: data.requester_id,
            addressee_id: data.addressee_id,
            status: data.status,
            created_at: data.created_at,
            requester: (Array.isArray(data.requester) ? data.requester[0] : data.requester) as Profile,
            addressee: (Array.isArray(data.addressee) ? data.addressee[0] : data.addressee) as Profile,
          },
        ]);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function updateStatus(friendshipId: string, status: "accepted" | "declined") {
    setBusyId(friendshipId);
    try {
      const supabase = createClient();
      if (status === "declined") {
        await supabase.from("friendships").delete().eq("id", friendshipId);
        setFriendships((prev) => prev.filter((f) => f.id !== friendshipId));
        window.dispatchEvent(new Event("zhivan:friends-changed"));
      } else {
        const { error } = await supabase
          .from("friendships")
          .update({ status })
          .eq("id", friendshipId);
        if (!error) {
          setFriendships((prev) =>
            prev.map((f) => (f.id === friendshipId ? { ...f, status } : f))
          );
          window.dispatchEvent(new Event("zhivan:friends-changed"));
        }
      }
    } finally {
      setBusyId(null);
    }
  }

  async function removeFriend(friendshipId: string) {
    setBusyId(friendshipId);
    try {
      const supabase = createClient();
      await supabase.from("friendships").delete().eq("id", friendshipId);
      setFriendships((prev) => prev.filter((f) => f.id !== friendshipId));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {incoming.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
          <h2 className="mb-3 text-base font-bold">
            Входящие заявки ({incoming.length})
          </h2>
          <div className="space-y-3">
            {incoming.map((f) => {
              const person = f.requester;
              if (!person) return null;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-3 dark:bg-zinc-800/70"
                >
                  <Link href={`/profile?id=${person.id}`} className="flex items-center gap-3">
                    <Avatar name={person.full_name} src={person.avatar_url} />
                    <div>
                      <div className="font-semibold text-sm">{person.full_name}</div>
                      <div className="text-xs text-gray-500 dark:text-zinc-400">@{person.username}</div>
                    </div>
                  </Link>
                  <div className="flex gap-2">
                    <button
                      disabled={busyId === f.id}
                      onClick={() => updateStatus(f.id, "accepted")}
                      className="flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Check className="h-3.5 w-3.5" /> Принять
                    </button>
                    <button
                      disabled={busyId === f.id}
                      onClick={() => updateStatus(f.id, "declined")}
                      className="rounded-xl bg-gray-200 p-1.5 text-gray-600 hover:bg-gray-300 dark:bg-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
        <h2 className="mb-3 text-base font-bold">Мои друзья ({accepted.length})</h2>
        {accepted.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-zinc-400">
            Пока друзей нет — найди знакомых ниже и отправь заявку.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {accepted.map((f) => {
              const person =
                f.requester_id === currentUserId ? f.addressee : f.requester;
              if (!person) return null;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-3 dark:border-zinc-800"
                >
                  <Link
                    href={`/profile?id=${person.id}`}
                    className="flex min-w-0 items-center gap-3"
                  >
                    <Avatar name={person.full_name} src={person.avatar_url} />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-sm">
                        {person.full_name}
                      </div>
                      <div className="truncate text-xs text-gray-500 dark:text-zinc-400">
                        @{person.username}
                      </div>
                    </div>
                  </Link>
                  <div className="flex shrink-0 gap-1.5">
                    <Link
                      href={`/messages?user=${person.id}`}
                      title="Написать"
                      className="rounded-xl bg-blue-50 p-2 text-blue-600 hover:bg-blue-100 dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-500/25"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </Link>
                    <button
                      disabled={busyId === f.id}
                      onClick={() => removeFriend(f.id)}
                      title="Удалить из друзей"
                      className="rounded-xl bg-gray-100 p-2 text-gray-500 hover:bg-red-50 hover:text-red-600 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                    >
                      <UserMinus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Люди в Живане</h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-gray-400 dark:text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по имени..."
              className="w-full rounded-xl bg-gray-100 py-2 pr-3 pl-9 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-500/30"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredUsers.map((person) => {
            const rel = relationMap.get(person.id);
            return (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-3 dark:border-zinc-800"
              >
                <Link
                  href={`/profile?id=${person.id}`}
                  className="flex min-w-0 items-center gap-3"
                >
                  <Avatar name={person.full_name} src={person.avatar_url} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-sm">
                      {person.full_name}
                    </div>
                    <div className="truncate text-xs text-gray-500 dark:text-zinc-400">
                      @{person.username}
                    </div>
                  </div>
                </Link>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/messages?user=${person.id}`}
                    className="rounded-xl bg-gray-100 p-2 text-gray-600 hover:bg-gray-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    title="Написать сообщение"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </Link>

                  {!rel && (
                    <button
                      disabled={busyId === person.id}
                      onClick={() => sendRequest(person.id)}
                      className="flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Добавить
                    </button>
                  )}
                  {rel?.status === "pending" && rel.requester_id === currentUserId && (
                    <span className="rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-500 dark:bg-zinc-800 dark:text-zinc-400">
                      Заявка отправлена
                    </span>
                  )}
                  {rel?.status === "pending" && rel.addressee_id === currentUserId && (
                    <button
                      disabled={busyId === rel.id}
                      onClick={() => updateStatus(rel.id, "accepted")}
                      className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Принять
                    </button>
                  )}
                  {rel?.status === "accepted" && (
                    <span className="rounded-xl bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                      В друзьях
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {filteredUsers.length === 0 && (
            <p className="py-4 text-center text-sm text-gray-500 dark:text-zinc-400">
              Никого не найдено.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
