# NOVERSE JAM

React + Redux Toolkit front end for the NOVERSE JAM workshop registrations, with a
zero-dependency Netlify Function writing every booking to Google Sheets.

- **Event:** NOVERSE JAM, Dance Bangalore, 9–10 January 2027
- **Workshops:** Rajaram — Song 01 “Use Your Body”, Song 02 “Twist”
- **Slots:** 90 per event. First 20 = Early Bird, remaining = Registration.
- **Fees:** 1 workshop ₹799 / ₹999 · 2 workshops ₹1,499 / ₹1,799
- **Registrations:** saved to your Google Sheet and visible there as rows.

## Stack

- **React 18** + **Vite 5**
- **Redux Toolkit** + **React Redux** (`events`, `booking`, `ui` slices)
- **React Router 6** (`/`, `/workshop/:id`, legacy `/workshop.html?id=…`)
- **Netlify Functions** + **Google Sheets API** (service account, no npm packages in the function)
- Plain CSS design system carried over from the original build (`src/styles/style.css`)

## Run locally

Requires Node.js 18+ (Node 20+ recommended).

```powershell
npm install
npm run dev        # http://127.0.0.1:5173
```

Production build preview:

```powershell
npm run build
npm run preview    # http://127.0.0.1:4173
```

`npm run dev` / `npm run preview` serve the static bundle **without** Netlify
Functions. On ports `5173` / `4173` the booking flow shows a clearly-labelled
“Local preview only” success state and does **not** write to Google Sheets. Start
`netlify dev` (or deploy) to exercise the real function.

## Flow

1. **Loading screen** — NOVERSE mark + “No Boundaries, No Limits”. It transitions
   automatically to the workshop grid after ~2.4s (900ms with reduced motion).
   The mark is not a button. Returning to `/#workshops` skips the intro.
2. **Workshop grid** — two-column poster grid; tier/price labels update from the
   live Google Sheets count when the function is available.
3. **Detail / registration** — poster hero, workshop picker, Early Bird /
   Registration fee board, terms, then a saved registration pass.
4. **Google Sheet** — each successful registration appends one row.

## Redux state

| Slice | Responsibility |
| --- | --- |
| `events` | Event catalogue, live enrolled counts / tier refresh (`fetchLiveCounts`) |
| `booking` | Selected sessions, form fields, validation, submission (`submitRegistration`), success result |
| `ui` | Whether the loading intro has already played this session |

The browser never sends a price. `netlify/functions/register.js` recalculates the
active tier and amount from Google Sheets before appending a row.

## Deploy to Netlify

The site is ready to deploy, but it has not been published from this machine because
no Netlify account/token was supplied. `netlify.toml` is configured for:

- build command `npm run build`
- publish directory `dist`
- functions directory `netlify/functions`
- `/api/register` → `/.netlify/functions/register`
- SPA fallback to `index.html`

### Option A — Netlify CLI

```powershell
npm install -g netlify-cli
netlify login
netlify init
netlify deploy --prod
```

Then add the environment variables in **Site configuration → Environment variables**
and redeploy:

```text
GOOGLE_SERVICE_ACCOUNT_EMAIL
GOOGLE_PRIVATE_KEY
GOOGLE_SHEET_ID=1v1NL5teujhx25kKeMEOKDx8nxzalbFrBxSI-U0_YLi0
GOOGLE_SHEET_NAME=Sheet1
SITE_ORIGIN=https://your-site-name.netlify.app
```

### Option B — Git + Netlify dashboard

Push the folder to GitHub/GitLab, then **Add new site → Import an existing project**.
Netlify reads `netlify.toml`, builds the React app and deploys
`netlify/functions/register.js` as a function. Add the same environment variables.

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
index.html                     Vite entry shell
vite.config.js                 Vite + React plugin, dev/preview ports
package.json                   React / Redux / Router / Vite dependencies
src/main.jsx                   React root + Redux Provider + BrowserRouter
src/App.jsx                    routes + page body class management
src/pages/HomePage.jsx         loading screen → workshop grid
src/pages/WorkshopPage.jsx     detail page, live availability, more sessions
src/pages/NotFoundPage.jsx     fallback route
src/components/BookingForm.jsx form, fee board, validation, submit button
src/components/SuccessView.jsx registration pass / success state
src/components/EventCard.jsx   grid card
src/components/Poster.jsx      real poster or generated placeholder poster
src/components/RegistrationPass.jsx deterministic pass SVG
src/store/eventsSlice.js       catalogue + live counts thunk
src/store/bookingSlice.js      booking form state + submission thunk
src/store/uiSlice.js           intro-seen flag
src/data/events.js             events, sessions, prices, formatting helpers
src/utils/booking.js           validation, quote, pass matrix, reference
src/styles/style.css           design system, chain backdrop, fee board, form
public/assets/                 logo, chain backdrop, posters
netlify/functions/register.js  Google Sheets API function (zero npm dependencies)
netlify.toml                   build/functions config + redirects + headers
```

## Editing events

Public event content lives in `EVENTS` inside `src/data/events.js`. The server uses
its own price/session catalogue in `netlify/functions/register.js` — update both
when an event, session or price changes. The server never trusts prices sent by the
browser.

Pricing logic is centralised in `src/data/events.js`:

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
