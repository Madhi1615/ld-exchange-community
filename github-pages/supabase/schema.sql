-- L&D Exchange standalone database: least-privilege access and server-side invitation checks.
begin;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists ld_private;
revoke all on schema ld_private from public, anon, authenticated;
grant usage on schema ld_private to service_role;
create table ld_private.invite_config (
 id boolean primary key default true check(id),
 digest bytea not null
);
revoke all on ld_private.invite_config from public, anon, authenticated;
grant select on ld_private.invite_config to service_role;
create table public.ld_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check(username ~ '^[a-z0-9_][a-z0-9_.-]{2,29}$'),
 joined_at timestamptz not null default now()
);
create table public.ld_profiles (
 id uuid primary key references public.ld_members(user_id) on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 100),
 role text not null check(length(btrim(role)) between 1 and 120),
 location text not null default '' check(length(location)<=100),
 offers text[] not null default '{}' check(cardinality(offers)<=6),
 needs text[] not null default '{}' check(cardinality(needs)<=6),
 offer_note text not null default '' check(length(offer_note)<=500),
 need_note text not null default '' check(length(need_note)<=500),
 availability text not null check(availability in ('Open to a quick chat','Available for mentoring','Open to collaboration','Sharing resources only')),
 linkedin text not null default '' check(length(linkedin)<=250 and (linkedin='' or linkedin ~* '^https://(www\.)?linkedin\.com/in/[a-zA-Z0-9_%.\-]+/?$')),
 consent boolean not null check(consent=true),
 updated timestamptz not null default now(),
 check(cardinality(offers)+cardinality(needs)>0),
 check(offers <@ array['Instructional Design','AI in L&D','Leadership Development','Learning Strategy','Facilitation','Learning Technology / LMS','Coaching & Mentoring','Career Development','Learning Analytics','Content Development','Change Management','Talent Development','Training Evaluation','Community & Networking']::text[]),
 check(needs <@ array['Instructional Design','AI in L&D','Leadership Development','Learning Strategy','Facilitation','Learning Technology / LMS','Coaching & Mentoring','Career Development','Learning Analytics','Content Development','Change Management','Talent Development','Training Evaluation','Community & Networking']::text[])
);
create table public.ld_connections (
 id uuid primary key default gen_random_uuid(),
 from_id uuid not null references public.ld_profiles(id) on delete cascade,
 to_id uuid not null references public.ld_profiles(id) on delete cascade,
 message text not null check(length(btrim(message)) between 1 and 600),
 reply text not null default '' check(length(reply)<=600),
 status text not null default 'pending' check(status in ('pending','accepted','declined')),
 created timestamptz not null default now(),
 check(from_id<>to_id)
);
create unique index ld_connection_pair on public.ld_connections(least(from_id,to_id),greatest(from_id,to_id));
create index ld_connection_from on public.ld_connections(from_id,created desc);
create index ld_connection_to on public.ld_connections(to_id,created desc);
alter table public.ld_members enable row level security;
alter table public.ld_profiles enable row level security;
alter table public.ld_connections enable row level security;
revoke all on public.ld_members,public.ld_profiles,public.ld_connections from public,anon,authenticated;
grant select on public.ld_members to authenticated;
grant select,insert,update,delete on public.ld_profiles to authenticated;
grant select on public.ld_connections to authenticated;
grant insert (from_id,to_id,message) on public.ld_connections to authenticated;
grant update (status,reply) on public.ld_connections to authenticated;
grant all on public.ld_members,public.ld_profiles,public.ld_connections to service_role;
create policy ld_member_own on public.ld_members for select to authenticated using(user_id=(select auth.uid()));
create policy ld_profile_read on public.ld_profiles for select to authenticated using(exists(select 1 from public.ld_members m where m.user_id=(select auth.uid())));
create policy ld_profile_insert on public.ld_profiles for insert to authenticated with check(id=(select auth.uid()) and exists(select 1 from public.ld_members m where m.user_id=(select auth.uid())));
create policy ld_profile_update on public.ld_profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy ld_profile_delete on public.ld_profiles for delete to authenticated using(id=(select auth.uid()));
create policy ld_connection_read on public.ld_connections for select to authenticated using((select auth.uid()) in (from_id,to_id) and exists(select 1 from public.ld_members m where m.user_id=(select auth.uid())));
create policy ld_connection_insert on public.ld_connections for insert to authenticated with check(from_id=(select auth.uid()) and status='pending' and reply='' and exists(select 1 from public.ld_members m where m.user_id=(select auth.uid())));
create policy ld_connection_update on public.ld_connections for update to authenticated using(to_id=(select auth.uid()) and status='pending') with check(to_id=(select auth.uid()) and status in ('accepted','declined'));
create function ld_private.profile_timestamp() returns trigger language plpgsql set search_path='' as $$
begin new.updated=now();return new;end;$$;
create trigger ld_profile_timestamp before insert or update on public.ld_profiles for each row execute function ld_private.profile_timestamp();
create function ld_private.connection_limit() returns trigger language plpgsql set search_path='' as $$
begin
 if (select count(*) from public.ld_connections where from_id=new.from_id and created>now()-interval '24 hours')>=15 then raise exception 'Daily introduction limit reached.';end if;
 return new;
end;$$;
create trigger ld_connection_limit before insert on public.ld_connections for each row execute function ld_private.connection_limit();
revoke all on function ld_private.profile_timestamp(),ld_private.connection_limit() from public,anon,authenticated;
create function public.ld_check_invite(code text) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from ld_private.invite_config where digest=extensions.digest(code,'sha256'));
$$;
revoke all on function public.ld_check_invite(text) from public,anon,authenticated;
grant execute on function public.ld_check_invite(text) to service_role;
commit;
