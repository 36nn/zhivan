-- Убираем часть email из username для новых и уже существующих пользователей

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

-- Заменяем уже созданные username, в которых светится часть email, на нейтральные user_xxxxxxxx
update public.profiles p
set username = 'user_' || substr(replace(p.id::text, '-', ''), 1, 8)
from auth.users u
where p.id = u.id
  and u.email is not null
  and p.username like lower(regexp_replace(split_part(u.email, '@', 1), '[^a-z0-9_]+', '', 'g')) || '_%';
