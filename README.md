<h1>
  <img src="https://github.com/user-attachments/assets/28d73a41-1c02-4343-8365-3a19d0771d48" width="50" height="50" align="absmiddle" />
  &nbsp;Core-Backend
</h1>

**Core-Backend** is a community made universal Fortnite backend, made to be used with [Core V2](https://github.com/PongooDev/CoreV2). It runs on your own PC with no database: accounts are created automatically the first time you log in with a new name, and everything is saved as JSON files. Each Fortnite build gets the routes and profiles it needs, worked out from that build's own client.

This repository does NOT include Fortnite game files, a launcher, a redirect, or the gameserver.

> Core-Backend is an independent community project. It is not affiliated with, endorsed by, or supported by Epic Games.

**Please refer to the [Contributing](#contributing) section before posting an issue, Thank you!**

[Join the Core Discord](https://discord.gg/auzEaKs7AS) · [Core V2](https://github.com/PongooDev/CoreV2) · [Report an issue](https://github.com/PongooDev/Core-Backend/issues)

## Version support

| Status | Fortnite versions |
| --- | --- |
| Full support ✅ | 1.1 – 16.30 |
| In development 🚧 | 16.40 |

Core-Backend follows Core V2: one build at a time, each build fully working before the next, skipping builds nobody has a copy of. Full support is always one range: every build from the first version to the last one listed. Fortnite 3.4, 4.3 and 12.20 are not supported: nobody has a copy of them, so the range skips them. Fortnite 15.40 is skipped too.

<details>
<summary>Every build by changelist</summary>

| Fortnite version | Build | Status |
| --- | --- | --- |
| 1.1 | Cert CL-3532353 (UE 4.16) | Full support ✅ |
| 1.2 | Release-Cert CL-3541083 (UE 4.16) | Full support ✅ |
| 1.7.2 | Release-Cert CL-3700114 (UE 4.16) | Full support ✅ |
| 1.8 | Release-Live CL-3724489 (UE 4.16) | Full support ✅ |
| 1.8.1 | Release-Cert CL-3729133 (UE 4.16) | Full support ✅ |
| 1.8.2 | Release-Cert CL-3741772 (UE 4.16) | Full support ✅ |
| 1.9 | Release-Live CL-3757339 (UE 4.16) | Full support ✅ |
| 1.9.1 | Release-Cert CL-3775276 (UE 4.16) | Full support ✅ |
| 1.10 | Release-Cert CL-3790078 (UE 4.19) | Full support ✅ |
| 1.11 | Release-Cert CL-3807424 (UE 4.19) | Full support ✅ |
| 2.1 | Release-Cert CL-3825894 (UE 4.19) | Full support ✅ |
| 2.2 | Release-Cert CL-3841827 (UE 4.19) | Full support ✅ |
| 2.3 | Release-Cert CL-3847564 (UE 4.19) | Full support ✅ |
| 2.4 | Release-Cert CL-3858292 (UE 4.19) | Full support ✅ |
| 2.4.2 | Release-Next CL-3870737 (UE 4.19) | Full support ✅ |
| 2.5 | Release-2.5 CL-3889387 (UE 4.20) | Full support ✅ |
| 3.0 | Release-3.0.0 CL-3901517 (UE 4.20) | Full support ✅ |
| 3.1 | Release-3.1 CL-3915963 (UE 4.20) | Full support ✅ |
| 3.1.1 | Release-3.1 CL-3917250 (UE 4.20) | Full support ✅ |
| 3.2 | Release-3.2 CL-3935073 (UE 4.20) | Full support ✅ |
| 3.3 | Release-3.3 CL-3942182 (UE 4.20) | Full support ✅ |
| 3.5.1 | Release-3.5 CL-4000805 (UE 4.20) | Full support ✅ |
| 3.5.2 | Release-3.5 CL-4008490 (UE 4.20) | Full support ✅ |
| 3.6 | Release-3.6 CL-4019403 (UE 4.20) | Full support ✅ |
| 4.0 | Release-4.0 CL-4039451 (UE 4.20) | Full support ✅ |
| 4.1 | Release-4.1 CL-4053532 (UE 4.20) | Full support ✅ |
| 4.2 | Release-4.2 CL-4072250 (UE 4.20) | Full support ✅ |
| 4.4.0 | Release-4.4 CL-4117433 (UE 4.20) | Full support ✅ |
| 4.4.1 | Release-4.4 CL-4127312 (UE 4.20) | Full support ✅ |
| 4.4.2 | Release-4.4.x CL-4132537 (UE 4.20) | Full support ✅ |
| 4.5 | Release-4.5 CL-4159770 (UE 4.20) | Full support ✅ |
| 4.5 | Release-4.5 CL-4166199 (UE 4.20) | Full support ✅ |
| 5.0 | Release-5.0 CL-4204761 (UE 4.21) | Full support ✅ |
| 5.0 | Release-5.0 CL-4214610 (UE 4.21) | Full support ✅ |
| 5.10 | Release-5.10 CL-4225813 (UE 4.21) | Full support ✅ |
| 5.10 | Release-5.10 CL-4240749 (UE 4.21) | Full support ✅ |
| 5.21 | Release-5.21 CL-4288479 (UE 4.21) | Full support ✅ |
| 5.30 | Release-5.30 CL-4305896 (UE 4.21) | Full support ✅ |
| 5.40 | Release-5.40 CL-4352937 (UE 4.21) | Full support ✅ |
| 5.41 | Release-5.41 CL-4363240 (UE 4.21) | Full support ✅ |
| 6.00 | Release-6.00 CL-4395664 (UE 4.21) | Full support ✅ |
| 6.00 | Release-6.00 CL-4402180 (UE 4.21) | Full support ✅ |
| 6.01 | Release-6.01 CL-4417689 (UE 4.21) | Full support ✅ |
| 6.01 | Release-6.01 CL-4424678 (UE 4.21) | Full support ✅ |
| 6.02 | Release-6.02 CL-4442095 (UE 4.21) | Full support ✅ |
| 6.02 | Release-6.02 CL-4461277 (UE 4.21) | Full support ✅ |
| 6.10 | Release-6.10 CL-4464155 (UE 4.21) | Full support ✅ |
| 6.10 | Release-6.10 CL-4476098 (UE 4.21) | Full support ✅ |
| 6.10 | Release-6.10 CL-4480234 (UE 4.21) | Full support ✅ |
| 6.20 | Release-6.20 CL-4497486 (UE 4.21) | Full support ✅ |
| 6.21 | Release-6.21 CL-4526925 (UE 4.21) | Full support ✅ |
| 6.22 | Release-6.22 CL-4543176 (UE 4.21) | Full support ✅ |
| 6.30 | Release-6.30 CL-4573096 (UE 4.21) | Full support ✅ |
| 6.31 | Release-6.31 CL-4573279 (UE 4.21) | Full support ✅ |
| 7.00 | Release-7.00 CL-4629139 (UE 4.22) | Full support ✅ |
| 7.10 | Release-7.10 CL-4667333 (UE 4.22) | Full support ✅ |
| 7.20 | Release-7.20 CL-4727874 (UE 4.22) | Full support ✅ |
| 7.30 | Release-7.30 CL-4834550 (UE 4.22) | Full support ✅ |
| 7.40 | Release-7.40 CL-5046157 (UE 4.22) | Full support ✅ |
| 8.00 | Release-8.00 CL-5203069 (UE 4.22) | Full support ✅ |
| 8.20 | Release-8.20 CL-5625478 (UE 4.22) | Full support ✅ |
| 8.30 | Release-8.30 CL-5793395 (UE 4.23) | Full support ✅ |
| 8.40 | Release-8.40 CL-6005771 (UE 4.23) | Full support ✅ |
| 8.50 | Release-8.50 CL-6058028 (UE 4.23) | Full support ✅ |
| 8.51 | Release-8.51 CL-6165369 (UE 4.23) | Full support ✅ |
| 9.00 | Release-9.00 CL-6337466 (UE 4.23) | Full support ✅ |
| 9.01 | Release-9.01 CL-6428087 (UE 4.23) | Full support ✅ |
| 9.10 | Release-9.10 CL-6573057 (UE 4.23) | Full support ✅ |
| 9.10 | Release-9.10 CL-6639283 (UE 4.23) | Full support ✅ |
| 9.20 | Release-9.20 CL-6822798 (UE 4.23) | Full support ✅ |
| 9.21 | Release-9.21 CL-6922310 (UE 4.23) | Full support ✅ |
| 9.30 | Release-9.30 CL-7095426 (UE 4.23) | Full support ✅ |
| 9.40 | Release-9.40 CL-7315705 (UE 4.23) | Full support ✅ |
| 9.41 | Release-9.41 CL-7609292 (UE 4.23) | Full support ✅ |
| 10.00 | Release-10.00 CL-7658179 (UE 4.23) | Full support ✅ |
| 10.00 | Release-10.00 CL-7704164 (UE 4.23) | Full support ✅ |
| 10.10 | Release-10.10 CL-7955722 (UE 4.23) | Full support ✅ |
| 10.20 | Release-10.20 CL-8456527 (UE 4.23) | Full support ✅ |
| 10.30 | Release-10.30 CL-8569414 (UE 4.23) | Full support ✅ |
| 10.31 | Release-10.31 CL-8723043 (UE 4.23) | Full support ✅ |
| 10.40 | Release-10.40 CL-9380822 (UE 4.23) | Full support ✅ |
| 11.00 | Release-11.00 CL-9562734 (UE 4.24) | Full support ✅ |
| 11.00 | Release-11.00 CL-9603448 (UE 4.24) | Full support ✅ |
| 11.01 | Release-11.01 CL-9728272 (UE 4.24) | Full support ✅ |
| 11.10 | Release-11.10 CL-9901083 (UE 4.24) | Full support ✅ |
| 11.11 | Release-11.11 CL-10082788 (UE 4.24) | Full support ✅ |
| 11.20 | Release-11.20 CL-10297577 (UE 4.24) | Full support ✅ |
| 11.21 | Release-11.21 CL-10481509 (UE 4.24) | Full support ✅ |
| 11.30 | Release-11.30 CL-10708866 (UE 4.24) | Full support ✅ |
| 11.31 | Release-11.31 CL-10800459 (UE 4.24) | Full support ✅ |
| 11.40 | Release-11.40 CL-11039906 (UE 4.24) | Full support ✅ |
| 11.50 | Release-11.50 CL-11265652 (UE 4.24) | Full support ✅ |
| 12.00 | Release-12.00 CL-11556442 (UE 4.24) | Full support ✅ |
| 12.10 | Release-12.10 CL-11883027 (UE 4.24) | Full support ✅ |
| 12.21 | Release-12.21 CL-12353830 (UE 4.25) | Full support ✅ |
| 12.30 | Release-12.30 CL-12493283 (UE 4.25) | Full support ✅ |
| 12.30 | Release-12.30 CL-12624643 (UE 4.25) | Full support ✅ |
| 12.40 | Release-12.40 CL-12837456 (UE 4.25) | Full support ✅ |
| 12.41 | Release-12.41 CL-12905909 (UE 4.25) | Full support ✅ |
| 12.50 | Release-12.50 CL-13137020 (UE 4.25) | Full support ✅ |
| 12.60 | Release-12.60 CL-13315662 (UE 4.25) | Full support ✅ |
| 12.61 | Release-12.61 CL-13498980 (UE 4.25) | Full support ✅ |
| 13.00 | Release-13.00 CL-13649278 (UE 4.26) | Full support ✅ |
| 13.20 | Release-13.20 CL-13777676 (UE 4.26) | Full support ✅ |
| 13.30 | Release-13.30 CL-13884634 (UE 4.26) | Full support ✅ |
| 13.40 | Release-13.40 CL-14113327 (UE 4.26) | Full support ✅ |
| 14.00 | Release-14.00 CL-14211474 (UE 4.26) | Full support ✅ |
| 14.10 | Release-14.10 CL-14312695 (UE 4.26) | Full support ✅ |
| 14.20 | Release-14.20 CL-14354056 (UE 4.26) | Full support ✅ |
| 14.30 | Release-14.30 CL-14456520 (UE 4.26) | Full support ✅ |
| 14.40 | Release-14.40 CL-14550713 (UE 4.26) | Full support ✅ |
| 14.50 | Release-14.50 CL-14643651 (UE 4.26) | Full support ✅ |
| 14.60 | Release-14.60 CL-14786821 (UE 4.26) | Full support ✅ |
| 15.00 | Release-15.00 CL-14835335 (UE 4.26) | Full support ✅ |
| 15.10 | Release-15.10 CL-14937640 (UE 4.26) | Full support ✅ |
| 15.10 | Release-15.10 CL-15014719 (UE 4.26) | Full support ✅ |
| 15.20 | Release-15.20 CL-15070882 (UE 4.26) | Full support ✅ |
| 15.21 | Release-15.21 CL-15083856 (UE 4.26) | Full support ✅ |
| 15.30 | Release-15.30 CL-15341163 (UE 4.26) | Full support ✅ |
| 15.50 | Release-15.50 CL-15526472 (UE 4.26) | Full support ✅ |
| 16.00 | Release-16.00 CL-15685441 (UE 4.26) | Full support ✅ |
| 16.10 | Release-16.10 CL-15913292 (UE 4.26) | Full support ✅ |
| 16.20 | Release-16.20 CL-15987165 (UE 4.26) | Full support ✅ |
| 16.30 | Release-16.30 CL-16163563 (UE 4.26) | Full support ✅ |
| 16.40 | Release-16.40 CL-16218553 (UE 4.26) | In development 🚧 |

</details>

## Contents

- [Running](#running)
- [Play with friends](#play-with-friends)
- [Config options](#config-options)
- [Contributing](#contributing)
- [Credits](#credits)
- [License](#license)

## Running

### Requirements
- Windows 10 or Windows 11
- [Node.js](https://nodejs.org) 22 or newer

### Run steps
1. Clone the repository:

   ```
   git clone https://github.com/PongooDev/Core-Backend

   cd Core-Backend
   ```

2. Install the dependencies:

   ```
   npm install
   ```

3. Start the backend:

   ```
   npm start
   ```

The backend listens on port `5595`, on `127.0.0.1` only: other PCs can't connect until you turn on remote access
([Play with friends](#play-with-friends)). Fortnite needs a redirect that sends its requests to `127.0.0.1:5595`. The Cert
build also works without one when launched with `-epicportal -httpproxy=127.0.0.1:5595`.

The Cert build logs in, reaches the Save the World frontend, and gets quest rewards and daily login rewards.

XMPP (presence, chat and parties) is served on the same port. The Cert client connects to XMPP straight over TCP,
not through the redirect; the backend's start-up hotfix (cloud storage `DefaultEngine.ini`) points it at the backend,
so nothing has to be set up for it.

The admin panel is at `http://127.0.0.1:5595/admin`, from the same PC (no login; it refuses other machines and
other sites). Other PCs get a sign-in page only once remote admin is on with an admin credential
([Remote admin with Docker](#remote-admin-with-docker)). It has:

- **Dashboard:** accounts, who is online, game sessions, uptime and version, recent logins, unanswered requests.
  Press the pin next to a setting on any page to keep it here too, in **Pinned**: it works the same in both places. Drag
  the pinned ones into your order. Each admin has their own.
- **Players:** search accounts, then per player (with what they last played on: PC, PS4 or PS4 Pro; the Pro is known from Core-PS4 or a bug
  report, and a Slim counts as PS4):
  - **Overview:** set the level, V-Bucks, skill points, research points, hero/survivor/schematic XP, boost XP,
    llama vouchers and training manuals; refill rest XP; reset today's mission alerts.
  - **Inventory:** the account, backpack, storage and collection book items by kind, with level, quantity and remove,
    100 to a page; **Group copies** shows one row per template and removes the extra copies (squad members stay).
  - **Give:** quick grants, or search any item, hero, schematic, llama, voucher, quest, skill tree node or banner.
    Heroes, schematics, survivors, defenders and llamas are one item each: at most 500 per grant, and more than 10
    asks first.
  - **Quests:** complete, claim or remove quests; skip the tutorial.
  - **Storm shields:** set each storm shield's level.
  - **Account:** kick (logs the player out everywhere), ban with a reason and unban, reset chosen profiles or all
    progress, delete the account. A ban (Manage tab) is of the account, of the IP address the player last logged in
    from, or of their PC (hardware: Core's launcher v1.0.74+ sends a hash of the PC's id, and the backend keeps only a
    salted hash of that), either permanent or for a number of hours or days; a timed ban lifts itself when it ends. The
    bans in force are listed on the Manage tab and on the Players page, each with Unban, and every ban and unban is
    written to the backend log. Loopback and this PC's own addresses can't be IP banned; a private (LAN or VPN)
    address asks to confirm. Settings → Authentication has **Require hardware ID** (off by default): on, a player has
    to log in through such a launcher at least once.
- **Sessions:** registered game servers with their mode, region, players and state; end a session.
- **Friends:** turn remote access on or off, set the public address, and see what friends enter and which ports to
  forward ([Play with friends](#play-with-friends)).
- **Logs:** the backend's console live (filter, pause), each gameserver's log that Core Launcher on this PC sends (its last 2,000 lines, in
  memory only), and the requests nothing answered.

Changes save at once; a player who is in the game sees them after the next profile refresh (Kick makes the game
reload).

To run the tests:

```
npm test
```

### Running with Docker

Every push to main publishes an image to the GitHub Container Registry:

```
docker run -d --name core-backend   -p 5595:5595 -p 22222:22222/udp -p 5060:5060/udp -p 5060:5060/tcp -p 5062-5199:5062-5199/udp   -v core-backend-data:/data   ghcr.io/pongoodev/core-backend:latest
```

Accounts, profiles, logs and settings are kept in the `core-backend-data` volume (`/data` in the container). The image
starts with remote access on, so the published ports answer from other PCs; set the address friends use on the admin
panel's Friends page (`http://<host>:5595/admin`, after [Remote admin with Docker](#remote-admin-with-docker)) or add `--public-address <ip or host>` after the image name. In the
launcher, point the backend at `http://<host>:5595`. Other options (`config.json` values as command-line options) go
after the image name too.

With Docker Compose, the repository's `compose.yaml` does the same (image, ports, the `core-backend-data` volume and
`restart: unless-stopped`):

```
docker compose up -d
```

Extra options go in the file's `command:` line (for example `command: ["--public-address", "203.0.113.10"]`); they are
added after the image's own options. To update to the newest image:

```
docker compose pull && docker compose up -d
```

`docker compose up -d --build` builds the image from this checkout instead of pulling it.

#### Remote admin panel

In Core Launcher: Settings, Backend, **Remote admin panel**: set a password and turn it on (remote access has to be on as well). Whoever
has the password opens `http://<host>:5595/admin` and enters it, without a username; a PlayStation's browser gets a simpler page. In the
panel's Settings you can also make credentials of their own, each with a role. The name and the password must match exactly, upper and
lower case too. To see the panel as a helper does, open that address on the backend's own PC, with its network address instead of
`localhost`, and sign in.

| Role | |
| --- | --- |
| Viewer | Looks at every page a role can reach, the logs, matches and Creative islands included. |
| Helper | Also changes players, bans, matches, matchmaking and bots. |
| Manager | Changes every page a role can reach. |
| Your own | Each area closed, to look at, or to change. |

No role reaches backups or any file, remote access, hosting IPs, registration, cheats, players' passwords or emails, or the credentials
themselves, and none can start a server. Logs are shown without addresses, folders, ids and tokens. What a role changes is in the log.
A credential made before roles, or by `CORE_ADMIN_USERNAME`, stays the owner's until you give it a role.

The panel is plain http: over the internet, put it behind an https reverse proxy or a VPN such as Tailscale.
What a proxy or tunnel on the host's own PC has to send is under [Remote admin with Docker](#remote-admin-with-docker), and goes for any host.

#### Remote admin with Docker

The admin panel answers other PCs only once remote admin is on and an admin credential exists; both are normally set
on the backend's own PC, which in a container means `docker exec`. Instead, give the first credential in the
environment and the backend creates it at start-up:

| Variable | What it does |
| --- | --- |
| `CORE_ADMIN_USERNAME` | The first admin credential's name. |
| `CORE_ADMIN_PASSWORD` or `CORE_ADMIN_PASSWORD_FILE` | Its password (8 characters or more), or a file holding it, such as a Docker secret (`/run/secrets/<name>`). Set one, not both. |
| `CORE_REMOTE_ADMIN` | `true`: switch remote admin on together with that first credential. |
| `CORE_ADMIN_HOSTS` | Host names the panel may be opened by from another PC, comma-separated (`nas.local,core.tail1234.ts.net`). |

The credential is created only while the data folder has no admin credential at all: an existing one is never
overwritten, and changing the variables later does nothing (change credentials in the panel). `CORE_REMOTE_ADMIN` is
applied only together with that first credential, so switching remote admin off later in the panel sticks. The log
says whether the credential was created or why not; the password is never logged.

```
docker run -d --name core-backend   -p 5595:5595 -p 22222:22222/udp -p 5060:5060/udp -p 5060:5060/tcp -p 5062-5199:5062-5199/udp   -v core-backend-data:/data   -e CORE_ADMIN_USERNAME=admin -e CORE_ADMIN_PASSWORD_FILE=/run/secrets/core_admin_password -e CORE_REMOTE_ADMIN=true   -v "$PWD/core_admin_password.txt":/run/secrets/core_admin_password:ro   ghcr.io/pongoodev/core-backend:latest
```

or in `compose.yaml`:

```yaml
services:
  core-backend:
    # image, ports and volumes as in the repository's compose.yaml
    environment:
      CORE_ADMIN_USERNAME: admin
      CORE_ADMIN_PASSWORD_FILE: /run/secrets/core_admin_password
      CORE_REMOTE_ADMIN: "true"
      # CORE_ADMIN_HOSTS: "nas.local,core.tail1234.ts.net"
    secrets:
      - core_admin_password

secrets:
  core_admin_password:
    file: ./core_admin_password.txt
```

Then sign in at `http://<host>:5595/admin` from another PC. `<host>` must be an IP address unless its name is in
`CORE_ADMIN_HOSTS` (or `adminHosts` in `config.json`); any other name is refused, against DNS rebinding. Those names
count only for connections from another address. What a reverse proxy or tunnel on the backend's own PC passes on is
another PC's too, and needs the sign-in, when it comes with an `X-Forwarded-For`, `Forwarded` or `X-Real-IP` header: have
the proxy set one. Without any of them the backend can't tell it from its own PC, so such a proxy (a plain TCP tunnel
too) must not pass on requests for `localhost`. A credential's allowed IP is checked against the address the backend sees,
which behind a reverse proxy is the proxy's.

**Don't expose the panel to the internet unrestricted.** It shares port 5595 with the game, so forwarding the game's
port forwards the login page too, and it is plain http: the password and session cookie cross the network unencrypted.
Reach it over your LAN, a VPN such as Tailscale, or an https reverse proxy that limits who gets through.

### Local https (buying V-Bucks on 7.00 and later)

The same port also answers https: a connection that starts with a TLS handshake gets https, anything else plain http,
as before. The game's own requests stay on http. Only its built-in browser for buying V-Bucks (and the Founder's and
starter packs) needs https: from 7.00 the game turns that page's address into `https://127.0.0.1:5595/...`.

On its first start the backend makes its own certificates in `<dataDir>/tls`:

- `root-cert.pem`: a root that can only vouch for `127.0.0.1` and `localhost` (critical name constraints, path length
  0, about 10 years). Its private key is never saved: it is dropped once the next certificate is signed, so nothing
  else can ever be issued under it.
- `backend-cert.pem` and `backend-key.pem`: the backend's own certificate for `127.0.0.1` and `localhost`
  (TLS server only, about 10 years), signed by that root.

Each install makes its own set; nothing is shared or committed. They are made again, with a new root, when one is
missing, damaged or within 30 days of expiring. If they can't be made, the backend logs it and serves plain http only.
The start-up log says which.

The game's browser only accepts a root that Windows trusts. In [Core Launcher](https://github.com/PongooDev/Core-Launcher),
Settings → Backend → **Trust the local backend's certificate** adds it to your user's trusted roots (Windows asks you
to confirm), and **Remove** takes it out again. It's off until you turn it on. The launcher gets the root from
`GET /core/api/tls/root.crt`, which only answers this PC and only holds the public certificate.

If the purchase still says "PageLoadFail", look at the backend's log. A request that came over https shows as
`GET https://127.0.0.1:5595/...`, so a `GET https://.../exchange` means the page did load. "An https connection to this
backend was dropped before it asked for a page" means the game's browser refused the certificate: the launcher's
Settings → Backend → Local https must say **Trusted**.

## Play with friends

Friends on other PCs can log in to your backend and join your gameservers.

**On your PC (the host):**

1. Open the admin panel's **Friends** page and press **Turn on remote access**. The backend then listens on every
   network interface instead of `127.0.0.1` only (at once, no restart). Allow Node.js through Windows Firewall if it
   asks, and Fortnite too when your gameservers start.
2. For friends on the internet, forward these ports on your router to your PC, with the same port numbers:

   | Protocol | Port | For |
   | --- | --- | --- |
   | TCP | `5595` (the backend's port) | Login, MCP, XMPP chat and parties |
   | UDP | `7777` and up, one per gameserver | The game |
   | UDP | `15000` and up, one per gameserver | The gameserver's beacon (joining) |

   The Friends page lists the ports your running gameservers use. Friends on your network, or on a VPN such as
   Tailscale, ZeroTier, Hamachi or Radmin, need no forwarding.
3. Optionally set **Public address** to your public IP or a dynamic DNS name. Players are sent to your gameservers at
   the IP they connected to, so it is only needed when friends connect with a host name or without `CoreRedirect.dll`.
4. Tell your friends the address: your public IP (or your network/VPN address, which the Friends page shows) and the
   port, e.g. `203.0.113.7:5595`. They need the same Fortnite build as you.

**On your friend's PC:** in [Core Launcher](https://github.com/PongooDev/Core-Launcher), Settings → Backend → **A
friend's backend**, enter the address, **Test connection**, Save, and Play. Without the launcher, start the game with
`-CoreBackend=http://<address>:<port>` (CoreRedirect.dll) and `-httpproxy=<address>:<port>`.

Your friend gets an account on your backend, named after their player name. Password requirements can be toggled in the admin panel's **Settings** tab (`requirePassword`, disabled by default). Accounts that have a password configured are always verified regardless of `requirePassword`; when `requirePassword` is turned on, passwordless accounts cannot log in until an admin sets a password or issues a reset link. Auto-registration (`allowAutoRegistration`, enabled by default) creates an account for any new name on first login: when `requirePassword` is on, it creates an account for any new name if provided with a valid 8+ character password; when off, it creates a passwordless account with whatever password was sent (such as the launcher's `Core` default). Dedicated gameservers (`CoreServer{n}` / `Server{n}` / `CoreServer-<PC>-{n}`) bypass password checks when connecting from your PC or from an IP in the **Trusted Hosting IPs** list in Settings ([Gameservers on other PCs](#gameservers-on-other-pcs)); from anywhere else those names, the `DedicatedServer` client's token and registering a game session are refused (players should not choose server names, as any login from loopback or a trusted hosting IP with those names is treated as a dedicated server). The admin panel and the launcher's `/core/api` routes still only answer on your PC (`GET /core/api/sessions` also on a trusted hosting IP); the one route other
machines get is `GET /core/api/status` (`{"name":"Core-Backend","version":...,"serverRegions":[...]}`), which the launcher
uses to check the connection and to give the servers it hosts their region (the first of the Server Regions). The
launcher's Discord Rich Presence reads `GET /core/api/presence?username=<login>` (`{"displayName":...,"state":...}`,
the state `lobby` while the account's game is logged in to XMPP and `match` while a gameserver has it registered in its
session; with `&after=<state>` it answers once the state changes, or after 55 s): another machine is only told about an
account whose game plays from that machine's address, and anyone else hears `offline` with no name.

The launcher's **Move profile** page takes a player's profile from one Core backend to another, both ways. The player
signs in here with their account and asks; the host sees who asks and for what on the admin panel's **Friends** page (and in
their own launcher) and presses **Allow** or **Refuse**. Nothing moves without that, and each yes is good for one move
within 10 minutes; a request nobody answers ends after 30. When the account has no password, **Allow** also needs the code the
player's launcher shows, so ask your friend for it. Only the player's own progress, items, stats and game settings move: no
name, password, email, friends, codes, receipts or bans. The profile that is replaced is backed up first
(`data/accounts/<id>/profile-backups`, the newest three), and **Restore** on the same page puts it back.

The launcher's **Islands** page (Core-Launcher #21) moves Creative islands between Core backends, signed in as the
player (the same login as Play, from any machine that may sign in): `GET /core/api/creative/islands?build=<CL>` lists
the account's islands and free slots, `GET /core/api/creative/islands/<island id>/export` gives one island as a
`.coreisland` file (JSON: format version, the build that saved it, the island's type, title and description, and its save
gzipped in base64), and `POST /core/api/creative/islands/import?build=<CL>` makes a file a **new** island of that
account, in the lowest free slot of its type (one never saved, or reset in the admin panel), within the type's limit
(4 islands, 4 Arctic islands, 2 Blocks, 1 Frosty Fortress). Each acts only for the token's own account, so an import never
writes over anyone's island. A file is checked before anything is written: at most about 22 MB, its save at most 16 MB
and matching its SHA-256, only known fields read, and only on the build that saved it or a newer one. The admin panel's
Players → Creative tab has the same export and import for any player.

A player can link their own email to their account: optionally when registering on the web portal (`/register`), later
in its **Email** tab, or by the host in the admin panel's account view. They can then sign in with that email instead of
their name, in the launcher, the game and the portal, always with their password: an account without a password can't
sign in by email even when `requirePassword` is off. Emails are trimmed and compared case-insensitively, one account
each, and none may be an `@core.com` address. The game itself still sees each account as `<name>@core.com`; the linked
email is only shown to its owner on the portal and to the host in the admin panel.

The portal's **My Account** tab (`/portal?tab=account`, or `/my-account`) shows a player their own account, read-only,
after the same username-or-email and password sign-in: their V-Bucks (counted as the client counts them), Battle Royale
level and Battle Pass tier, Save the World commander level and quests, the daily and weekly challenges with their progress,
the item shop, a locker summary and their match stats, from the profiles as the build they last played reads them (the
build of their last login). It never shows another account, a token or the email.

Gameserver addresses: a gameserver on your PC registers as `127.0.0.1`, which another PC can't use. A player on your
PC gets that; a player on your network or VPN gets the address they reached the backend on; a player on the internet
gets the public address when one is set, else the IP they connected to. The same goes for the XMPP address in the
start-up hotfix.

### Regions

The game's Matchmaking Region list comes from its own files (Core-Backend #123): NA, EU and OCE on 1.8.2; North America
(NA), Europe, Oceania, Brazil and Asia from 1.9 to 2.5; NA-East (NAE), NA-West (NAW), Europe, Oceania, Brazil and Asia
from 3.0 to 6.21. The admin panel offers each of them. North America (NA) is the older builds' region and the group of
NA-East and NA-West: a gameserver started with `-McpRegion=NA` (Core Launcher's default) takes NA, NA-East and NA-West
players, an NA-East one NA-East and NA players (never NA-West's), and an NA-West one the other way round. Ticked as a
Server Region, NA is all of North America; NA's server limits count every North American server (NA-East's and
NA-West's count against their own too), and NA's hosting IPs may host NA-East and NA-West as well. Core Launcher only
knows NA, EU, OCE, BR and ASIA, so the status route names NA-East and NA-West as NA for its servers; a build's own
`-McpRegion=NAE` in the launcher makes them NA-East's.

Auto (2.5 on), and the region a player who never picked one gets on any build, is the region with the lowest ping: the
game pings each region's ping servers (UDP 22222) from its own files and picks the lowest. Epic's ping servers are gone,
so every region is unreachable and Auto takes the list's first, NA or NA-East. On the admin panel's Matchmaking page
(Auto Region), list a region's ping servers and the game (1.9 on) pings them instead, through the start-up hotfix: the
region whose ping servers answer fastest wins, and its players match on its servers. The backend answers the pings
itself on `qosPingPort` (22222), so list this PC's address for the regions whose gameservers run here; on another
machine run `npm run qos-ping-server [port]` from Core-Backend next to that region's gameservers (or anything that sends
UDP packets back). The game measures once when it starts, so players restart it after a change.

### Gameservers on other PCs

Another PC can host gameservers for your backend (Core-Backend #125), for more servers or a server in another region:

1. On your PC, turn on remote access (above), then in the admin panel's **Settings**, **Trusted Hosting IPs**, add the
   other PC's IP address: the one its connections reach your backend from, its public IP over the internet or its
   network/VPN address on yours. A refused one shows in the Logs (`Refused ... from <ip>`). Only IP addresses are taken
   (IPv4 or IPv6, no host names or ranges), and the IP is always the connection's own, never a header. By default the
   list is your PC only, and nothing changes for gameservers on your PC.
2. The other PC's gameservers log in to your backend (Core Launcher 0.9.13 and later name them
   `CoreServer-<its PC name>-{n}`, e.g. `CoreServer-DESKTOP7-1`, or the login its launcher's Servers settings give) and register their sessions with the region they are started with (`-McpRegion=`, the launcher's Servers →
   Region). Players are sent to that PC's IP, whatever address its gameserver writes, so for players on the internet
   it forwards its own game and beacon ports (UDP 7777 and 15000 and up). A trusted PC can change only the sessions it
   registered, and a server account on it is a different server from the same account on your PC; with its own login
   (`CoreServer-<PC>-{n}`, a PC name of up to 16 letters and digits) the two PCs' servers don't share accounts either.
3. Remove the IP to stop it: its sessions can't heartbeat or take matches any more, and it can't log in as a server.

## Config options

Core-Backend reads an optional `config.json` from the folder it is started in. Command-line options override it.

| Option | Command line | Default | Purpose |
| --- | --- | ---: | --- |
| `port` | `--port <n>` | `5595` | Port the backend listens on (`0` picks a free one; the log says which). |
| `dataDir` | `--data <folder>` | `data` | Folder for accounts, profiles, tokens and logs. |
| `emptyServerWaitMs` | | `30000` | How long a client's search for an empty gameserver waits for one to register or free up before it is answered with none. |
| `remoteAccess` | `--remote-access` / `--local-only` | `false` | Let other PCs connect: listen on every interface instead of `127.0.0.1` only ([Play with friends](#play-with-friends)). |
| `listenAddress` | `--listen <ip>` | | With remote access on, listen on this one address of your PC (e.g. its VPN address) instead of every interface. |
| `publicAddress` | `--public-address <ip or host>` | | The address players on the internet are sent to for your gameservers and XMPP. A host name is looked up every 5 minutes. |
| `qosPingPort` | `--qos-ping-port <n>` | `22222` | UDP port the backend answers the game's region pings on, as Epic's ping servers did, where it listens ([Regions](#regions)); `0` for none. |
| `vivoxVoice` | | `true` | Fortnite's own Vivox voice chat (5.10 to 14.40; from 14.50 the game has no Vivox and uses Epic's newer voice service, which Core doesn't have) against the backend's Vivox stand-in: the start-up hotfix points the game's `[Vivox] ServerUrl` and `Domain` here. Off, every build keeps what it had. Also on the admin panel's Settings page (Gameplay, Voice chat (Vivox)). |
| `vivoxSipPort` | `--vivox-sip-port <n>` | `5060` | UDP and TCP port of the Vivox stand-in's SIP server, where the backend listens; `0` for none. A second backend on the same PC (a test one) should take another port or `0`. |
| `vivoxRtpPorts` | | `"5062-5199"` | UDP ports the Vivox stand-in's voice (RTP and RTCP, two a call) uses. Forward them and the SIP port for friends on the internet. |
| `vivoxEcho` | | `false` | A player alone in a Vivox channel hears themselves: for testing voice with one client. |
| `saveTheWorldNews` | | Core's | The Save the World "New Updates" popup text (all builds): `{"title": "...", "body": "..."}`. |
| `battleRoyaleNews` | | Core's | The Battle Royale lobby's news box (1.7.2+; 1.9 and later get it as `news.messages[]`, 5.30 and later show it as the News screen's tile): `{"title": "...", "body": "...", "image": "https://..."}`; `{version}` in it becomes the player's build (Core's default title is "Battle Royale - {version}"). The picture shows on 1.9 and later; 5.30 to 6.21 draw it in a 1024x512 slot, 1.9 to 3.5 at its own size beside the text. The admin News tab uploads one and lists the sizes. |
| `lobbyNotice` | | off | The lobby's yellow notice box (the page's `emergencynotice`), 2.4.2 to 6.21 (1.1 to 2.2 have none): `{"enabled": true, "title": "...", "body": "..."}`; 6.10 hides one without a title. Also editable on the admin News tab (Lobby Notice & Login Message). |
| `loginMessage` | | Core's | The login screen's message box (the patch notes): `{"title": "...", "body": "..."}`; `{version}` works here too (Core's default title is "v{version}"). |
| `battleRoyaleVbucks`, `battleRoyaleRewards` | | `false`, all `0` | Battle Royale V-Bucks rewards, in solo, duos, squads, 1.10's 50v50 and, with their own amounts, the limited-time modes (Playground, Creative, Battle Lab, the Arena, tournaments and custom matches pay nothing), once a match per player. `battleRoyaleRewards` is `{"solo": {"perKill": 10, "perWin": 100, "placements": [{"top": 10, "vbucks": 250}, {"top": 25, "vbucks": 100}]}, "duos": {...}, "squads": {...}, "fiftyFifty": {...}, "ltms": {...}}`: each kill pays `perKill`, a win (place 1) `perWin`, and the placement the best one tier it is within, not their sum (a 5th place above pays 250, not 350); the three add up. Amounts are 0 to 100000, `top` 1 to 100, at most 10 tiers a mode. #100's `vbucksPerKill` and `vbucksPerWin` still work, as the same amounts for every mode but the limited-time ones. Also on the admin panel's Settings page, which saves them in `<dataDir>/settings.json`; a value in `config.json` is set again at every start. Needs a Core V2 gameserver that sends its match's `matchId` with the results. |
| `structureLimit`, `structureLimits` | | none | Save the World Storm Shields: how many builds and traps a Storm Shield holds before building is refused. `structureLimit` is every Storm Shield's, and `structureLimits` gives a Storm Shield its own, which wins over it: `{"stonewood": 5000, "plankerton": ..., "cannyValley": ..., "twinePeaks": ...}`. Whole numbers from 1 to 100000; without one a Storm Shield keeps the game's limit (3000). Also on the admin panel's Settings page, which saves them in `<dataDir>/settings.json`; a value in `config.json` is set again at every start. Needs a Core V2 gameserver that asks for it, which picks up a change within 30 seconds. |
| `cheats`, `cheatAccounts` | | `"everyone"`, `[]` | Who may use `cheat` commands on a Core V2 gameserver (the game's cheats and Core's own, a command run on another player with `/Name/` included): `"everyone"`, `"admins"` (only the accounts in `cheatAccounts`, each an account id or display name, in any case) or `"off"`. Anyone else is told cheats are off and nothing runs. Also on the admin panel's Settings page, which saves them in `<dataDir>/settings.json`; a value in `config.json` is set again at every start. Needs a Core V2 gameserver that asks for it, which picks up a change within 30 seconds; an older one lets everyone cheat. |
| `matchmakingGatherSeconds`, `warmupSeconds`, `lateJoin`, `regionFallback` | | `10`, `120`, `false`, `true` | Battle Royale matchmaking waits. `matchmakingGatherSeconds` (0 to 300) is how long a match forming on a free gameserver waits for more parties after the first readies up: the ETA the queue shows. `warmupSeconds` (10 to 1800) is how long the warmup island lasts before the Battle Bus leaves: 120 seconds by default (CoreV2 #256: room for a full lobby of player bots, which come in one at a time, at most one every half second; a saved settings file keeps its own length); blank, the game's own, in full: the game's shorter countdown for a nearly full match waits for a match of full size, not one full of only the players it was assigned (Core V2). With `lateJoin` on, a match still in its warmup takes the parties that queue for its playlist and region, until 15 seconds before the bus, instead of making them wait for a new match. With `regionFallback` on, a player whose region has no gameserver of their build at all plays in another region (and Save the World's search finds another region's); off, players only match in the region they pick and wait until one of its gameservers is free. Also on the admin panel's Settings page, which saves them in `<dataDir>/settings.json`; a value in `config.json` is set again at every start. The warmup and late joining need a Core V2 gameserver, which asks for them before its warmup starts. |
| `matchStartCountdown` | | `true` | Battle Royale's match start countdown on 1.7.2 to 2.4.2 (Epic dropped it in 2.5): while a match forms, the matchmaking panel shows "Match starting in 0:25... Players Connected: 4" instead of the queue's ETA, counting down to when the bus leaves (the gather time left, `matchStartBufferSeconds` for the trip to the island, then the warmup: 15 seconds with late joining and player bots off, else `warmupSeconds` or the game's as its servers report it), and a party sent to a match in its warmup sees that warmup's time left. Also on the admin panel's Matchmaking tab. |
| `matchStartBufferSeconds` | | `25` | Seconds the match start countdown adds between a forming match's players being sent (Play) and the warmup's timer starting on the island, while they travel and load the map (Core-Backend #167: a steady 25 seconds as measured). 0 to 120. A party sent to a warmup already running sees its real time left, without it. Also on the admin panel's Matchmaking tab. |
| `serverRegions` | | `[]` | Regions the gameservers host for together (`NA`, `NAE`, `NAW`, `EU`, `OCE`, `BR`, `ASIA`; `NA` is all of North America, NA-East and NA-West included: [Regions](#regions)): a gameserver whose region (its `-McpRegion`: Core Launcher gives the servers it hosts, on this PC or another, the first region listed, or `NA` when none is, unless the build's own server arguments name another) is one of them takes the players queuing in any of them, each match still in its own region; one in no listed region takes only its own region's. With none or one listed, each gameserver takes only its own region's players. A single region's code (`"EU"`) is taken as that one region. Also on the admin panel's Matchmaking page (Server Regions). |
| `regionPingServers` | | `{}` | Each region's ping servers, which the game pings for its Auto region instead of Epic's: `{"EU": ["203.0.113.5", "ping.example.org:22222"]}` ([Regions](#regions)). Also on the admin panel's Matchmaking page (Auto Region). |
| `adminHosts` | | `[]` | Host names (exact, no wildcards) another PC may open the admin panel by, besides an IP address: `["nas.local", "core.tail1234.ts.net"]` or a comma list. Only for other PCs' connections, once remote admin is on; this PC still needs `localhost` or `127.0.0.1`. The `CORE_ADMIN_HOSTS` environment variable wins over it ([Remote admin with Docker](#remote-admin-with-docker)). |
| `allowedHostingIps` | | `["127.0.0.1", "::1"]` | Trusted Hosting IPs: other PCs whose gameservers may host for this backend ([Gameservers on other PCs](#gameservers-on-other-pcs)). Your PC always may. Also on the admin panel's Settings page. |
| `allowedBuilds` | | `null` (every build) | The Fortnite builds players may use on this backend: a list of the builds Core knows, each by version or changelist (`["1.8", "1.11", "3825894"]`), and `"other"` for builds Core doesn't know; `null` or `"all"` for every build. A build that isn't listed is told an update is required by the game's start-up version check ("Update Required: You have required updates pending."), and its logins ("Unable to login to Fortnite servers. Please try again later.") and matchmaking tickets are refused. Gameservers (the server accounts and the DedicatedServer client) host on any build. Also on the admin panel's Settings page (Allowed Builds), which saves it in `<dataDir>/settings.json`; a value in `config.json` is set again at every start. |
| `radioMusic` | | `{}` | Your own music on the car radio's stations (13.40 to 16.20), on the admin panel's Settings page (Car radio): a sound file (`.m4a` or `.mp4`, AAC, saved with `-movflags +faststart`) in `<dataDir>/party-royale-videos`, or an address ending in `.mp4` or `.m3u8`. A station plays one file, over and over. In this file by the station's id: `{"GEviYjIhzVVzJufW": "mix.m4a"}` (Party Royale `DGeVaWdcXtfpbAaP`, Radio Yonder `GEviYjIhzVVzJufW`, Beat Box `BXrDueZkosvNvxtx`, Power Play `PcQCHxHkBsmjSneR`); without one a station plays Epic's own. Only play music you have the right to. |
| `giveAllCosmetics` | | `false` | Battle Royale (1.8+): give every player every cosmetic of their build. Off, a new locker holds the starter cosmetics and the rest are bought in the item shop with V-Bucks or earned (season level rewards, victory umbrellas); turning it off again takes back what it gave that wasn't bought or earned since. |
| | `--config <file>` | `config.json` | Config file to read. |

`remoteAccess` and `publicAddress` can also be changed on the admin panel's Friends page, which saves them in
`<dataDir>/network.json` (kept with the accounts, so launcher updates keep them). That file overrides `config.json`;
an option given on the command line overrides both and can't be changed in the panel.

Example:

```json
{
  "port": 5595,
  "remoteAccess": true,
  "publicAddress": "203.0.113.7"
}
```

From a launcher: `node src/main.js --port 5595 --data <folder>`. It never prompts, prints `Listening on port <n>` when
ready, exits with code 1 if it can't start (the port is taken, or a data file can't be read: its last `[Core]` line
says which) and 2 for bad options, and shuts down cleanly on Ctrl+C or SIGTERM.

Requests the backend doesn't handle yet are saved to `data/logs/unknown/<CL>.jsonl`, one file per Fortnite build.

## Contributing

Contributions are welcome, whether it is code or an issue report.

### Issue reports

Include all of the following in a report if possible:

1. Fortnite version and CL
2. What you did and what happened
3. Backend log
4. The `data/logs/unknown/<CL>.jsonl` file for your build
5. Core-Backend commit
6. Anything else that may help

**Issues that are overly broad or provide too little information to accurately show or reproduce the problem may be closed until the required details are supplied.**

### Code

Before submitting code:

1. Keep unrelated fixes in separate pull requests
2. Keep your code clean and readable.
3. Test your code and include the builds you tested it on.
4. Base routes and profile data on what the build's client actually sends and expects, not on other builds.
5. Avoid broad version gates unless the compatibility boundary is understood and supported by testing or other evidence.

**Pull requests may be declined when they are inaccurate, untested, overly broad, unrelated to the reported issue, or harmful to other supported versions.**

## ❤️ Support Core

Core is an open-source ecosystem consisting of multiple interconnected projects.

If you find Core useful or appreciate the work that goes into its development, consider supporting the project through GitHub Sponsors.

Your contributions help support the continued development and maintenance of the entire Core ecosystem, including:

- Core gameserver development.
- Backend infrastructure and services.
- Core Launcher development.
- Server assets and related infrastructure.
- Bug fixes, improvements and future development.

All contributions are voluntary. Sponsorship does not provide exclusive functionality, paid features or additional access.

**Support Core:** https://github.com/sponsors/PongooDev

Thank you for supporting Core! ❤️

## Credits

- **PongooDev** — project creator and primary maintainer
- [Core-Backend contributors](https://github.com/PongooDev/Core-Backend/graphs/contributors)
- [LawinServer](https://github.com/Lawin0129/LawinServer) — its copy of Epic's Save the World world info is where the
  theater layouts in `gamedata/theaters.json` come from (GPL-3.0), converted by `tools/theaters/import.mjs`

For more help, join the [Core Discord](https://discord.gg/auzEaKs7AS).

## License

Core-Backend is licensed under the [GNU General Public License v3.0](LICENSE).

Core is made by the Core team (discord.gg/coreuni). If you use or change this project, please keep the Core credits and links.
