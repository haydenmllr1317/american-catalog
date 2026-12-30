begin;
-- Block writes while reconciling historical deletions and replacing allocation.
lock table public.catalog_submissions in access exclusive mode;
lock table public.catalog_publications in access exclusive mode;
-- Restore allowances for photographs deleted before this migration too.
delete from public.catalog_publications p
where not exists (select 1 from public.catalog_submissions s where s.id=p.submission_id);

create or replace function catalog_private.prepare_submission() returns trigger language plpgsql security definer set search_path = '' as $$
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
    -- Allocate the lowest free slot. Concurrent inserts and deletions
    -- serialize per contributor/year, with a unique constraint as a backstop.
    perform pg_advisory_xact_lock(hashtextextended(new.contributor_id::text || ':' || yr::text,0));
    select min(candidate) into next_slot
      from generate_series(1,10) as candidate
      where not exists (
        select 1 from public.catalog_publications p
        where p.contributor_id=new.contributor_id and p.publication_year=yr and p.slot=candidate
      );
    if next_slot is null then raise exception 'You already have ten photographs published for this year' using errcode='P0001'; end if;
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

create or replace function catalog_private.release_publication_slot()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(old.contributor_id::text || ':' || extract(year from old.photo_date)::integer::text,0));
  delete from public.catalog_publications where submission_id=old.id;
  return null;
end;
$$;
revoke all on function catalog_private.release_publication_slot() from public, anon, authenticated;
drop trigger if exists release_publication_slot on public.catalog_submissions;
create trigger release_publication_slot after delete on public.catalog_submissions
for each row execute function catalog_private.release_publication_slot();
commit;
