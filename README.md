# Living Galaxy — Campaign Command v0.1.0

Een zelfstandige Nederlandse/Engelse webapp voor een permanente tabletop
space-opera-campagne, ontworpen voor zelfhosting. Compatibel met elke eigen
campagnetijdlijn; officiële spelregels blijven extern. Onafhankelijk fanproject,
niet verbonden aan een uitgever. Geen gekopieerde regelboekteksten of artwork.

## In deze versie

- React 19 + TypeScript frontend, Express API, MariaDB en Socket.IO.
- Donker marineblauw/zwart/goud dashboard met mobiele layout.
- Administrator maakt accounts en meerdere gescheiden campagnes aan.
- Rollen per campagne: GM, assistent-GM, speler, toeschouwer.
- Campagnenaam, omschrijving, tijdperk, datum, locatie, hoofdstuk en credits.
- Campagnelog met GM-only notities, realtime verversing van openbare wijzigingen.
- Ledenbeheer, accountlijst, wachtwoord wijzigen, taalvoorkeur.
- Scrypt-wachtwoordhashes, gehashte sessietokens, HttpOnly/SameSite-cookies,
  origin-controle, begrensde loginpogingen, SQL-parameters en server-side RBAC.
- Genummerde database-migraties; modulaire uitbreidingsregistratie.

## Installatie

Node.js 22, npm, MariaDB 10.11+ (11.4 aanbevolen). Maak een lege database en
een afzonderlijke gebruiker met rechten op uitsluitend die database (in
Pterodactyl via het menu Databases).

```bash
cp .env.example .env
# Pas .env aan: database, APP_ORIGIN en bootstrap administrator.
chmod 600 .env
npm ci --include=dev
npm run build
npm start
```

Open http://localhost:3000 (of de ingestelde origin). De server bindt
0.0.0.0 en serveert de React-build en API op dezelfde poort. Gebruik bij
publieke hosting altijd HTTPS en COOKIE_SECURE=true. APP_ORIGIN moet
exact overeenkomen met het browseradres (inclusief poort indien nodig).
ADMIN_PASSWORD minimaal 12 tekens, kies een uniek sterk wachtwoord.
Accounts worden niet publiek geregistreerd. De beheerder maakt accounts
aan en deelt tijdelijke wachtwoorden via een veilig kanaal. Gebruikers kunnen
het wachtwoord wijzigen; hierbij vervallen alle bestaande sessies.

Zie [Pterodactyl-installatie](deploy/PTERODACTYL.md) voor de hostingopzet.
De optionele compose-file kan een lokale database starten:
`docker compose --env-file .env -f deploy/compose.yaml up -d`
(voeg DB_ROOT_PASSWORD toe aan .env).

## Eerste campagne

1. Log in als administrator.
2. Maak een campagne met zelfgekozen naam, tijdperk en galactische datum.
   Het formulier bevat bewerkbare startvoorstellen voor een alternatieve
   Star Wars-tijdlijn in 19 BBY.
3. Maak spelersaccounts via Accounts en voeg ze via Deelnemers toe aan
   een campagne. Geef minimaal één account de rol GM indien je het
   campagnebeheer wilt delegeren.
4. Voeg gebeurtenissen aan het campagnelog toe. GM-only notities zijn
   alleen zichtbaar voor beheerders, GM's en assistent-GM's.
5. Kies een andere campagne via de selector. Data blijven gescheiden.

## Rechten

| Actie | Admin | GM | Assistent-GM | Speler | Toeschouwer |
|---|---|---|---|---|---|
| Alle campagnes bekijken | Ja | Nee | Nee | Nee | Nee |
| Toegewezen campagne bekijken | Ja | Ja | Ja | Ja | Ja |
| Campagne aanmaken / accounts aanmaken | Ja | Nee | Nee | Nee | Nee |
| Campagne wijzigen / log schrijven | Ja | Ja | Ja | Nee | Nee |
| GM-only log lezen | Ja | Ja | Ja | Nee | Nee |
| Deelnemers beheren | Ja | Ja* | Nee | Nee | Nee |
| GM aanstellen | Ja | Nee | Nee | Nee | Nee |

*GM mag geen andere GM of administrator wijzigen/verwijderen. Speler en
toeschouwer zijn in v0.1 beide read-only; eigen personages volgen in v0.2.
Administrator is een globale rol en kan in deze versie niet via de UI
aan anderen worden verleend.

## Back-up en updates

Back-up vóór iedere upgrade en regelmatig tijdens gebruik. Gebruik
bijvoorbeeld `mariadb-dump --single-transaction -h HOST -u USER -p DB > backup.sql`
met het echte databaseadres. Bewaar dumps versleuteld buiten de server.
Herstel op een aparte database om de back-up te testen. Bewaar .env veilig
en apart; zet geen wachtwoorden of dumps in Git. Migraties zijn
voorwaarts gericht. De eerste migratie is herstartbaar; DDL in MariaDB
is niet volledig transactioneel. Herstel een geteste backup bij problemen.

## Ontwikkeling

```bash
npm ci
npm test
npm run build
```

Voor Vite hot reload: verander APP_ORIGIN tijdelijk naar
http://localhost:5173, zet COOKIE_SECURE=false, start `npm run dev`
en in een tweede terminal `npm run client`. Backend PORT=3000.
API-health: GET /api/health (controleert database).

## Architectuur en roadmap

- src/shared: datatypes, autorisatiefuncties, versieregister modules.
- src/server: HTTP API, sessiebeheer, realtime events, database/migraties.
- src/client: React UI, taalvoorkeur, realtime dashboard.
- migrations: geordende SQL-bestanden. Nieuwe versies voegen migraties toe.
- tests: password/session- en rollenunit-tests; integration smoke-test in
  tests/smoke.mjs (met een aparte testdatabase, niet productie).

De modulelijst is een roadmap, niet een verzameling werkende modules.
v0.2 personages en dobbelstenen; v0.3 inventaris en bankieren; v0.4 kaart
en schepen; v0.5 missies, facties en reputatie; v0.6 economie en handel;
v0.7 bedrijven en personeel; v0.8 uitgebreide wereldtijdlijn en nieuws;
v0.9 huisregels, GM-tools en back-ups; v2.x stations, kolonies, vloot,
politiek, oorlog, onderzoek en crafting; v3.0 nalatenschap.
De campagnekas is voorlopig handmatig beheer, geen transactiesysteem.
Het log toont de laatste 50 toegestane items; de volledige geschiedenis
blijft in de database. Geen automatische tijdlijnsimulatie, PWA/offline
of volledige automatische backup in v0.1.
