/**
 * Renders an OG card to PNG at build time (S14): Satori lays the card out as SVG with the site's
 * TTF fonts (Satori can't read woff2), then resvg rasterises it. Nothing here ships to the client.
 */
import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { createElement } from "react";
import satori, { type Font } from "satori";
import { Card, HEIGHT, WIDTH } from "./Card";
import type { OgCard } from "./types";

const FONT_DIR = "src/assets/fonts-ttf";
let fonts: Font[] | undefined;
function loadFonts(): Font[] {
	const f = (file: string) => readFileSync(`${FONT_DIR}/${file}`);
	fonts ??= [
		{
			name: "Instrument Serif",
			data: f("InstrumentSerif-Regular.ttf"),
			weight: 400,
			style: "normal",
		},
		{
			name: "Instrument Serif",
			data: f("InstrumentSerif-Italic.ttf"),
			weight: 400,
			style: "italic",
		},
		{ name: "Geist", data: f("Geist-Regular.ttf"), weight: 400, style: "normal" },
		{ name: "Geist", data: f("Geist-SemiBold.ttf"), weight: 600, style: "normal" },
		{ name: "Commit Mono", data: f("CommitMono-Regular.ttf"), weight: 400, style: "normal" },
	];
	return fonts;
}

/** The card as SVG (Satori). `url` is the page address printed in the footer. */
export async function cardSvg(card: OgCard, url: string): Promise<string> {
	return satori(createElement(Card, { card, url }), {
		width: WIDTH,
		height: HEIGHT,
		fonts: loadFonts(),
	});
}

/** The card as a 1200 × 630 PNG. */
export async function cardPng(card: OgCard, url: string): Promise<Uint8Array<ArrayBuffer>> {
	const svg = await cardSvg(card, url);
	const png = new Resvg(svg, {
		fitTo: { mode: "width", value: WIDTH },
		font: { loadSystemFonts: false },
	})
		.render()
		.asPng();
	// A copy on a plain ArrayBuffer, which Response accepts as a body.
	return new Uint8Array(png);
}
