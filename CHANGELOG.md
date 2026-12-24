## 0.23.3 — Licensed Downloads

- Dedicated bilingual /downloads page with license status, Core assets and available English/Dutch rulebooks.
- Licenses page retains checkout and subscription management; downloads have their own navigation and sign-in return.
- Existing server-side license checks remain mandatory; private license responses and downloads are not cached.

## 0.23.2 — Intelligent Galaxy

- Combine Autonomous Galaxy and Intelligent Universe into one bilingual menu and module-directory entry.
- Tabs for story and memory, world simulation and AI Game Master; the world simulation shortcut opens the correct tab.
- Existing campaign data, permissions, AI features and Play Table remain unchanged.

## 0.23.1 — Branding, discovery and campaign cleanup

- Official Astronivar branding, favicon and Apple Touch icon.
- Crawlable English and Dutch introduction pages, canonical URLs, language alternates, social metadata, sitemap and robots.txt.
- Campaign owners and administrators can delete campaigns with explicit confirmation; cancelled paid campaigns wait until the paid term expires and billing evidence is preserved.
- Game masters can delete encounters, finished sessions and campaign log entries.
- Removed the outdated next-expansion card.

# v0.23.0 — Autonomous Game Master & Voice Experience
- Shared AI GM on Play Table and fullscreen table, Dutch/English campaign language, existing continuity and NPC dialogue.
- Optional self-hosted Piper voices and reviewed microphone transcription using local Whisper or existing Ollama.
- One pending turn per campaign and 10-second cooldown; no daily turn cap. Existing campaign entitlements remain intact.
- Additive MariaDB migration; existing turn history and player data preserved.

# v0.22.0 — Galactic Intelligence & Espionage
- Government agencies, agent recruitment, counter-intelligence levels, daily covert operations, detection, and security sweeps.
- Abstract reconnaissance, wartime stability sabotage, influence, confidential proposals and shareable classified dossiers.
- Server-side dice and campaign-revision checks, restricted projections; no secret records are sent to AI or public logs.
- Remove both gifting cards from campaign plans; central admin-only gifting and explicit admin navigation guard.
- English/Dutch Core rulebooks 1.5; no new DB migration.

# v0.21.0 — Galactic Warfare
- Government war declarations, fortifications, market blockades and territorial assaults with fleet resources and damage.
- War logs, victories, peace offers, surrender and political territorial control.
- Campaign access/ownership, revision-checked atomic transactions, one warfare operation per ship/day.
- English/Dutch Core rulebooks 1.4 and the v0.20.1 administration dashboard.

# v0.20.1 — Admin dashboard
- Central platform-admin overview, campaign search/filters, gifting and gift history without changing the existing payment or grant rules.
- Separate account, payments/licenses, privacy/safety and system tabs; server diagnostics show the configured public origin and TURN TLS flag, not credentials.
- Domain migration and coturn TLS deployment instructions; no schema or rulebook update.

# v0.20.0 — Galactic Politics & Diplomacy
- Government forms, councils, elections, laws, political map and territorial control.
- Diplomacy, treaty offers, embargo enforcement, property taxes, state treasuries and subsidies.
- Fleet/faction affiliation, persistent daily political simulation and optional local Ollama news narration.
- Campaign/plan permission checks, revision guards, migration 032 and bilingual Core rulebooks 1.3.

# v0.19.1 — Dashboard rendering fix
- Give campaign page panels distinct React keys so Autonomous Galaxy and Intelligent Universe cannot duplicate the AI Game Master during reconciliation. Render story content first, then a single AI GM panel.
- Replace module version badges with Available and Upcoming groups; only available modules have an Open button.
- Add regression coverage for unique panel keys and module availability.

# v0.19.0 — Galactic Fleets
- Persistent fleet management, ship rosters and commanders, coordinated journeys and daily patrol, transport, escort and survey missions.
- Fleet service, credit ledger integration, per-ship daily limits, campaign isolation and automatic-mode permission checks.
- Dutch/English dashboard and Core rulebooks 1.2, additive migration 031.

# v0.18.1 — Astronivar Galactic Atlas

- 60 editable original default locations and 74 routes for Nexus and custom campaigns, plus campaign-specific start.
- Automatic seed on new campaigns and existing empty maps; additive GM import for populated maps.
- Region/type/search filters, compact map labels, bundled catalog originality regression test.

# v0.18.0 — Galactic Stations, Colonies & Property

- Campaign/character-owned estates, colonies and stations; daily upkeep, staffing, population, condition, stock, credit ledger and liquidation.
- UTC daily automation with role/plan checks and revision guards; additive MariaDB migration 030.
- English/Dutch Core rulebooks 1.1 expanded with holdings, daily economics, GM toolkit and worked examples.

# Changelog
## 0.17.1 — Complimentary campaign plans
- Admin-only campaign gifts, optional expiry, replacement, revocation and audit history.
- Higher of verified paid tier and gift applies; no automatic Mollie charges or cancellation.
- Existing seat checks and AI gates use the effective tier.

## 0.17.0 — GM Toolkit & Custom House Rules
- Add public custom rules, difficulty presets, optional natural 1/20 outcomes, and GM-only session planning/checklist.
- Apply house rules server-side in d20 and skill checks and public AI GM context.
- Restore monthly campaign subscription tiers, free joining, seat limits and paid AI access.
- Require fresh renewal consent for new subscriptions; preserve legacy cancellation queue, donations and IP licenses.
- Additive migrations 027 and 028; live checkout explicitly enabled by the operator.

## 0.16.0 — Universe Builder
- Create independent Core campaigns or retain the Nexus setting.
- GM-editable world guide with revision checks, custom factions and neutral starter atlas/catalog.
- Context-aware AI GM, neutral story and ship encounters, and separated multiplayer continuities.
- Additive MariaDB migration; existing campaigns remain Nexus and their data is preserved.

## 0.15.8 — Encrypted rulebook release updates
- Publish encrypted English and Dutch rulebooks with a public encryption key only.
- VPS setup/update scripts verify and decrypt releases using the separately installed private key.
- Atomically switch both PDFs; preserve the previous release on verification failure.

## 0.15.7 — Core rulebooks
- Add English and Dutch PDF download routes using existing license entitlement checks.
- PDF contents remain outside the public repository and webroot.

## 0.15.6 — Indie licensing
- Add Indie Basic (EUR 80/year excl. VAT) and Indie Advanced (EUR 120/year excl. VAT) for independent creators and teams of up to five with EUR 5,000 rolling annual Core-related revenue.
- Add eligibility declaration, reporting of exceeded limits, cancellation and upgrade path; keep existing contracts and payment prices unchanged.
- Migration 025 extends the license type enum and stores eligibility declarations.

## 0.15.5 — Astronivar Core & Nexus licensing
- Name the d20 system Astronivar Core and the original setting Astronivar Nexus.
- Add public license page, account acceptance records, gated original starter assets and commercial IP licensing via separate annual Mollie subscriptions.
- Free gameplay and donations unchanged. Additive migration 024; live licensing requires explicit configuration and mail relay.

## 0.15.4 — Free play and optional donations
- All campaigns have free access to manual and automatic modes and unlimited player seats. Manual GM and technical limits still apply.
- Disable subscription checkout and new recurring payments. Add durable automatic Mollie cancellation queue for existing subscriptions.
- Add public optional one-off Mollie donations, adult self-declaration, verified payment status and admin totals.
- Additive migration 023 retains billing history.

## 0.15.3 — JSX runtime hotfix
- Fix `React is not defined` in the production bundle by explicitly selecting the automatic JSX runtime in Vite.
- Verify the production bundle does not emit bare classic JSX React references.

## 0.15.2 — Navigation resilience
- Recover from module render errors without losing the sidebar; add per-page retry and overview navigation.
- Guard missing navigation labels and malformed responses; prevent stale HTML and missing asset fallback.

## 0.15.1 — Legal, privacy & community safety
- Free play 16+, subscription purchase 18+ with separate age declarations.
- Per-session opt-in and withdrawal for voice note taking; connected participants must all consent, physical table consent confirmed by GM.
- Redaction of note text and automated one-year deletion of note data and marked derived reports; no raw audio storage.
- Privacy requests, account export, safety reports and appeals, legal mail outbox, purchase contract and withdrawal records.
- Additive migrations 021–022. Existing users must sign in and confirm play age.

## 0.15.0 — Galactic Empires / Galactic Industries
- Six industrial facilities on existing map locations, resource extraction, refining, manufacturing and services.
- Daily manual or background production, capped automatic market sales, competition-driven prices and deterministic supply contracts.
- Commercial influence and atomic, opt-in alliance trade with server-side permission, timeline, inventory and balance checks.
- Additive migration 020, new English/Dutch Economy navigation, unit and disposable MariaDB smoke tests.

## 0.14.2 — Event enrollment, Legacy & privacy
- Mandatory advance registration, free cancellation before monthly event start.
- Private optional Legacy associations, with server-side ownership and membership authorization.
- Five bilingual public legal pages and opt-in GA4 with persistent cookie preferences.
- Additive MariaDB migration 019.

## 0.14.1 — Monthly Meet & Play
- Replace direct campaign meetups with a free, independent public seven-day event each first Sunday at 10:00 Amsterdam time.
- Ollama creates and advances daily d20 group-choice chapters; validated local fallback, event avatars, finale and read-only archives.
- Additive migration 018 isolates event gameplay from private campaigns and subscription limits. Existing meetup history is retained; legacy writes are disabled.

## 0.14.0 — Ships & Exploration
- Interactive six-room ship interiors, persistent crew positions, station-specific d20 checks and bridge piloting in eligible automatic campaigns.
- Persistent space combat with weapons, evasive manoeuvres, shield restoration, retreat and actual hull damage; manual GM or rule-driven enemy rounds.
- Salvage-based hull repairs and four functional upgrades.
- Fuel-consuming daily surveys discover new planets and routes in the existing atlas; travel and scanning produce space events.
- Cooperative expeditions through accepted alliances or Meet & Play links, with timeline/location checks and one contribution per campaign.
- Additive migration 017 preserves existing ships, crew and subscription data.

## 0.13.0 — Intelligent Universe
- Compact collapsible sidebar groups with active navigation and responsive layout.
- Campaign-public memory, published session context and NPC dialogue via the existing Ollama AI GM.
- Original scenario events, manual GM decisions or paid automatic voting, persistent consequences and chapter progression.
- Additive migration 016; automatic events pause without a valid AI-enabled plan.

## 0.12.0 — Character & Progression
- Three-step character creation, five original archetypes, six attributes and eleven d20 skills. Voluntary structured progression for existing characters.
- Levels, server-validated XP training, specialties, achievements, wounds and daily recovery.
- Equipped owned weapons, armor and shields affect generated battle tokens; generated combat persists damage. Completed automatic encounters can be archived without a GM.
- One-time planetary reward grants 25 XP to qualifying active contributors with progression enabled.
- No new database migration; optional data in existing character JSON sheets and existing revision/transaction mechanisms.

## 0.11.3
- Neutral terminology for archived symbol rolls in history, live sessions and shared table display; no change to stored records or d20 play.
- Neutral campaign tier IDs in the client and API; legacy database identifiers remain isolated at the persistence boundary for existing subscriptions.

## 0.11.2
- Rebrand the original tabletop universe, client, AI prompts, and new payment descriptions to Astronivar.
- Preserve existing deployment, database, payment metadata, deterministic seeds, and multiplayer links; migration 015 renames the default shared continuity.

## 0.11.1
- Rename the corporate antagonist to Petrovski Industrial across original lore, the AI GM and bundled ship catalog.
- Migration 014 updates existing faction names and the unmodified Drift Consortium description without deleting campaign data.

## 0.11.0
- Galactic World: persistent planetary maps, terrain, fog, token movement, NPC contacts, site quests and one-time rewards.
- d20 combat attacks, checks, initiative and rule-based automatic enemy turns.
- Shared Meet & Play scene tokens, timeline-aware local presence and party travel events.
- Optional Ollama world enrichment and background revenue/payroll. Additive migration 013.

## 0.10.0
- Original Living Galaxy universe, faction starters, atlas, catalog and tier names.
- D20 default; new symbol-based rolls disabled, historical records retained.
- Automatic weekly Global Missions, weekly and lifetime rankings, opt-in alliances and timeline-aware Meet & Play scenes. Migration 012.

## 0.9.0
- Free account registration, campaign invite codes, five campaign subscription tiers, seat limits and manual/automatic gameplay.
- Mollie checkout and recurring payment webhooks, sandbox configuration, cancellation.
- Collaborative quest participation, shared contributions and AI GM narration.
- Character family, age, social standing, retirement and transactional inheritance. Migration 011.

## 0.8.1
- English by default; Dutch toggle retained; new autonomous dilemmas and mission labels in English.
- MariaDB compatibility for migrations 005 and 006; configurable password minimum and clearer bootstrap errors.
- Admin diagnostics for database, Ollama/models, STUN/TURN and secure cookies; browser media and ICE tests.
- VPS maintenance scripts and scheduled SQL backup instructions.

## 0.8.0
- Autonomous Galaxy met achtergrondrondes, stemmingen, optionele Ollama-scenario’s, nieuws, missies, markt- en factiegevolgen en gelogde spelermodus. Migratie 010.


## 0.7.0
- Bedrijven, bedrijfskassen, eigenaar-personages en vestigingen.
- Personeelsregister, functies, salarissen en handmatige maandbetalingen.
- Atomische financiële boekingen en integratie met bestaande bankrekeningen.
- Optionele lokale Ollama-transcriptie en AI-verhaalnotulist (geen Gemini).
- Privé transcripties, conceptverslagen, expliciete publicatie en verwijdering.
- Migraties 008 en 009, nieuwe unit- en smoke-tests.

## 0.6.0
- Locatiegebonden markten, grondstofsjablonen, dynamische koop- en verkoopprijzen.
- Voorraad, groepsreputatie, prijsfactoren, zwarte markt en GM-blokkades.
- Atomische aankoop/verkoop met banklog, inventaris en handelsgeschiedenis.
- Handelsroutevergelijking via de bestaande galaxykaart en scheepslocaties.
- Migratie 007, toegangs- en revisiecontrole, unit- en smoke-tests.

## 0.5.0
- Missies en quests met doelen, status, beloningsnotitie en GM-notities.
- Facties met groepsreputatie en een apart NPC-register.
- Encounterbeheer met initiatief, rondes, tokens, HP, terrein, acties en beweging.
- Spelers besturen hun eigen tokens; GM kan altijd ingrijpen.
- Public-only fullscreen tafelweergave voor kaart, missies en worpen.
- Sessieverslagen en gepagineerde campagne- en gevechtsgeschiedenis.
- Uitgebreide catalogus (137 ingebouwde referenties), campagnegebonden JSON/CSV-import.
- Migratie 006, revisiecontrole, toegangscontrole en nieuwe tests.

## 0.4.1
- Referentiecatalogus: 36 ruimteschepen, 39 voertuigen en 50 itemsjablonen.
- Zoekbare catalogus en sjabloonselectie in schepen en inventaris.
- GM-beheerde online, fysieke en hybride speelsessies (migratie 005).
- WebRTC voice/video met opt-in media, maximaal 8 apparaten en TURN-configuratie.
- Openbare fysieke/digitale worpen en toegang tot modules tijdens gesprekken.

## 0.4.0
- Interactieve schematische galaxykaart met locaties, regio’s en tweerichtingsroutes.
- Optionele startkaart (12 locaties en 13 bewerkbare voorbeeldroutes).
- Routeplanner voor minimale tijd of brandstof.
- Schepen met eigendom, status, romp, schilden, brandstof, upgrades en bemanning.
- Reizen verplaatsen schepen en verminderen brandstof, met permanent scheepslog.
- GM-only locaties/routes, campagnerestricties, revisiecontrole.
- Migratie 004 voegt vijf tabellen toe.

## 0.3.0
- Personage- en campagnerekeningen, credits uitgeven, uitgaven en overboekingen.
- Transactielogboeken met saldi, idempotente aanvraag-ID’s, voorkoming van roodstand.
- Privé-inventaris en gedeelde opslag, uitgifte, verbruik, uitrusting en gedeeltelijke overdracht.
- Inventarishistorie en revisiecontrole.
- Migratie 003 registreert bestaande kas-saldi en voegt vier tabellen toe.

## 0.2.2
- Historische fysieke symboolworpen registreren met symbooltellers, bijzondere en lege resultaten.
- Fysieke standaarddobbelstenen invoeren met validatie per oog en formule.
- Onderscheid digitaal/handmatig in de geschiedenis; geen migratie nodig.

## 0.2.1
- Historische narratieve dobbeltypen met aparte pool en standaarddobbelstenen als tweede modus.
- Automatische netto-uitkomst en afzonderlijke historische symbooluitkomsten.
- Individuele dobbelresultaten en gedeelde/private historie, compatibel met oude numerieke worpen.
- Geen databasemigratie vereist.

## 0.2.0
- Personagebladen, NPC's, eigenaarschap en eigen waarderingen.
- GM-beheer van XP en status; gepensioneerde/overleden personages blijven bewaard.
- Optimistische revisiecontrole bij wijzigingen.
- Server-side dobbelstenen met standaard dobbelsteennotatie, afzonderlijke ogen,
  modifiers en openbare/GM-worpen; opgeslagen historie met paginering.
- Personages en dobbelstenen beschikbaar in de navigatie en moduleregistratie.
- Nieuwe migratie 002; oude campagnegegevens blijven intact.
- Uitgebreide unit- en smoke-tests.

## 0.1.0
- Accounts, campagnebeheer, rollen, dashboard, campagnelog en Socket.IO.
