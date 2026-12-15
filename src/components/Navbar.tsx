"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Users, MessageCircle, User, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { Avatar } from "./Avatar";
import { ThemeToggle } from "./ThemeToggle";

interface NavbarProps {
  profile: Profile | null;
}

export function Navbar({ profile }: NavbarProps) {
  const pathname = usePathname();
  const [unreadChats, setUnreadChats] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);

  const fetchUnreadChats = useCallback(async (userId: string) => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("messages")
      .select("sender_id")
      .eq("receiver_id", userId)
      .is("read_at", null);

    if (!error && data) {
      const uniqueSenders = new Set(data.map((m) => m.sender_id as string));
      setUnreadChats(uniqueSenders.size);
    }
  }, []);

  const fetchPendingRequests = useCallback(async (userId: string) => {
    const supabase = createClient();
    const { count, error } = await supabase
      .from("friendships")
      .select("id", { count: "exact", head: true })
      .eq("addressee_id", userId)
      .eq("status", "pending");

    if (!error && typeof count === "number") {
      setPendingRequests(count);
    }
  }, []);

  useEffect(() => {
    const userId = profile?.id;
    if (!userId) {
      setUnreadChats(0);
      setPendingRequests(0);
      return;
    }

    fetchUnreadChats(userId);
    fetchPendingRequests(userId);

    const supabase = createClient();
    const channel = supabase
      .channel(`navbar-badges:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: `receiver_id=eq.${userId}`,
        },
        () => {
          fetchUnreadChats(userId);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "friendships",
          filter: `addressee_id=eq.${userId}`,
        },
        () => {
          fetchPendingRequests(userId);
        }
      )
      .subscribe();

    const handleUnreadRefresh = () => fetchUnreadChats(userId);
    const handleFriendsRefresh = () => fetchPendingRequests(userId);
    window.addEventListener("zhivan:unread-changed", handleUnreadRefresh);
    window.addEventListener("zhivan:friends-changed", handleFriendsRefresh);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener("zhivan:unread-changed", handleUnreadRefresh);
      window.removeEventListener("zhivan:friends-changed", handleFriendsRefresh);
    };
  }, [profile?.id, fetchUnreadChats, fetchPendingRequests]);

  useEffect(() => {
    const total = unreadChats + pendingRequests;
    if (total > 0) {
      document.title = `(${total}) Живан — соцсеть и мессенджер`;
    } else {
      document.title = "Живан — соцсеть и мессенджер";
    }
  }, [unreadChats, pendingRequests]);

  async function handleSignOut() {
    const supabase = createClient();
    try {
      await supabase.auth.signOut({ scope: "local" });
    } finally {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
      window.location.assign(`${basePath}/login/?logout=${Date.now()}`);
    }
  }

  const navItems = [
    { href: "/", label: "Лента", icon: Home, badge: 0 },
    { href: "/friends", label: "Друзья", icon: Users, badge: pendingRequests },
    { href: "/messages", label: "Чаты", icon: MessageCircle, badge: unreadChats },
    {
      href: profile ? `/profile?id=${profile.id}` : "/login",
      label: "Профиль",
      icon: User,
      badge: 0,
    },
  ];

  const formatBadge = (n: number) => (n > 99 ? "99+" : String(n));

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-xl text-blue-600 dark:text-blue-400">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-base text-white">
              Ж
            </span>
            <span>Живан</span>
          </Link>

          <nav className="hidden items-center gap-1 sm:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href.split("?")[0]);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400"
                      : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">
                      {formatBadge(item.badge)}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            {profile ? (
              <>
                <Link
                  href={`/profile?id=${profile.id}`}
                  className="flex items-center gap-2 rounded-full pr-2 hover:bg-gray-100 dark:hover:bg-zinc-800"
                >
                  <Avatar name={profile.full_name} src={profile.avatar_url} size="sm" />
                  <span className="hidden max-w-32 truncate text-sm font-medium md:inline">
                    {profile.full_name}
                  </span>
                </Link>
                <button
                  onClick={handleSignOut}
                  title="Выйти"
                  className="rounded-xl p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="rounded-xl bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                Войти
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Нижняя панель навигации на телефонах */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-gray-200 bg-white sm:hidden dark:border-zinc-800 dark:bg-zinc-900">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href.split("?")[0]);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${
                active ? "text-blue-600 dark:text-blue-400" : "text-gray-500 dark:text-zinc-400"
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {formatBadge(item.badge)}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
