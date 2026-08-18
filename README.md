# Streamline — RTSP Organization Camera Platform

Streamline is a multi-user RTSP camera platform for private camera sources, shared organization fleets, secure HLS embeds, subscriptions, and privacy-minimized analytics. RTSP URLs and credentials remain server-side; browsers receive only protected HLS playback details after authorization.

> **Current posture:** The web platform, organizations, Stripe test billing, plan catalog, secure embeds, and analytics are ready. The dedicated `ffmpeg` media server is **not yet connected**. Until it is provisioned, stream controls safely report that the media service is unavailable.

## Contents

1. [Platform capabilities](#platform-capabilities)
2. [Local setup](#local-setup)
3. [Organization onboarding](#organization-onboarding)
4. [Plans, subscriptions, and billing](#plans-subscriptions-and-billing)
5. [Administrator plan catalog](#administrator-plan-catalog)
6. [Camera and stream lifecycle](#camera-and-stream-lifecycle)
7. [Secure embeds and branding](#secure-embeds-and-branding)
8. [Analytics and CSV exports](#analytics-and-csv-exports)
9. [Dedicated RTSP-to-HLS media server](#dedicated-rtsp-to-hls-media-server)
10. [Operations and troubleshooting](#operations-and-troubleshooting)

## Platform capabilities

| Area | What is available |
|---|---|
| **Secure sign-in** | `/sign-in` launches the existing secure portal authentication flow and explains organization member access. |
| **Organizations** | Owners create shared fleets and add signed-in users as managers, operators, or viewers. |
| **Cameras** | Add, edit, delete, start, stop, and inspect RTSP cameras. Raw source URLs are never returned to browsers. |
| **Streaming** | The architecture supports the exact `idle`, `connecting`, `live`, and `error` states, plus browser HLS playback once the media host is active. |
| **Hybrid catalog** | Administrators manage application plan content, entitlements, visibility, ordering, and mapped Stripe Price IDs. Stripe remains the financial system of record. |
| **Secure embeds** | Organization members can copy protected camera iframe URLs with themes, responsive presets, optional controls, and organization branding. |
| **Analytics** | Admins see platform-wide aggregates; organization owners see only their own fleet trends, per-camera comparisons, and safe CSV exports. |
| **Future actions** | Recording and Snapshot intentionally show `coming soon` until storage and retention workflows are added. |

## Local setup

### 1. Obtain the project

```bash
git clone https://github.com/waghrahul3/rtspprojectmanus.git streamline
cd streamline
pnpm install
```

The project uses React, Express, tRPC, Drizzle, a MySQL/TiDB-compatible database, Stripe, and a separate media-service package. Never commit `.env` files, RTSP URLs, Stripe secret keys, or media-server API keys.

### 2. Configure secure project variables

Set values through the project secrets/settings interface, never in browser code or committed files.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Managed application database connection. |
| `JWT_SECRET` | Secure application session signing. |
| `STRIPE_SECRET_KEY` | Server-side Stripe API access. |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Browser-facing Stripe configuration. |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signature verification. |
| `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_STUDIO`, `STRIPE_PRICE_SCALE` | Seed Price ID mappings for the initial catalog. |
| `MEDIA_SERVER_URL` | Private media-service base URL; leave unset until the media host is active. |
| `MEDIA_SERVER_API_KEY` | Private backend-to-media-service API key; never expose to browsers. |

### 3. Apply schema changes and run locally

Review generated migration SQL before applying it to production.

```bash
pnpm drizzle-kit generate
pnpm drizzle-kit migrate
pnpm dev
```

Open `/sign-in` to enter the organization-focused portal.

### 4. Validate before a release

```bash
pnpm check
pnpm vitest run
```

## Organization onboarding

### Step 1 — Sign in

Open `/sign-in` and select **Continue securely**. This page intentionally does not display organization names, camera names, or embed information before authentication.

### Step 2 — Create a shared workspace

After sign-in, select **Organizations → New organization**. The creator becomes the **organization owner** and manages the organization’s shared fleet, billing, members, branding, and owner analytics.

### Step 3 — Add teammates

Add a user by the email address associated with their existing Streamline account. A user must complete their first sign-in before an owner can add them.

| Role | View cameras/embeds | Start and stop cameras | Manage members, branding, or billing |
|---|---:|---:|---:|
| Owner | Yes | Yes | Yes |
| Manager | Yes | Yes | No |
| Operator | Yes | Yes | No |
| Viewer | Yes | No | No |

### Step 4 — Select a plan

An owner chooses **Plan & billing** in the organization workspace. The owner’s selected subscription governs active-camera capacity for shared fleets they own; teammates use that organization entitlement.

### Step 5 — Add cameras

Open **Cameras**, choose an organization from the workspace selector, and select **Add camera**. Enter a clear name and RTSP URL. The source remains on the protected server and is not returned in later list queries.

## Plans, subscriptions, and billing

| Seeded plan | Monthly test price | Active camera allowance | Intended use |
|---|---:|---:|---|
| Starter | US$12 | 2 | Focused private workspace. |
| Studio | US$29 | 6 | Team fleets and secure embed analytics. |
| Scale | US$79 | 20 | Multi-site fleet operations. |

### Owner subscription flow

1. The owner opens **Subscription** or **Plan & billing**.
2. The owner chooses a visible hybrid-catalog plan.
3. The backend creates Stripe Checkout using the selected plan’s mapped Stripe Price ID.
4. Stripe processes the subscription.
5. The verified webhook maps the Stripe price back to the catalog plan key.
6. That catalog allowance is used when organization cameras start streams.
7. The owner can use **Manage billing** for Stripe’s customer portal.

> **Price versioning rule:** Do not edit a live Stripe Price. Create a new price, update the catalog mapping for new Checkout sessions, and migrate existing subscribers deliberately through Stripe.

### Moving from Stripe test to production

1. Create matching live products and recurring monthly prices in Stripe.
2. Set production keys and Price IDs through secure settings.
3. Register `https://YOUR_WEB_APP_DOMAIN/api/stripe/webhook`.
4. Subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`.
5. Store the endpoint signing secret as `STRIPE_WEBHOOK_SECRET`.
6. Perform a controlled production Checkout and customer-portal check before launch.

## Administrator plan catalog

Open **Admin → Plan catalog**. Administrators control portal copy and capacity; Stripe controls charges, invoices, tax, and financial subscriptions.

### Create a plan

1. Create an active recurring monthly price in Stripe.
2. Select **Create plan** in the admin catalog.
3. Enter a plan key, display name, description, allowance, monthly amount, Stripe Price ID, feature bullets, display order, visibility, and recommendation state.
4. Save. The application validates that the Stripe Price exists, is active, has a monthly recurring interval, uses USD, and matches the displayed amount.

### Edit or archive a plan

You can update portal copy, allowance, feature bullets, visibility, ordering, recommendation status, or the Price ID mapping. Changed Price IDs affect **new Checkout sessions only**. **Archive** soft-retires unused non-default plans, preserves history, and refuses to archive Starter or a plan with subscriber assignments.

## Camera and stream lifecycle

| State | Meaning | First action |
|---|---|---|
| `idle` | Not running through the media service. | Select **Start** after media activation. |
| `connecting` | Backend requested stream startup. | Wait for RTSP/HLS connection. |
| `live` | Media service reports an HLS manifest. | Play in the dashboard or authorized embed. |
| `error` | Source, media service, or entitlement issue. | Read the displayed error and inspect media logs. |

The media service is authoritative for `ffmpeg` lifecycle state; the database is the durable dashboard read model. Before the media host is connected, Start safely reports media-service unavailability.

## Secure embeds and branding

Authorized organization members copy an iframe URL from a camera card. The URL is protected: it requires a valid Streamline session and organization membership.

```html
<iframe
  src="https://YOUR_WEB_APP_DOMAIN/embed/CAMERA_ID?theme=aurora&preset=wall&controls=0"
  title="Secure camera embed"
  loading="lazy"
  allow="autoplay"
></iframe>
```

| Parameter | Values | Default |
|---|---|---|
| `theme` | `streamline`, `midnight`, `aurora`, `ivory` | `streamline` |
| `preset` | `responsive`, `wall`, `mobile` | `responsive` |
| `controls` | `0` hides native controls; `1` shows them | `1` |

| Preset | Intended placement |
|---|---|
| Responsive | General dashboard, fluid 16:9 layout. |
| Wall | Large display, compact in-video identity/status treatment, hidden native controls by default. |
| Mobile | Narrow dashboard column, visible native controls for touch users. |

Owners can configure **Organizations → Embed branding** with an optional public HTTPS logo, a primary `#RRGGBB` color, and an accent `#RRGGBB` color. This branding is delivered only to successful authorized embeds.

See [the secure embed guide](docs/secure-embed.md) for the detailed contract.

## Analytics and CSV exports

Each authorized embed open records only the camera, organization, authenticated viewer account reference, presentation variant, and timestamp. Reports are aggregated and do not show RTSP sources, IP addresses, or viewer identity.

### Owner fleet analytics

Organization owners can view:

1. Per-camera/link opens and distinct authenticated viewers.
2. UTC date-range filters shared by dashboard totals and CSV output.
3. A zero-filled daily views trend chart.
4. Up to eight color-keyed per-camera comparison series.
5. A safe CSV export with organization, camera, presentation, opens, viewer count, latest open, and selected UTC interval.

The export neutralizes spreadsheet formulas and explains the no-data state if the selected date range contains no events. Platform administrators can see a separate platform-wide aggregate in **Admin**; organization owners see their own fleets only.

## Dedicated RTSP-to-HLS media server

The dedicated host runs `media-server/`. It keeps `ffmpeg` processes and RTSP credentials away from the web container and produces protected HLS segments.

| Endpoint | Audience | Exposure rule |
|---|---|---|
| `/v1/streams` | Streamline backend | Private network or strict allowlist, authenticated by `MEDIA_SERVER_API_KEY`. |
| `/hls/` | Authorized browser player | HTTPS only and protected by per-stream playback tokens. |
| `/health` | Private monitoring | Private network or strict allowlist. |

### Step 1 — Provision the server

Use Ubuntu 24.04 with a DNS record such as `media.example.com`. Start a small pilot at **2 vCPU / 4 GB RAM**, then size from measured resolution, codec, bitrate, and concurrent transcode load. Prefer private routing, VPN, or a site-to-site tunnel to camera networks.

```bash
sudo apt-get update
sudo apt-get install -y ffmpeg nginx certbot python3-certbot-nginx git curl rsync
# Install Node.js 20+ using your approved distribution method.
node --version

sudo useradd --system --home /opt/rtsp-media --shell /usr/sbin/nologin rtspmedia
sudo install -d -o rtspmedia -g rtspmedia -m 0750 \
  /opt/rtsp-media /var/lib/rtsp-media/hls /etc/rtsp-media
```

### Step 2 — Install the media package

```bash
sudo git clone https://github.com/waghrahul3/rtspprojectmanus.git /srv/streamline
sudo rsync -a --delete /srv/streamline/media-server/ /opt/rtsp-media/
sudo chown -R rtspmedia:rtspmedia /opt/rtsp-media /var/lib/rtsp-media
```

Never copy `.env` files, production RTSP URLs, or camera credentials into Git.

### Step 3 — Configure the service

```bash
sudo cp /opt/rtsp-media/config.example.json /etc/rtsp-media/config.json
sudo chown rtspmedia:rtspmedia /etc/rtsp-media/config.json
sudo chmod 0640 /etc/rtsp-media/config.json
openssl rand -base64 48
sudo nano /etc/rtsp-media/config.json
```

Use settings similar to this and replace every example value:

```json
{
  "server": { "host": "127.0.0.1", "port": 8787, "publicBaseUrl": "https://media.example.com" },
  "security": { "apiKey": "PASTE_A_HIGH_ENTROPY_RANDOM_VALUE", "trustedProxyCidrs": ["10.0.0.0/8"] },
  "cors": { "allowedOrigins": ["https://YOUR_WEB_APP_DOMAIN"] },
  "streams": { "maxConcurrent": 2, "restartOnFailure": true, "restartDelayMs": 5000 }
}
```

Keep concurrency low until real load has been measured. Leave audio disabled unless it is required and you have addressed consent and retention obligations.

### Step 4 — Configure Nginx and TLS

```bash
sudo cp /opt/rtsp-media/nginx/rtsp-media.conf /etc/nginx/sites-available/rtsp-media
sudo nano /etc/nginx/sites-available/rtsp-media
sudo ln -sf /etc/nginx/sites-available/rtsp-media /etc/nginx/sites-enabled/rtsp-media
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d media.example.com
```

Replace sample domains and CIDRs. Never expose `/v1/` or `/health` to the public internet. `/hls/` remains HTTPS-accessible because protected playback needs it.

### Step 5 — Start the system service

```bash
sudo cp /opt/rtsp-media/systemd/rtsp-media.service /etc/systemd/system/rtsp-media.service
sudo systemctl daemon-reload
sudo systemctl enable --now rtsp-media
sudo systemctl status rtsp-media
sudo journalctl -u rtsp-media -n 100 --no-pager
```

Confirm a clean restart after a controlled reboot before connecting production cameras.

### Step 6 — Connect the application

| Project secret | Value |
|---|---|
| `MEDIA_SERVER_URL` | `https://media.example.com` |
| `MEDIA_SERVER_API_KEY` | The exact `security.apiKey` from the media host. |

Then start a camera and verify:

```text
idle → connecting → live
```

Confirm HLS playback, secure embeds, real-time status, Stop behavior, and HLS cleanup back to `idle`. Verify that RTSP source data never reaches browser tools, API responses, analytics, embeds, or CSVs.

## Operations and troubleshooting

| Symptom | Likely cause | First response |
|---|---|---|
| Media service unavailable | Media URL/key unset or host stopped. | Configure `MEDIA_SERVER_URL` and `MEDIA_SERVER_API_KEY`; check systemd. |
| Camera stays `connecting` | Network path or media transcode issue. | Check RTSP reachability, credentials, codec, host logs, and capacity. |
| Camera is `error` | Source, media, or entitlement problem. | Read the error; inspect media logs and active-camera allowance. |
| Embed says **Access restricted** | No portal session or organization role. | Sign in at `/sign-in`; ask the owner to add the member. |
| Checkout cannot start | Inactive or missing mapped Stripe Price. | Verify the plan Price ID in Admin and Stripe. |
| Plan cannot archive | It is Starter or has subscribers. | Hide it if needed; migrate subscribers before retirement. |
| Analytics is empty | Selected UTC range has no authorized embed opens. | Expand the range or open an authorized embed. |

Run these checks before publishing changes:

```bash
pnpm check
pnpm vitest run
```

## Further reading

- [Secure embed guide](docs/secure-embed.md)
- [Media-server activation guide](docs/media-server-activation.md)
- [Media-server operational README](media-server/README.md)
- [Stripe test-sandbox activation](docs/stripe-sandbox-activation.md)
- [Verification notes](docs/verification-notes.md)
