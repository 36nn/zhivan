-- Атакующий самотест. Всё выполняется в транзакции и откатывается:
-- в конце ВСЕГДА выбрасывается исключение с итогом "SELFTEST RESULT: ALL PASSED" либо списком провалов.
do $$
declare
  a uuid; b uuid; c uuid;
  pid uuid; mid uuid;
  n int; ok boolean;
  stage text := '';
  failures text := '';
begin
  select id into a from public.profiles order by created_at limit 1 offset 0;
  select id into b from public.profiles order by created_at limit 1 offset 1;
  select id into c from public.profiles order by created_at limit 1 offset 2;
  if a is null or b is null or c is null then
    raise exception 'SELFTEST RESULT: need at least 3 profiles';
  end if;

  delete from public.friendships
   where requester_id in (a,b,c) and addressee_id in (a,b,c);

  -- T1: нельзя вставить сразу «принятую» дружбу
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  set local role authenticated;
  begin
    insert into public.friendships(requester_id, addressee_id, status) values (a, b, 'accepted');
    failures := failures || ' [T1 self-accepted insert allowed]';
  exception when others then null;
  end;

  -- T2: обычная заявка проходит, но отправитель не может сам её принять
  insert into public.friendships(requester_id, addressee_id, status) values (a, b, 'pending');
  update public.friendships set status = 'accepted' where requester_id = a and addressee_id = b;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || ' [T2 requester self-accept allowed]'; end if;

  -- T3: пост «для друзей»
  insert into public.posts(author_id, content, visibility)
    values (a, 'selftest', 'friends') returning id into pid;

  -- T4: подмена автора поста запрещена
  begin
    update public.posts set author_id = c where id = pid;
    get diagnostics n = row_count;
    if n <> 0 then failures := failures || ' [T4 author_id change allowed]'; end if;
  exception when others then null;
  end;

  -- T5: внешняя картинка в посте запрещена
  begin
    insert into public.posts(author_id, content, image_url) values (a, 'x', 'https://evil.example/track.png');
    failures := failures || ' [T5 external image_url allowed]';
  exception when others then null;
  end;

  -- T6: чужой (не друг) пока не видит пост
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b)::text, true);
  set local role authenticated;
  select count(*) into n from public.posts where id = pid;
  if n <> 0 then failures := failures || ' [T6 friends-only post visible before acceptance]'; end if;

  -- T7: получатель принимает заявку
  update public.friendships set status = 'accepted' where requester_id = a and addressee_id = b;
  get diagnostics n = row_count;
  if n <> 1 then failures := failures || ' [T7 addressee cannot accept]'; end if;

  -- T8: после дружбы пост виден
  select count(*) into n from public.posts where id = pid;
  if n <> 1 then failures := failures || ' [T8 friend cannot see friends-only post]'; end if;

  -- T9: нельзя изменить участников заявки
  begin
    update public.friendships set requester_id = c where requester_id = a and addressee_id = b;
    get diagnostics n = row_count;
    if n <> 0 then failures := failures || ' [T9 participants change allowed]'; end if;
  exception when others then null;
  end;

  -- T10: встречная заявка B->A запрещена (дубль пары)
  begin
    insert into public.friendships(requester_id, addressee_id, status) values (b, a, 'pending');
    failures := failures || ' [T10 reverse duplicate allowed]';
  exception when others then null;
  end;

  -- T11: посторонний C не видит пост и не может лайкнуть/комментировать его
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  set local role authenticated;
  select count(*) into n from public.posts where id = pid;
  if n <> 0 then failures := failures || ' [T11 stranger sees friends-only post]'; end if;
  begin
    insert into public.likes(post_id, user_id) values (pid, c);
    failures := failures || ' [T11b stranger can like hidden post]';
  exception when others then null;
  end;
  begin
    insert into public.comments(post_id, author_id, content) values (pid, c, 'hi');
    failures := failures || ' [T11c stranger can comment hidden post]';
  exception when others then null;
  end;

  -- T12: are_friends не раскрывает чужие связи
  select public.are_friends(a, b) into ok;
  if ok then failures := failures || ' [T12 are_friends leaks foreign pair]'; end if;

  -- T13: получатель не может переписать текст сообщения, но может пометить прочитанным
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  set local role authenticated;
  insert into public.messages(sender_id, receiver_id, content) values (a, b, 'secret') returning id into mid;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b)::text, true);
  set local role authenticated;
  begin
    update public.messages set content = 'tampered' where id = mid;
    failures := failures || ' [T13 message content edit allowed]';
  exception when others then null;
  end;
  update public.messages set read_at = now() where id = mid;
  get diagnostics n = row_count;
  if n <> 1 then failures := failures || ' [T13b receiver cannot mark read]'; end if;

  -- T14: чужое сообщение нельзя прочитать и «от имени другого» отправить
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  set local role authenticated;
  select count(*) into n from public.messages where id = mid;
  if n <> 0 then failures := failures || ' [T14 stranger reads foreign message]'; end if;
  begin
    insert into public.messages(sender_id, receiver_id, content) values (a, c, 'spoof');
    failures := failures || ' [T14b sender spoofing allowed]';
  exception when others then null;
  end;

  -- T15: аноним ничего не может писать, но публичные профили читает
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  set local role anon;
  begin
    insert into public.posts(author_id, content) values (a, 'anon');
    failures := failures || ' [T15 anon insert allowed]';
  exception when others then null;
  end;
  select count(*) into n from public.profiles;
  if n < 1 then failures := failures || ' [T15b anon cannot read profiles]'; end if;
  stage := 'end';
  select count(*) into n from public.messages;
  failures := failures || ' [T15c anon can read messages]';
  reset role;
  raise exception 'SELFTEST RESULT: %', case when failures = '' then 'ALL PASSED' else 'FAILED:' || failures end;
exception when insufficient_privilege then
  -- anon не имеет права читать messages — это правильное поведение (если дошли до конца)
  reset role;
  if stage <> 'end' then failures := failures || ' [unexpected permission error before end of test]'; end if;
  raise exception 'SELFTEST RESULT: %', case when failures = '' then 'ALL PASSED' else 'FAILED:' || failures end;
end;
$$;
