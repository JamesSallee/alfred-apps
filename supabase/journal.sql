-- The Journal: a private bucket for its photos. Run after schema.sql. Safe to run again.
-- Each photo is two files, journal/<user id>/<photo id>-f (about 1600 px) and -t (a 400 px thumbnail). Both are
-- sealed in the browser (AES-GCM, js/journal-core.js) before upload, so the bucket only ever holds ciphertext.
-- Only the owner can read, add, replace or remove them. About 300 KB a photo; a few hundred fit easily.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('journal', 'journal', false, 3145728, array['application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "journal owner reads" on storage.objects;
create policy "journal owner reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "journal owner adds" on storage.objects;
create policy "journal owner adds" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "journal owner replaces" on storage.objects;
create policy "journal owner replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'journal' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'journal' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "journal owner removes" on storage.objects;
create policy "journal owner removes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'journal' and (storage.foldername(name))[1] = (select auth.uid())::text);
