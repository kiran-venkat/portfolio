# Kiran RV: portfolio

Source for [kiranrv.pages.dev](https://kiranrv.pages.dev). Static Astro site (React islands only where
something moves), deployed to Cloudflare Pages from GitHub Actions.

```sh
npm ci
npx astro dev --port 4340   # any free port
npm run check      # astro check, biome, vitest, build, facts + confidentiality gates
npm run test:e2e   # Playwright: smoke + axe, keyboard, demo, SEO (after a build; PW_PORT=4340)
```

## CI gates

`ci.yml` runs on every PR and on `main`: astro check, Biome, Vitest, the build (CV PDF + CSP),
the facts and confidentiality gates, Playwright (every route: 200, no console errors, axe in both
themes; the keyboard run; the demo counts; visual snapshots), then deploys and runs Lighthouse CI
on the deployment (`lighthouserc.json`, via `scripts/lighthouse.ts`). `links.yml` runs lychee on
PRs and weekly (`lychee.toml`).

- **e2e specs** import `test`/`expect` from `tests/e2e/fixtures.ts`: it aborts analytics requests
  and fails any test whose page logs a console error (main builds load GoatCounter; the aborted
  script's own load error is the one thing skipped).
- **Lighthouse locally:** `CHROME_PATH="$(node -e "import('playwright').then(m=>console.log(m.chromium.executablePath()))")" node scripts/lighthouse.ts https://<deployment>.kiranrv.pages.dev`.
  `is-crawlable` is excepted while `site.launched` is false, and on Cloudflare preview hosts
  (Cloudflare marks those noindex itself); every other SEO audit stays at 1.0.

### Visual snapshots

`tests/e2e/visual.spec.ts` compares home, the gateway case study, the demo's final state and /cv
at 390 and 1280 px, light and dark, against baselines in `tests/e2e/__screenshots__/`. They are
Linux renders made on the CI runner (macOS rasterises fonts differently, so the spec skips there).
After an intended visual change, refresh them from the branch:

```sh
gh workflow run ci.yml --ref <branch> -f update-snapshots=true
gh run watch "$(gh run list --workflow ci.yml --branch <branch> --event workflow_dispatch --limit 1 --json databaseId -q '.[0].databaseId')"
gh run download "$(gh run list --workflow ci.yml --branch <branch> --event workflow_dispatch --limit 1 --json databaseId -q '.[0].databaseId')" -n visual-snapshots -D tests/e2e/__screenshots__
git add tests/e2e/__screenshots__ && git commit -m "test(visual): update snapshots"
```

- Every number on the site comes from `src/data/facts.yaml`; `npm run facts` fails the build on an
  unknown or unverified fact, or on a fact a page doesn't declare in its frontmatter `facts[]`.
- `/kitchen-sink` shows every shared component (noindex, not in the sitemap).
- D2 diagrams need the [`d2`](https://d2lang.com) binary at build (CI installs it).
- Fonts: Instrument Serif, Geist and Commit Mono (SIL OFL 1.1, licences in `public/fonts/LICENSES/`),
  self-hosted Latin subsets. GSAP is used under its no-charge Standard License.

Set `SITE_URL` to build for another origin (default `https://kiranrv.pages.dev`).
