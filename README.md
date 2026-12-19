# ScanBite web

A scanner-first Next.js client for the standalone ScanBite API. Sign in with a password or a registered passkey, or choose **Scan as guest** for the original stateless label workflow. Desktop camera access begins only when you press **Open camera**. Use the floating navigation and dashboard handle on phones.

## Run it

Use Node 24.20.0 and Corepack from this directory. On Windows use `corepack.cmd` if PowerShell blocks scripts.

1. Install with `corepack pnpm install --frozen-lockfile`.
2. Copy `.env.example` to the ignored `.env.local`. Set `NEXT_PUBLIC_API_URL` to your API origin without a trailing slash. The local default is `http://localhost:4000`. Never put secrets here.
3. Run `corepack pnpm dev` and visit [localhost](http://localhost:3000). The local API needs this exact origin in `WEB_ORIGINS`. The default Next production flow uses `corepack pnpm build` and `corepack pnpm start` with `SCANBITE_STATIC_EXPORT` unset.

The existing [hosted API](https://scanbite-api-n1ay.onrender.com/health) served the original five public routes at inspection. Use the migrated v2 server for accounts, profiles, history, favourites, food photos and diary. To use local samples, start the API without a database only in development. Scan as guest, use **Development samples**, choose **match**, submit the review and calculate two servings to get 240 kcal.

## How data moves

- The web app keeps access tokens in memory. The API sets an HttpOnly refresh cookie. Only a sign-in flag is stored in local storage. Serve the API and website under the same registrable domain where possible. Third-party cookie blocking can stop refresh between unrelated domains.
- Barcode images decode locally. Only barcode digits and reviewed text are used for product lookup and analysis. The build script stages English OCR files under ignored `public/ocr` so recognition uses the site's own worker. Add additional photos one at a time and accept, append or discard their text. Verify the measurement basis after OCR.
- Food photo mode sends a compressed image for a Gemini estimate through the API. Label OCR does not use Gemini. Only the reviewed snapshot is saved. Scans have no effect on consumption until **Add to food diary** is pressed.
- The optional estimate uses the [adult DRI equations](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html) for maintenance. It never sets a target automatically. No weight-loss or treatment advice is inferred.
- Smart Swap needs comparable nutrition data. Missing information is not treated as zero. Review packaging for allergens. The example food photography is decorative. Product thumbnails come from the catalog when available.

## Verification

Run `corepack pnpm test`, `corepack pnpm typecheck`, `corepack pnpm lint`, `corepack pnpm format:check` and a production build. To run the browser suite, use a dedicated local test database and the API on port 4107. Use `NODE_ENV=test`, `WEB_ORIGINS=http://localhost:3107`, `WEBAUTHN_ORIGIN=http://localhost:3107`, `WEBAUTHN_RP_ID=localhost`, no external providers and fresh signing secrets. Never use production data.

In this directory set `NEXT_PUBLIC_API_URL=http://localhost:4107` and `SCANBITE_STATIC_EXPORT=true`. Run `corepack pnpm build`, then `python -m http.server 3107 --bind 127.0.0.1 --directory out`. In another shell install Playwright Chromium with `corepack pnpm exec playwright install chromium` or set `PW_CHANNEL=chrome` to use installed Chrome. Run `corepack pnpm e2e`. The tests create temporary users, exercise a virtual authenticator, decode a barcode and a label image, confirm diary changes and capture [screenshots](screenshots). Screenshot names, food values and user profiles are test inputs.

## Render release

Deploy only after explicit approval. Release the API first, confirm `/health/ready` and check the versioned [OpenAPI contract](https://scanbite-api-n1ay.onrender.com/docs-json). Configure its exact web origin, HTTPS passkey origin and relying-party domain. Retain any other allowed origins.

Use the existing Render Static Site, repository `dipal0708/scanbite-web`, branch `dev`, root directory blank and the settings in [render.yaml](render.yaml). Use `NODE_VERSION=24.20.0`, `SKIP_INSTALL_DEPS=true`, `SCANBITE_STATIC_EXPORT=true` and `NEXT_PUBLIC_API_URL=https://scanbite-api-n1ay.onrender.com`. Build with `corepack pnpm install --frozen-lockfile --prod=false && corepack pnpm build`. Publish `out` with no start command. Never deploy a test export. Rebuild after changing the public API URL.

Verify login, refresh on reload, logout, passkeys, camera refusal, image review, confirmed diary portions and account deletion with approved test accounts. For rollback, restore the previous compatible static deployment. Keep database migrations intact. The legacy guest route is available during rollout.
