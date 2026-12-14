# NOVERSE JAM

Static site + Netlify Function for the NOVERSE JAM workshop registrations.
Plain HTML, CSS and vanilla JS — no front-end build step.

- **Event:** NOVERSE JAM, Dance Bangalore, 9–10 January 2027
- **Workshops:** Rajaram — Song 01 “Use Your Body”, Song 02 “Twist”
- **Slots:** 90 per event. First 20 = Early Bird, remaining = Registration.
- **Fees:** 1 workshop ₹799 / ₹999 · 2 workshops ₹1,499 / ₹1,799
- **Registrations:** saved to your Google Sheet and visible there as rows.

## Preview locally

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File _build/serve.ps1
# http://localhost:4173
```

The local static server does **not** run Netlify Functions. On localhost the booking
flow uses a clearly-labelled preview success state and does **not** write to Google
Sheets. Live submissions work only on Netlify with the environment variables below.

## Flow

1. **Loading screen** — NOVERSE mark + “No Boundaries, No Limits”. It transitions
   automatically to the workshop grid after ~2.4s.
2. **Workshop grid** (`index.html#workshops`) — two-column poster grid from `js/data.js`.
3. **Detail / registration** (`workshop.html?id=130`) — poster hero, workshop picker,
   live Early Bird / Registration fee board, terms, then a saved registration pass.
4. **Google Sheet** — each successful registration appends one row.

## Deploy to Netlify

The site is ready to deploy, but it has not been published from this machine because
no Netlify account/token was supplied.

### Option A — Netlify CLI

1. Install Node.js, then:
   ```powershell
   npm install -g netlify-cli
   netlify login
   ```
2. From this folder:
   ```powershell
   netlify init
   netlify deploy --prod
   ```
3. Add the environment variables in **Site configuration → Environment variables**,
   then redeploy:
   ```text
   GOOGLE_SERVICE_ACCOUNT_EMAIL
   GOOGLE_PRIVATE_KEY
   GOOGLE_SHEET_ID=1v1NL5teujhx25kKeMEOKDx8nxzalbFrBxSI-U0_YLi0
   GOOGLE_SHEET_NAME=Sheet1
   SITE_ORIGIN=https://your-site-name.netlify.app
   ```

### Option B — Git + Netlify dashboard

Push this folder to GitHub/GitLab, then **Add new site → Import an existing project**.
Netlify reads `netlify.toml`, publishes the site and deploys
`netlify/functions/register.js` as a function. Add the same environment variables.

`/api/register` is redirected to the function by `netlify.toml`, so the browser only
talks to the site’s own origin.

## Connect Google Sheets

1. In [Google Cloud Console](https://console.cloud.google.com/):
   - Create/select a project.
   - Enable **Google Sheets API**.
   - **IAM & Admin → Service Accounts → Create service account**.
   - Open it → **Keys → Add key → Create new key → JSON**.
2. From the downloaded JSON use:
   - `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` → `GOOGLE_PRIVATE_KEY` (paste the full value including
     `-----BEGIN PRIVATE KEY-----` / `-----END PRIVATE KEY-----`)
3. Open your sheet:
   <https://docs.google.com/spreadsheets/d/1v1NL5teujhx25kKeMEOKDx8nxzalbFrBxSI-U0_YLi0/edit>
   and click **Share**. Add the service-account email as **Editor**.
4. Set `GOOGLE_SHEET_NAME` to the tab name (`Sheet1` by default). If omitted, the
   function uses the first tab. The tab may be empty — the function writes this
   header row automatically:

   ```text
   Timestamp | Reference | Name | Email | Phone | Instagram | Event ID | Event | Sessions | Tier | Amount (INR) | Payment Status
   ```

5. Deploy again after saving environment variables.

### Viewing registrations

Open the Google Sheet above. Every successful booking appears as a new row, with the
generated `NVR-XXXXXX` reference. Update the **Payment Status** column manually
(`Pending` → `Paid`, or `Cancelled`) as payments are confirmed. Cancelled rows stop
counting toward the 90-slot / Early Bird totals.

## Structure

```text
index.html                     loading screen + workshop grid
workshop.html                  detail + registration shell
css/style.css                  design system, chain backdrop, fee board, form
js/data.js                     events, sessions, prices, formatting, poster markup
js/main.js                     grid render + automatic loading-screen transition
js/workshop.js                 detail render, fee calculator, validation, submit
netlify/functions/register.js  Google Sheets API function (zero npm dependencies)
netlify.toml                   publish/functions config + /api/register redirect
assets/logo.png                supplied NOVERSE mark
assets/bg-chains.jpg           supplied chain backdrop
assets/posters/rajaram.jpg     supplied Rajaram / NOVERSE JAM poster
assets/posters/art1–6.jpg      placeholder poster crops for the other sample events
_build/                        local image tooling + source images (not linked by the site)
```

## Editing events

Everything on the public site lives in `NOVERSE_EVENTS` inside `js/data.js`.
The server uses its own price/session catalogue in
`netlify/functions/register.js` — update both when an event, session or price changes.
The server never trusts prices sent by the browser.

Pricing logic is centralised in `js/data.js`:

- `enrolled < earlyBirdSlots` → Early Bird
- otherwise → Registration
- 1 session → `pricing.single`
- 2+ sessions → `pricing.double` (when defined)

The seats-available progress bar and on-the-spot option have been removed.

## Notes

- No payment gateway is connected. The form collects the registration, and the team
  confirms payment on WhatsApp using the submitted phone number.
- The reference QR is a deterministic registration pass, not a payment receipt.
- Event names for IDs 131–135 remain sample content; only ID 130 is the real
  NOVERSE JAM event.
