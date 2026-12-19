# ScanBite web development and deployment

## What we develop here

This is the Next.js browser client. People can scan or enter a barcode, upload or photograph a food label, correct recognized text, select a diet, review evidence, calculate portions and compare alternatives.

| Change                                            | Start here                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------------- |
| Entry page, sample menu and stage transitions     | `app/page.tsx`                                                             |
| Camera and barcode decoder                        | `app/camera.tsx`                                                           |
| Browser OCR worker and image preview URLs         | `app/use-label-photo.ts`                                                   |
| Review form, results and styling                  | `app/label-review.tsx`, `app/scan-results.tsx` and `app/styles.css`        |
| Session state, API requests and OCR edit handling | `contracts/session.ts`, `contracts/client.ts` and `contracts/use-label.ts` |

Keep label OCR images in the browser. Food photo mode explicitly sends a compressed image for an estimate, and profile avatars are optional. Protect edits when OCR finishes and release streams and workers on close. Display the API's nutrition and diet results. Keep the shared `contracts/` files synchronized with scanbite-mobile and check API types against scanbite-app when changing request or response fields.

The scanner is in `app/scanner.tsx`. Session refresh and account requests use `app/api.ts`. See `app/auth.tsx`, `app/account.tsx` and `app/tracking.tsx` for account and progress features. Only a separate confirmed diary action may change nutrition totals. Use the local browser test instructions in [README](README.md) before release.

## Develop and verify

Use Node 24 and Corepack from the repository root. The package manager is pinned in `package.json`. Install with `corepack pnpm install --frozen-lockfile`. Keep `pnpm-lock.yaml` and `contracts/` in Git. The local `@scanbite/contracts` package resolves inside this checkout. Do not introduce dependencies on sibling folders.

Copy `.env.example` to `.env.local` if the API is outside the default `http://localhost:4000`. Set `NEXT_PUBLIC_API_URL` to its base URL. Start `corepack pnpm dev` and open [localhost:3000](http://localhost:3000). Stop the dev server before the production build.

```sh
corepack pnpm test
corepack pnpm typecheck
corepack pnpm format:check
corepack pnpm build
corepack pnpm start
```

In development sample mode, **Scan as guest** and **Development samples** should give 240 kcal for two servings of the matching label. Test a conflicting label, denied camera access, manual barcode entry and keeping edits during OCR. Verify that **Start over** clears the image.

## Deploy only the website

Use a [Render Static Site](https://render.com/docs/deploy-nextjs-app) for the browser client. Keep the API and PostgreSQL services separate. Leave `SCANBITE_STATIC_EXPORT` unset for ordinary local development and `next start`.

1. Publish the tested revision to the `dev` branch of `dipal0708/scanbite-web`. Use the [web blueprint](render.yaml) for first setup. For subsequent releases use Manual Deploy on the existing static site. Leave the root directory blank.
2. Set the build variables below. [Next.js embeds public variables in the browser bundle](https://nextjs.org/docs/app/guides/environment-variables), so rebuild after changing the API URL. Keep credentials out of these variables.
3. Configure the build command and publish directory below. Deploy the revision and confirm that Render serves the exported `out/index.html` at `/`. A static site has no start command.
4. On first setup or a domain change, include the exact website origin in the API's `WEB_ORIGINS` and apply the API configuration. Preserve other allowed origins. For example, a website served at `https://scan.example.com/` uses `https://scan.example.com`.
5. Open the deployed HTTPS site. Enter `120 kcal per serving` manually, submit without a barcode and calculate two servings. Expect 240 kcal. Confirm the browser contacts the intended API and check camera access on a supported browser.

| Setting                  | Value                                                                         |
| ------------------------ | ----------------------------------------------------------------------------- |
| `NODE_VERSION`           | `24.20.0`                                                                     |
| `SKIP_INSTALL_DEPS`      | `true`                                                                        |
| `SCANBITE_STATIC_EXPORT` | `true`                                                                        |
| `NEXT_PUBLIC_API_URL`    | `https://scanbite-api-n1ay.onrender.com`                                      |
| Build command            | `corepack pnpm install --frozen-lockfile --prod=false && corepack pnpm build` |
| Publish directory        | `out`                                                                         |

For a failed release, restore the previous working web deployment. If the API address was wrong, correct the environment variable and rebuild. Browser CORS failures usually warrant checking the deployed origin against `WEB_ORIGINS`.
