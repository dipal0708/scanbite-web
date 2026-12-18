# ScanBite web

See the [development and deployment guide](AGENTS.md) for code ownership, release steps and verification.

The Next.js client scans barcodes, recognizes label text in the browser and sends reviewed text to the ScanBite API. Images stay in the browser.

## Run locally

Use Node 24 and Corepack. Run commands from this repository. The default API URL is `http://localhost:4000`. To use a different API, copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL` before starting or building. Only put public values in this variable.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

Open [the local app](http://localhost:3000). Start scanbite-app in sample mode or use a running API whose `WEB_ORIGINS` includes this web origin. Choose **Try a sample**, submit the review and calculate two servings. Expect 240 kcal. The conflict sample should show unknown energy with evidence from both sources.

Camera access requires localhost or HTTPS and browser permission. OCR downloads English recognition assets on first use. Test editing text during an upload and choosing **Keep edited text**. Confirm the existing text, barcode and diet remain intact.

## Working on the code

- `app/page.tsx` coordinates the home, review and results screens. `app/camera.tsx` handles media streams and barcode decoding. `app/use-label-photo.ts` manages the OCR worker and preview URLs.
- `app/label-review.tsx` and `app/scan-results.tsx` render the review and results.
- `contracts/` is a local package. `session.ts` manages scan steps, `client.ts` manages API requests and `use-label.ts` manages edits and cancellation. Keep this directory in sync with scanbite-mobile. When the API changes, check `index.mjs`, `index.d.mts` and `barcode.test.mjs` against scanbite-app. Nutrition rules live in the API.

Run `corepack pnpm test`, `corepack pnpm typecheck` and `corepack pnpm format:check` before committing. Apply formatting with `corepack pnpm format`. To run a local production server, leave `SCANBITE_STATIC_EXPORT` unset and run `corepack pnpm build` followed by `corepack pnpm start`.

## Deploy to Render

[Deploy the web blueprint on Render](https://render.com/deploy?repo=https://github.com/dipal0708/scanbite-web/tree/dev). The [blueprint](render.yaml) creates only the static site. It leaves automatic deployments off, so deploy later releases from the site's **Manual Deploy** menu.

Connect `dipal0708/scanbite-web` on branch `dev` as a [Render Static Site](https://render.com/docs/static-sites). Use the repository root, publish `out` and set these build variables in Render.

- `NODE_VERSION=24.20.0`
- `SKIP_INSTALL_DEPS=true` so the build command handles installation
- `SCANBITE_STATIC_EXPORT=true`
- `NEXT_PUBLIC_API_URL=https://scanbite-api-n1ay.onrender.com`

Use this build command. Render serves the exported files directly without a start command.

```sh
corepack pnpm install --frozen-lockfile --prod=false && corepack pnpm build
```

Add the site's exact HTTPS origin to the API service's comma-separated `WEB_ORIGINS` and apply the API configuration. Keep existing origins and omit trailing slashes. Rebuild the website after changing the public API URL. See the [release checks](AGENTS.md#deploy-only-the-website) for an end-to-end test.
