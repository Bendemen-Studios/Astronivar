# Astronivar — Campaign Command v0.22.0

Een zelfstandige Nederlandse/Engelse webapp voor een permanente tabletop
space-opera-campagne, ontworpen voor zelfhosting. Compatibel met elke eigen
campagnetijdlijn; officiële spelregels blijven extern. Een oorspronkelijk sciencefiction-universum met eigen facties, locaties en catalogus.

## v0.22.0 — Galactic Intelligence & Espionage

Open **Galaxy → Galactic Intelligence & Espionage**. Establish a government agency (100 × new level, max 3), recruit active government characters (50 credits, max 12), and upgrade counter-intelligence (75 × new level, max 3). The state treasury is funded through existing political taxes. The GM manages the module in manual mode; eligible automatic leaders manage their own agency and own recruited characters.

- Recon (60 cr) reports a snapshot of government resources, stability, visible territory count, fleet affiliations and counter level. Sabotage (100 cr, active war only) reduces stability by 3. Influence (80 cr) increases bilateral relations by 5. All are abstract fictional game actions.
- Server rolls d20 + agency level against DC 12 + twice target counter level. A separate detection d20 + twice counter level at least the mission total exposes the agent and lowers relations by 10 once. One operation per agency and agent per UTC date, costs apply even on failure.
- Counter-intelligence sweep (40 cr, once daily, counter level ≥1) tests d20 + twice counter level against 14 + launch agency level of the oldest unexposed incoming operation from the last seven UTC dates.
- Confidential backchannels can be accepted (+5 relations), rejected or withdrawn without forming a treaty. Classified documents can be shared, revoked and deleted. The GM and current authorized leaders see their government records; defenders see exposed agents only. No private records go to AI or public event logs. Public treasury/stability/relation changes are visible.
- Campaign access, shared revision and locked politics transaction protect writes. No new database migration; older campaigns initialize lazily. Operation/sweep histories are bounded.
- Gifting is now exclusively on the platform Admin Dashboard; both gift cards are removed from ordinary campaign settings. Existing effective tiers and purchase protection remain unchanged. Non-platform-admin users cannot navigate to the admin page.
- Bilingual encrypted Core rulebooks 1.5 include the new mechanics.

## v0.21.0 — Galactic Warfare

Open **Galaxy → Galactic Warfare**. Declare a government conflict (end any protective alliance, neutrality or peace treaty first); inspect the territory map, war records and operation results. Manual mode is GM-managed. In eligible automatic mode, leaders can command their own affiliated operational fleets; a contested assault must be resolved by the GM or the defending leader commanding the selected defending fleet. Unopposed assaults may be resolved by their initiating leader.

- Fortify controlled visible sites to level 3, at 150 × new level credits from the state treasury; each level adds 3 to defense.
- Blockade an enemy market with a present operational affiliated fleet, costing one fuel per vessel and lasting until the UTC date ends while that fleet remains present. Only members of the targeted government are blocked; the campaign treasury exception remains.
- Propose and resolve territorial assaults. Fleet power is the sum of 2 + min(3, floor(hull/5)) + min(2, floor(shield/5)) per ship. Attack is d20 + attacker power; defense is d20 + defender power (2 without a defending fleet) + 3 per fortification level. A tie favors defense.
- Every participating ship uses one fuel and receives 1 damage on victory or 2 on defeat, shield first. Zero hull disables the ship rather than destroying it. Each vessel has one warfare operation per UTC date, separate from ordinary missions/service. Capture transfers political control only (20 site maximum), removes fortification, and shifts stability +2/-5.
- Peace requires agreement; surrender ends a war immediately. Both cancel pending operations and blockades and retain current territory boundaries. The existing politics state stores all warfare records and shares its revision/transaction; no new DB schema migration. No autonomous declaration or irreversible character/asset transfer.
- Core rulebooks 1.4 include the new mechanics in English and Dutch. Includes the preceding Admin Dashboard 0.20.1.

## v0.20.1 — Admin dashboard

Platform administrators can open **Admin dashboard** in the sidebar, independent of the selected campaign. The overview lists all campaigns with their effective plan, verified paid entitlement, active gift, members and live-session state; filter or search by campaign or owner. Gifting reuses the existing admin-only audited grant transactions (no Mollie payment changes). Separate tabs contain account creation/search, donation and legacy subscription administration, commercial license export, privacy/safety and server diagnostics. No database migration or Core rulebook change is required.

For the domain move and coturn TLS, see [Astronivar domain and TURN deployment](deploy/DOMAIN-TURN.md).

## v0.20.0 — Galactic Politics & Diplomacy

Open **Galaxy → Galactic Politics & Diplomacy**. Found governments with republic, council or monarchy rules; link original campaign factions, appoint or elect leaders, claim visible territories, affiliate eligible fleets and inspect the political map. Each government has its own council, stability, treasury and laws. Council ballots last 1–168 hours and are counted once per eligible account.

- Alliances, trade, neutrality and peace require acceptance; unilateral embargoes block relevant members from buying or selling at controlled markets. Other treaties are narrative agreements, not price or combat modifiers.
- Approved taxes (0–25%) transfer a portion of positive daily property profit to the state treasury. Subsidies debit that treasury and credit an eligible local holding owner. Ownership is unchanged.
- Manual campaigns are GM-managed; in eligible automatic campaigns players may lead governments through their own active characters and claim a territory with an owned holding once per UTC day. The GM appoints other players to councils.
- Daily political simulation resolves expired ballots and changes stability and relations. NPC leaders use bounded rule-based diplomatic decisions; optional local Ollama describes the resulting news without modifying game state. Automatic mode requires an eligible campaign plan.
- Migration 032 is additive. Core rulebooks 1.3 cover the new rules in English and Dutch.

## v0.19.0 — Galactic Fleets

Open **Galaxy → Galactic Fleets** to establish a named fleet of 1–12 existing ships, up to 50 active fleets per campaign. Assign an active commander aboard and a distinct active crew member to each vessel. All ships must share a visible location and cannot be in active space battles. A ship belongs to at most one fleet; disbanding retains the ships. Existing single-ship controls remain available.

- **Travel:** move the fleet together along an active visible route; each ship spends its own route fuel. Ship travel history and encounters remain integrated.
- **Daily missions:** each vessel contributes one fuel to a Leadership d20 check: patrol DC 12 / 40 cr, transport DC 10 / 30 cr, escort DC 15 / 60 cr or survey DC 14 / 50 cr per ship on success. Failure consumes fuel without reward. The GM can record a physical d20.
- **Service:** at a visible planet or station, spend 25 cr per ship for +1 hull and +2 fuel, capped by maxima; zero-hull ships require ordinary ship repair first. One mission and one service per vessel per UTC date, including after disbanding.
- **Permissions & funding:** GMs manage fleets in manual mode; eligible automatic-mode players can operate fleets of solely their own active-character-owned ships, funded by the active commander’s wallet. Shared treasury fleets are GM-controlled. Paused automatic campaigns cannot mutate fleets.
- Fleet operations use campaign transactions and revision checks; mission rewards and service charges appear in Banking. Migration 031 is additive. Core rulebooks 1.2 document the fleet rules.

## v0.18.1 — Astronivar Galactic Atlas
Both Nexus and custom campaigns automatically receive an original editable map with 60 named locations across six regions (25 planets, 10 moons, 13 stations, 7 systems, 5 other sites) and 74 bidirectional travel routes. A distinct campaign starting name adds one location and connecting route. Custom campaigns still retain their own lore and factions and never automatically enter Nexus multiplayer. Existing empty maps are seeded at startup; populated maps are preserved and GMs can use **Galaxy map → Add default atlas** to add missing names/routes without overwriting existing records. Existing hidden or archived locations are not revealed. Search, region/type filters and compact map labels keep large maps usable. The bundled ship, vehicle and item templates are original, with no imported external franchise data; user imports remain campaign-local and must be owned or lawfully licensed. The map is a platform feature and does not change Core licensing or the encrypted PDF release.

## v0.17.1 — Complimentary campaign plans
Platform administrators can select any campaign and use Campaign Management → Game mode & invites → Complimentary campaign plan to grant a paid tier without a Mollie transaction. Choose unlimited duration or a fixed term, replace or revoke the grant, and review the audit history. Existing verified paid entitlements are never lowered by a grant; the higher of the active gift and actual paid tier applies. On expiry or revocation, the campaign falls back to its paid tier or Free. No characters or campaign data are deleted; automatic mode pauses if no eligible tier remains. Existing paid subscriptions and pending checkouts are not cancelled automatically. Migration 029 is additive.

## v0.17.0 — GM Toolkit & Custom House Rules
Campaign management now includes public house rules, editable difficulty presets (1–40), optional natural 1/20 outcomes, and GM-only session agenda, private preparation notes and checklist. Rules are applied by the server to freeform d20 and character skill checks, including physical rolls. Fixed combat, economy and progression mechanics are unchanged. Only public rules enter the AI GM context; editing is revision-checked and requires GM privileges.

Monthly campaign subscriptions are restored separately from donations and Core licensing. Free: 2 players; Adventure (EUR 3.50/month): 4; Voyager (EUR 7.50): 8 + optional AI; Navigator (EUR 12.50): 12 + optional AI; Constellation (EUR 20): 18 + optional AI. One GM per campaign, VAT included, joining remains free. Existing over-cap players keep their data but may become spectators; automatic mode pauses when no qualifying paid tier is active. The owner can select manual mode. Previously cancelled subscriptions will never renew automatically; new consent and checkout are required. Existing paid entitlement lasts through its verified expiry.

Migration 027 disables renewal authorization for historical attempts; migration 028 creates the toolkit table. Enable new checkout explicitly with `MOLLIE_ENABLE_CAMPAIGN_SUBSCRIPTIONS=true` in .env. Live checkout also needs `MOLLIE_ENABLE_LIVE=true`, a live Mollie profile with recurring payments, public HTTPS APP_ORIGIN, and the legal mail relay (`LEGAL_MAIL_FROM`, `LEGAL_SENDMAIL_PATH`). Use a separate staging database with a test key and `MOLLIE_ALLOW_TEST=true` first. Test first/renewal payments, cancellations, refund and withdrawal before accepting live payments. The legacy shutdown queue still processes previous cancellations independently; never switch provider mode on a production database. The encrypted PDF procedure is unchanged.

## v0.16.0 — Universe Builder
Choose Astronivar Nexus or Astronivar Core when creating a campaign. Core campaigns define their own name, premise, technology and tone, begin with no seeded factions, use neutral starter locations and catalog templates, and provide custom public lore to the AI GM. GMs can revise the setting with conflict detection; players read it. Setting kind is fixed to prevent accidental continuity changes. The existing faction, atlas, NPC and story editors remain campaign-local.

Core multiplayer remains opt-in: share a unique continuity code with another Core campaign to make alliances and expeditions possible. Nexus multiplayer and Global Missions remain in Nexus; public monthly Meet & Play remains independently accessible. Existing campaigns default to Nexus via additive MariaDB migration 026. Free gameplay and the separate IP licensing and encrypted PDF distribution are unchanged. Core world-building on this platform does not grant external commercial rights.

## v0.15.8 — Automatic encrypted rulebook updates
The public repository contains only encrypted rulebook payloads (RSA-OAEP SHA-256 wraps a random AES-256-GCM key per PDF). The private recipient key is delivered separately, never committed. Install it once as `/etc/astronivar/rulebooks-private.pem` with owner-only permissions (0600); keep a secure offline backup. Use `ASTRONIVAR_RULEBOOK_KEY_FILE` for a different absolute key path. `ASTRONIVAR_RULEBOOK_DIR` must be a non-webroot absolute directory, readable by the PM2 app account. Run `bash deploy/update-vps.sh`. On the first transition from v0.15.7, also run `node --env-file-if-exists=.env deploy/rulebooks.mjs install` once because the previous version of the script may already be running. Subsequent VPS updates install the encrypted release automatically.

Both books are authenticated before any switch. The previous PDFs remain if decryption fails; the application restarts even if the PDF step fails. A missing key produces a warning and leaves manually installed PDFs intact. Installed releases live in private `versions/` folders and a single atomic `current` pointer selects the active pair; older versions are retained for rollback. The server falls back to the manually installed v0.15.7 files only when no release pointer exists.

To publish a new edition, run `node deploy/rulebooks.mjs pack core-1.1 /private/EN.pdf /private/NL.pdf` from the repository. Commit the encrypted manifest and chunks only, including removals of obsolete chunks. The checked-in public key is all the packer needs. The private key is not required for packaging. This protects the raw PDFs from public GitHub access, but an authorized person can still redistribute downloaded files; it is not DRM. Treat the main branch as trusted deployment code. Never publish the private key or expose the private PDF directory through your webserver.

## v0.15.7 — Astronivar Core rulebooks
The licenses page provides English and Dutch PDF downloads for accounts with an accepted Free license or valid commercial license. The PDFs are separately delivered to the owner, not committed to this public repository. Install the two files `Astronivar-Core-Rulebook-EN.pdf` and `Astronivar-Core-Regelboek-NL.pdf` in `/var/lib/astronivar/rulebooks` (or set `ASTRONIVAR_RULEBOOK_DIR` to an absolute private directory). Ensure the PM2 process account can read the files; do not put them inside dist/client or expose that directory through Nginx. Downloads are authenticated and not cached. No database migration is needed. Missing PDFs are shown as unavailable.

## v0.15.6 — Indie licensing
Indie Basic EUR 80/year excl. VAT (EUR 96.80 incl.) and Indie Advanced EUR 120/year excl. VAT (EUR 145.20 incl.) use the existing separate Mollie annual license flow. Independent creators or teams of up to five people must declare no more than EUR 5,000 aggregate Core-related revenue (excluding VAT) over any rolling twelve months. Basic requires credit; Advanced waives the contractual credit. Both exclude Nexus and source code and prohibit sublicensing and artificial splitting. Online paid checkout remains for Dutch businesses with an adult representative.

Turnover is self-declared; the platform cannot measure external sales. Licensees report loss of eligibility in /licenses; this ends Indie rights, requests cancellation, and enables a full-price standard license after confirmed cancellation. No automatic charge or prorated credit is made. Automated renewal reminders mention the eligibility conditions. Eligibility declaration and report timestamps are included in the admin export. Migration 025 extends existing records without changing previous terms snapshots or payment amounts; existing free acceptances remain valid. Live IP checkout stays separately gated as before.

## v0.15.5 — Astronivar Core & Nexus licenses
Astronivar Core is the original d20 rules layer; Astronivar Nexus is Bendemen's original setting and excluded from licenses. /licenses offers a signed-in noncommercial Free License and a downloadable JSON starter pack. Paid commercial IP rights are separate from free play. Basic costs EUR 800/year excl. VAT (EUR 968 incl. Dutch VAT), Advanced EUR 1,200/year excl. VAT (EUR 1,452 incl. Dutch VAT). Only Advanced waives contractual attribution. Dutch business checkout requires company details and explicit annual renewal consent; international licensing is handled manually.

**Before going live:** review license terms and ownership of downloadable materials, arrange VAT invoices (payment confirmations are not invoices), confirm Mollie recurring payment approval, and configure the existing legal mail relay. Test with MOLLIE_API_KEY=test_... and MOLLIE_ALLOW_TEST=true first. After validating first payment, recurring subscription, cancellation, refund, and renewal in the sandbox, set MOLLIE_ENABLE_IP_LICENSES=true alongside MOLLIE_ENABLE_LIVE=true and the live key. The extra IP-license switch does not enable paid gameplay. Keep the matching key configured to process cancellations and webhooks, even if sales are disabled. The webhook is /api/licenses/webhook. Monitor logs and Mollie dashboard for failed reconciliation. License migration 024 is additive. Business invoices must be issued through your accounting system; payment confirmations and renewal reminders use the legal mail outbox.

## v0.15.4 — Free play & optional donations (historical; superseded by v0.17.0)
All game features are free with no subscription-based player cap. Manual mode still requires one GM and the voice room retains its technical connection limit. No new subscription checkout or recurring subscriptions are created.

Existing subscriptions are queued for cancellation through Mollie after upgrade. Keep the matching original Mollie API key and HTTPS APP_ORIGIN configured until **Accounts → Donations & legacy subscriptions** reports zero pending cancellations; verify in Mollie Dashboard too. The worker retries failed cancellations, and logs their reference. Old payment links may still settle a one-off first payment, but no new renewal is created. Review already charged payments/refunds manually; historical payment records remain.

Public /donate supports one-off voluntary EUR contributions (EUR 1–250) with no game rewards. Requires an 18+ self-declaration. Configure existing MOLLIE_API_KEY and MOLLIE_ALLOW_TEST=true for a sandbox test; for live, use the live profile key and MOLLIE_ENABLE_LIVE=true. APP_ORIGIN must be the public HTTPS address. The new webhook is /api/donations/webhook; payment status is verified server-side. No mail relay is required for voluntary contributions. Check Mollie profile approval for your activity before accepting live donations.

## v0.15.3 — JSX runtime hotfix
- Configure Vite to use the automatic React JSX runtime, matching the TypeScript configuration. Fixes the production browser error `React is not defined` on module navigation.

## v0.15.2 — Navigation resilience
- Isolate rendering failures within each page and the persistent live room; retain navigation with localized retry and recovery.
- Handle missing labels, empty account names, unavailable browser storage and non-JSON API responses; prevent stale HTML from being cached and missing assets from being served as HTML.

## v0.15.1 — Legal, privacy & community safety
- Play from age 16; purchase subscriptions from age 18 (self-declarations, not identity verification).
- Each connected participant opts in to recording; the GM separately confirms consent of everyone at the physical table. Joining remains free and refusing recording does not prevent live play. Withdrawal invalidates recording and deletes audio transcripts, draft and marked derived report.
- Raw audio is not stored by the application; local Ollama processes clips. Notes mask known account names, contact details and common identifiers; the GM must check remaining identifying information. This is redaction, not guaranteed irreversible anonymisation.
- Notes, consent records and marked note-generated reports expire one year after session start; startup and hourly cleanup. Backups and exported copies need separate deletion/rotation. Previously copied reports without an origin marker require manual review.
- Configure `LEGAL_SENDMAIL_PATH` and `LEGAL_MAIL_FROM` before live Mollie purchases; refunds and withdrawal review require administrator follow-up.
- Existing accounts must sign in again to confirm the minimum playing age.

## v0.15.0 — Galactic Empires / Galactic Industries

Open **Economy → Galactic Industries** after creating a company and assigning it
to a visible planet, moon or station. A GM manages industries in manual campaigns;
eligible automatic-mode players can operate their own active character's company.
Automatic mode pauses without an eligible subscription.

- Six purchasable facilities: extraction mines, refineries, component factories,
  commercial estates, colony outposts and orbital facilities. Facilities use
  existing map locations; creating entirely new planetary settlements and stations
  as independent world entities still uses the Galaxy map tools.
- Fixed resource production chains and inventory limits. Manual production or
  opt-in automatic daily production (UTC); no offline catch-up or AI-created
  financial changes. A configurable automatic sale uses the same market limits.
- Local NPC market prices respond to business competition; daily contracts consume
  stock and award credits and commercial influence, which modestly lowers NPC
  purchase prices. Every credit change is recorded in existing business ledgers.
- Alliance trade is an explicitly accepted purchase at a stated total credit price.
  Both campaigns must enable multiplayer, have an accepted alliance and match
  continuity, era and galactic date. The seller's permission and the stock, funds,
  site and subscription are rechecked at purchase; both campaign locks are acquired
  in deterministic order. This represents abstract commercial shipping, not
  physical ship convoys. No real money is exchanged.
- Migration 020 adds industry operations and alliance trade offers only; existing
  business, ship, campaign, event and Mollie data are preserved.
- Run the disposable MariaDB integration script to verify the migration and the
  full two-campaign purchase; never run it on a live database.

## v0.14.2 — Event enrollment, Legacy & privacy
- Registration opens 14 calendar days before each monthly event, at 10:00 Amsterdam time, and closes at the event start. Players can cancel before the start.
- Optional private Legacy links reference the player's own campaign character as the same character, a family member or associate. No campaign stats, timeline, assets or XP change.
- Public bilingual legal pages at /terms, /privacy, /disclaimer, /imprint and /cookies; footer and cookie preferences throughout the app.
- Bendemen’s supplied business address and Virtyx hosting are configured by default. Set `LEGAL_PHONE` in .env and override `LEGAL_ADDRESS` or `LEGAL_HOSTING_PROVIDER` if details change. Confirm retention, processors and contractual information, including applicable withdrawal process and confirmation requirements, before public launch. New self-service registrations record acceptance of the Terms version; existing accounts can continue signing in.
- Consent-gated GA4 defaults to `G-WH2JZC224Y`. Override with `GA4_MEASUREMENT_ID` in .env or set it to an empty value to disable analytics. Disable Enhanced Measurement, Google Signals, advertising features and cross-domain tracking in the Google Analytics property; verify the data stream and consent in a real browser. No analytics is loaded before opt-in. The app deliberately measures only sanitized public paths.
- Migration 019 is additive; existing event registrations, campaigns and billing are retained.

## v0.14.1 — Monthly Meet & Play

Meet & Play is now an independent public event campaign, accessible from the
main sidebar without selecting or joining a private campaign. Any registered
account can join free, once per event, using a temporary fictional alias and
one of four event roles. No private character, ship, location, campaign date,
XP, treasury, subscription, or inventory is read or changed by event gameplay.

The first Sunday of each month at 10:00 Europe/Amsterdam starts a seven-day
event; daily chapters close at 10:00. The server worker runs every 30 seconds.
Ollama generates the opening, three choice scenes, narrative outcomes and
finale from the shared event's story only. Each participant gets one choice
and server d20 per chapter; matching the choice's role adds +3. The most-voted
choice wins (ties: first tied choice); the outcome is successful when at least
half of its voters pass their checks. No votes means no chosen action.
Narration cannot change these server-side results. Optional roleplay notes and
fictional aliases are public to signed-in event viewers, but are never sent to
Ollama. Completed events retain a read-only chronicle and finale.

Uses the existing NOTETAKER_PROVIDER=ollama, OLLAMA_BASE_URL and
OLLAMA_STORY_MODEL (or OLLAMA_SUMMARY_MODEL) configuration; no extra AI service
or paid campaign plan is needed. If Ollama is unavailable or returns invalid
JSON, the event proceeds using original local rules and is visibly labeled
as such. The worker catches up to the current chapter if the VPS was offline,
rather than replaying missed scenes. Migration 018 is additive.

Direct campaign meetup proposals, turns, positions and meeting expeditions
are no longer writable (HTTP 410). Existing history is preserved and may be
viewed through the original multiplayer opt-in access. Alliances, optional
alliance expeditions and weekly Global Missions remain unchanged.

## v0.14.0 — Ships & Exploration

Open Galaxy → Ships → select a ship → Aboard ship. Existing active crew (including
the owning character) start in Crew quarters; move between connected rooms.
Each player controls only their own active crew; the GM can also control unowned
NPC crew and start/advance/end battles without playing a character. A valid
automatic campaign lets assigned crew on the Bridge travel with shared ships.
Travel and edits are blocked while a space battle is active.

Weapons fire (Marksmanship), Bridge evasion/retreat (Piloting), and Engineering
shield restoration use server-generated d20 skill checks. One action per station
per round. The GM advances the enemy round in manual mode; in eligible automatic
mode an active crew member can advance the rule-driven enemy turn. Combat damages
actual shield and hull values; defeat disables the ship without killing crew.
A crew-triggered automatic encounter has a 15-minute cooldown.
Victory grants 3 salvage parts. Repairs consume one salvage part and restore 25%
of maximum hull (40% with Repair drone); four functional upgrades cost 3 parts each.
Manual GMs can provision parts. Legacy free-text upgrades remain unchanged.

Sensors can scan once every 24 hours per ship using one fuel and a Perception d20
check (DC 12); a successful scan creates an original planet and route on the
existing campaign atlas and grants two parts. Scans and some public journeys
generate a pending space event, resolved from the Bridge. A successful discovery
does not move the campaign or change its galactic date.

Multiplayer → accepted alliance → Shared expedition (from v0.14.1). Both public
profiles must be enabled and match continuity, era, date and location. Each campaign contributes one own active crew
member aboard an operational public ship at the rendezvous. Survey, piloting or
engineering checks determine a shared narrative outcome; no private character data,
credits or inventories are exchanged. Manual organizers start expeditions and
can cancel; eligible automatic players can start them. One start per 24 hours per
link; the latest ten past expeditions are retained.

Migration 017 adds separate operation and expedition JSON tables, without
rewriting previous ships, character sheets or subscription data.

## v0.13.0 — Intelligent Universe

Use Story → Intelligent Universe to add public story facts and review the chronicle.
Manual campaigns let their GM generate events and resolve the group's advisory vote.
In an eligible automatic campaign, the GM enables automatic events: voting lasts 24
hours, followed by a 24-hour cooldown. The server worker runs each minute, uses
campaign-local original scenario templates, ignores former members' votes, breaks
ties by the first tied option, and records no intervention if nobody votes.
Consequences are narrative facts, not changes to character stats or credits.
Each new chapter recalls the last outcome. Memory and chronicle retain the latest
50 entries each. The existing AI GM uses public memory, recent outcomes, published
session summaries and recent completed conversations; select a visible NPC to
speak with them. AI actions still require Ollama and an active AI-enabled plan.
No private GM notes are sent to the model. The same AI action quota applies.

Migration 016 adds a campaign-scoped JSON table and optional NPC name to AI turns.
It does not delete or rewrite historical data. Existing VPS update steps apply.

## v0.12.0 — Character & Progression

The Characters screen offers a three-step creation wizard or free-form character creation.
Choose Vanguard, Pathfinder, Engineer, Diplomat or Medic and a specialty skill.
Older characters can opt into structured progression without replacing their health, XP,
custom attributes or notes. Structured skill checks use server-calculated d20 modifiers,
difficulty 1–40, and either physical or digital dice. The specialty adds +2.

Earn 1 level per 100 total XP, up to 20; train each skill up to the lesser of level and
rank 5 for 25 XP times the next rank. GM awards XP through the existing editor.
Claiming a planetary quest reward once also awards 25 XP to active enrolled characters
whose owners contributed to the quest, when structured progression is enabled.
Achievements derive from milestones, training and planetary expeditions.

Equip owned items via Inventory (category Weapon, Armor or Defense); generated encounters
snapshot defense, attack bonus, damage dice and range; Pulse carbine is d8/range 6, other
weapons d6/range 4, unarmed d4/range 1. Armor adds 2 defense, shield adds 1, non-stacking.
Generated encounters persist actual damage on progression sheets; falling to zero adds
one wound (max 3, -1 modifier per wound). Manually created encounters remain independently
managed by the GM. Manual recovery is GM-controlled; eligible automatic parties can rest
once per UTC day outside encounters, restoring half max health (round up), clearing strain
and removing one wound. Automatic generated encounters can be archived by eligible players
once either team is defeated. No character is permanently killed automatically.

Existing SQL schema and deployed configurations are unchanged. XP and managed changes retain
revision checks, ownership and campaign boundaries. There is no new SQL migration.
Custom player ratings remain editable but do not alter structured skill bonuses.
Test on an isolated database before production rollout; refresh browser after upgrading.

## v0.11.3 — Branding cleanup

The active game uses original science-fiction lore and d20 rules. Archived symbol rolls retain their data but are displayed using neutral terminology. The client and API use neutral tier IDs; a server-only storage adapter translates legacy database identifiers for existing subscriptions. No database or deployment settings change.

## v0.11.2 — Astronivar

Living Galaxy has been renamed Astronivar. The existing repository, VPS directory, PM2 process, database credentials, cookie configuration, payment identifiers and deterministic world/mission seeds are deliberately unchanged. Migration 015 renames the default shared continuity in campaign profiles and existing multiplayer links; other campaign timelines and historical records remain unchanged.

## v0.11.1 — Petrovski Industrial

The main corporate antagonist is now Petrovski Industrial. Existing standard faction names and unmodified Drift Consortium descriptions are updated by migration 014. Historical story records and custom assets remain intact.

## v0.11.0 — Galactic World

Open Galactic World, select a planet/station from the atlas, and generate its
12×8 local map. Owners can move their own active character one adjacent tile;
manual groups need GM permission and Automatic groups need an eligible plan.
Fog and secret terrain are projected on the server. GM can reveal/hide cells,
edit site names, NPCs and descriptions, and select the active scene. The
read-only table displays the current public world if no encounter is active.

Each generated world contains seven original sites connected by walkable
terrain. NPC activity changes each UTC day. Local sites link to current
campaign markets, permitted businesses and opted-in campaigns that share the
same continuity, era, date and location. Create cooperative assignments and
NPC contacts; after all objectives are completed, claim the fixed reward once
into campaign treasury (transactional accounting). AI-enabled automatic
campaigns may enrich untouched maps via configured local Ollama; generated
content is validated and cannot grant credits or alter mechanics. If AI fails,
the procedural map remains.

Combat supports d20 initiative and one attack per turn, range, blocked sight,
defense, attack modifier, damage dice, natural 1/20 and critical damage.
Token HP is separate from character sheets. Automatic parties can generate a
site encounter and resolve enemy turns without a human GM (rule-based).
Manual GM can create and edit encounters. Historical direct meetup scenes are
read-only from v0.14.1; the independent monthly Meet & Play replaces them.

Ship travel keeps the previous fuel and travel log; optionally move the party
from its current public departure location (GM or eligible Automatic mode)
and receive a narrative journey event. Travel hours are story-time records,
not a real-time timer. Galactic date stays under campaign control.

Businesses: optional per-business daily revenue and monthly payroll. Turn on
from business settings; no existing company is enabled automatically.
The scheduler posts ledger entries once per UTC day and pays affordable
monthly salaries once per employee/period. Missed revenue days are not
backfilled. Funds cannot go below zero. Existing autonomy, Global Missions,
Mollie, voice/video, legacy and saved data are unchanged.

Migration 013 adds four tables, no changes to old migration files.
Run normal VPS upgrade with the backup script. For an isolated MariaDB 10.11
database, use the test script below (never point it at production):

    DB_NAME=living_galaxy_test DB_USER=testuser DB_PASSWORD=... ADMIN_EMAIL=test@example.com ADMIN_PASSWORD=... bash tests/mariadb-integration.sh

The script builds, runs migrations twice, starts the test API and executes
the integration smoke suite (creates persistent test records).

## v0.10.0 — Living Galaxy: Shared Frontier

- Original universe: The Network Age (342 AC), Veyra Station, six starter
  factions, an original atlas and 44 equipment/vehicle/ship templates.
- Petrovski Industrial is the dominant corporate antagonist.
  Galax Rebellion resists its relay monopoly; the Meridian Compact, Aster
  Research Collective, Drift Consortium and Hearthward Union are independent
  factions. New campaigns receive these editable faction entries.
- D20 is the default check; numeric damage dice and physical rolls are supported.
- Global Missions automatically rotate every Sunday at 10:00 Europe/Amsterdam,
  including daylight saving time. Each week has three objectives; the current
  mission is created on startup and checked every 15 seconds. Manual campaigns
  require GM confirmation; automatic campaigns need contributions from up to
  two active players. 100 points per objective and a 100-point full mission
  bonus; weekly and all-time scores are independent of subscription price.
- Multiplayer is opt-in. The organizer shares an alias and continuity label;
  participating campaigns expose their story era, date, location and scores.
  Alliances require acceptance by both organizers. Direct meetup scenes were
  replaced by the independent monthly Meet & Play in v0.14.1.
- Shared scenes are text-based; the local tabletop remains the main game.
  No automatic transfer of credits, assets or consequences across campaigns.
  Prior campaign records remain intact; review any custom legacy names manually.
- Subscription display names changed, existing internal billing identifiers
  and prices are preserved to avoid invalidating active subscriptions.

## v0.9.0 – Tabletop multiplayer, campaign subscriptions & legacy

New accounts can register and create a free tabletop campaign. The creator
is the GM and can generate/rotate an invite code from Subscription. Joining
is free; any existing playing member can sponsor one monthly campaign plan.
Manual has a human GM; Automatic is available on Voyager and above and
uses Ollama narration, collaborative quests and voting. Built-in dilemmas
remain available if Ollama is offline. The GM can enter player mode only in
Automatic with a free player seat. The GM seat stays reserved.

| Plan | GM | Players | Monthly EUR | AI GM |
|---|---:|---:|---:|---|
| Free | 1 | 2 | 0.00 | No |
| Adventure | 1 | 4 | 3.50 | No |
| Voyager | 1 | 8 | 7.50 | Optional |
| Navigator | 1 | 12 | 12.50 | Optional |
| Constellation | 1 | 18 | 20.00 | Optional |

Existing campaigns start in Manual/Free. No membership or character is
deleted; extra non-admin seats become read-only spectators until a slot is
available. Seats are ordered by account ID; the creator gets priority for
the GM seat. Old autonomous rounds pause and require an eligible plan.
GM/assistant-GM share one GM seat. Spectators do not occupy player seats.
Voice/video remains limited to eight devices; tier caps concern accounts.
The AI does not execute character changes, payments, dice rolls or death.
Party quest contributions are reviewed by the human GM in Manual, and in
Automatic each objective finishes when all currently enrolled active party
members have contributed. No automated rewards.

Legacy is opt-in. Track age, family, social standing, relationships and heir.
Automatic aging uses 365 voting-cycle days per year; manual age can be
edited. Only characters controlled by the same account may be connected
or designated as heirs. Retirement is explicit; inheritance is a one-time,
transactional transfer of credits, inventory, ships and businesses to the
active same-owner heir. No forced births or deaths.

### Mollie monthly billing

Configure a separate staging instance with HTTPS, a test key from Mollie,
and MOLLIE_ALLOW_TEST=true plus MOLLIE_ENABLE_CAMPAIGN_SUBSCRIPTIONS=true. Set APP_ORIGIN to your public HTTPS origin.
The app creates a customer and a first payment on Mollie's hosted checkout;
after the verified paid webhook it creates a monthly subscription. The
webhook is POST /api/billing/mollie/webhook (public HTTPS, form body id).
Status, identity, amount/currency and provider mode are verified directly
with Mollie. Duplicate payment IDs cannot extend access twice. Cancellation
stops renewal; entitlements expire at the end of the paid period. PayPal,
iDEAL/SEPA or cards depend on the merchant's recurring payment methods.
The payer can refresh the first payment and recent renewals from Subscription, and cancel from My Account even after leaving a campaign. No live key is
required for the Free tier. Never switch test and live keys on the same
database. No mid-period upgrades, prorating or self-service refunds yet.
Live checkout additionally requires MOLLIE_ENABLE_LIVE=true. Before going live, validate first and recurring payments, failure, cancellation,
refund/chargeback and duplicate callbacks on staging; configure merchant
receipts, cancellation policy and tax/commercial obligations independently.

## v0.8.1 – International & Stability

English is the default interface language from this version, including new
autonomous scenarios and news. Use the NL/EN button to change the interface
language; the preference is saved locally in the browser. The old language
preference is reset once because earlier versions saved Dutch automatically.
Existing campaigns, history and active dilemmas remain unchanged.

- MariaDB compatibility: migrations 005 and 006 use RTRIM for the indexed
  generated column. Already applied migrations are not reapplied.
- PASSWORD_MIN_LENGTH defaults to 12 and accepts 6–128. This setting applies
  to initial admin, account creation and password changes. A long unique
  password remains recommended, especially for public hosting.
- Administrator: My account → Server diagnostics checks database connectivity,
  Ollama reachability and installed model names, and STUN/TURN configuration.
- Play table → Audio, video & connection test checks media permission and ICE
  candidate gathering. These tests are not a full call or audio transcription
  test; test with two real devices too.

### Standalone VPS maintenance

Requires Node.js 22, MariaDB and PM2 already installed, with the repository
cloned and database and HTTPS proxy configured. Run `bash deploy/install-vps.sh`
after setting .env. To create a database backup, install the MariaDB client
and run `npm run backup`; it writes a private SQL file into backups/ (or
BACKUP_DIR). Never store .env with a public backup. Test restore separately.
Schedule daily backups using the service user's crontab, e.g.:

```cron
0 3 * * * cd /var/www/living-galaxy && /usr/bin/node deploy/backup.mjs
```

Set backup retention separately and monitor disk usage; copy encrypted backups
off the VPS. For future clean Git working trees, `bash deploy/update-vps.sh`
fetches and verifies main before stopping PM2, makes a backup, fast-forwards,
builds and restarts. On failure,
inspect the error before restarting. This script refuses tracked local changes
and assumes the PM2 name living-galaxy (override PM2_NAME).

After the GitHub repository is renamed from Living-Galaxy to Astronivar,
update the existing VPS clone's origin URL once (preserve SSH authentication
if your clone uses SSH):

```bash
cd /var/www/living-galaxy
git remote set-url origin https://github.com/Bendemen-Studios/Astronivar.git
bash deploy/update-vps.sh
```

The previous GitHub URL normally redirects to the renamed repository, but
do not reuse the old repository name for another project.
The VPS directory, PM2 process name, .env, database and backups stay unchanged.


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
- Meerdere personages per speler, NPC's, eigenaarschap, achtergrond,
  zelfgekozen eigenschappen en vaardigheden, gezondheid, belasting, XP en status.
- Server-side dobbelstenen (d2/d4/d6/d8/d10/d12/d20/d100), samengestelde
  formules, individuele resultaten, openbare en GM-worpen, optionele koppeling
  aan een actief personage en bewaarde, gepagineerde worpgeschiedenis.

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
ADMIN_PASSWORD minimaal 12 tekens standaard; kies een uniek sterk wachtwoord. Optioneel PASSWORD_MIN_LENGTH=6 (niet aanbevolen voor openbare servers).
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
   Astronivar-tijdlijn in 342 AC.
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
| Eigen actieve personages maken/bewerken | Ja | Ja | Ja | Ja | Nee |
| Alle personages en NPC's beheren | Ja | Ja | Ja | Nee | Nee |
| XP, eigendom en status wijzigen | Ja | Ja | Ja | Nee | Nee |
| Dobbelstenen gooien | Ja | Ja | Ja | Ja | Nee |
| Openbare worpen bekijken | Ja | Ja | Ja | Ja | Ja |
| Alle GM-worpen bekijken | Ja | Ja | Ja | Nee** | Nee** |
| Credits/items uitgeven en gezamenlijke voorraad beheren | Ja | Ja | Ja | Nee | Nee |
| Eigen actieve rekening en inventaris gebruiken | Ja | Ja | Ja | Ja | Nee |
| Gezamenlijke kas en opslag bekijken | Ja | Ja | Ja | Ja | Ja |
| Zichtbare kaart en routes bekijken | Ja | Ja | Ja | Ja | Ja |
| Kaart en schepen beheren | Ja | Ja | Ja | Nee | Nee |
| Eigen actieve schepen verplaatsen | Ja | Ja | Ja | Ja | Nee |
| GM aanstellen | Ja | Nee | Nee | Nee | Nee |

*GM mag geen andere GM of administrator wijzigen/verwijderen.
**Gebruikers kunnen hun eigen GM-worpen terugzien; andere privéworpen blijven
bij de GM's. Toeschouwers kunnen geen nieuwe worpen doen.
Administrator is een globale rol en kan in deze versie niet via de UI
aan anderen worden verleend.

## Personages en dobbelstenen (v0.2)

Gebruik Personages om een blad aan te maken. Een speler ziet uitsluitend
eigen personages; GM's zien alle bladen in de campagne. Een GM kan een
personage aan een deelnemer koppelen of als NPC zonder eigenaar bewaren.
De GM beheert totaal verdiende XP, beschikbare XP en de status. Spelers
kunnen hun eigen actieve blad, notities en waarden aanpassen. Gepensioneerde
of overleden personages worden bewaard en zijn alleen door een GM te wijzigen.
Een revisienummer voorkomt dat gelijktijdige bewerkingen elkaar overschrijven.
De standaardwaarden 10 gezondheid, 10 maximale belasting en 0 XP zijn
voorstellen, bewerkbare Astronivar-startwaarden.

Gebruik Dobbelstenen en vul bijv. `2d6+1d8-2` in. Ondersteund:
d2, d4, d6, d8, d10, d12, d20, d100; maximaal 50 dobbelstenen per worp
en maximaal 20 termen. De server genereert willekeurige uitkomsten en
slaat de individuele ogen, modifier, totaal, actor en tijd op.
Kies openbaar of "Jij en de GM". De historie toont 50 worpen per pagina.
Een nieuwe live-worp ververst de eerste pagina; eerdere worpen blijven
bewaard en kunnen opnieuw geladen worden. Rollen en campagnetoegang
worden op elke API-aanroep gecontroleerd.

### D20 and physical dice

Astronivar uses 1d20 + a chosen skill modifier against a difficulty class
(DC 10 easy, 15 standard, 20 hard). The GM or AI GM interprets the outcome.
Other numeric dice remain available for damage and other effects. Physical
rolls are entered in formula order and marked manual; the server does not
fabricate results. Old symbol rolls remain readable as historical records,
but cannot be created anymore.

### Inventaris en bankieren (v0.3.0)

**Bankieren:** elk personage heeft een eigen creditsrekening die op nul begint.
Bestaande campagnecredits worden behouden en als beginsaldo geregistreerd.
De gedeelde campagnekas blijft zichtbaar voor alle campagneleden; alleen de
GM kan daaruit betalen. De GM kan credits uitgeven, uitgaven registreren en
tussen alle rekeningen overboeken, inclusief NPC's en gearchiveerde personages.
Spelers kunnen vanaf hun eigen actieve personage een uitgave registreren of
naar een ander eigen personage/de campagnekas overboeken. Zij kunnen niet
zelf credits uitgeven of de rekening van een ander beheren. De GM bemiddelt
bij betalingen tussen verschillende spelers.

Alle bedragen zijn gehele credits. De server voorkomt roodstand en een saldo
boven 999.999.999.999 credits. Overboekingen, saldo's en transactielogboeken
worden in één MariaDB-transactie verwerkt met een campagne-rijvergrendeling.
Een uniek aanvraag-ID voorkomt dubbel afboeken bij het herhalen van dezelfde
aanvraag. De historie toont bedragen, rekeningnamen, zichtbare saldi na
transactie, reden, actor en tijd. De oude campagne-instelling is alleen-lezen
voor de kas; alle wijzigingen lopen nu via Bankieren.

**Inventaris:** de GM geeft items uit aan personages/NPC's of de gedeelde
opslag. Elk item heeft een naam, categorie, beschrijving, aantal, uitgerust
aantal en waarde per stuk. Spelers kunnen eigen actieve inventaris gebruiken,
verbruiken, uitrusten en gedeeltelijk overdragen naar eigen actieve personages
of gezamenlijke opslag. Alleen GM's kunnen voorraad en itemgegevens aanpassen,
items uit de gezamenlijke opslag halen of naar andere spelers overdragen.
Lege stapels blijven bewaard en zijn zichtbaar via de filter.
De wijzigingsgeschiedenis legt uitgiftes, aanpassingen, gebruik, uitrusting en
overdrachten vast, inclusief snapshots. Revisienummers voorkomen verouderde
bewerkingen. Andere spelers kunnen geen privé-items of privé-saldi lezen.

De waarde per item is nog informatief: er is geen automatische aankoop,
verkoop of marktsimulatie. De munt is fictieve RPG-valuta.

### Galaxykaart en ruimteschepen (v0.4.0)

**Galaxykaart:** iedere campagne krijgt een onafhankelijke, schematische
kaart. De GM kan locaties (planeten, manen, stations, stelsels en overige),
regionamen, beschrijvingen en coördinaten (0–1000) aanmaken en aanpassen.
Klik tijdens het bewerken op de kaart om de positie vast te leggen.
Locaties kunnen verborgen of gearchiveerd worden. Routes zijn tweerichtings-
verbindingen met een zelfgekozen reistijd in uren en brandstofkosten.
De GM kan routes uitschakelen of geheim houden. Spelers zien alleen de
publieke actieve verbindingen en niet-gearchiveerde locaties.

Gebruik **Startkaart** om 12 originele locatienamen en 13 optionele
voorbeeldverbindingen toe te voegen. De posities, routekeuzes, reisuren en
brandstofwaarden zijn originele schematische voorbeelden, geen officiële
astronomische afstanden of vaste reisregels. Bestaande locaties en
routes worden niet overschreven; verborgen/archief-locaties worden niet
verbonden door de voorbeeldroutes. Alle gegevens zijn bewerkbaar.

De routeplanner kiest op kortste reistijd of laagste brandstofkosten,
met totale tijd/brandstof en gemarkeerde route. Het plannen verandert
geen gegevens. Voer de ritten afzonderlijk uit bij Ruimteschepen.

**Ruimteschepen:** de GM maakt schepen aan met eigen naam, model, eigenaar
of gezamenlijke eigendom, status, locatie, romp, schilden, brandstof,
laadcapaciteit, bemanningscapaciteit, hyperdrive, vrije upgrades en notities.
De GM stelt bemanningsleden en functies in. Personages kunnen meerdere
schepen bezitten; de eigenaar telt alleen mee voor de bemanningscapaciteit
wanneer die expliciet als bemanningslid is toegewezen. Schepen en
bijgevoegde notities zijn zichtbaar voor de GM, de eigenaar (speler),
speler-bemanningsleden en, bij gezamenlijke schepen, alle deelnemers.

Een speler met een actief eigenaarspersonage kan een eigen aangemeerd
of actief schip direct langs een zichtbare, actieve verbinding verplaatsen.
De GM kan alle geschikte schepen verplaatsen. De server valideert
de vertrekplaats, revisie, brandstof en route. Brandstof en locatie
worden atomair aangepast. De log bewaart de reizen en wijzigingen.
Verborgen locaties/routes worden niet getoond in spelerlogboeken.
Beschadigde, buiten dienst gestelde en vernietigde schepen blijven
bewaard en kunnen niet reizen totdat de GM de status aanpast.
Er wordt geen campagnetijd automatisch doorgeschoven. Laadcapaciteit en
upgrades zijn informatieve house-rule velden; geen scheepsinventaris,
automatische combat of officiële scheepsstatistieken in deze versie.

### Update vanaf v0.3.x

Maak een databaseback-up, stop de server, behoud .env, voer uit:

```bash
git pull --ff-only
npm ci --include=dev
npm run build
npm start
```

Migratie 004 voegt vijf tabellen voor locaties, routes, schepen,
bemanning en logboeken toe. Bestaande data blijven in de eerdere tabellen.
De startkaart wordt alleen op verzoek van de GM geïmporteerd.

### Update vanaf v0.2.x

Stop de server, maak eerst een databaseback-up en behoud .env. Werk de
broncode bij, installeer/build en start opnieuw:

```bash
git pull --ff-only
npm ci --include=dev
npm run build
npm start
```

Migratie 003 maakt vier nieuwe tabellen aan en registreert bestaande
campagnekas-saldi als openingsboekingen. Eerdere tabellen en hun data
blijven intact. Er worden geen automatische 500 startcredits per personage
uitgegeven; de GM kan deze toekennen of boeken via de campagnekas.
Controleer de integratietest eerst in een aparte MariaDB-testdatabase.

### Update vanaf v0.1

Stop de server, maak eerst een databasebackup en behoud het bestaande
.env-bestand en de MariaDB-database:

```bash
git pull --ff-only
npm ci --include=dev
npm run build
npm start
```

Migraties 002 en 003 voegen nieuwe tabellen toe en boeken de bestaande
campagnekas als beginsaldo. Migratie 001 wordt niet gewijzigd of opnieuw toegepast.
Gebruik bij voorkeur een aparte testdatabase om de update te verifiëren.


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
Voor de integratietest: start een aparte testserver met een lege testdatabase,
zet ADMIN_EMAIL, ADMIN_PASSWORD en eventueel TEST_ORIGIN in de omgeving, en
voer `node tests/smoke.mjs` uit. Deze test maakt permanente testrecords aan;
voer hem nooit uit op de productiedatabase.

## Architectuur en roadmap

- src/shared: datatypes, autorisatiefuncties, versieregister modules.
- src/server: HTTP API, sessiebeheer, realtime events, database/migraties.
- src/client: React UI, taalvoorkeur, realtime dashboard.
- migrations: geordende SQL-bestanden. Nieuwe versies voegen migraties toe.
- tests: password/session-, rollen-, character- en dice-unit-tests; integration smoke-test in
  tests/smoke.mjs (met een aparte testdatabase, niet productie).

De modulelijst is een roadmap, niet een verzameling werkende modules.
v0.2 personages en dobbelstenen (beschikbaar); v0.3 inventaris en bankieren (beschikbaar); v0.4 kaart
en schepen (beschikbaar); v0.5 missies, facties, NPC’s, gevechten, battlemap, tafelweergave en geschiedenis (beschikbaar); v0.6 economie en handel (beschikbaar);
v0.7 bedrijven en personeel (beschikbaar); v0.8 uitgebreide wereldtijdlijn en nieuws;
v0.9 huisregels, GM-tools en back-ups; v2.x stations, kolonies, vloot,
politiek, oorlog, onderzoek en crafting; v3.0 nalatenschap.
De campagnekas en personages gebruiken een credits-transactielogboek; de markt en automatische aankopen volgen later.
Het log toont de laatste 50 toegestane items; de volledige geschiedenis
blijft in de database. Geen automatische tijdlijnsimulatie, PWA/offline
of volledige automatische backup in v0.4.

## v0.4.1 – Catalogus en hybride speeltafel

De ingebouwde catalogus bevat 12 originele ruimteschepen, 8 voertuigen en
24 items. Selecteren van een sjabloon geeft geen automatisch eigendom of
spelwaarden. Eigen sjablonen kunnen worden geïmporteerd.

### Tijdens het spelen

1. Iedere speler logt in met een eigen account en kiest de campagne.
2. De GM, assistent-GM of beheerder opent **Speeltafel**, voert een titel in
   en start een online, fysieke of hybride sessie.
3. Deelnemers kiezen aan tafel of op afstand. Microfoon/camera zijn opt-in.
   Aan tafel staat ook het ontvangen geluid aanvankelijk uit; gebruik bij
   voorkeur één laptop/tablet met microfoon, camera en geluid voor de groep.
4. Via Dobbelstenen kunnen spelers digitale worpen doen of echte worpen
   invoeren met standaard numerieke dobbelstenen. Openbare worpen verschijnen
   bij alle leden; GM-worpen blijven buiten het openbare overzicht.
5. Tijdens het gesprek kunnen deelnemers hun personage, inventaris en andere
   modules openen zonder de media te beëindigen. De GM sluit de sessie voor
   iedereen; de sessiegegevens blijven bestaan in de database.

### WebRTC voor audio en video

- Gebruik HTTPS (localhost is de ontwikkeluitzondering) en WebSocket-upgrades
  op je bestaande reverse proxy. De applicatie gebruikt dezelfde origin.
- De mediaverbinding is peer-to-peer, zonder ingebouwde opname. De server
  verzorgt authenticatie en signaling via Socket.IO. Netwerkmetadata kan
  zichtbaar zijn voor gesprekspartners. Enkel campagneleden zijn toegelaten.
- Maximaal 8 aangesloten apparaten per gesprek, inclusief de GM en fysieke
  deelnemers. De overige spelers kunnen de campagnefuncties gebruiken zonder
  het gesprek te joinen. Voor veel camera's is een SFU een latere uitbreiding.
- Configureer voor internetverbindingen een eigen STUN/TURN-server, bijvoorbeeld
  coturn. Een directe peerverbinding werkt niet achter ieder NAT/firewall.
  Zonder configuratie wordt alleen geprobeerd direct te verbinden. TURN heeft
  een aparte publieke hostname, certificaat en poorten nodig en verbruikt
  bandbreedte. Configureer coturn met `use-auth-secret` en een unieke
  `static-auth-secret`, en gebruik hetzelfde geheim in de applicatie.
  Gebruik `LIVE_STUN_URL`, `LIVE_TURN_URL` en `LIVE_TURN_SECRET` uit .env.example.
  De app verstrekt tijdelijke TURN-inloggegevens (12 uur) aan aangesloten
  campagneleden; plaats het gedeelde geheim nooit in de frontend.
- Fysiek spelen met online bediening werkt ook via LAN zolang alle apparaten
  de server bereiken. Volledig offline wijzigingen opslaan en later syncen
  is nog niet geïmplementeerd.

Migratie 005 voegt het sessielog toe zonder eerdere tabellen te wijzigen.
Test eerst in een aparte MariaDB-database en met twee echte browsers op
verschillende netwerken; voice/video is afhankelijk van de browser, permissies,
HTTPS en TURN-configuratie. Er is geen externe videodienst nodig.


## v0.5 – Campaign & Battle Table

Migratie 006 voegt vier nieuwe tabellen en een index toe. Maak een databasebackup
voor de upgrade. De bestaande v0.4.1 campagnes, rollen, narratieve worpen,
bankrekeningen, schepen en hybride voice/video blijven behouden.

### Missies, facties en NPC’s

- GM/assistent-GM/beheerder maakt missies met doelen, status, beloningsnotitie
  en geheime notities. Een missie blijft privé tot deze wordt gepubliceerd.
  Voltooien van een missie betaalt geen credits of XP automatisch uit.
- Facties gebruiken een instelbare groepsreputatie van −100 tot +100.
  Veranderingen worden in het campagnelog vastgelegd.
- NPC-register met locatie, affiliatie, toestand, openbare informatie en
  afgeschermde GM-notities. Een NPC-naam kan als tokensjabloon worden gebruikt.
  De eerdere NPC-personagebladen blijven beschikbaar; beide registers zijn
  bewust gescheiden.
- De GM kan records bewerken en definitief verwijderen na bevestiging.
  Historische lognotities blijven bewaard. Revisiecontrole voorkomt
  stil overschrijven van gelijktijdige updates.

### Gevechten en battlemap

1. Open Battlemap en maak een encounter aan (5×5 tot 30×30 vakjes).
2. Voeg maximaal 80 tokens toe. Kies optioneel een actief personage,
   standaard-NPC of een eigen naam, team, initiatief, HP en bewegingsbudget.
3. Schakel terreinmodus in om onbegaanbare vakjes te tekenen. De GM kan
   tokens selecteren en verplaatsen; verborgen tokens zijn alleen voor de GM.
4. Klik op **Initiatief starten** nadat de tokens zijn klaargezet om op
   ronde 1 met het hoogste initiatief te beginnen. Gelijke scores hebben
   een stabiele volgorde. Actieve tokens met 0 HP worden overgeslagen.
5. Spelers verplaatsen alleen hun eigen gekoppelde token op hun beurt.
   De server controleert looproutes, muren, bezette vakjes, bewegingsbudget
   en revisie; alleen orthogonale beweging. Spelers kunnen een actie
   beschrijven en hun beurt beëindigen. De GM beslist over de uitkomst en
   kan altijd doorzetten. Er is geen automatische aanval- of schaderegel.
6. Token-HP is onafhankelijk van het personageblad; de GM kan beide
   afzonderlijk aanpassen. Afgesloten encounters blijven in de geschiedenis.

### Tafelweergave

Open **Tafelweergave** in het menu of vanuit Battlemap, op de TV/tablet
in een afzonderlijk venster. Een campagneaccount moet ingelogd zijn.
Klik Volledig scherm voor fullscreen waar de browser dit ondersteunt.
De browser toont alleen de publiek zichtbare battlemap, initiatief,
actieve missies en openbare digitale/fysieke dobbelsteenresultaten.
Zelfs een GM-account ontvangt via deze endpoint uitsluitend de openbare
projectie. Verborgen tokens en GM-notities worden niet naar het scherm
gestuurd. De normale GM-weergave en voice/video blijven in een apart tabblad.
Voor een fysiek gedeeld apparaat wordt een toeschouwersaccount aanbevolen.
Realtime verversing via Socket.IO, met polling om de 5 seconden als
vangnet. Geen offline synchronisatie.

### Geschiedenis

De module Geschiedenis bevat gepagineerde sessies, verslagen, gevechten
en het campagnelog (30 items per sectie per pagina). De GM schrijft een
verslag, houdt eventueel privénotities bij en kan het verslag publiceren.
Het aantal openbare worpen is berekend op basis van de begintijd/eindtijd
van de sessie. Er wordt geen audio/video opgenomen en verslagen worden
niet automatisch getranscribeerd of gegenereerd.

### Catalogusimport

44 originele ingebouwde referenties. De GM kan daarnaast per campagne tot 5.000 eigen sjablonen
opslaan; maximaal 100 per import. JSON en komma-gescheiden CSV worden
ondersteund, inclusief CSV-aanhalingstekens. Een batch wordt gevalideerd
en transactioneel geïmporteerd; dubbele kind/naam/model-combinaties worden
overgeslagen. Bronlinks zijn optioneel en moeten HTTPS zijn. De app haalt
geen websites automatisch op. Gebruik eigen of gelicentieerde data.

CSV:
```csv
kind,name,category,model,source
item,My scanner,Equipment,,
ship,My freighter,Transport,Prototype,
```

JSON:
```json
[
  {"kind":"item","name":"My scanner","category":"Equipment","model":"","source":""}
]
```

Geïmporteerde sjablonen zijn meteen beschikbaar in de item- en
scheepseditor. Verwijderen van een catalogussjabloon heeft geen effect op
bestaande inventaris of schepen.

### Testen

`npm test` omvat ook schema-validatie, pathfinding, initiatiefvolgorde,
publieke projecties en importparser. `node tests/smoke.mjs` is uitgebreid
met API- en toegangscontrole; voer dit alleen uit tegen een aparte MariaDB
testdatabase. Test voice/video afzonderlijk op echte apparaten met HTTPS/TURN.


## v0.6 – Galactic Economy Update

Open **Economie** of **Handel** (NL/EN). Migratie 007 maakt twee tabellen aan;
oude campagnes blijven behouden. Maak voor een upgrade een databasebackup.

1. Maak locaties en routes in Galaxykaart, en koppel spelers aan actieve
   personages en schepen. De GM kan bestaande locaties gebruiken.
2. Voeg als GM een marktaanbod per locatie toe: naam, categorie, basisprijs,
   voorraad, normale voorraad en optioneel een factie. Kies een grondstofsjabloon
   of eigen goederen. Dezelfde naam en categorie op andere locaties kunnen als
   afzetmarkt dienen. Een zwarte markt kan een apart aanbod hebben.
3. De GM kan een gebeurtenisnotitie, prijsfactor (25–400%), voorraad,
   zichtbaarheid of handelsblokkade instellen. Zwarte markten zijn optioneel
   zichtbaar; verborgen locaties of verborgen facties blijven GM-only.
4. Koop met een eigen actief personage; het moet eigenaar of bemanningslid zijn
   van een actief/aangemeerd schip op de marktlocatie. GM kan die locatie-eis
   omzeilen en de campagnekas gebruiken. Verkoop ongebruikte goederen met exact
   dezelfde naam/categorie uit dezelfde opslag.
5. Vergelijk bestemmingen en bestaande actieve routes in Handel. Reizen gaat
   via Ruimteschepen zoals in v0.4. Er is geen automatische vrachtverplaatsing
   tussen afzonderlijke inventarissen of automatische laadcontrole.
6. Credits, voorraad, inventaris, transactiegeschiedenis en banklog veranderen
   samen in één databasetransactie; een verouderde revisie of prijs wordt
   geweigerd. Spelers zien alleen eigen handelsgeschiedenis; toeschouwers lezen
   openbare aanbiedingen. De verkoopprijs ligt onder de koopprijs. De prijs
   hangt af van schaarste, groepsreputatie, gebeurtenisfactor, markttype en
   handelsvolume. Er is geen automatische dag-/tijdsimulatie: de GM bepaalt
   gebeurtenissen en aanvulling van de marktvoorraad. Zwarte markten zijn een
   markttype; automatische smokkelcontroles en douane zijn nog niet inbegrepen.

### Upgrade op Pterodactyl

Stop de server, maak een databasebackup en werk de bestaande installatie bij:

```bash
git pull --ff-only
npm ci --include=dev
npm run build
npm start
```

Migratie 007 wordt bij het starten toegepast. Gebruik de bestaande .env en
database. Test eerst met een aparte database. `npm test` draait de unit-tests;
`node tests/smoke.mjs` vereist een draaiende geïsoleerde testinstallatie en
ADMIN_EMAIL/ADMIN_PASSWORD. De smoke-test maakt blijvende testrecords aan.


## v0.7 – Business & Workforce / lokale AI-notulen

Migraties 008 en 009 voegen AI-notities, verwerkingsteller, bedrijven,
personeel en bedrijfstransacties toe. Maak een databasebackup en upgrade zoals
eerder beschreven; de migraties draaien bij het opstarten.

### Bedrijven en personeel

- De GM registreert een bedrijf, sector, optionele locatie en eigenaar-personage.
  Spelers zien alleen bedrijven in eigendom van hun eigen personages; GM beheert
  inkomsten, uitgaven, stortingen en opnames.
- Bedrijfskassen hebben hun eigen saldo. Stort of neem op via een bestaande
  campagne-/personagerekening. Bank- en bedrijfsboekingen zijn atomisch.
- Registreer een medewerker (extern of gekoppeld personage), functie, status en
  maandsalaris. Betaal salarissen handmatig per kalendermaand (YYYY-MM).
  Een gekoppeld personage krijgt de credits op zijn rekening; extern personeel
  telt als bedrijfskosten. Dubbele salarisbetalingen per medewerker/maand en
  roodstand worden geweigerd. Geen automatische productie/salarisplanning.
- Sluit een bedrijf om nieuwe inkomsten, kosten en salarisbetalingen te
  blokkeren; resterende credits kunnen nog worden opgenomen. Historie blijft.

### Lokale AI-notulist met Ollama (optioneel)

De app gebruikt Ollama rechtstreeks voor transcriptie én verhaaloverzicht.
Geen Gemini, betaalde API-sleutel of externe transcriptiedienst nodig. Ollama
moet een versie hebben die de documenteerde audio-transcriptie-API
(POST /v1/audio/transcriptions) ondersteunt; controleer dit eerst.
Installeer Ollama op een geschikte CPU/GPU-host en download het lokale model:

```bash
ollama pull gemma4:e2b
```

Zet **op de Ollama-host** de omgevingsvariabele OLLAMA_NO_CLOUD=1 en
herstart Ollama. Houd de API op een privénetwerk; publiceer poort 11434 niet
op internet. Gebruik de lokale variant zonder cloud. Bij Pterodactyl is
127.0.0.1 alleen juist als Ollama in dezelfde netwerknamespace draait.
Kies anders een bereikbare private LAN-/VPN-/Docker-host en beperk toegang
tot de appserver. Zie https://docs.ollama.com/faq en
https://docs.ollama.com/api/audio-transcriptions.

Voeg in de bestaande .env van Astronivar toe:

```dotenv
NOTETAKER_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_AUDIO_MODEL=gemma4:e2b
OLLAMA_SUMMARY_MODEL=gemma4:e2b
NOTETAKER_RPD=120
NOTETAKER_RPM=4
```

De limieten begrenzen lokale inferentieaanvragen per dag/minuut; geen
facturering. Langere verslagen worden samengevat in delen en kosten meerdere
aanvragen. Houd rekening met CPU/GPU-gebruik, RAM en doorlooptijd.
De app weigert cloud-modelnamen en de officiële publieke Ollama-host.
Handmatige notities werken ook zonder Ollama.

1. Open Speeltafel en start een sessie als GM. Kies fysieke microfoon of
   microfoon plus verbonden online audiostreams; gebruik een headset online.
2. Informeer alle deelnemers en bevestig toestemming vóór opname. Een
   statusindicator is zichtbaar voor spelers. Een verandering van online
   deelnemers stopt de opname; vraag opnieuw toestemming. Opname blijft
   actief tijdens navigatie binnen dezelfde campagne; laat het tabblad open.
3. De browser neemt fragmenten van ca. twee minuten op en zet ze om in
   16 kHz mono PCM WAV; de server stuurt ze naar de ingestelde Ollama-host.
   Audio wordt niet als bestand opgeslagen door Astronivar; onverwerkte
   audio is tijdelijk in het browsergeheugen. Transcriptie blijft privé in
   de database. Bij fouten pauzeert de opname; verwerk opnieuw of gooi de
   wachtrij weg. Bij herladen/sluiten gaan nog niet verwerkte clips verloren.
4. Stop opname, wacht op verwerking, beëindig de sessie. Ga naar Geschiedenis
   → AI-notities van die sessie. Voeg zo nodig handmatig tekst toe.
5. Genereer een Nederlandstalig/Engels verhaaloverzicht, controleer en bewerk
   het concept; sla expliciet op als privé-sessieverslag. Alleen via het
   bestaande Verslag bewerken kun je het publiceren voor spelers.
6. Verwijder transcript en concept via AI-notities indien niet meer nodig.
   Een apart opgeslagen verslag blijft bestaan. Ook databaseback-ups kunnen
   deze privégegevens bevatten.

Geen stemidentificatie, gegarandeerd woordelijk transcript, automatische
publicatie of geautomatiseerde missie-/wereldwijzigingen. Opname vereist
HTTPS (of localhost), browserondersteuning en microfoontoestemming.
Test met een echte lokale Ollama-installatie en aparte MariaDB-database.
Verleng waar nodig de proxy-timeout voor langdurige lokale inferentie.

## v0.8 – Autonomous Galaxy

Maak een databaseback-up, installeer de update met npm ci --include=dev
en npm run build en herstart de server. Migratie 010 wordt automatisch toegepast.
Open Autonomous Galaxy als GM, kies 1–168 uur per ronde en start de stemming.
De standaard is 24 uur. Bestaande campagnes starten pas na activering.
Pauzeren bewaart de resterende tijd. Aanpassingen aan duur en AI gelden voor
volgende rondes. De dagteller staat los van de handmatig ingestelde datum.

Een GM kan hier wisselen naar gewone spelersrechten voor die campagne.
Dit wordt gelogd. Globaal accountbeheer blijft beschikbaar voor beheerders.
De GM kan terugwisselen. Elk account met speelrechten kan één stem uitbrengen
en die tot de deadline aanpassen. Alleen het totaal en de eigen keuze zijn
tijdens de stemming zichtbaar. Bij gelijke stand loot de server onder de
koplopers. Zonder stemmen kiest de server willekeurig uit alle drie opties.

Zolang de server draait controleert hij iedere 15 seconden de deadlines.
Na downtime verwerkt hij de verlopen ronde en geeft de volgende de volle tijd.
Elke uitslag maakt een actieve missie en een nieuwsbericht in de tijdlijn.
De gevolgen veranderen welvaart en vertrouwen en waar mogelijk een openbare
marktvoorraad en factiereputatie. Missies blijven open tot de GM ze afrondt.
Salarissen, persoonlijke bezittingen en permanente dood zijn niet geautomatiseerd.

Optionele verhalen gebruiken de Ollama-configuratie van v0.7. Stel desgewenst
OLLAMA_STORY_MODEL in. De app stuurt de laatste twee gepubliceerde verslagen
(de eerste 2500 tekens per verslag), drie eerdere uitslagen, waarden en openbare
locatie-/factienamen naar de ingestelde server. Nieuwe scenario's zijn vanaf v0.8.1 Engels.
Bij uitval of ongeldige uitvoer blijven de ingebouwde dilemma's beschikbaar.
Een reeds uitgebrachte stem vergrendelt de keuzes. De spelregels voeren
uitsluitend de drie vastgelegde effecten uit. Deze AI-aanvragen staan los
van de limieten voor de notulist.

## v0.18.0 — Galactic Stations, Colonies & Property

Open **Economy → Stations, Colonies & Property**. Construct campaign- or character-owned estates (1,500 credits, planet/moon/station), colonies (6,000, planet/moon) and stations (8,500, station marker). Use the Galaxy map to create a compatible visible location first. Existing industrial businesses remain separate. Construction, staffing, upgrades, repairs, net operating income, stock sales and liquidation use the selected wallet and credit ledger.

Each holding starts at level 1, condition 100%, with no staff. Up to 5 workers per level, maximum level 5; hiring costs 100 credits each. Upgrades cost half the original construction price times current level. Repairs cost 20 per condition point. Daily upkeep is 20 × level + 5 × staff; gross income per worker is 9/10/12 for estates/colonies/stations. One cycle per UTC date, no catch-up; funded cycles produce floor(workers/2) resource units (max 1,000 stock), reduce condition by 1, and add two residents per worker in colonies/stations up to 100/50 per level. Unfunded upkeep costs 10 condition and produces nothing; at zero condition no production until repaired. Sell up to 40 units per UTC day at 26 credits for services or 15 for ore. Liquidation archives the holding, clears stock/staff/residents and returns 40% of construction cost. Limit 100 active holdings per campaign.

Manual mode: the GM runs holdings, optionally enabling daily cycles. Automatic mode: an eligible owner may manage their own active character assets; GM manages shared treasury. Expired automatic access, suspended accounts, missing sites or invalid owners pause scheduler processing. No ownership transfers or cross-campaign property sales in this release. Migration 030 is additive. Core rulebooks release core-1.1 contains the bilingual new rules and is installed via the existing encrypted VPS updater.
