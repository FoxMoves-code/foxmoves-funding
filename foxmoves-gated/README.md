# FoxMoves Funding Pathway — licence-gated delivery

This package hosts the Funding Pathway on **Azure Static Web Apps** and only opens it
to someone who enters a valid **Gumroad licence key**. It mirrors the structure you use
for your calculation apps: the thing you don't want handed out — here, the pathway
content — is served by a function **after** the key is checked, and never sits at a
public, downloadable URL. The Gumroad secret stays on the server.

## What's in here

```
index.html                 The licence-gate "shell" (FoxMoves-branded). The only public page.
staticwebapp.config.json   Azure Static Web Apps routing + security headers.
api/
  verify/                  POST /api/verify  — checks the key with Gumroad, returns a short-lived token.
  deck/                    GET  /api/deck    — returns the pathway HTML, but only with a valid token.
  content/deck.html        The pathway itself. Lives with the API, so it is NOT on the public site.
  host.json, package.json  Azure Functions config (no npm dependencies needed).
```

## How it works (the flow)

1. A buyer opens your site and sees only the gate (no pathway content is in `index.html`).
2. They paste their Gumroad licence key → the shell calls `POST /api/verify`.
3. `verify` asks Gumroad's licence API whether the key is real and not refunded/disputed.
   Your Gumroad product ID and the signing secret live in server settings, never in the browser.
4. On success it returns a signed token that expires (default 12 hours).
5. The shell loads `GET /api/deck?t=<token>` into a full-page frame. `deck` checks the
   token and only then returns the pathway. Without a valid token it returns 401.

## One-time setup

### 1. Gumroad
- In the product, turn **on** "Generate a unique licence key per sale"
  (Product → Settings → check *"Generate a licence key…"*).
- Get your **product ID**. Easiest: call the API once with your Gumroad access token —
  `GET https://api.gumroad.com/v2/products` — and copy the product's `id`.
  (Older products can use the product **permalink** instead; see env vars below.)

### 2. Deploy to Azure Static Web Apps
- Push this folder to a GitHub repo.
- Azure Portal → **Create a resource → Static Web App** → connect that repo.
  - **App location:** `/`
  - **Api location:** `api`
  - **Output location:** (leave blank)
- Azure adds a GitHub Action and deploys on every push to the branch.

### 3. Application settings (Azure Portal → your Static Web App → **Configuration**)
| Name | Required | Value |
|---|---|---|
| `TOKEN_SECRET` | yes | A long random string (e.g. 40+ chars). This signs access tokens — keep it secret. |
| `GUMROAD_PRODUCT_ID` | yes* | Your Gumroad product `id`. |
| `GUMROAD_PRODUCT_PERMALINK` | yes* | *Only if* you don't use a product ID — the product's permalink instead. |
| `TOKEN_TTL_SECONDS` | no | How long an unlock lasts. Default `43200` (12h). |
| `MAX_USES` | no | Cap activations per key to limit sharing (e.g. `5`). Default `0` = no cap. |

\* Set **either** `GUMROAD_PRODUCT_ID` **or** `GUMROAD_PRODUCT_PERMALINK`.

### 4. Point Gumroad at the site
On the product's **Content** (shown after purchase) and/or the receipt, add a button/link
to your Static Web App URL, e.g. `https://<your-app>.azurestaticapps.net`, telling buyers
to open it and enter the licence key from their receipt. Later you can map your own
subdomain (e.g. `pathway.foxmoves.com`) in the Static Web App's **Custom domains**.

## Updating the pathway later
Replace `api/content/deck.html` with the new export and push to GitHub — Azure redeploys
automatically. Nothing else changes.

## What this protects — and what it can't
This stops the two things that matter at this price point: **non-buyers can't open it**,
and **buyers can't just forward a file** to someone else. What no browser-based product
can prevent is a buyer seeing the content they legitimately opened (it has to render to be
used). So treat the gate as access control, and lean on your **FoxMoves branding** and a
short **licence/terms** line for the rest.

### Optional hardening (later, if you want to go further)
- **Minify/obfuscate** `deck.html` before shipping (raises the effort to reuse the source).
- **Activation cap** via `MAX_USES` to blunt wide key-sharing.
- **Load the pathway in pieces** on demand instead of one response, so no single network
  call contains the whole thing. More involved — worth it only if the content value grows.

## Local testing (optional)
```
npm i -g @azure/static-web-apps-cli
swa start . --api-location api
# then set the same env vars in a local settings file for the api
```
