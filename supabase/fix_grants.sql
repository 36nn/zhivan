-- Права доступа для ролей anon и authenticated (обязательно для новых проектов Supabase)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated;
alter default privileges in schema public
  grant execute on functions to anon, authenticated;

-- Досоздаём профили для уже зарегистрированных пользователей, если их ещё нет
insert into public.profiles (id, username, full_name, avatar_url)
select
  u.id,
  coalesce(
    nullif(lower(regexp_replace(split_part(coalesce(u.email, 'user'), '@', 1), '[^a-z0-9_]+', '', 'g')), ''),
    'user'
  ) || '_' || substr(replace(u.id::text, '-', ''), 1, 5),
  coalesce(
    nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')), ''),
    split_part(coalesce(u.email, 'user'), '@', 1),
    'Пользователь Живан'
  ),
  coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);
