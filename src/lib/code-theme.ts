/**
 * A Shiki theme made of the site tokens: every colour is a CSS variable, so one highlighted block
 * follows the light/dark toggle with no second theme and no runtime JS. Used with Astro's <Code>.
 */
import type { ThemeRegistrationRaw } from "shiki";

export const statementTheme: ThemeRegistrationRaw = {
	name: "statement-paper",
	type: "light",
	colors: {
		"editor.background": "var(--paper-2)",
		"editor.foreground": "var(--ink)",
	},
	settings: [
		{ settings: { foreground: "var(--ink)", background: "var(--paper-2)" } },
		{
			scope: ["comment", "punctuation.definition.comment"],
			settings: { foreground: "var(--ink-3)", fontStyle: "italic" },
		},
		{
			scope: ["keyword", "storage", "keyword.other", "keyword.operator.logical"],
			settings: { foreground: "var(--accent)" },
		},
		{ scope: ["string", "string.quoted"], settings: { foreground: "var(--credit)" } },
		{ scope: ["constant.numeric", "constant.language"], settings: { foreground: "var(--held)" } },
		{
			scope: ["entity.name.function", "support.function"],
			settings: { foreground: "var(--refused)" },
		},
		{ scope: ["variable.parameter", "constant.other"], settings: { foreground: "var(--ink-2)" } },
	],
};
