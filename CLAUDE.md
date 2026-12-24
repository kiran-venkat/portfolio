# Portfolio: project index

Plan: ~/Kiran Projects/Job Search/PORTFOLIO_PLAN.md (private; read §2, §5 before any content edit)
Stack: Astro (static) · MDX · Tailwind v4 · React islands (hero, scroll story, demo) · GSAP · NumberFlow · D2 · Observable Plot (build) · Satori · Cloudflare Pages
Design: D2 "Statement paper" (locked). Tokens in src/styles/tokens.css; components in src/components/{layout,chrome,content,signature}; every one is on /kitchen-sink.

## Never

- Write anything on the private denylist (names, dates, phrases; see the plan §2). Those terms never appear in this repo, not even in tests or rules. Write "~3 years", never "4+". Show no employment end dates or "Present".
- Use SparrowPay numbers other than the six sp-* facts; name internal services, tables, schemas, tickets; quote incident details beyond LinkedIn.
- Say the internal LLM agent was "built" by me, or claim any credit for its design: the wording is "contributed to an internal LLM agent for billing ops".
- Say or imply the voice agent routes through the gateway.
- Type a number into prose: use <Fact id="…"/>. Add a fact only with a public source.
- Call paid APIs or LLMs at build or runtime. Add a dependency that ships JS to content pages.
- Link the old S3 gateway dashboard.
- Put private KB paths anywhere in this repo.

## Always

- Run `npm run check` (astro check, biome, vitest, build, facts + confidentiality gates) before saying a slice is done.
- Look at changed pages with Playwright MCP at 390 px and 1280 px, light and dark.
- Keep JS within the plan §13 budgets (home ≤ 150 KB gz after first paint, other pages ≤ 50 KB); islands hydrate client:afterpaint/idle/visible; PGlite loads on click only.
- Render numbers from facts: `<Fact id>` in MDX, and declare every id in the frontmatter `facts[]` (`npm run facts` fails otherwise).
- One slice per branch; spec → plan → slice; acceptance criteria in the PR body.
- Commits: feat(scope): description.

## Parallel slices

- One worktree per slice: `git worktree add ../portfolio-s<N> -b s<N>-<name>` (e.g. `../portfolio-s4`, branch `s4-gateway-case`).
- Dev port 4321+N: `npx astro dev --port 4325` for S4. Never share a port or a worktree between chats.
- Under Claude Code, Astro 7 backgrounds `astro dev` and `astro preview` on its own; stop them with `npx astro dev stop` / `npx astro preview stop`. Playwright starts preview with `--ignore-lock` to stay in the foreground; set `PW_PORT` to your slice's port so it never reuses another server.
- Remove the worktree after its PR merges: `git worktree remove ../portfolio-s<N>`.
