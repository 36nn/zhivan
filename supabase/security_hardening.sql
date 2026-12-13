-- ============================================================
-- Живан — усиление безопасности (идемпотентно, можно запускать повторно)
-- Supabase Dashboard -> SQL Editor -> Run
-- ============================================================

-- ---------- 1. Помощники для проверок доступа ----------

-- Дружба проверяется только если один из участников — текущий пользователь
-- (иначе любой мог бы выяснять, кто с кем дружит).
create or replace function public.are_friends(user_a uuid, user_b uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select auth.uid() is not null
    and auth.uid() in (user_a, user_b)
    and exists (
      select 1 from public.friendships
      where status = 'accepted'
        and (
          (requester_id = user_a and addressee_id = user_b)
          or (requester_id = user_b and addressee_id = user_a)
        )
    );
$$;

-- Может ли текущий пользователь видеть пост (для лайков и комментариев)
create or replace function public.can_view_post(p_post_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post_id
      and (
        p.visibility = 'public'
        or p.author_id = auth.uid()
        or (auth.uid() is not null and public.are_friends(p.author_id, auth.uid()))
      )
  );
$$;

-- ---------- 2. Заявки в друзья: нельзя самому себе «принять» дружбу ----------

drop policy if exists "Пользователь может отправить заявку в друзья" on public.friendships;
create policy "Пользователь может отправить заявку в друзья"
  on public.friendships for insert
  with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "Получатель может принять или отклонить заявку" on public.friendships;
drop policy if exists "Получатель может принять заявку" on public.friendships;
create policy "Получатель может принять заявку"
  on public.friendships for update
  using (auth.uid() = addressee_id and status = 'pending')
  with check (auth.uid() = addressee_id and status = 'accepted');

-- Запрещаем менять участников заявки
create or replace function public.friendships_guard()
returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id
     or new.requester_id <> old.requester_id
     or new.addressee_id <> old.addressee_id
     or new.created_at <> old.created_at then
    raise exception 'friendship participants are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists friendships_guard_trg on public.friendships;
create trigger friendships_guard_trg
  before update on public.friendships
  for each row execute function public.friendships_guard();

-- Одна пара людей — одна связь (A->B и B->A одновременно нельзя)
create unique index if not exists friendships_unique_pair_sym
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

-- ---------- 3. Посты ----------

drop policy if exists "Автор может редактировать свои посты" on public.posts;
create policy "Автор может редактировать свои посты"
  on public.posts for update
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

alter table public.posts drop constraint if exists posts_content_len;
alter table public.posts add constraint posts_content_len
  check (char_length(content) <= 5000) not valid;

-- Картинка поста только из нашего хранилища (без внешних трекеров)
alter table public.posts drop constraint if exists posts_image_url_own_storage;
alter table public.posts add constraint posts_image_url_own_storage
  check (
    image_url is null
    or image_url ~ '^https://tpnunkzaikkfxnkqrnmv\.supabase\.co/storage/v1/object/public/media/'
  ) not valid;

-- ---------- 4. Лайки и комментарии только к видимым постам ----------

drop policy if exists "Лайки видны всем" on public.likes;
create policy "Лайки видны тем, кто видит пост"
  on public.likes for select
  using (public.can_view_post(post_id));

drop policy if exists "Пользователь может ставить лайк" on public.likes;
create policy "Пользователь может ставить лайк"
  on public.likes for insert
  with check (auth.uid() = user_id and public.can_view_post(post_id));

drop policy if exists "Комментарии видны тем, кто видит пост" on public.comments;
create policy "Комментарии видны тем, кто видит пост"
  on public.comments for select
  using (public.can_view_post(post_id));

drop policy if exists "Авторизованный пользователь может комментировать" on public.comments;
create policy "Авторизованный пользователь может комментировать"
  on public.comments for insert
  with check (auth.uid() = author_id and public.can_view_post(post_id));

alter table public.comments drop constraint if exists comments_content_len;
alter table public.comments add constraint comments_content_len
  check (char_length(content) between 1 and 1000) not valid;

-- ---------- 5. Сообщения: нельзя редактировать чужой текст ----------

drop policy if exists "Отправитель может писать сообщения" on public.messages;
create policy "Отправитель может писать сообщения"
  on public.messages for insert
  with check (
    auth.uid() = sender_id
    and sender_id <> receiver_id
    and read_at is null
  );

drop policy if exists "Получатель может отмечать прочитанным" on public.messages;
create policy "Получатель может отмечать прочитанным"
  on public.messages for update
  using (auth.uid() = receiver_id)
  with check (auth.uid() = receiver_id);

-- Единственное разрешённое изменение — выставить read_at
create or replace function public.messages_guard()
returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id
     or new.sender_id <> old.sender_id
     or new.receiver_id <> old.receiver_id
     or new.content <> old.content
     or new.created_at <> old.created_at then
    raise exception 'message content is immutable';
  end if;
  if old.read_at is not null and new.read_at is distinct from old.read_at then
    raise exception 'read_at is immutable once set';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_guard_trg on public.messages;
create trigger messages_guard_trg
  before update on public.messages
  for each row execute function public.messages_guard();

alter table public.messages drop constraint if exists messages_content_len;
alter table public.messages add constraint messages_content_len
  check (char_length(content) between 1 and 4000) not valid;

-- ---------- 6. Профили: формат данных ----------

alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username ~ '^[a-z0-9_]{3,32}$') not valid;

alter table public.profiles drop constraint if exists profiles_full_name_len;
alter table public.profiles add constraint profiles_full_name_len
  check (char_length(full_name) between 1 and 100) not valid;

alter table public.profiles drop constraint if exists profiles_bio_len;
alter table public.profiles add constraint profiles_bio_len
  check (char_length(bio) <= 500) not valid;

alter table public.profiles drop constraint if exists profiles_avatar_https;
alter table public.profiles add constraint profiles_avatar_https
  check (avatar_url is null or avatar_url ~ '^https://') not valid;

-- ---------- 7. Защита от спама (rate limit на уровне базы) ----------

create or replace function public.enforce_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner_id uuid := (to_jsonb(new) ->> TG_ARGV[0])::uuid;
  cnt int;
begin
  execute format(
    'select count(*) from %I.%I where %I = $1 and created_at > now() - make_interval(secs => $2)',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_ARGV[0]
  ) into cnt using owner_id, TG_ARGV[1]::int;

  if cnt >= TG_ARGV[2]::int then
    raise exception 'rate limit exceeded' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_rate_limit on public.messages;
create trigger messages_rate_limit before insert on public.messages
  for each row execute function public.enforce_rate_limit('sender_id', '60', '30');

drop trigger if exists posts_rate_limit on public.posts;
create trigger posts_rate_limit before insert on public.posts
  for each row execute function public.enforce_rate_limit('author_id', '60', '10');

drop trigger if exists comments_rate_limit on public.comments;
create trigger comments_rate_limit before insert on public.comments
  for each row execute function public.enforce_rate_limit('author_id', '60', '30');

drop trigger if exists friendships_rate_limit on public.friendships;
create trigger friendships_rate_limit before insert on public.friendships
  for each row execute function public.enforce_rate_limit('requester_id', '600', '30');

-- ---------- 8. Хранилище фото: только картинки до 5 МБ ----------

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'media';

-- ---------- 9. Минимальные права ролей (defense in depth) ----------

revoke all on all tables in schema public from anon;
grant select on public.profiles, public.posts, public.likes, public.comments to anon;

revoke truncate, references, trigger on all tables in schema public from authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.are_friends(uuid, uuid) to anon, authenticated;
grant execute on function public.can_view_post(uuid) to anon, authenticated;

alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
