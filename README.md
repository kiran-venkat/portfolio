# Kiran RV: portfolio

Source for [kiranrv.pages.dev](https://kiranrv.pages.dev). Static Astro site, deployed to Cloudflare Pages from GitHub Actions.

```sh
npm ci
npm run dev        # http://localhost:4321
npm run check      # astro check, biome, vitest, build, confidentiality gate
npm run test:e2e   # Playwright smoke + axe (after a build)
```

Set `SITE_URL` to build for another origin (default `https://kiranrv.pages.dev`).
