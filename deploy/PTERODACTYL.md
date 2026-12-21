# Pterodactyl — Node.js 22

1. Kies een Node.js 22 egg (bijvoorbeeld de generieke Node.js egg), een server
   met minimaal 512 MB RAM voor runtime en bij voorkeur 1–2 GB voor de build.
2. Voeg een poortallocatie toe (bijvoorbeeld 9090). Maak onder Databases een
   MariaDB-database aan, noteer host, poort, naam, gebruiker en wachtwoord.
3. Upload de projectbestanden naar /home/container (niet in een extra map).
   Of clone de GitHub-repository met de clone/install-optie van je egg.
4. Via de installatieconsole of SFTP: kopieer .env.example naar .env en vul in.
   Zet PORT gelijk aan de Pterodactyl-allocatie; APP_ORIGIN op de exacte
   browser-origin (bijv. https://galaxy.example.nl, zonder afsluitende slash).
   Voor HTTPS: COOKIE_SECURE=true en TRUST_PROXY=1 uitsluitend als er precies
   één vertrouwde reverse proxy voor de applicatie zit. Beperk directe toegang
   tot de backendpoort tot die proxy. Voor lokaal HTTP: COOKIE_SECURE=false.
5. Installatiecommando: npm ci --include=dev && npm run build
   Startup-commando: bash deploy/start.sh (of npm start).
   Indien de egg alleen een JavaScript-entrypoint ondersteunt, stel dat in op
   dist/server/server/index.js en voer de build uit tijdens installatie.
6. Start. De eerste startup migreert de database en creëert het eerste
   administratoraccount uit ADMIN_EMAIL, ADMIN_NAME en ADMIN_PASSWORD.
   Log in, maak een campagne en accounts aan. Verwijder daarna het
   ADMIN_PASSWORD uit .env (alleen nodig bij een lege database).
7. Gebruik een HTTPS reverse proxy die WebSocket-upgrades ondersteunt.

Bij updates: backup database, stop server, update bronbestanden (behoud .env),
voer npm ci --include=dev && npm run build uit en start opnieuw. Migraties
worden automatisch uitgevoerd en geregistreerd. Verwijder de database nooit.

## Hybride speeltafel (v0.4.1)
De bestaande Node-poort volstaat voor signaling. Voor voice/video moet de
browser via HTTPS verbinden en moeten WebSocket-upgrades worden doorgestuurd.
Gebruik voor externe deelnemers een afzonderlijke coturn-installatie met
publiek bereikbare relaypoorten en TLS. Vul LIVE_STUN_URL, LIVE_TURN_URL en
LIVE_TURN_SECRET in .env in (zie README). TURN is niet onderdeel van de
Pterodactyl Node-container. Voor bediening zonder media volstaat de bestaande
webappverbinding, ook via LAN. Geen volledige offline synchronisatie.

## v0.5
Geen nieuwe Node-poort of database nodig. Stop de bestaande server, maak
een backup, update de broncode, voer `npm ci --include=dev && npm run build`
uit en start opnieuw. Migratie 006 voegt story-, encounter-, report- en
catalogustabellen toe. Open de tafelweergave via het bestaande HTTPS-domein.
Voor grote groepen blijft de WebRTC-limiet 8 apparaten per gesprek gelden;
de campagnebediening en het publieke tafelscherm gebruiken de bestaande
HTTP/Socket.IO-verbinding en tellen niet mee als ze niet aan het gesprek deelnemen.
