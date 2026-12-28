-- Apply once alongside OTW in the shared Supabase project. Auth signups must be disabled
-- in the project's Auth settings; database membership is an independent guard.
create schema if not exists catalog_private;
revoke all on schema catalog_private from public;
grant usage on schema catalog_private to anon, authenticated, service_role;

create table public.catalog_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text check (username ~ '^[A-Za-z0-9_-]{1,32}$'),
  acknowledged_at timestamptz,
  role text not null default 'contributor' check (role in ('contributor','admin')),
  status text not null default 'invited' check (status in ('invited','active','revoked')),
  created_at timestamptz not null default now(),
  check (status <> 'active' or (username is not null and acknowledged_at is not null))
);
create unique index catalog_profiles_username_ci on public.catalog_profiles(lower(username));

create table public.catalog_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 3 and 320 and email = lower(btrim(email))),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  invited_by uuid references public.catalog_profiles(id) on delete set null,
  intended_role text not null default 'contributor' check (intended_role in ('contributor','admin')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  delivery_error text
);
create unique index catalog_invitations_email_ci on public.catalog_invitations(lower(email));

create table public.catalog_image_uploads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.catalog_profiles(id) on delete restrict,
  path text generated always as (owner_id::text || '/' || id::text || '') stored unique,
  expected_size integer not null check (expected_size between 1 and 20971520),
  width integer, height integer,
  status text not null default 'pending' check (status in ('pending','processing','validated','attached','failed')),
  created_at timestamptz not null default now()
);
create index catalog_image_uploads_owner_created on public.catalog_image_uploads(owner_id, created_at);

create table public.catalog_submissions (
  id uuid primary key default gen_random_uuid(),
  contributor_id uuid not null references public.catalog_profiles(id) on delete restrict,
  photo_date date not null,
  description text not null check (char_length(btrim(description)) between 1 and 20000),
  image_path text not null unique references public.catalog_image_uploads(path) on delete restrict,
  width integer not null check(width between 1 and 2400),
  height integer not null check(height between 1 and 2400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index catalog_submissions_chronological on public.catalog_submissions(photo_date desc, created_at desc, id desc);
create index catalog_submissions_contributor_chronological on public.catalog_submissions(contributor_id, photo_date desc, created_at desc, id desc);

create table public.catalog_file_deletions (
  path text primary key,
  created_at timestamptz not null default now()
);

create function catalog_private.verified() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false));
$$;
create function catalog_private.active() returns boolean language sql stable security definer set search_path = '' as $$
  select catalog_private.verified() and exists(select 1 from public.catalog_profiles p where p.id = auth.uid() and p.status = 'active');
$$;
create function catalog_private.admin() returns boolean language sql stable security definer set search_path = '' as $$
  select catalog_private.active() and exists(select 1 from public.catalog_profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

alter table public.catalog_profiles enable row level security;
alter table public.catalog_invitations enable row level security;
alter table public.catalog_submissions enable row level security;
alter table public.catalog_image_uploads enable row level security;
alter table public.catalog_file_deletions enable row level security;
revoke all on public.catalog_profiles, public.catalog_invitations, public.catalog_submissions, public.catalog_image_uploads, public.catalog_file_deletions from anon, authenticated;
grant select(id,username,created_at) on public.catalog_profiles to anon, authenticated;
grant select on public.catalog_submissions to anon, authenticated;
grant insert(contributor_id,photo_date,description,image_path) on public.catalog_submissions to authenticated;
grant update(photo_date,description,image_path) on public.catalog_submissions to authenticated;
grant delete on public.catalog_submissions to authenticated;
grant select on public.catalog_invitations to authenticated;
grant all on public.catalog_profiles, public.catalog_invitations, public.catalog_submissions, public.catalog_image_uploads, public.catalog_file_deletions to service_role;

create policy public_profiles on public.catalog_profiles for select to anon, authenticated using (username is not null);
create policy public_submissions on public.catalog_submissions for select to anon, authenticated using (true);
create policy contributor_insert on public.catalog_submissions for insert to authenticated with check (catalog_private.active() and contributor_id = auth.uid());
create policy contributor_update on public.catalog_submissions for update to authenticated using (catalog_private.active() and contributor_id = auth.uid()) with check (catalog_private.active() and contributor_id = auth.uid());
create policy contributor_or_admin_delete on public.catalog_submissions for delete to authenticated using (catalog_private.active() and (contributor_id = auth.uid() or catalog_private.admin()));
create policy admin_invitations on public.catalog_invitations for select to authenticated using (catalog_private.admin());

create function public.catalog_my_membership() returns setof public.catalog_profiles language sql stable security definer set search_path = '' as $$
  select * from public.catalog_profiles where id = auth.uid();
$$;
create function public.catalog_complete_profile(p_username text, p_acknowledged boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not catalog_private.verified() then raise exception 'Verified email required' using errcode = '42501'; end if;
  if p_acknowledged is distinct from true then raise exception 'Acknowledge the public archive and annual limit'; end if;
  if not exists(select 1 from public.catalog_invitations i join auth.users u on u.id = i.auth_user_id
    where u.id = auth.uid() and lower(u.email) = i.email) then
    raise exception 'Invitation required' using errcode = '42501';
  end if;
  update public.catalog_profiles set username = p_username, acknowledged_at = now(), status = 'active'
    where id = auth.uid() and status = 'invited';
  if not found then raise exception 'Account cannot be activated' using errcode = '42501'; end if;
  update public.catalog_invitations set accepted_at = now() where auth_user_id = auth.uid();
end;
$$;
create function public.catalog_admin_contributors() returns setof public.catalog_profiles language plpgsql stable security definer set search_path = '' as $$
begin
  if not catalog_private.admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  return query select * from public.catalog_profiles order by created_at desc;
end;
$$;
create function public.catalog_create_invitation(p_email text) returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if not catalog_private.admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  insert into public.catalog_invitations(email,invited_by) values(lower(btrim(p_email)),auth.uid())
    on conflict(lower(email)) do update set delivery_error = null
    where catalog_invitations.accepted_at is null returning id into result;
  if result is null then raise exception 'This contributor already joined'; end if;
  return result;
end;
$$;
create function public.catalog_bind_invitation(p_invitation uuid, p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare invitation public.catalog_invitations;
begin
  select * into strict invitation from public.catalog_invitations where id = p_invitation for update;
  if not exists(select 1 from auth.users where id = p_user and lower(email) = invitation.email) then
    raise exception 'Invitation email does not match the account';
  end if;
  if invitation.auth_user_id is not null and invitation.auth_user_id <> p_user then raise exception 'Invitation is already bound'; end if;
  insert into public.catalog_profiles(id,role) values(p_user,invitation.intended_role) on conflict(id) do nothing;
  update public.catalog_invitations set auth_user_id = p_user, delivery_error = null where id = p_invitation;
end;
$$;
create function public.catalog_prepare_first_admin(p_email text) returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  perform pg_advisory_xact_lock(78790);
  if exists(select 1 from public.catalog_profiles where role = 'admin') then raise exception 'An administrator already exists'; end if;
  insert into public.catalog_invitations(email,intended_role) values(lower(btrim(p_email)),'admin')
    on conflict(lower(email)) do update set intended_role = 'admin' returning id into result;
  return result;
end;
$$;
create function public.catalog_revoke_contributor(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not catalog_private.admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  update public.catalog_profiles set status = 'revoked' where id = p_user and role <> 'admin';
  if not found then raise exception 'Contributor not found or cannot be revoked'; end if;
end;
$$;
create function public.catalog_reserve_image_upload(p_size integer) returns setof public.catalog_image_uploads language plpgsql security definer set search_path = '' as $$
begin
  if not catalog_private.active() then raise exception 'Active verified contributor required' using errcode = '42501'; end if;
  if (select count(*) from public.catalog_image_uploads where owner_id = auth.uid() and status in ('pending','processing','validated') and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Too many unfinished uploads. Please finish a submission or ask an administrator to clean up old uploads.';
  end if;
  return query insert into public.catalog_image_uploads(owner_id,expected_size) values(auth.uid(),p_size) returning *;
end;
$$;

-- Publication slots survive deletion. No contributor can mutate the ledger.
create table public.catalog_publications (
  submission_id uuid primary key,
  contributor_id uuid not null references public.catalog_profiles(id) on delete restrict,
  publication_year integer not null check(publication_year between 1 and 9999),
  slot integer not null check(slot between 1 and 10),
  published_at timestamptz not null default now(),
  unique(contributor_id,publication_year,slot)
);
alter table public.catalog_publications enable row level security;
revoke all on public.catalog_publications from anon,authenticated;
grant select on public.catalog_publications to authenticated;
grant all on public.catalog_publications to service_role;
create policy own_publications on public.catalog_publications for select to authenticated
  using(contributor_id=auth.uid() or catalog_private.admin());
create function catalog_private.today() returns date language sql stable set search_path='' as $$
 select (now() at time zone 'America/Denver')::date;
$$;
create function catalog_private.prepare_submission() returns trigger language plpgsql security definer set search_path = '' as $$
declare yr integer; next_slot integer; asset public.catalog_image_uploads;
begin
  if not isfinite(new.photo_date) or new.photo_date>catalog_private.today() or new.photo_date<date '0001-01-01' then
    raise exception 'Choose a valid photograph date that is not in the future';
  end if;
  yr:=extract(year from new.photo_date)::integer;
  if TG_OP = 'UPDATE' then
    if new.id <> old.id or new.contributor_id <> old.contributor_id then raise exception 'Submission identity cannot change'; end if;
    if yr <> extract(year from old.photo_date)::integer then raise exception 'A published photograph cannot change calendar year'; end if;
    new.created_at := old.created_at;
  else
    -- One transaction allocates each permanent annual slot. Concurrent inserts
    -- serialize per contributor/year, with a unique constraint as a backstop.
    perform pg_advisory_xact_lock(hashtextextended(new.contributor_id::text || ':' || yr::text,0));
    select coalesce(max(slot),0)+1 into next_slot from public.catalog_publications where contributor_id=new.contributor_id and publication_year=yr;
    if next_slot>10 then raise exception 'All ten photographs for this year have already been published' using errcode='P0001'; end if;
    insert into public.catalog_publications(submission_id,contributor_id,publication_year,slot) values(new.id,new.contributor_id,yr,next_slot);
    new.created_at:=now();
  end if;
  new.updated_at:=clock_timestamp();
  if TG_OP='INSERT' or new.image_path is distinct from old.image_path then
    select * into asset from public.catalog_image_uploads where path=new.image_path and owner_id=new.contributor_id and status='validated' for update;
    if not found or asset.width is null or asset.height is null then raise exception 'Image must be processed and owned by this contributor' using errcode='42501'; end if;
    new.width:=asset.width; new.height:=asset.height;
    update public.catalog_image_uploads set status='attached' where path=new.image_path;
  else new.width:=old.width; new.height:=old.height;
  end if;
  return new;
end;
$$;
create trigger prepare_submission before insert or update on public.catalog_submissions for each row execute function catalog_private.prepare_submission();
create function catalog_private.queue_file_deletion() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.image_path is not null and (TG_OP = 'DELETE' or old.image_path is distinct from new.image_path) then
    insert into public.catalog_file_deletions(path) values(old.image_path) on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger queue_submission_file after update or delete on public.catalog_submissions for each row execute function catalog_private.queue_file_deletion();

-- Functions are not executable by PUBLIC by default after this migration.
revoke all on all functions in schema catalog_private from public, anon, authenticated;
grant execute on function catalog_private.verified(),catalog_private.active(),catalog_private.admin() to anon,authenticated;
revoke all on function public.catalog_my_membership(),public.catalog_complete_profile(text,boolean),public.catalog_admin_contributors(),public.catalog_create_invitation(text),public.catalog_bind_invitation(uuid,uuid),public.catalog_prepare_first_admin(text),public.catalog_revoke_contributor(uuid),public.catalog_reserve_image_upload(integer) from public, anon, authenticated;
grant execute on function public.catalog_my_membership(),public.catalog_complete_profile(text,boolean),public.catalog_admin_contributors(),public.catalog_create_invitation(text),public.catalog_revoke_contributor(uuid),public.catalog_reserve_image_upload(integer) to authenticated;
grant execute on function public.catalog_bind_invitation(uuid,uuid),public.catalog_prepare_first_admin(text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('catalog-pending-images','catalog-pending-images',false,20971520,array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/octet-stream']),
 ('catalog-photographs','catalog-photographs',true,20971520,array['image/webp'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- No direct client storage mutations. Only an authorized server can issue a
-- private signed upload token; only the server publishes processed image bytes.
create policy catalog_no_client_mutation on storage.objects as restrictive for all to anon,authenticated
  using (bucket_id not in ('catalog-pending-images','catalog-photographs')) with check (bucket_id not in ('catalog-pending-images','catalog-photographs'));


create function public.catalog_month_counts(p_contributor uuid default null)
returns table(month text,total bigint) language sql stable security invoker set search_path='' as $$
 select to_char(photo_date,'YYYY-MM'),count(*) from public.catalog_submissions
 where p_contributor is null or contributor_id=p_contributor
 group by 1 order by 1 desc;
$$;
create function public.catalog_my_allowance(p_year integer) returns integer language plpgsql stable security definer set search_path='' as $$
begin
 if not catalog_private.active() then raise exception 'Active contributor required' using errcode='42501'; end if;
 return 10-(select count(*)::integer from public.catalog_publications where contributor_id=auth.uid() and publication_year=p_year);
end;
$$;
revoke all on function public.catalog_month_counts(uuid),public.catalog_my_allowance(integer) from public,anon,authenticated;
grant execute on function public.catalog_month_counts(uuid) to anon,authenticated;
grant execute on function public.catalog_my_allowance(integer) to authenticated;

create function public.catalog_admin_publication_counts() returns table(contributor_id uuid,publication_year integer,total bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if not catalog_private.admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 return query select p.contributor_id,p.publication_year,count(*) from public.catalog_publications p group by p.contributor_id,p.publication_year order by p.publication_year desc;
end;
$$;
revoke all on function public.catalog_admin_publication_counts() from public,anon,authenticated;
grant execute on function public.catalog_admin_publication_counts() to authenticated;
