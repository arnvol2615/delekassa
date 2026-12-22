# Oppsett av Delekassa

## 1. Supabase-prosjekt og database

1. Opprett et prosjekt på <https://supabase.com>, i en EU-region. Lagre databasepassordet i en passordbehandler.
2. Åpne **SQL Editor** og kjør filene i `supabase/migrations/` i rekkefølge:
   1. `0001_schema.sql`
   2. `0002_husholdning.sql`, etter at du har byttet ut eksempelnavnene og e-postadressene i editoren.
      Ikke legg ekte adresser i repoet.
   3. `0003_hardening.sql`

## 2. E-post og innlogging

1. **SMTP:** Supabase sin innebygde e-post sender bare til medlemmer av Supabase-organisasjonen.
   Slå på **Custom SMTP** under **Authentication → Emails → SMTP Settings**. Med Gmail:
   - Host `smtp.gmail.com`, port `465`
   - Brukernavn og avsender: Gmail-adressen
   - Passord: et app-passord fra Google (krever totrinnsbekreftelse)
2. **E-postmaler:** Bruk denne i både **Confirm signup** og **Magic Link**:
   ```html
   <h2>Logg inn i Delekassa</h2>
   <p>Koden din er: <strong>{{ .Token }}</strong></p>
   <p>Eller <a href="{{ .ConfirmationURL }}">trykk her for å logge inn</a>.</p>
   ```
3. **Registrering:** La **Allow new users to sign up** være på. Databasen avviser selv alle som ikke er invitert.
   Hold **anonymous sign-ins** av.

## 3. Vercel

1. Importer GitHub-repoet på <https://vercel.com>.
2. Legg inn disse miljøvariablene **før** første bygg. Uten dem publiseres appen i demomodus.
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable-nøkkelen, aldri `service_role`)
3. Etter publisering, åpne **Authentication → URL Configuration** i Supabase:
   - **Site URL:** Vercel-adressen, for eksempel `https://ditt-prosjekt.vercel.app`
   - **Redirect URLs:** `https://ditt-prosjekt.vercel.app/**` og `http://localhost:3000/**`

## 4. Inviter et medlem

Kjør dette i **SQL Editor**, med e-posten i små bokstaver:

```sql
insert into public.allowed_emails (email, display_name, join_group_id)
values ('navn@example.com', 'Navn', '00000000-0000-0000-0000-000000000001');
```

Personen blir med i gruppen ved første innlogging. Appen sender ingen invitasjon, så si fra selv.

## 5. Installer på telefonen

- **iPhone:** Åpne adressen i Safari → Del → **Legg til på Hjem-skjerm**.
- **Android:** Åpne i Chrome → ⋮ → **Installer app**.

Logg inn med koden inne i appen. Lenken i e-posten åpnes i nettleseren, og ikke nødvendigvis i den installerte appen.

## 6. Kjør lokalt

1. Kopier `.env.example` til `.env.local` og fyll inn de to verdiene fra punkt 3.
2. Kjør `npm install` og `npm run dev`, og åpne <http://localhost:3000>.

Ligger prosjektet i en OneDrive-mappe, kan `npm run build` feile på låste filer. Flytt det i så fall ut av OneDrive.

## 7. Drift

- **Backup:** Ta CSV-eksport under **Mer** med jevne mellomrom. Gratisversjonen har ikke daglig backup.
- **Pause:** Supabase kan sette gratisprosjekter på pause etter en uke uten aktivitet. De startes igjen fra dashbordet.
- **Fjerne et medlem:** Fjern personen fra `allowed_emails` og fra `group_members`. Brukere med registrerte utlegg
  bør ikke slettes, siden historikken viser til dem.
