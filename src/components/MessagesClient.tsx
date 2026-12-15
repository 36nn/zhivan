"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Send, ArrowLeft, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { MessageItem, Profile } from "@/lib/types";
import { Avatar } from "./Avatar";
import { formatClock } from "@/lib/format";

interface MessagesClientProps {
  currentUserId: string;
  contacts: Profile[];
  initialMessages: MessageItem[];
  initialPeerId: string | null;
}

export function MessagesClient({
  currentUserId,
  contacts,
  initialMessages,
  initialPeerId,
}: MessagesClientProps) {
  const [messages, setMessages] = useState<MessageItem[]>(initialMessages);
  const [activePeerId, setActivePeerId] = useState<string | null>(initialPeerId);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(initialPeerId));
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`messages:${currentUserId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const msg = payload.new as MessageItem;
          if (
            msg.sender_id !== currentUserId &&
            msg.receiver_id !== currentUserId
          ) {
            return;
          }
          setMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const updated = payload.new as MessageItem;
          if (
            updated.sender_id !== currentUserId &&
            updated.receiver_id !== currentUserId
          ) {
            return;
          }
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? updated : m))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId]);

  const unreadByPeer = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of messages) {
      if (m.receiver_id === currentUserId && !m.read_at) {
        counts.set(m.sender_id, (counts.get(m.sender_id) || 0) + 1);
      }
    }
    return counts;
  }, [messages, currentUserId]);

  const sortedContacts = useMemo(() => {
    const lastTs = new Map<string, number>();
    for (const m of messages) {
      const peerId = m.sender_id === currentUserId ? m.receiver_id : m.sender_id;
      const ts = new Date(m.created_at).getTime();
      const prev = lastTs.get(peerId) || 0;
      if (ts > prev) lastTs.set(peerId, ts);
    }

    return [...contacts].sort((a, b) => {
      const unreadDiff = (unreadByPeer.get(b.id) || 0) - (unreadByPeer.get(a.id) || 0);
      if (unreadDiff !== 0) return unreadDiff;
      const timeDiff = (lastTs.get(b.id) || 0) - (lastTs.get(a.id) || 0);
      if (timeDiff !== 0) return timeDiff;
      return a.full_name.localeCompare(b.full_name, "ru");
    });
  }, [contacts, messages, currentUserId, unreadByPeer]);

  const markPeerAsRead = useCallback(
    async (peerId: string) => {
      const now = new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) =>
          m.sender_id === peerId &&
          m.receiver_id === currentUserId &&
          !m.read_at
            ? { ...m, read_at: now }
            : m
        )
      );

      const supabase = createClient();
      await supabase
        .from("messages")
        .update({ read_at: now })
        .eq("sender_id", peerId)
        .eq("receiver_id", currentUserId)
        .is("read_at", null);

      window.dispatchEvent(new Event("zhivan:unread-changed"));
    },
    [currentUserId]
  );

  // Отмечаем сообщения прочитанными, когда открыт диалог с этим собеседником
  useEffect(() => {
    if (!activePeerId) return;
    const hasUnread = (unreadByPeer.get(activePeerId) || 0) > 0;
    if (hasUnread) {
      markPeerAsRead(activePeerId);
    }
  }, [activePeerId, unreadByPeer, markPeerAsRead]);

  const activePeer = useMemo(
    () => contacts.find((c) => c.id === activePeerId) || null,
    [contacts, activePeerId]
  );

  const threadMessages = useMemo(() => {
    if (!activePeerId) return [];
    return messages.filter(
      (m) =>
        (m.sender_id === currentUserId && m.receiver_id === activePeerId) ||
        (m.sender_id === activePeerId && m.receiver_id === currentUserId)
    );
  }, [messages, currentUserId, activePeerId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threadMessages.length, activePeerId]);

  function getLastMessage(peerId: string): MessageItem | undefined {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (
        (m.sender_id === currentUserId && m.receiver_id === peerId) ||
        (m.sender_id === peerId && m.receiver_id === currentUserId)
      ) {
        return m;
      }
    }
    return undefined;
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activePeerId || !text.trim() || sending) return;

    const content = text.trim();
    setText("");
    setSending(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("messages")
        .insert({
          sender_id: currentUserId,
          receiver_id: activePeerId,
          content,
        })
        .select("*")
        .single();

      if (!error && data) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.id) ? prev : [...prev, data as MessageItem]
        );
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid h-[calc(100vh-8.5rem)] overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/80 sm:h-[calc(100vh-6rem)] sm:grid-cols-12 dark:bg-zinc-900 dark:ring-zinc-800">
      {/* Список диалогов */}
      <aside
        className={`flex flex-col border-r border-gray-200 sm:col-span-4 dark:border-zinc-800 ${
          mobileShowChat ? "hidden sm:flex" : "flex"
        }`}
      >
        <div className="border-b border-gray-100 p-4 font-bold text-base dark:border-zinc-800">
          Сообщения
        </div>
        <div className="flex-1 overflow-y-auto">
          {sortedContacts.length === 0 ? (
            <div className="p-6 text-center text-sm text-gray-500 dark:text-zinc-400">
              Нет диалогов. Найди человека во вкладке «Друзья» и нажми «Написать».
            </div>
          ) : (
            sortedContacts.map((person) => {
              const last = getLastMessage(person.id);
              const unreadCount = unreadByPeer.get(person.id) || 0;
              const selected = person.id === activePeerId;
              return (
                <button
                  key={person.id}
                  onClick={() => {
                    setActivePeerId(person.id);
                    setMobileShowChat(true);
                  }}
                  className={`flex w-full items-center gap-3 border-b border-gray-50 px-4 py-3 text-left transition dark:border-zinc-800/60 ${
                    selected
                      ? "bg-blue-50/70 dark:bg-blue-500/15"
                      : unreadCount > 0
                        ? "bg-blue-50/30 hover:bg-blue-50/50 dark:bg-blue-500/10 dark:hover:bg-blue-500/15"
                        : "hover:bg-gray-50 dark:hover:bg-zinc-800/70"
                  }`}
                >
                  <Avatar name={person.full_name} src={person.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-sm ${
                          unreadCount > 0
                            ? "font-bold text-gray-900 dark:text-zinc-100"
                            : "font-semibold"
                        }`}
                      >
                        {person.full_name}
                      </span>
                      {last && (
                        <span className="shrink-0 text-[11px] text-gray-400 dark:text-zinc-500">
                          {formatClock(last.created_at)}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className={`truncate text-xs ${
                          unreadCount > 0
                            ? "font-medium text-gray-800 dark:text-zinc-200"
                            : "text-gray-500 dark:text-zinc-400"
                        }`}
                      >
                        {last ? last.content : `@${person.username}`}
                      </p>
                      {unreadCount > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-bold text-white">
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Окно чата */}
      <section
        className={`flex flex-col sm:col-span-8 ${
          mobileShowChat ? "flex" : "hidden sm:flex"
        }`}
      >
        {activePeer ? (
          <>
            <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3 dark:border-zinc-800">
              <button
                onClick={() => setMobileShowChat(false)}
                className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 sm:hidden dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Avatar
                name={activePeer.full_name}
                src={activePeer.avatar_url}
                size="sm"
              />
              <div>
                <div className="font-semibold text-sm">{activePeer.full_name}</div>
                <div className="text-xs text-gray-400 dark:text-zinc-500">@{activePeer.username}</div>
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto bg-gray-50/70 p-4 dark:bg-zinc-950/60">
              {threadMessages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-sm text-gray-400 dark:text-zinc-500">
                  Начни диалог с {activePeer.full_name}
                </div>
              ) : (
                threadMessages.map((msg) => {
                  const mine = msg.sender_id === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${mine ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-xs ${
                          mine
                            ? "rounded-br-md bg-blue-600 text-white"
                            : "rounded-bl-md bg-white text-gray-900 ring-1 ring-gray-200/70 dark:bg-zinc-800 dark:text-zinc-100 dark:ring-zinc-700/70"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                        <div
                          className={`mt-1 text-right text-[10px] ${
                            mine ? "text-blue-100" : "text-gray-400 dark:text-zinc-400"
                          }`}
                        >
                          {formatClock(msg.created_at)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-gray-100 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Написать сообщение..."
                className="flex-1 rounded-full bg-gray-100 px-4 py-2.5 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-500/30"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-gray-400 dark:text-zinc-500">
            <MessageCircle className="h-10 w-10" />
            <p className="text-sm">Выбери чат слева</p>
          </div>
        )}
      </section>
    </div>
  );
}
