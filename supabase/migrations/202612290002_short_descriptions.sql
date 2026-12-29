begin;
-- Preserve existing descriptions. New rows and subsequent edits must fit.
alter table public.catalog_submissions
  add constraint catalog_description_short
  check (char_length(description) <= 60) not valid;
commit;
