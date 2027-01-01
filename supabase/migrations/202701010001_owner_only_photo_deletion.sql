begin;

-- An administrator may delete only photographs they personally posted.
drop policy if exists contributor_or_admin_delete on public.catalog_submissions;
drop policy if exists catalog_owner_delete on public.catalog_submissions;
create policy catalog_owner_delete on public.catalog_submissions
  for delete to authenticated
  using (catalog_private.active() and contributor_id = (select auth.uid()));

-- Keep ownership mandatory even if another permissive policy is added later.
drop policy if exists catalog_owner_delete_required on public.catalog_submissions;
create policy catalog_owner_delete_required on public.catalog_submissions
  as restrictive for delete to authenticated
  using (catalog_private.active() and contributor_id = (select auth.uid()));

commit;
