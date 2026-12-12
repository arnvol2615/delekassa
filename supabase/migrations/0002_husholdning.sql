-- =============================================================================
-- Opprett husholdningen og inviter medlemmene.
-- 1. Bytt ut e-postadressene og navnene under (små bokstaver i e-post).
-- 2. Kjør filen i Supabase SQL Editor ETTER 0001_schema.sql.
-- Senere invitasjoner: kjør bare en ny "insert into public.allowed_emails ..."-linje.
-- =============================================================================

insert into public.groups (id, name)
values ('00000000-0000-0000-0000-000000000001', 'Husholdningen')
on conflict (id) do nothing;

insert into public.allowed_emails (email, display_name, join_group_id) values
  ('person1@example.com', 'Person 1', '00000000-0000-0000-0000-000000000001'),
  ('person2@example.com', 'Person 2', '00000000-0000-0000-0000-000000000001')
on conflict (email) do update
  set display_name = excluded.display_name,
      join_group_id = excluded.join_group_id;
