begin;
alter table public.catalog_profiles add constraint catalog_username_letters_only check(username is null or username ~ '^[A-Za-z]{1,32}$');
commit;
