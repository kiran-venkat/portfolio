/**
 * GoatCounter loads only in the production build of main (plan §3): CI sets
 * ANALYTICS=goatcounter when the workflow runs for refs/heads/main, so preview deployments,
 * PR builds and local builds never count a visit. Read at build time (static output).
 */
export function analyticsEnabled(
	env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
	return env.ANALYTICS === "goatcounter";
}
