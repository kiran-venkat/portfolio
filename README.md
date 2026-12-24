# Kiran RV: portfolio

Source for [kiranrv.pages.dev](https://kiranrv.pages.dev). Static Astro site (React islands only where
something moves), deployed to Cloudflare Pages from GitHub Actions.

```sh
npm ci
npx astro dev --port 4340   # any free port
npm run check      # astro check, biome, vitest, build, facts + confidentiality gates
npm run test:e2e   # Playwright smoke + axe (after a build; PW_PORT=4340 to pick the port)
```

- Every number on the site comes from `src/data/facts.yaml`; `npm run facts` fails the build on an
  unknown or unverified fact, or on a fact a page doesn't declare in its frontmatter `facts[]`.
- `/kitchen-sink` shows every shared component (noindex, not in the sitemap).
- D2 diagrams need the [`d2`](https://d2lang.com) binary at build (CI installs it).
- Fonts: Instrument Serif, Geist and Commit Mono (SIL OFL 1.1, licences in `public/fonts/LICENSES/`),
  self-hosted Latin subsets. GSAP is used under its no-charge Standard License.

Set `SITE_URL` to build for another origin (default `https://kiranrv.pages.dev`).
