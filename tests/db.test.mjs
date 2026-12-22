import { PGlite } from "@electric-sql/pglite";
// Tester databaseskjema og sikkerhetsregler (RLS) i en Postgres i minnet.
// Kjør: npm run test:db
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../supabase/migrations", import.meta.url));
const db = new PGlite();

const stub = `
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage;
grant usage on schema auth, storage, public to authenticated, anon;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to authenticated, anon;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant execute on function storage.foldername(text) to authenticated;
`;
await db.exec(stub);
await db.exec(fs.readFileSync(dir + "/0001_schema.sql", "utf8"));
await db.exec(`alter default privileges in schema public grant all on tables to authenticated, anon;`);
await db.exec(`grant all on all tables in schema public to authenticated, anon; grant all on storage.objects to authenticated;`);
await db.exec(fs.readFileSync(dir + "/0002_husholdning.sql", "utf8"));
await db.exec(fs.readFileSync(dir + "/0003_hardening.sql", "utf8"));
// Testbrukere, uavhengig av de ekte e-postene som er fylt inn i 0002
await db.exec(`delete from public.allowed_emails;
  insert into public.allowed_emails values
  ('person1@example.com','P1','00000000-0000-0000-0000-000000000001'),
  ('person2@example.com','P2','00000000-0000-0000-0000-000000000001'),
  ('ute@x.no','Ute', null);`);

const ok = (c, m) => { console.log((c ? "OK  " : "FEIL") + " " + m); if (!c) process.exitCode = 1; };

// signup
let blocked = false;
try { await db.exec(`insert into auth.users (email) values ('hacker@evil.com')`); } catch { blocked = true; }
ok(blocked, "ikke-invitert e-post blokkeres");
const u1 = (await db.query(`insert into auth.users (email) values ('Person1@example.com') returning id`)).rows[0].id;
const u2 = (await db.query(`insert into auth.users (email) values ('person2@example.com') returning id`)).rows[0].id;
const u3 = (await db.query(`insert into auth.users (email) values ('ute@x.no') returning id`)).rows[0].id;
const G = "00000000-0000-0000-0000-000000000001";
ok((await db.query(`select count(*)::int c from group_members where group_id='${G}'`)).rows[0].c === 2, "to medlemmer auto-lagt i husholdningen");

const as = async (uid, sql, params) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid}', false); set role authenticated;`);
  try { return await db.query(sql, params); } finally { await db.exec("reset role"); }
};

const shares = JSON.stringify([{ user_id: u1, amount_cents: 5000 }, { user_id: u2, amount_cents: 5000 }]);
const e1 = (await as(u1, `select save_expense(null, $1, 'Rema', 10000, $2, current_date, 'Mat', 'equal', $3::jsonb) id`, [G, u1, shares])).rows[0].id;
ok(!!e1, "u1 lagrer utlegg");
let err = null;
try { await as(u1, `select save_expense(null, $1, 'Feil', 10001, $2, current_date, 'Mat', 'equal', $3::jsonb)`, [G, u1, shares]); } catch (e) { err = e.message; }
ok(err && err.includes("stemmer ikke"), "feil sum avvises: " + err);
ok((await as(u2, `select * from expenses`)).rows.length === 1, "u2 ser utlegget");
ok((await as(u3, `select * from expenses`)).rows.length === 0, "u3 (annen gruppe) ser ingenting");
ok((await as(u3, `select * from expense_shares`)).rows.length === 0, "u3 ser ingen andeler");
ok((await as(u3, `select * from profiles`)).rows.length === 1, "u3 ser bare seg selv");
ok((await as(u1, `select * from profiles`)).rows.length === 2, "u1 ser husholdningen");
err = null;
try { await as(u3, `select save_expense(null, $1, 'Inn', 100, $2, current_date, 'Mat', 'equal', $3::jsonb)`, [G, u3, JSON.stringify([{ user_id: u3, amount_cents: 100 }])]); } catch (e) { err = e.message; }
ok(!!err, "u3 kan ikke skrive i husholdningen: " + err);
const del = await as(u3, `delete from expenses returning id`);
ok(del.rows.length === 0, "u3 kan ikke slette");
err = null;
try { await as(u1, `select * from allowed_emails`); } catch (e) { err = e.message; }
ok(!!err, "invitasjonslista er skjult");
err = null;
try { await as(u1, `insert into group_members values ($1, $2)`, [G, u3]); } catch (e) { err = e.message; }
ok(!!err, "kan ikke legge til medlem direkte");

// edit
await as(u2, `select save_expense($4, $1, 'Rema 1000', 9000, $2, current_date, 'Mat', 'exact', $3::jsonb)`, [G, u2, JSON.stringify([{ user_id: u1, amount_cents: 9000 }]), e1]);
const sh = (await as(u1, `select * from expense_shares`)).rows;
ok(sh.length === 1 && Number(sh[0].amount_cents) === 9000, "redigering erstatter andeler");

// settlement
await as(u1, `insert into settlements (group_id, from_user, to_user, amount_cents) values ($1,$2,$3,9000)`, [G, u1, u2]);
err = null;
try { await as(u1, `insert into settlements (group_id, from_user, to_user, amount_cents) values ($1,$2,$3,1)`, [G, u1, u3]); } catch (e) { err = e.message; }
ok(!!err, "oppgjør med ikke-medlem avvises");

// recurring
await as(u1, `insert into recurring_expenses (group_id, description, amount_cents, paid_by, participants, day_of_month, next_date) values ($1,'Strøm',1001,$2,$3,1,current_date - interval '40 days')`, [G, u1, `{${u1},${u2}}`]);
const n = (await as(u2, `select run_due_recurring($1) n`, [G])).rows[0].n;
ok(n >= 1, "faste utlegg genereres: " + n);
const n2 = (await as(u2, `select run_due_recurring($1) n`, [G])).rows[0].n;
ok(n2 === 0, "ikke dobbelt ved ny kjøring");
const rs = (await as(u1, `select sum(s.amount_cents) amount_cents from expense_shares s join expenses e on e.id=s.expense_id where e.recurring_id is not null group by e.id`)).rows.map(r => Number(r.amount_cents));
ok(rs.every(x => x === 1001), "øre fordeles riktig " + rs);

// groups
await as(u1, `select create_group('Ferie', $1) id`, [`{${u2}}`]);
ok((await as(u2, `select * from groups`)).rows.length === 2, "ny gruppe synlig for medlem");
ok((await as(u3, `select * from groups`)).rows.length === 0, "u3 ser ingen grupper");

// storage
await as(u1, `insert into storage.objects (bucket_id, name) values ('receipts', $1)`, [`${G}/a.jpg`]);
err = null;
try { await as(u3, `insert into storage.objects (bucket_id, name) values ('receipts', $1)`, [`${G}/b.jpg`]); } catch (e) { err = e.message; }
ok(!!err, "u3 kan ikke laste opp kvittering");
ok((await as(u3, `select * from storage.objects`)).rows.length === 0, "u3 ser ingen kvitteringer");
ok((await as(u2, `select * from storage.objects`)).rows.length === 1, "u2 ser kvitteringen");
