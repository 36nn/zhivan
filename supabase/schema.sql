-- Живан — схема базы данных для Supabase (PostgreSQL + RLS + Realtime + Storage)
-- Запусти этот скрипт один раз в Supabase Dashboard -> SQL Editor -> New query -> Run.

create extension if not exists pgcrypto;

-- 1. Профили пользователей
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null,
  bio text not null default '',
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Профили видны всем авторизованным и гостям"
  on public.profiles for select
  using (true);

create policy "Пользователь может создать свой профиль"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Пользователь может редактировать свой профиль"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Автосоздание профиля при регистрации (Email или Google)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_name text;
  raw_username text;
  final_username text;
begin
  base_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    'Пользователь Живан'
  );

  raw_username := lower(regexp_replace(
    coalesce(new.raw_user_meta_data ->> 'username', ''),
    '[^a-z0-9_]+',
    '',
    'g'
  ));

  if length(raw_username) >= 3 then
    final_username := left(raw_username, 20) || '_' || substr(replace(new.id::text, '-', ''), 1, 4);
  else
    final_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;

  insert into public.profiles (id, username, full_name, avatar_url)
  values (
    new.id,
    final_username,
    base_name,
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Друзья и заявки
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id),
  constraint friendships_unique_pair unique (requester_id, addressee_id)
);

create index if not exists idx_friendships_requester on public.friendships(requester_id);
create index if not exists idx_friendships_addressee on public.friendships(addressee_id);

alter table public.friendships enable row level security;

create policy "Участники видят свои заявки и друзей"
  on public.friendships for select
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

create policy "Пользователь может отправить заявку в друзья"
  on public.friendships for insert
  with check (auth.uid() = requester_id);

create policy "Получатель может принять или отклонить заявку"
  on public.friendships for update
  using (auth.uid() = addressee_id or auth.uid() = requester_id);

create policy "Участники могут удалить из друзей или отменить заявку"
  on public.friendships for delete
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

create or replace function public.are_friends(user_a uuid, user_b uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and (
        (requester_id = user_a and addressee_id = user_b)
        or (requester_id = user_b and addressee_id = user_a)
      )
  );
$$;

-- 3. Посты
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  image_url text,
  visibility text not null default 'public' check (visibility in ('public', 'friends')),
  created_at timestamptz not null default now()
);

create index if not exists idx_posts_created_at on public.posts(created_at desc);
create index if not exists idx_posts_author on public.posts(author_id);

alter table public.posts enable row level security;

create policy "Видимость постов по приватности"
  on public.posts for select
  using (
    visibility = 'public'
    or author_id = auth.uid()
    or (auth.uid() is not null and public.are_friends(author_id, auth.uid()))
  );

create policy "Авторизованный пользователь может публиковать посты"
  on public.posts for insert
  with check (auth.uid() = author_id);

create policy "Автор может редактировать свои посты"
  on public.posts for update
  using (auth.uid() = author_id);

create policy "Автор может удалять свои посты"
  on public.posts for delete
  using (auth.uid() = author_id);

-- 4. Лайки
create table if not exists public.likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.likes enable row level security;

create policy "Лайки видны всем"
  on public.likes for select
  using (true);

create policy "Пользователь может ставить лайк"
  on public.likes for insert
  with check (auth.uid() = user_id);

create policy "Пользователь может убрать свой лайк"
  on public.likes for delete
  using (auth.uid() = user_id);

-- 5. Комментарии
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_comments_post on public.comments(post_id, created_at asc);

alter table public.comments enable row level security;

create policy "Комментарии видны тем, кто видит пост"
  on public.comments for select
  using (
    exists (
      select 1 from public.posts p
      where p.id = post_id
        and (
          p.visibility = 'public'
          or p.author_id = auth.uid()
          or (auth.uid() is not null and public.are_friends(p.author_id, auth.uid()))
        )
    )
  );

create policy "Авторизованный пользователь может комментировать"
  on public.comments for insert
  with check (auth.uid() = author_id);

create policy "Автор может удалить комментарий"
  on public.comments for delete
  using (auth.uid() = author_id);

-- 6. Личные сообщения (Мессенджер)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_pair on public.messages(sender_id, receiver_id, created_at desc);
create index if not exists idx_messages_receiver on public.messages(receiver_id, created_at desc);

alter table public.messages enable row level security;

create policy "Участники диалога видят сообщения"
  on public.messages for select
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

create policy "Отправитель может писать сообщения"
  on public.messages for insert
  with check (auth.uid() = sender_id);

create policy "Получатель может отмечать прочитанным"
  on public.messages for update
  using (auth.uid() = receiver_id);

-- Включаем Realtime для мгновенных сообщений и заявок в друзья
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friendships'
  ) then
    alter publication supabase_realtime add table public.friendships;
  end if;
end $$;

-- 7. Хранилище для фото постов и аватарок
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;

create policy "Фото в media доступны для чтения всем"
  on storage.objects for select
  using (bucket_id = 'media');

create policy "Авторизованные могут загружать фото в свою папку"
  on storage.objects for insert
  with check (
    bucket_id = 'media'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Пользователь может удалять свои фото"
  on storage.objects for delete
  using (
    bucket_id = 'media'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 8. Права доступа для ролей anon и authenticated
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;
