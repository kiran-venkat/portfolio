import { defineConfig, devices } from "@playwright/test";

// PW_PORT lets a local run avoid ports other servers hold (reuseExistingServer would reuse them).
const port = Number(process.env.PW_PORT ?? 4321);

export default defineConfig({
	testDir: "tests/e2e",
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [["github"], ["list"]] : "list",
	use: {
		baseURL: `http://localhost:${port}`,
		trace: "retain-on-failure",
	},
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	webServer: {
		// Serves the built dist/, so run `npm run build` first (CI does). `--ignore-lock` keeps
		// Astro 7 in the foreground: without it, Astro backgrounds itself when it detects an AI agent.
		command: `npx astro preview --port ${port} --ignore-lock`,
		url: `http://localhost:${port}`,
		reuseExistingServer: !process.env.CI,
	},
});
