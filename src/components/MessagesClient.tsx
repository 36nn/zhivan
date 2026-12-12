"use client";

import { useState, useEffect, useRef, useMemo } from "react";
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
  const [activePeerId, setActivePeerId] = useState<string | null>(
    initialPeerId || contacts[0]?.id || null
  );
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
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId]);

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
    <div className="grid h-[calc(100vh-8.5rem)] overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/80 sm:h-[calc(100vh-6rem)] sm:grid-cols-12">
      {/* Список диалогов */}
      <aside
        className={`flex flex-col border-r border-gray-200 sm:col-span-4 ${
          mobileShowChat ? "hidden sm:flex" : "flex"
        }`}
      >
        <div className="border-b border-gray-100 p-4 font-bold text-base">
          Сообщения
        </div>
        <div className="flex-1 overflow-y-auto">
          {contacts.length === 0 ? (
            <div className="p-6 text-center text-sm text-gray-500">
              Нет диалогов. Найди человека во вкладке «Друзья» и нажми «Написать».
            </div>
          ) : (
            contacts.map((person) => {
              const last = getLastMessage(person.id);
              const selected = person.id === activePeerId;
              return (
                <button
                  key={person.id}
                  onClick={() => {
                    setActivePeerId(person.id);
                    setMobileShowChat(true);
                  }}
                  className={`flex w-full items-center gap-3 border-b border-gray-50 px-4 py-3 text-left transition ${
                    selected ? "bg-blue-50/70" : "hover:bg-gray-50"
                  }`}
                >
                  <Avatar name={person.full_name} src={person.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-sm">
                        {person.full_name}
                      </span>
                      {last && (
                        <span className="shrink-0 text-[11px] text-gray-400">
                          {formatClock(last.created_at)}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-gray-500">
                      {last ? last.content : `@${person.username}`}
                    </p>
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
            <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
              <button
                onClick={() => setMobileShowChat(false)}
                className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 sm:hidden"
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
                <div className="text-xs text-gray-400">@{activePeer.username}</div>
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto bg-gray-50/70 p-4">
              {threadMessages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-sm text-gray-400">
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
                            : "rounded-bl-md bg-white text-gray-900 ring-1 ring-gray-200/70"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                        <div
                          className={`mt-1 text-right text-[10px] ${
                            mine ? "text-blue-100" : "text-gray-400"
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
              className="flex items-center gap-2 border-t border-gray-100 bg-white p-3"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Написать сообщение..."
                className="flex-1 rounded-full bg-gray-100 px-4 py-2.5 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-blue-100"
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
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-gray-400">
            <MessageCircle className="h-10 w-10" />
            <p className="text-sm">Выбери чат слева</p>
          </div>
        )}
      </section>
    </div>
  );
}
