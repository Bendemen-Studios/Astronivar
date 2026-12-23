# Astronivar.com and secure video chat

Example for Ubuntu/Debian, a PM2-hosted Astronivar instance on port 3000, Nginx as the HTTP reverse proxy and coturn as a system service. Adapt the proxy, paths, service name and public/private IP addresses to the actual setup. Never overwrite the production database, .env or existing certificates. Take a backup before moving domains.

## DNS and website HTTPS

Create DNS records at the domain provider:

| Host | Type | Value |
|---|---|---|
| @ | A | Public IP of the website/reverse proxy |
| www | CNAME | astronivar.com |
| turn | A | Public IP of the coturn server |

Only add AAAA when IPv6 is actually routed and configured. If using a CDN, the TURN record must be DNS-only, since a normal HTTP proxy cannot relay TURN traffic. Choose https://astronivar.com as canonical; redirect www to it. Keep the old hostname's valid HTTPS certificate and proxy existing Mollie webhook POST routes to Astronivar until all pending/recurring payment webhooks are migrated or retired. Do not rely on a redirect for payment callbacks. Existing browser sessions may need a new login.

Add the new hostnames to your current reverse proxy. The website targets http://127.0.0.1:3000 (or the correct application upstream if remote); enable WebSocket upgrades, preserve the Host header and forwarded protocol. For Nginx, inside the HTTPS virtual host:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 120s;
}
```

If Nginx directly serves HTTP and port 80 reaches it, after configuring the names:

```bash
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d astronivar.com -d www.astronivar.com
```

If the proxy is Nginx Proxy Manager, OpenLiteSpeed or another service, use its existing certificate workflow instead. Update the actual Astronivar .env (do not replace other settings):

```dotenv
APP_ORIGIN=https://astronivar.com
COOKIE_SECURE=true
TRUST_PROXY=1
```

TRUST_PROXY=1 assumes exactly one trusted reverse proxy and the Node port is not exposed directly to the internet; adapt to your topology. The origin must match precisely, without a trailing slash. Restart the existing PM2 process and verify:

```bash
pm2 restart living-galaxy --update-env
curl -fsS https://astronivar.com/api/health
```

New Mollie requests use the new origin. Review the existing payment/subscription webhook URLs (campaign billing, donations, commercial licenses); keep the old webhook routes working while migrating. Do not cancel or recreate active subscriptions merely to change domain names.

## TURN TLS certificate

TURN is not HTTP and must listen directly on its public IP/port, not an ordinary reverse proxy. The TURN host must have its own certificate for turn.astronivar.com. If coturn uses a NAT, forward the ports below and configure external-ip=PUBLIC_IP/PRIVATE_IP; do not set that mapping when the public address is directly assigned.

Install packages only if not already present:

```bash
sudo apt install coturn certbot
```

If port 80 is free on the TURN server and DNS points there, obtain a certificate via:

```bash
sudo certbot certonly --standalone -d turn.astronivar.com
```

If the web proxy is on the same host, use its webroot instead: configure an HTTP vhost for turn.astronivar.com serving /.well-known/acme-challenge/ from /var/www/acme, then use sudo certbot certonly --webroot -w /var/www/acme -d turn.astronivar.com. That path must be accessible publicly on port 80; the TURN relay itself is still direct. DNS validation is another option if port 80 is unavailable. Use the existing ACME method for renewals.

For Ubuntu/Debian packages, check the service identity with systemctl show coturn -p User -p Group and getent group turnserver. The commands below assume the service can read group turnserver. If a different group is used, substitute it. Do not make the Let's Encrypt private key world-readable.

```bash
sudo install -d -o root -g turnserver -m 750 /etc/coturn/tls
sudo install -o root -g turnserver -m 640 /etc/letsencrypt/live/turn.astronivar.com/fullchain.pem /etc/coturn/tls/fullchain.pem
sudo install -o root -g turnserver -m 640 /etc/letsencrypt/live/turn.astronivar.com/privkey.pem /etc/coturn/tls/privkey.pem
```

Generate a strong random shared secret locally using openssl rand -hex 32. Use the SAME secret for coturn and Astronivar; do not paste it into logs, Git, chats or the frontend. Merge these options into /etc/turnserver.conf (backup existing config and avoid duplicate directives or a conflicting auth mechanism):

```ini
listening-port=3478
tls-listening-port=5349
realm=turn.astronivar.com
fingerprint
use-auth-secret
static-auth-secret=REPLACE_WITH_RANDOM_SECRET
cert=/etc/coturn/tls/fullchain.pem
pkey=/etc/coturn/tls/privkey.pem
min-port=49160
max-port=49260
no-cli
no-tlsv1
no-tlsv1_1
no-multicast-peers
# Block relay access to local/private services on an Internet-facing TURN server:
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=::1
denied-peer-ip=fc00::-fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff
denied-peer-ip=fe80::-febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff
```

Keep loopback permissions disabled. Review additional host-specific management/internal addresses and restrict them. Secure the configuration that contains the secret to the service user/group. If UFW is already used, allow the following on the TURN host (also allow on any external firewall or NAT). Do not enable a new firewall remotely without preserving SSH access.

```bash
sudo ufw allow 3478/udp
sudo ufw allow 3478/tcp
sudo ufw allow 5349/tcp
sudo ufw allow 49160:49260/udp
sudo systemctl enable --now coturn
sudo systemctl restart coturn
sudo systemctl status coturn --no-pager
```

The example range is deliberately small; increase it for many simultaneous clients. TCP 5349 is the app's TLS transport; UDP relay ports still carry media. If using TURN over DTLS, also open 5349/udp. Restrict HTTP and Node ports separately as appropriate.

## Automatic certificate renewal

For certbot, create an executable root-owned script /etc/letsencrypt/renewal-hooks/deploy/50-coturn.sh:

```sh
#!/bin/sh
set -eu
[ "${RENEWED_LINEAGE:-}" = "/etc/letsencrypt/live/turn.astronivar.com" ] || exit 0
install -o root -g turnserver -m 640 "$RENEWED_LINEAGE/fullchain.pem" /etc/coturn/tls/fullchain.pem
install -o root -g turnserver -m 640 "$RENEWED_LINEAGE/privkey.pem" /etc/coturn/tls/privkey.pem
systemctl restart coturn
```

```bash
sudo chmod 700 /etc/letsencrypt/renewal-hooks/deploy/50-coturn.sh
sudo certbot renew --dry-run
```

A restart briefly interrupts active relay allocations. Use a maintenance window where possible. If the certificate has a different lineage name, use the actual path from certbot certificates. If you use another ACME client, configure an equivalent post-renewal copy/restart. Standalone renewals require port 80 to stay available.

## Connect Astronivar

Set these variables in the same private .env:

```dotenv
LIVE_STUN_URL=stun:turn.astronivar.com:3478
LIVE_TURN_URL=turns:turn.astronivar.com:5349?transport=tcp
LIVE_TURN_SECRET=REPLACE_WITH_RANDOM_SECRET
```

```bash
pm2 restart living-galaxy --update-env
openssl s_client -connect turn.astronivar.com:5349 -servername turn.astronivar.com -verify_hostname turn.astronivar.com -verify_return_error </dev/null
```

Use a client outside the server network to run the OpenSSL command. Verify a successful certificate chain and hostname. Then open Admin dashboard → System → Run checks (configuration indicators only), and Play table → Audio, video & connection test → STUN / TURN. A relay candidate proves TURN allocation; verify a real video call between two different networks, for example home Wi-Fi and mobile data. An HTTPS certificate alone does not prove that TURN media relaying works.

References: https://github.com/coturn/coturn/blob/master/examples/etc/turnserver.conf ; https://eff-certbot.readthedocs.io/en/latest/using.html ; https://nginx.org/en/docs/http/websocket.html
