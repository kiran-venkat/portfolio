/**
 * The OG card layout (S14): a D2 "Statement paper" document on the desk, 1200 × 630, light
 * theme. Satori lays it out (flexbox only), so every element with more than one child is a flex
 * box. Colours are the light tokens (src/styles/tokens.css); type is the site's: Instrument Serif
 * for the document word and the title, Geist for labels, Commit Mono for figures and small print.
 */
import type { CSSProperties, ReactNode } from "react";
import { fitFigure, fitTitle } from "./routes";
import type { OgCard, OgProof } from "./types";

export const WIDTH = 1200;
export const HEIGHT = 630;

/** Light "paper" tokens, copied from src/styles/tokens.css (a unit test keeps them in step). */
export const TOKENS = {
	bg: "#efeadf",
	paper: "#fbf8f1",
	rule: "rgba(32, 26, 16, 0.14)",
	rule2: "rgba(32, 26, 16, 0.28)",
	ink: "#1d1a15",
	ink2: "#4b453b",
	ink3: "#6a6355",
	accent: "#2a3fb0",
	credit: "#1d7346",
} as const;

const SERIF = "Instrument Serif";
const SANS = "Geist";
const MONO = "Commit Mono";

/** Sheet geometry. The sheet runs off the bottom edge, as a document on the desk does. */
const SHEET_X = 44;
const SHEET_TOP = 40;
const PAD_X = 60;
const INNER = WIDTH - 2 * SHEET_X - 2 * PAD_X;
const BOX_W = 312;

const row = (style: CSSProperties = {}): CSSProperties => ({ display: "flex", ...style });
const small: CSSProperties = {
	fontFamily: MONO,
	fontSize: 15,
	color: TOKENS.ink3,
	lineHeight: 1.4,
};

function Header({ card }: { card: OgCard }) {
	return (
		<div style={row({ justifyContent: "space-between", alignItems: "flex-end" })}>
			<div style={row({ flexDirection: "column" })}>
				<div
					style={{
						fontFamily: SERIF,
						fontStyle: "italic",
						fontSize: 50,
						lineHeight: 1,
						color: TOKENS.ink,
					}}
				>
					{card.doc}
				</div>
				<div style={{ ...small, marginTop: 10 }}>{card.from}</div>
			</div>
			<div
				style={row({
					flexDirection: "column",
					alignItems: "flex-end",
					flexShrink: 0,
					marginLeft: 32,
				})}
			>
				{card.stamp && (
					<div
						style={row({
							alignItems: "center",
							border: `2px solid ${TOKENS.credit}`,
							borderRadius: 999,
							padding: "5px 16px 5px 12px",
							marginBottom: card.meta.length > 0 ? 10 : 0,
							color: TOKENS.credit,
							fontFamily: MONO,
							fontSize: 15,
							letterSpacing: 1,
							textTransform: "uppercase",
							transform: "rotate(-2deg)",
						})}
					>
						<div
							style={{
								width: 10,
								height: 10,
								borderRadius: 999,
								background: TOKENS.credit,
								marginRight: 10,
							}}
						/>
						{card.stamp}
					</div>
				)}
				{card.meta.length > 0 && (
					<div style={row({ ...small, color: TOKENS.ink })}>
						<div style={row({ flexDirection: "column", color: TOKENS.ink3, marginRight: 18 })}>
							{card.meta.map((m) => (
								<div key={m.label}>{m.label}</div>
							))}
						</div>
						<div style={row({ flexDirection: "column" })}>
							{card.meta.map((m) => (
								<div key={m.label}>{m.value}</div>
							))}
						</div>
					</div>
				)}
			</div>
		</div>
	);
}

function Footer({ url }: { url: string }) {
	return (
		<div
			style={row({
				position: "absolute",
				left: PAD_X,
				right: PAD_X,
				bottom: 34,
				justifyContent: "space-between",
				borderTop: `1px solid ${TOKENS.rule2}`,
				paddingTop: 14,
				...small,
			})}
		>
			<div>{url}</div>
			<div>every figure links to its source</div>
		</div>
	);
}

function Title({ card, size }: { card: OgCard; size: number }) {
	return (
		<div
			style={{
				display: "block",
				fontFamily: SERIF,
				fontSize: size,
				lineHeight: 1.02,
				letterSpacing: -0.6,
				textWrap: "balance",
				color: TOKENS.ink,
			}}
		>
			{card.title}
			{card.accent && (
				<span style={{ fontStyle: "italic", color: TOKENS.accent }}> {card.accent}</span>
			)}
		</div>
	);
}

function AmountDue({ heading, proof }: { heading: string; proof: OgProof }) {
	const inner = BOX_W - 2 * 24 - 4;
	return (
		<div
			style={row({
				flexDirection: "column",
				alignItems: "flex-end",
				width: BOX_W,
				flexShrink: 0,
				border: `2px solid ${TOKENS.ink}`,
				padding: "18px 24px 20px",
				marginLeft: 44,
			})}
		>
			<div style={small}>{heading}</div>
			{proof.figure ? (
				<div
					style={{
						fontFamily: MONO,
						fontSize: fitFigure(proof.figure, inner, 92),
						lineHeight: 1.1,
						letterSpacing: -1,
						color: TOKENS.credit,
						marginTop: 6,
					}}
				>
					{proof.figure}
				</div>
			) : null}
			<div
				style={{
					fontFamily: SANS,
					fontSize: proof.figure ? 18 : 22,
					lineHeight: 1.35,
					color: TOKENS.ink2,
					textAlign: "right",
					textWrap: "balance",
					marginTop: 8,
				}}
			>
				{proof.label}
			</div>
		</div>
	);
}

function Strip({ proofs }: { proofs: readonly OgProof[] }) {
	return (
		<div style={row({ flexDirection: "column", marginTop: 30 })}>
			<div style={{ height: 1, background: TOKENS.ink }} />
			<div style={{ height: 1, background: TOKENS.ink, marginTop: 3 }} />
			<div style={row({ marginTop: 18 })}>
				{proofs.map((p, i) => (
					<div
						key={p.factId ?? p.label}
						style={row({
							flexDirection: "column",
							flex: 1,
							paddingLeft: i === 0 ? 0 : 20,
							paddingRight: 16,
							borderLeft: i === 0 ? "none" : `1px solid ${TOKENS.rule2}`,
						})}
					>
						<div
							style={{
								fontFamily: MONO,
								fontSize: 38,
								lineHeight: 1.1,
								letterSpacing: -1,
								color: TOKENS.ink,
							}}
						>
							{p.figure}
						</div>
						<div
							style={{
								fontFamily: SANS,
								fontSize: 16,
								lineHeight: 1.35,
								color: TOKENS.ink2,
								marginTop: 6,
							}}
						>
							{p.label}
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

export function Card({ card, url }: { card: OgCard; url: string }): ReactNode {
	const statement = card.variant === "statement";
	const lead = card.proofs[0];
	const titleSize = statement
		? fitTitle(
				`${card.title} ${card.accent ?? ""}`,
				{ width: INNER, height: 136 },
				[66, 62, 58, 54],
			)
		: fitTitle(
				card.title,
				{ width: INNER - BOX_W - 44, height: 330 },
				[88, 84, 80, 76, 72, 68, 64, 60, 56, 52, 48],
			);
	return (
		<div
			style={row({
				width: WIDTH,
				height: HEIGHT,
				background: TOKENS.bg,
				position: "relative",
			})}
		>
			<div
				style={row({
					position: "absolute",
					left: SHEET_X,
					right: SHEET_X,
					top: SHEET_TOP,
					bottom: -20,
					flexDirection: "column",
					background: TOKENS.paper,
					boxShadow:
						"0 2px 6px -2px rgba(40, 30, 10, 0.10), 0 28px 50px -26px rgba(40, 30, 10, 0.40)",
					// The bottom padding keeps the body clear of the footer (absolute, 34 px up).
					padding: `40px ${PAD_X}px 104px`,
				})}
			>
				<Header card={card} />
				<div style={{ height: 2, background: TOKENS.ink, marginTop: 22 }} />
				{statement ? (
					<div style={row({ flexDirection: "column", marginTop: 26 })}>
						{card.kicker && (
							<div
								style={{
									fontFamily: SANS,
									fontWeight: 600,
									fontSize: 26,
									color: TOKENS.ink2,
									marginBottom: 6,
								}}
							>
								{card.kicker}
							</div>
						)}
						<Title card={card} size={titleSize} />
						<Strip proofs={card.proofs} />
					</div>
				) : (
					<div style={row({ flex: 1, alignItems: "center", justifyContent: "space-between" })}>
						<div style={row({ flex: 1 })}>
							<Title card={card} size={titleSize} />
						</div>
						{lead && <AmountDue heading={card.proofHeading} proof={lead} />}
					</div>
				)}
				<Footer url={url} />
			</div>
		</div>
	);
}
