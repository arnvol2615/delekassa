# Delekassa

Privat app for å dele utgifter i en husholdning, inspirert av Splitwise. Det skal være raskt å
registrere et utlegg og lett å se hvem som skylder hvem, og dataene skal være skjermet for andre.

Appen er en PWA: Den åpnes i nettleseren og kan legges til på Hjem-skjermen som en vanlig app.

- **Ta appen i bruk:** se [docs/OPPSETT.md](docs/OPPSETT.md)
- **Prøv uten oppsett:** `npm install` og `npm run dev`. Uten Supabase-nøkler starter appen i
  **demomodus** med testdata som bare lagres i nettleseren.

## Hva appen gjør

| Skjerm | Innhold |
|---|---|
| Innlogging | Engangskode eller lenke på e-post. Bare inviterte slipper inn. |
| Oversikt | Saldoen din, hvem som skylder hvem, og siste aktivitet |
| Nytt utlegg | Beløp, beskrivelse, lagre. Kategorien foreslås automatisk. Fordel likt, på beløp, i prosent eller i andeler, og legg ved kvittering. |
| Historikk | Søk og filter, gruppert per måned. Utlegg kan redigeres og slettes. |
| Oppgjør | Forslag med få overføringer, «Merk betalt» og egne betalinger |
| Faste utlegg | Husleie, strøm og lignende registreres hver måned |
| Statistikk | Forbruk per kategori og måned, totalt eller bare din del |
| Mer | Navn, grupper, CSV-eksport og utlogging |

Appen flytter ikke penger. Dere betaler med Vipps eller bank, og registrerer oppgjøret her.

## Teknologi

| Del | Valg |
|---|---|
| Rammeverk | Next.js 16 (App Router) og React 19 |
| Språk | TypeScript |
| Utseende | Tailwind CSS 4 |
| Database | Supabase Postgres med Row Level Security (RLS) |
| Innlogging | Supabase Auth med engangskode på e-post |
| Kvitteringer | Supabase Storage, privat bøtte |
| Drift | Vercel, som publiserer automatisk ved push til `main` |
| Tester | `tsx --test` for logikk og PGlite (Postgres i Node) for databasen |

## Arkitektur

```mermaid
flowchart LR
  subgraph Enhet["Mobil eller PC"]
    UI["Skjermbilder<br/>src/app"] --> State["AppProvider<br/>felles tilstand"]
    State --> Api["Datalag<br/>src/lib/api"]
  end
  GitHub["GitHub<br/>kildekode"] -->|push til main| Vercel["Vercel<br/>bygger og leverer appen"]
  Vercel -->|HTML, CSS og JS| UI
  Api -->|HTTPS| Auth
  Api -->|HTTPS| DB
  Api -->|HTTPS| Storage
  subgraph Supabase
    Auth["Auth"]
    DB[("Postgres med RLS")]
    Storage["Kvitteringer"]
  end
```

**Ingen egen server.** Nettleseren snakker direkte med Supabase. Vercel leverer bare selve appen
og ser aldri utleggene. Tilgangskontrollen ligger derfor i databasen, ikke i appkoden.

**Utskiftbart datalag.** Skjermbildene bruker grensesnittet i `src/lib/api/types.ts`.
`index.ts` velger `supabase-api.ts` når nøklene finnes, og ellers `demo-api.ts`.

**Lagring i én operasjon.** Et utlegg og andelene lagres samlet av databasefunksjonen
`save_expense`. Den avviser utlegg der andelene ikke summerer til beløpet, eller der noen ikke er medlem.

**Beløp i øre.** Alle beløp er heltall i øre. Overskytende øre fordeles, så summen alltid stemmer.

**Saldo beregnes, ikke lagres.** Den regnes ut fra utlegg og oppgjør i `balances.ts`,
som også forenkler gjelden til få overføringer.

**Faste utlegg uten bakgrunnsjobb.** Forfalte utlegg opprettes av `run_due_recurring` når noen åpner appen.

### Datamodell

```mermaid
erDiagram
  profiles ||--o{ group_members : "er med i"
  groups ||--o{ group_members : har
  groups ||--o{ expenses : inneholder
  expenses ||--|{ expense_shares : "fordeles på"
  profiles ||--o{ expense_shares : skylder
  groups ||--o{ settlements : inneholder
  groups ||--o{ recurring_expenses : inneholder
```

I tillegg styrer `allowed_emails` hvem som kan opprette konto, og hvilken gruppe de blir med i.

## Sikkerhet

- **Bare inviterte:** En trigger på `auth.users` avviser e-poster som ikke står i `allowed_emails`.
- **RLS på alle tabeller:** Du ser bare data i grupper du er medlem av, også om noen bruker API-et direkte.
- **Private kvitteringer:** Bildene vises bare via signerte lenker som utløper etter 5 minutter.
- **Sikkerhetsheadere:** Streng CSP, ingen innramming, `no-referrer` og `noindex` i `next.config.ts`.
- **Ingen privat mellomlagring:** Service workeren lagrer ikke utlegg på enheten.
- **Nøkler:** Supabase-adressen og publishable-nøkkelen er ment å være offentlige. `service_role`- og
  secret-nøkler skal aldri brukes i appen eller legges i repoet.

De som administrerer Supabase-prosjektet, har full tilgang til databasen.

## Utvikling

```powershell
npm run dev      # utviklingsserver på http://localhost:3000
npm test         # logikk- og databasetester, inkludert tilgangskontroll
npm run lint
npm run build
npm run icons    # lag appikonene på nytt
```

| Sti | Innhold |
|---|---|
| `src/app/` | Skjermbildene |
| `src/components/` | Felles komponenter og tilstand |
| `src/lib/api/` | Datalaget, ekte og demo |
| `src/lib/` | Saldo, fordeling, beløp, datoer og kategorier |
| `supabase/migrations/` | Databaseskjema, tilgangsregler og funksjoner |
| `tests/` | Logikk- og databasetester |

Et push til `main` går rett i produksjon. Kjør tester og lint først. Endringer i databasen legges
som en ny fil i `supabase/migrations/`, og må kjøres i Supabase for seg.

## Kjente begrensninger

- Appen trenger nett. Uten nett vises bare en enkel melding.
- Gratisversjonen av Supabase har ikke daglig backup, så ta CSV-eksport med jevne mellomrom.
- Tidligere utlegg fordeles ikke på nytt når et nytt medlem kommer til. De må redigeres.
