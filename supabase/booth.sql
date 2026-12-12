-- The Recording Booth: a private bucket for James's soundboard clips and episode covers. Run after schema.sql. Safe to run again.
-- Each clip is one file, booth/<user id>/<pad id>, recorded in the page (webm/opus, a minute at most) or uploaded
-- (any audio, 10 MB at most). Its name and colour are the `podcast` row pads/<pad id> (DATA.md); the house pads
-- are made in the page and have no files. Episode covers are booth/<user id>/covers/<episode id>, a JPEG of 1400 px at
-- most (js/booth-cover.js). Only the owner can read, add, replace or remove them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('booth', 'booth', false, 10485760, array['audio/*', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "booth owner reads" on storage.objects;
create policy "booth owner reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'booth' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "booth owner adds" on storage.objects;
create policy "booth owner adds" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'booth' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "booth owner replaces" on storage.objects;
create policy "booth owner replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'booth' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'booth' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "booth owner removes" on storage.objects;
create policy "booth owner removes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'booth' and (storage.foldername(name))[1] = (select auth.uid())::text);
