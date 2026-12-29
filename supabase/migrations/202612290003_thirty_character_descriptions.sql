begin;
-- Works whether or not the earlier 60-character constraint was applied.
-- Historical descriptions remain intact; new rows and edits must fit.
alter table public.catalog_submissions drop constraint if exists catalog_description_short;
alter table public.catalog_submissions add constraint catalog_description_short
  check (char_length(description) <= 30) not valid;
commit;
