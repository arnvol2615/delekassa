-- =============================================================================
-- Delekassa – databaseskjema for Supabase (Postgres)
-- Kjør hele filen i Supabase: SQL Editor -> New query -> lim inn -> Run.
--
-- Sikkerhetsprinsipp:
--   * Bare e-poster i tabellen allowed_emails kan opprette konto (trigger på auth.users).
--   * Row Level Security (RLS) er slått på for ALLE tabeller. En bruker ser bare
--     data i grupper hen selv er medlem av – uansett hva appen spør om.
--   * Alle beløp lagres som heltall i øre (ingen avrundingsfeil).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tabeller
-- -----------------------------------------------------------------------------

-- Invitasjonsliste. Ingen RLS-policyer => kun tilgjengelig via SQL Editor / service role.
create table public.allowed_emails (
  email         text primary key check (email = lower(email)),
  display_name  text not null,
  join_group_id uuid,            -- gruppen brukeren automatisk blir medlem av
  created_at    timestamptz not null default now()
);

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null,
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at   timestamptz not null default now()
);

create table public.groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.allowed_emails
  add constraint allowed_emails_group_fk
  foreign key (join_group_id) references public.groups (id) on delete set null;

create table public.group_members (
  group_id  uuid not null references public.groups (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups (id) on delete cascade,
  description  text not null check (char_length(description) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents < 100000000000),
  paid_by      uuid not null references public.profiles (id),
  expense_date date not null default current_date,
  category     text not null default 'Annet',
  split_mode   text not null default 'equal'
               check (split_mode in ('equal', 'exact', 'percent', 'shares')),
  receipt_path text,
  recurring_id uuid,
  created_by   uuid references public.profiles (id) default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_by   uuid references public.profiles (id),
  updated_at   timestamptz
);
create index expenses_group_date_idx on public.expenses (group_id, expense_date desc, created_at desc);

create table public.expense_shares (
  expense_id   uuid not null references public.expenses (id) on delete cascade,
  user_id      uuid not null references public.profiles (id),
  amount_cents bigint not null check (amount_cents >= 0),
  weight       numeric,          -- prosent/andeler slik de ble tastet (for redigering)
  primary key (expense_id, user_id)
);
create index expense_shares_user_idx on public.expense_shares (user_id);

create table public.settlements (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups (id) on delete cascade,
  from_user    uuid not null references public.profiles (id),
  to_user      uuid not null references public.profiles (id),
  amount_cents bigint not null check (amount_cents > 0),
  settled_on   date not null default current_date,
  note         text,
  created_by   uuid references public.profiles (id) default auth.uid(),
  created_at   timestamptz not null default now(),
  check (from_user <> to_user)
);
create index settlements_group_idx on public.settlements (group_id, settled_on desc);

-- Faste utlegg (husleie, strøm, strømmetjenester ...). Fordeles alltid likt
-- på participants. Opprettes automatisk som vanlige utlegg når next_date passeres.
create table public.recurring_expenses (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups (id) on delete cascade,
  description  text not null check (char_length(description) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0),
  paid_by      uuid not null references public.profiles (id),
  category     text not null default 'Annet',
  participants uuid[] not null check (cardinality(participants) > 0),
  day_of_month int not null check (day_of_month between 1 and 28),
  next_date    date not null,
  active       boolean not null default true,
  created_by   uuid references public.profiles (id) default auth.uid(),
  created_at   timestamptz not null default now()
);

alter table public.expenses
  add constraint expenses_recurring_fk
  foreign key (recurring_id) references public.recurring_expenses (id) on delete set null;

-- -----------------------------------------------------------------------------
-- Hjelpefunksjoner for RLS (security definer for å unngå rekursive policyer)
-- -----------------------------------------------------------------------------

create or replace function public.is_member(p_group uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group and user_id = auth.uid()
  );
$$;

create or replace function public.is_user_in_group(p_group uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group and user_id = p_user
  );
$$;

create or replace function public.shares_group_with(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

-- -----------------------------------------------------------------------------
-- Invitasjonskontroll: blokker registrering av e-poster som ikke er invitert
-- -----------------------------------------------------------------------------

create or replace function public.enforce_invite_only()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.email is null
     or not exists (select 1 from public.allowed_emails where email = lower(new.email)) then
    raise exception 'Denne e-postadressen er ikke invitert';
  end if;
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_invite public.allowed_emails%rowtype;
begin
  select * into v_invite from public.allowed_emails where email = lower(new.email);

  insert into public.profiles (id, email, display_name)
  values (new.id, lower(new.email), coalesce(v_invite.display_name, split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  if v_invite.join_group_id is not null then
    insert into public.group_members (group_id, user_id)
    values (v_invite.join_group_id, new.id)
    on conflict do nothing;
  end if;

  return new;
end;
$$;

create trigger enforce_invite_only
  before insert on auth.users
  for each row execute function public.enforce_invite_only();

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.allowed_emails     enable row level security;
alter table public.profiles           enable row level security;
alter table public.groups             enable row level security;
alter table public.group_members      enable row level security;
alter table public.expenses           enable row level security;
alter table public.expense_shares     enable row level security;
alter table public.settlements        enable row level security;
alter table public.recurring_expenses enable row level security;

-- profiles: se deg selv og de du deler gruppe med; endre bare egen profil
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_group_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- groups: medlemmer kan se og gi nytt navn. Opprettes via rpc create_group().
create policy groups_select on public.groups for select to authenticated
  using (public.is_member(id));
create policy groups_update on public.groups for update to authenticated
  using (public.is_member(id)) with check (public.is_member(id));

-- group_members: medlemmer ser medlemslisten. Endres via rpc.
create policy group_members_select on public.group_members for select to authenticated
  using (public.is_member(group_id));

-- expenses
create policy expenses_select on public.expenses for select to authenticated
  using (public.is_member(group_id));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (public.is_member(group_id) and public.is_user_in_group(group_id, paid_by));
create policy expenses_update on public.expenses for update to authenticated
  using (public.is_member(group_id))
  with check (public.is_member(group_id) and public.is_user_in_group(group_id, paid_by));
create policy expenses_delete on public.expenses for delete to authenticated
  using (public.is_member(group_id));

-- expense_shares: følger utlegget sin gruppe
create policy expense_shares_select on public.expense_shares for select to authenticated
  using (exists (select 1 from public.expenses e
                 where e.id = expense_id and public.is_member(e.group_id)));
create policy expense_shares_write on public.expense_shares for all to authenticated
  using (exists (select 1 from public.expenses e
                 where e.id = expense_id and public.is_member(e.group_id)))
  with check (exists (select 1 from public.expenses e
                      where e.id = expense_id and public.is_member(e.group_id)
                        and public.is_user_in_group(e.group_id, user_id)));

-- settlements
create policy settlements_select on public.settlements for select to authenticated
  using (public.is_member(group_id));
create policy settlements_insert on public.settlements for insert to authenticated
  with check (public.is_member(group_id)
              and public.is_user_in_group(group_id, from_user)
              and public.is_user_in_group(group_id, to_user));
create policy settlements_delete on public.settlements for delete to authenticated
  using (public.is_member(group_id));

-- recurring_expenses
create policy recurring_select on public.recurring_expenses for select to authenticated
  using (public.is_member(group_id));
create policy recurring_insert on public.recurring_expenses for insert to authenticated
  with check (public.is_member(group_id) and public.is_user_in_group(group_id, paid_by));
create policy recurring_update on public.recurring_expenses for update to authenticated
  using (public.is_member(group_id))
  with check (public.is_member(group_id) and public.is_user_in_group(group_id, paid_by));
create policy recurring_delete on public.recurring_expenses for delete to authenticated
  using (public.is_member(group_id));

-- -----------------------------------------------------------------------------
-- RPC-funksjoner (kalles fra appen). Security invoker => RLS gjelder fortsatt.
-- -----------------------------------------------------------------------------

-- Validerer fordelingen og lagrer utlegg + andeler i én transaksjon.
-- p_shares: [{"user_id": "...", "amount_cents": 1234, "weight": 50}, ...]
create or replace function public.save_expense(
  p_id           uuid,      -- null = nytt utlegg
  p_group_id     uuid,
  p_description  text,
  p_amount_cents bigint,
  p_paid_by      uuid,
  p_expense_date date,
  p_category     text,
  p_split_mode   text,
  p_shares       jsonb,
  p_receipt_path text default null
)
returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_id  uuid;
  v_sum bigint;
  v_bad int;
begin
  if not public.is_member(p_group_id) then
    raise exception 'Ingen tilgang til gruppen';
  end if;

  select coalesce(sum((s->>'amount_cents')::bigint), 0) into v_sum
  from jsonb_array_elements(p_shares) s;
  if v_sum <> p_amount_cents then
    raise exception 'Fordelingen (% øre) stemmer ikke med beløpet (% øre)', v_sum, p_amount_cents;
  end if;

  select count(*) into v_bad
  from jsonb_array_elements(p_shares) s
  where not public.is_user_in_group(p_group_id, (s->>'user_id')::uuid)
     or (s->>'amount_cents')::bigint < 0;
  if v_bad > 0 then
    raise exception 'Ugyldig deltaker i fordelingen';
  end if;

  if p_id is null then
    insert into public.expenses
      (group_id, description, amount_cents, paid_by, expense_date, category, split_mode, receipt_path)
    values
      (p_group_id, trim(p_description), p_amount_cents, p_paid_by, p_expense_date,
       coalesce(nullif(trim(p_category), ''), 'Annet'), p_split_mode, p_receipt_path)
    returning id into v_id;
  else
    update public.expenses
       set group_id     = p_group_id,
           description  = trim(p_description),
           amount_cents = p_amount_cents,
           paid_by      = p_paid_by,
           expense_date = p_expense_date,
           category     = coalesce(nullif(trim(p_category), ''), 'Annet'),
           split_mode   = p_split_mode,
           receipt_path = p_receipt_path,
           updated_by   = auth.uid(),
           updated_at   = now()
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Fant ikke utlegget';
    end if;
    delete from public.expense_shares where expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, user_id, amount_cents, weight)
  select v_id, (s->>'user_id')::uuid, (s->>'amount_cents')::bigint, (s->>'weight')::numeric
  from jsonb_array_elements(p_shares) s
  where (s->>'amount_cents')::bigint > 0 or (s->>'weight') is not null;

  return v_id;
end;
$$;

-- Lager ny gruppe med deg selv + valgte medlemmer (må være kjente brukere).
create or replace function public.create_group(p_name text, p_member_ids uuid[])
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Ikke innlogget';
  end if;
  insert into public.groups (name, created_by) values (trim(p_name), auth.uid())
  returning id into v_id;

  insert into public.group_members (group_id, user_id)
  select v_id, u from (
    select auth.uid() as u
    union
    select unnest(coalesce(p_member_ids, '{}'::uuid[]))
  ) m
  where exists (select 1 from public.profiles p where p.id = m.u);

  return v_id;
end;
$$;

-- Legger til et eksisterende medlem i en gruppe du selv er med i.
create or replace function public.add_group_member(p_group uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_member(p_group) then
    raise exception 'Ingen tilgang til gruppen';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'Ukjent bruker';
  end if;
  insert into public.group_members (group_id, user_id) values (p_group, p_user)
  on conflict do nothing;
end;
$$;

-- Alle profiler i alle dine grupper (for å kunne legge dem til i en ny gruppe).
create or replace function public.known_people()
returns setof public.profiles
language sql stable security invoker set search_path = public
as $$
  select * from public.profiles order by display_name;
$$;

-- Oppretter utlegg for faste utlegg som har forfalt (kalles når appen åpnes).
create or replace function public.run_due_recurring(p_group uuid)
returns int
language plpgsql security invoker set search_path = public
as $$
declare
  r       record;
  v_count int := 0;
  v_n     int;
  v_base  bigint;
  v_rest  bigint;
  v_exp   uuid;
  i       int;
begin
  if not public.is_member(p_group) then
    return 0;
  end if;

  for r in
    select * from public.recurring_expenses
    where group_id = p_group and active and next_date <= current_date
    for update skip locked
  loop
    while r.next_date <= current_date loop
      v_n    := cardinality(r.participants);
      v_base := r.amount_cents / v_n;
      v_rest := r.amount_cents - v_base * v_n;

      insert into public.expenses
        (group_id, description, amount_cents, paid_by, expense_date, category, split_mode, recurring_id)
      values
        (r.group_id, r.description, r.amount_cents, r.paid_by, r.next_date, r.category, 'equal', r.id)
      returning id into v_exp;

      for i in 1 .. v_n loop
        insert into public.expense_shares (expense_id, user_id, amount_cents)
        values (v_exp, r.participants[i], v_base + case when i <= v_rest then 1 else 0 end)
        on conflict do nothing;
      end loop;

      v_count := v_count + 1;
      r.next_date := (date_trunc('month', r.next_date) + interval '1 month')::date
                     + (r.day_of_month - 1);
    end loop;

    update public.recurring_expenses set next_date = r.next_date where id = r.id;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.create_group(text, uuid[])      from public, anon;
revoke all on function public.add_group_member(uuid, uuid)    from public, anon;
revoke all on function public.save_expense(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, text) from public, anon;
revoke all on function public.run_due_recurring(uuid)         from public, anon;
revoke all on function public.known_people()                  from public, anon;
grant execute on function public.create_group(text, uuid[])   to authenticated;
grant execute on function public.add_group_member(uuid, uuid) to authenticated;
grant execute on function public.save_expense(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, text) to authenticated;
grant execute on function public.run_due_recurring(uuid)      to authenticated;
grant execute on function public.known_people()               to authenticated;

-- -----------------------------------------------------------------------------
-- Kvitteringer: privat lagringsbøtte. Filsti: <group_id>/<fil>.jpg
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
