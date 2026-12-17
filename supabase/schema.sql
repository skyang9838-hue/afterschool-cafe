-- 방과후 작업실 카페 — 데이터베이스 (Supabase, 서울)
-- 원칙 (docs/기획.md "비밀 지키기"): 실명·작품↔만든 사람·하트 수는 참가자가 못 꺼낸다.
-- 참가자는 표를 직접 못 읽고 못 쓴다. 전부 아래 함수(RPC)로만. 함수는 security definer로 규칙을 서버에서 검사.
-- 기기 로그인 = Supabase 익명 로그인(auth.uid()). 입장은 이름 없이 바로 (12/17 사용자).
-- 실명 + 숫자 4자리는 처음 하트를 누르거나 작품을 올릴 때 한 번만 받음. 같은 실명이면 다른 기기도 같은 사람으로 합침.

create extension if not exists pgcrypto with schema extensions;

-- 사람
create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  real_name text unique,                   -- 관리자만. 하트·올리기 전까지는 비어 있음
  nickname text not null,
  pin_hash text,                           -- 숫자 4자리 (bcrypt). 실명 넣을 때 같이
  pin_fails int not null default 0,        -- 5번 틀리면 잠김 → 관리자 "4자리 초기화"
  char text not null default '01',         -- 캐릭터 번호
  created_at timestamptz not null default now()
);
-- 기기(익명 로그인) ↔ 사람
create table if not exists devices (
  auth_uid uuid primary key,
  player_id uuid not null references players(id) on delete cascade,
  created_at timestamptz not null default now()
);
-- 작품
create table if not exists works (
  id bigint generated always as identity primary key,
  owner uuid not null references players(id) on delete cascade,   -- 마감 전까지 비밀
  url text not null,
  title text not null,
  summary text not null default '',        -- 한 줄 소개
  story text not null default '',          -- 만든 이야기 (프롬프트·걸린 시간)
  thumb_url text,                          -- 올릴 때 찍은 썸네일
  hidden boolean not null default false,   -- 관리자가 Supabase에서 직접 (12/17: 화면 단추는 안 만듦)
  created_at timestamptz not null default now()
);
-- 하트 (한 사람 2표, 내 작품 금지, 투표 중에만)
create table if not exists hearts (
  voter uuid not null references players(id) on delete cascade,
  work_id bigint not null references works(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (voter, work_id)
);
-- 설정 (한 줄)
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  vote_state text not null default 'before' check (vote_state in ('before', 'open', 'closed')),
  admin_hash text not null                 -- 관리자 비밀번호 (bcrypt)
);

-- 참가자는 표에 직접 손 못 댐
alter table players enable row level security;
alter table devices enable row level security;
alter table works enable row level security;
alter table hearts enable row level security;
alter table settings enable row level security;
revoke all on players, devices, works, hearts, settings from anon, authenticated;

-- ── 안쪽 도우미
create or replace function _me() returns uuid language sql stable security definer set search_path = public, extensions as $$
  select player_id from devices where auth_uid = auth.uid()
$$;
revoke all on function _me() from public, anon, authenticated;

-- ── 참가자 함수
-- 나는 누구? (없으면 null → 입장 화면)
create or replace function me() returns json language sql stable security definer set search_path = public, extensions as $$
  select json_build_object('id', p.id, 'nickname', p.nickname, 'char', p.char, 'named', p.real_name is not null,
    'hearts', coalesce((select json_agg(h.work_id) from hearts h where h.voter = p.id), '[]'::json),
    'vote_state', (select vote_state from settings))
  from players p where p.id = _me()
$$;

-- 입장: 이름 없이 바로. 이 기기가 처음이면 손님 한 명 만듦 (12/17 사용자: 실명은 투표·올리기 때만)
drop function if exists join_cafe(text, text, text, text);
create or replace function join_cafe(p_nick text, p_char text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception '로그인 없음'; end if;
  if _me() is not null then return me(); end if;
  p_nick := left(coalesce(nullif(btrim(p_nick), ''), '손님'), 12);
  insert into players (nickname, char) values (p_nick, coalesce(p_char, '01')) returning id into pid;
  insert into devices (auth_uid, player_id) values (auth.uid(), pid);
  return me();
end $$;

-- 실명 + 4자리 (처음 하트·올리기 때 한 번). 같은 실명이 이미 있으면(다른 기기) 4자리 확인 후 그 사람으로 합침
create or replace function claim_name(p_real text, p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare cur players; pl players;
begin
  select * into cur from players where id = _me();
  if not found then raise exception '입장 먼저'; end if;
  if cur.real_name is not null then return me(); end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception '숫자 4자리를 넣어 주세요'; end if;
  p_real := btrim(p_real);
  if length(p_real) < 2 or length(p_real) > 20 then raise exception '실명을 확인해 주세요'; end if;
  select * into pl from players where real_name = p_real;
  if not found then
    update players set real_name = p_real, pin_hash = crypt(p_pin, gen_salt('bf')) where id = cur.id;
  else
    if pl.pin_fails >= 5 then raise exception '잠겼어요. 관리자에게 4자리 초기화를 부탁해 주세요'; end if;
    if pl.pin_hash <> crypt(p_pin, pl.pin_hash) then
      update players set pin_fails = pin_fails + 1 where id = pl.id;
      raise exception '이미 있는 이름이에요. 그때 넣은 숫자 4자리가 달라요 (%번 남음)', 4 - pl.pin_fails;
    end if;
    update players set pin_fails = 0 where id = pl.id;
    -- 이 기기 손님을 그 사람으로 합침 (손님은 실명이 없었으니 하트·작품이 없음. 혹시 몰라 작품만 옮김)
    update works set owner = pl.id where owner = cur.id;
    update devices set player_id = pl.id where player_id = cur.id;
    delete from players where id = cur.id;
  end if;
  return me();
end $$;

-- 별명·캐릭터 바꾸기
create or replace function update_me(p_nick text, p_char text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if _me() is null then raise exception '입장 먼저'; end if;
  update players set nickname = coalesce(nullif(btrim(p_nick), ''), nickname), char = coalesce(p_char, char) where id = _me();
  return me();
end $$;

-- 작품 목록 (만든 사람·하트 수 없음). mine = 내 작품인지 (내 것만 고치기용)
create or replace function list_works() returns json language sql stable security definer set search_path = public, extensions as $$
  select coalesce(json_agg(json_build_object('id', w.id, 'url', w.url, 'title', w.title, 'summary', w.summary,
    'story', w.story, 'thumb_url', w.thumb_url, 'mine', w.owner = _me()) order by w.id), '[]'::json)
  from works w where not w.hidden
$$;

-- 작품 올리기·고치기 (마감 전까지)
create or replace function save_work(p_id bigint, p_url text, p_title text, p_summary text, p_story text, p_thumb text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare me_id uuid := _me(); wid bigint;
begin
  if me_id is null then raise exception '입장 먼저'; end if;
  if (select real_name from players where id = me_id) is null then raise exception '실명 먼저'; end if;
  if (select vote_state from settings) = 'closed' then raise exception '마감됐어요'; end if;
  if p_url !~* '^https?://' then raise exception '주소는 http로 시작해야 해요'; end if;
  if length(btrim(p_title)) < 1 then raise exception '제목을 넣어 주세요'; end if;
  if length(coalesce(p_story, '')) > 3000 then raise exception '이야기가 너무 길어요'; end if;
  -- 썸네일은 우리 저장소(thumbs 통) 주소만
  if p_thumb is not null and p_thumb not like 'https://xswxzxazwycaesopthyf.supabase.co/storage/v1/object/public/thumbs/%' then raise exception '썸네일 주소가 이상해요'; end if;
  if p_id is null then
    if (select count(*) from works) >= 40 then raise exception '자리가 다 찼어요 (40개)'; end if;
    insert into works (owner, url, title, summary, story, thumb_url)
      values (me_id, p_url, btrim(p_title), coalesce(p_summary, ''), coalesce(p_story, ''), p_thumb) returning id into wid;
  else
    update works set url = p_url, title = btrim(p_title), summary = coalesce(p_summary, ''), story = coalesce(p_story, ''),
      thumb_url = coalesce(p_thumb, thumb_url)
      where id = p_id and owner = me_id returning id into wid;
    if wid is null then raise exception '내 작품만 고칠 수 있어요'; end if;
  end if;
  return wid;
end $$;

create or replace function delete_work(p_id bigint) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if (select vote_state from settings) = 'closed' then raise exception '마감됐어요'; end if;
  delete from works where id = p_id and owner = _me();
end $$;

-- 하트 누르기/빼기 (투표 중에만, 2표, 내 작품 금지)
create or replace function toggle_heart(p_work bigint) returns json language plpgsql security definer set search_path = public, extensions as $$
declare me_id uuid := _me();
begin
  if me_id is null then raise exception '입장 먼저'; end if;
  if (select real_name from players where id = me_id) is null then raise exception '실명 먼저'; end if;
  if (select vote_state from settings) <> 'open' then raise exception '지금은 투표 시간이 아니에요'; end if;
  if exists (select 1 from hearts where voter = me_id and work_id = p_work) then
    delete from hearts where voter = me_id and work_id = p_work;
  else
    if exists (select 1 from works where id = p_work and owner = me_id) then raise exception '내 작품에는 못 눌러요'; end if;
    if not exists (select 1 from works where id = p_work and not hidden) then raise exception '없는 작품이에요'; end if;
    if (select count(*) from hearts where voter = me_id) >= 2 then raise exception '하트를 다 썼어요 (다른 걸 빼고 눌러요)'; end if;
    insert into hearts (voter, work_id) values (me_id, p_work);
  end if;
  return me();
end $$;

-- ── 관리자 함수 (비밀번호 확인)
create or replace function _admin_ok(p_pw text) returns boolean language sql stable security definer set search_path = public, extensions as $$
  select admin_hash = crypt(p_pw, admin_hash) from settings
$$;
revoke all on function _admin_ok(text) from public, anon, authenticated;

create or replace function admin_state(p_pw text) returns json language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pw) then raise exception '비밀번호가 달라요'; end if;
  return json_build_object(
    'vote_state', (select vote_state from settings),
    'ranking', coalesce((select json_agg(r order by r.hearts desc, r.id) from (
        select w.id, w.title, w.url, w.hidden, p.real_name, p.nickname,
          (select count(*) from hearts h where h.work_id = w.id) as hearts,
          (select json_agg(json_build_object('real_name', vp.real_name, 'nickname', vp.nickname))
             from hearts h join players vp on vp.id = h.voter where h.work_id = w.id) as voters
        from works w join players p on p.id = w.owner) r), '[]'::json),
    'players', coalesce((select json_agg(json_build_object('id', id, 'real_name', real_name, 'nickname', nickname,
        'locked', pin_fails >= 5, 'works', (select count(*) from works w where w.owner = players.id)) order by real_name) from players where real_name is not null), '[]'::json),
    'guests', (select count(*) from players where real_name is null));
end $$;

create or replace function admin_set_vote(p_pw text, p_state text) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pw) then raise exception '비밀번호가 달라요'; end if;
  update settings set vote_state = p_state where id = 1;
end $$;

-- 4자리 초기화 (12/17 관리자 화면에 넣기로 한 유일한 추가 기능): 새 4자리로 바꾸고 잠금 풂
create or replace function admin_reset_pin(p_pw text, p_player uuid, p_pin text) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pw) then raise exception '비밀번호가 달라요'; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception '숫자 4자리'; end if;
  update players set pin_hash = crypt(p_pin, gen_salt('bf')), pin_fails = 0 where id = p_player;
end $$;

grant execute on function me(), join_cafe(text, text), claim_name(text, text), update_me(text, text), list_works(),
  save_work(bigint, text, text, text, text, text), delete_work(bigint), toggle_heart(bigint),
  admin_state(text), admin_set_vote(text, text), admin_reset_pin(text, uuid, text) to anon, authenticated;

-- 관리자 비밀번호 바꾸기 (관리자 화면 안에서)
create or replace function admin_set_password(p_pw text, p_new text) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pw) then raise exception '비밀번호가 달라요'; end if;
  if length(p_new) < 6 then raise exception '새 비밀번호는 6글자 이상'; end if;
  update settings set admin_hash = crypt(p_new, gen_salt('bf')) where id = 1;
end $$;
grant execute on function admin_set_password(text, text) to anon, authenticated;

-- 썸네일 저장소: 공개 읽기, 올리기는 입장한 사람이 자기 폴더(auth uid)에만, 300KB·그림만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbs', 'thumbs', true, 300000, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 300000, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "thumbs_insert_own" on storage.objects;
create policy "thumbs_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'thumbs' and (storage.foldername(name))[1] = auth.uid()::text);
