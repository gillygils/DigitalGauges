# Putting gilwerks.com on your own server

This makes a small second container next to the Gils Customs one. It takes about 30 minutes. Do the parts in order.

## 1. Make the container

In Proxmox, create a new Debian container on the same network (VLAN) as the Gils Customs one: 1 core, 512 MB of memory and 4 GB of disk are enough.
Give it a fixed IP address and write it down. Then open its console.

## 2. Install the site

Paste these one block at a time.

```bash
apt update && apt install -y curl git ca-certificates
```

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt install -y nodejs
```

```bash
git clone --depth 1 -b claude/lucid-davinci-7mc767 https://github.com/gillygils/DigitalGauges.git /opt/gilwerks
```

```bash
useradd --system --home /var/lib/gilwerks --shell /usr/sbin/nologin gilwerks
```

Next, set the email address people write to when they want to leave the list. Put your own address in place of `you@example.com`:

```bash
echo 'CONTACT_EMAIL=you@example.com' > /etc/gilwerks.env
```

```bash
cp /opt/gilwerks/website/server/gilwerks.service /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now gilwerks
```

Check it. This should print `ok`:

```bash
curl http://localhost:3000/healthz
```

## 3. Connect the domain

gilwerks.com has to be in the same Cloudflare account as gilscustoms.com.

1. In Cloudflare, open Zero Trust, then Networks, then Tunnels. Open the tunnel that gilscustoms.com uses.
2. Add a public hostname: domain `gilwerks.com`, no subdomain, type HTTP, address `CONTAINER-IP:3000` with the container's own IP address.
3. Add a second one the same way with the subdomain `www`.
4. For gilwerks.com, open SSL/TLS, then Edge Certificates, and turn on Always Use HTTPS.

Cloudflare moves its menus around, so names can differ a little.

## 4. Try it

1. Open https://gilwerks.com on your phone, with Wi-Fi off.
2. Join the waitlist with your own email address and answer the two questions.
3. See that it arrived (next part), then take yourself off again.

## Reading the waitlist

Run these in the container. How many people, and what they want:

```bash
DATA_DIR=/var/lib/gilwerks node /opt/gilwerks/website/server/signups.mjs
```

The whole list, for a spreadsheet:

```bash
DATA_DIR=/var/lib/gilwerks node /opt/gilwerks/website/server/signups.mjs csv > /root/waitlist.csv
```

Take someone off the list when they ask:

```bash
runuser -u gilwerks -- env DATA_DIR=/var/lib/gilwerks node /opt/gilwerks/website/server/signups.mjs remove name@example.com
```

The list is one file, `/var/lib/gilwerks/signups.jsonl`. Include this container in your Proxmox backups.

## Updating the site

```bash
cd /opt/gilwerks && git pull && systemctl restart gilwerks
```

If something is wrong, this shows the last messages:

```bash
journalctl -u gilwerks -n 50
```

## Last: turn on the note in the Gils Customs email

Only once gilwerks.com works, because the button goes there. It is on the branch `claude/gilwerks-note` of the Gils Customs site. After that branch is
in the one your server uses and the server is updated, add this line to `/opt/gilscustoms/.env`, restart that site and purge its Cloudflare cache:

```
GAUGE_NOTE_URL=https://gilwerks.com
```

`AUTO_REPLY=true` has to be there too.

## Before emailing the whole list

An email that sells something needs a postal address and a way to unsubscribe in it (US CAN-SPAM law). A P.O. box is fine. Use a mailing service for it.
