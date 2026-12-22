# Delekassa

Privat app for å dele utgifter i husholdningen, med samme funksjonalitet som Splitwise.
Den installeres på telefonen som en app (PWA). Innlogging er bare for inviterte, og
dataene er skjermet med Row Level Security i databasen.

**Teknologi:** Next.js 16 + TypeScript + Tailwind, med Supabase (Postgres, Auth og Storage) som backend.

## Funksjoner

| Skjerm | Innhold |
|---|---|
| Innlogging | 6-sifret engangskode på e-post. Bare e-poster på invitasjonslisten slipper inn. |
| Oversikt | Saldoen din, hvem som skylder hvem, saldo per person og siste aktivitet |
| Nytt utlegg | Beløp → beskrivelse → Lagre. Kategorien foreslås automatisk, og du får hurtigvalg fra tidligere utlegg. Under «Endre» velger du hvem som betalte, fordeling (likt, beløp, prosent eller andeler), dato og kvitteringsbilde. |
| Historikk | Søk, filter på kategori og person, gruppert per måned. Trykk på et utlegg for å redigere eller slette det. |
| Oppgjør | Forenklet gjeld (færrest mulig overføringer) med «Merk betalt», egne betalinger og angring |
| Faste utlegg | Husleie, strøm og lignende legges inn automatisk hver måned |
| Statistikk | Forbruk per kategori og måned, totalt eller bare din del |
| Mer | Navn, grupper (f.eks. «Ferie 2027»), CSV-eksport, installasjonshjelp og utlogging |

Uten Supabase-nøkler kjører appen i **demomodus** med testdata som bare lagres i nettleseren.

---

## Manuelle steg for å ta appen i bruk

### 1. Opprett Supabase-prosjekt (ca. 5 min)
1. Lag en gratis konto på <https://supabase.com>.
2. Velg **New project**, og velg regionen **North EU (Stockholm)** slik at dataene ligger i EU.
   Lagre databasepassordet i en passordbehandler.

### 2. Opprett databasen
1. I Supabase: **SQL Editor → New query**.
2. Lim inn hele [`supabase/migrations/0001_schema.sql`](supabase/migrations/0001_schema.sql) og trykk **Run**.
3. Åpne [`supabase/migrations/0002_husholdning.sql`](supabase/migrations/0002_husholdning.sql).
   **Bytt ut e-postadressene og navnene** med husholdningens medlemmer (e-post med små bokstaver).
   Lim inn og trykk **Run**.

4. Kjør til slutt [`supabase/migrations/0003_hardening.sql`](supabase/migrations/0003_hardening.sql) på samme måte.

Senere invitasjoner gjør du ved å kjøre en ny linje i SQL Editor:
```sql
insert into public.allowed_emails (email, display_name, join_group_id)
values ('ny@epost.no', 'Navn', '00000000-0000-0000-0000-000000000001');
```

### 3. Sett opp innlogging med kode
1. **Authentication → Emails → Templates**: I malene **Magic Link** og **Confirm signup**,
   bytt ut innholdet slik at koden vises, for eksempel:
   ```html
   <h2>Din innloggingskode til Delekassa</h2>
   <p style="font-size:28px;letter-spacing:6px"><b>{{ .Token }}</b></p>
   <p>Koden er gyldig i en time.</p>
   ```
   (Appen bruker koden i stedet for lenke. Det fungerer best når appen er installert på hjemskjermen.)
2. **E-postutsending (viktig):** Supabase sin innebygde e-posttjeneste sender bare til
   medlemmer av Supabase-organisasjonen, og bare noen få e-poster i timen. Velg ett av alternativene:
   - **Anbefalt:** Sett opp egen SMTP under **Authentication → Emails → SMTP Settings**,
     for eksempel med Resend eller Brevo. Begge har gratisnivå. Dette krever et domene du eier, eller domenet som tjenesten tilbyr.
   - **Enklest:** Inviter husholdningens medlemmer som medlemmer av Supabase-organisasjonen
     (**Organization → Team**). Begrensningen på antall e-poster i timen gjelder fortsatt.
3. La **Allow new users to sign up** være på. Databasen blokkerer selv alle e-poster som ikke
   står i `allowed_emails`. Sjekk at **anonymous sign-ins** er av (det er standard).

### 4. Kjør lokalt (valgfritt)
1. Kopier `.env.example` til `.env.local`.
2. Fyll inn **Project URL** og **anon/publishable key** fra **Project Settings → API**.
   Disse nøklene er ment å være offentlige. Tilgangen styres av RLS.
   **Bruk aldri `service_role`-/secret-nøkkelen i appen.**
3. Kjør `npm install` og deretter `npm run dev`, og åpne <http://localhost:3000>.

### 5. Publiser på nett (Vercel, gratis)
1. Legg koden i et **privat** GitHub-repo:
   ```powershell
   git init; git add .; git commit -m "Delekassa"
   ```
   Opprett deretter repoet på GitHub og push.
2. Gå til <https://vercel.com> → **Add New → Project** → importer repoet.
3. Under **Environment Variables** legger du inn `NEXT_PUBLIC_SUPABASE_URL` og `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Trykk **Deploy**. Du får en adresse som `delekassa-xxx.vercel.app`.
5. I Supabase: **Authentication → URL Configuration → Site URL** = Vercel-adressen.

### 6. Installer på telefonene
- **iPhone:** Åpne adressen i Safari → Del → **Legg til på Hjem-skjerm**.
- **Android:** Åpne i Chrome → ⋮ → **Installer app**.

Hvert medlem logger inn én gang med e-postkoden. Økten fornyes automatisk, så man forblir innlogget.

### 7. Drift
- **Backup:** Gratisnivået hos Supabase har ingen nedlastbar backup. Ta en **CSV-eksport** under *Mer*
  med jevne mellomrom, eller oppgrader til Pro-planen for daglig backup.
- **Pause:** Gratisprosjekter settes på pause etter 7 dager uten aktivitet. Vanlig bruk hindrer
  dette, og et prosjekt på pause kan startes igjen fra Supabase-dashbordet.
- **Fjerne et medlem:** Slett brukeren under **Authentication → Users**, og fjern e-posten fra `allowed_emails`.

---

## Sikkerhet

- Bare inviterte kan logge inn. En trigger på `auth.users` avviser alle andre e-poster.
- **RLS på alle tabeller:** Du ser bare data i grupper du er medlem av. Dette gjelder selv om noen
  bruker API-nøkkelen direkte. Det er testet i `tests/db.test.mjs`.
- Kvitteringer ligger i en privat lagringsbøtte og vises bare via signerte lenker som utløper etter 5 minutter.
- Utlegg lagres med validering i databasen: Summen av andelene må være lik beløpet, og alle deltakere må være medlemmer.
- Sikkerhetsheadere er satt i `next.config.ts`: CSP, ingen innramming, `no-referrer` og `noindex`.
- Service workeren cacher ikke private data.

## Utvikling

```powershell
npm run dev        # utviklingsserver (demomodus uten .env.local)
npm test           # enhetstester (fordeling, saldo, gjeld) + databasetester (RLS)
npm run lint
npm run build
npm run icons      # lag appikonene på nytt fra SVG
```

| Mappe | Innhold |
|---|---|
| `supabase/migrations/` | Databaseskjema, RLS og funksjoner |
| `src/lib/api/` | Datalag: `supabase-api.ts` (ekte) og `demo-api.ts` (lokalt) |
| `src/lib/balances.ts` | Saldo og forenkling av gjeld |
| `src/lib/split.ts`, `money.ts` | Fordeling i øre uten avrundingsfeil |
| `src/app/*` | Skjermbildene |

## Mulige videre steg
- Innlogging med passkey (Face ID) i tillegg til e-postkode
- Push-varsel når noen registrerer et utlegg som gjelder deg
- Kvitteringsskanning som leser beløp og butikk automatisk
