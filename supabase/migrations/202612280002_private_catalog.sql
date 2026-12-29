begin;
-- Existing public policies are narrowed by mandatory membership checks.
revoke all on public.catalog_profiles, public.catalog_submissions from anon;
revoke select(id,username,created_at) on public.catalog_profiles from anon;
revoke execute on function public.catalog_month_counts(uuid) from anon;
create policy catalog_members_read_profiles on public.catalog_profiles as restrictive for select to authenticated using (catalog_private.active());
create policy catalog_members_read_submissions on public.catalog_submissions as restrictive for select to authenticated using (catalog_private.active());
update storage.buckets set public=false where id='catalog-photographs';
commit;
