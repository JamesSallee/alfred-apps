-- The Garage: a private bucket for the cars' owner's manuals. Run after larder.sql (household_members) and
-- allow-list.sql. Safe to run again.
-- Each manual lives at garage/<owner id>/manuals/<car>.pdf. The owner and anyone sharing the owner's `garage`
-- (a household_members row for app 'garage') can read, add, replace or remove it. Nothing is public.
-- Manuals run 5-25 MB; 50 MB is the project's upload limit on the free plan.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('garage', 'garage', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- True when the first folder of a path is me, or someone whose Garage I share.
create or replace function public.garage_folder_ok(p_folder text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select p_folder = (select auth.uid())::text
    or exists (select 1 from public.household_members h
               where h.owner_id::text = p_folder and h.member_id = (select auth.uid()) and h.app = 'garage')
$$;

drop policy if exists "garage household reads" on storage.objects;
create policy "garage household reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'garage' and (select public.garage_folder_ok((storage.foldername(name))[1])));

drop policy if exists "garage household adds" on storage.objects;
create policy "garage household adds" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'garage' and (select public.garage_folder_ok((storage.foldername(name))[1])));

drop policy if exists "garage household replaces" on storage.objects;
create policy "garage household replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'garage' and (select public.garage_folder_ok((storage.foldername(name))[1])))
  with check (bucket_id = 'garage' and (select public.garage_folder_ok((storage.foldername(name))[1])));

drop policy if exists "garage household removes" on storage.objects;
create policy "garage household removes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'garage' and (select public.garage_folder_ok((storage.foldername(name))[1])));
