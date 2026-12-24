import { defineConfig, devices } from "@playwright/test";

const port = 4321;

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
