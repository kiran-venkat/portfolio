/**
 * Variant A copy ("Statement paper, plain words"): rework-copy.md § Home, draft under review.
 * Every number is a fact token; nothing here types a figure of its own.
 */
import { site } from "../site";
import type { HomeCopy } from "./types";

const LOOM = "https://www.loom.com/share/b890f6ed4b2244839359e0a9c529a123";

export const copy: HomeCopy = {
	proto: {
		label: "Prototype A",
		note: "Statement paper, plain words. A layout study for the new home page, not the live one.",
	},
	meta: {
		title: "Prototype A · Kiran RV home page rework",
		description:
			"Layout prototype A for the reworked home page of Kiran RV, backend & full stack engineer: the statement-paper look with plain words.",
	},
	hero: {
		eyebrow: `${site.name} · ${site.city} · open to remote · available immediately`,
		story:
			"For {fact:sp-tenure} I built and ran SparrowPay, the billing platform behind SurveySparrow’s {fact:sp-products}: subscriptions, prepaid credits and Stripe webhooks. For a period I was its only developer. On my own time I build AI infrastructure: an LLM gateway that bills AI usage without letting a wallet overspend, and a voice AI receptionist that answers calls and books appointments.",
		ctas: { cv: "Download CV", email: "Email me", linkedin: "LinkedIn", github: "GitHub" },
		sources: "Every number on this site links to its source.",
	},
	glance: {
		title: "At a glance",
		rows: [
			{
				k: "Experience",
				v: "Software Engineer, Payments & Billing Platform · SurveySparrow · {fact:sp-tenure}",
			},
			{ k: "Platform", v: "{fact:sp-subs} subscriptions · {fact:sp-events} Stripe events a day" },
			{
				k: "Builds",
				v: "An LLM gateway with a credit ledger · a voice AI agent with evals and RAG",
			},
			{ k: "Stack", v: "TypeScript, Node.js, NestJS, PostgreSQL, Redis, Stripe, React, Python" },
			{ k: "Status", v: "Available immediately · Chennai, open to remote", stamp: true },
		],
	},
	experience: {
		heading: "Experience",
		intro:
			"{fact:sp-tenure} keeping billing correct for a real business, where retries, crashes and two requests at once are everyday events.",
		role: {
			title: "Software Engineer, Payments & Billing Platform",
			company: "SurveySparrow",
			product: "SparrowPay",
			tenure: "{fact:sp-tenure}",
			summary:
				"I worked on SparrowPay, the billing platform for SurveySparrow’s {fact:sp-products}. For a period I was its only developer, working directly with customers, CSMs and sales.",
			bullets: [
				{
					lead: "Subscriptions Stripe doesn’t offer",
					text: "Backdated starts, one contract split into dated invoices, future price and plan changes, and renewals invoiced early.",
				},
				{
					lead: "Prepaid credits",
					text: "{fact:sp-wallets} wallets, credited only after Stripe confirms payment. A retried debit never charges twice.",
				},
				{
					lead: "Stripe events",
					text: "{fact:sp-events} a day, each one stored before it’s acknowledged, so a crash doesn’t lose one.",
				},
				{
					lead: "Webhooks to the products",
					text: "{fact:sp-webhooks} a month, with timeouts, stuck-job recovery and retries.",
				},
				{
					lead: "An audit trail",
					text: "{fact:sp-audit} events. Every billing change is tied to a verified person or system.",
				},
				{
					lead: "Also",
					text: "I built Bill Sparrow, an embeddable React billing SDK, and contributed to an internal LLM agent for billing ops. I introduced a spec → plan → tested-slice Claude Code workflow for the team.",
				},
			],
			link: { label: "How SparrowPay works", href: "/work/sparrowpay/", event: "home-sparrowpay" },
		},
		before: {
			heading: "Before that",
			items: [
				{
					title: "Full Stack Developer Intern",
					org: "Decentraclasses",
					tenure: "{fact:cv-decentra-tenure}",
					text: "APIs, sign-in and roles for a Web3 learning platform.",
				},
				{
					title: "Full Stack Developer Intern",
					org: "Crion Technologies (IITM Research Park)",
					tenure: "{fact:cv-crion-tenure}",
					text: "Backend and APIs for an industrial digital-twin platform.",
				},
			],
		},
		education: {
			label: "Education",
			degree: "B.Tech, Information Technology",
			school: "Government College of Technology, Coimbatore",
			years: "2020–2024",
		},
	},
	projects: {
		heading: "Projects",
		intro:
			"On my own time I rebuilt the hardest part of billing for AI usage, then built an AI product and measured it honestly.",
		cards: [
			{
				id: "gateway",
				title: "An LLM gateway that bills AI usage from prepaid credits",
				body: [
					"One API over OpenAI, Anthropic and Gemini. The hard part: you don’t know what a request costs until the answer finishes streaming. So it holds the most a request could cost, charges the real amount at the end, and returns the rest.",
				],
				proofLabel: "Proof",
				proofs: [
					"{fact:gw-500-100|500 simultaneous 1-credit charges on a 100-credit wallet: exactly 100 go through and 400 are refused (tested at the ledger service).}",
					"{fact:gw-mixed|overspends in 20 runs of 1,000 mixed concurrent requests.}",
				],
				links: [
					{ label: "How it works", href: "/work/llm-gateway-billing/", event: "home-gateway" },
					{ label: "Try to overspend it (demo)", href: "/demo/overspend/", event: "home-demo" },
					{
						label: "Code",
						href: "https://github.com/kiran-venkat/llm-gateway",
						event: "home-gateway-code",
					},
				],
				stack: "TypeScript · NestJS · PostgreSQL · Redis",
			},
			{
				id: "voice",
				title: "A voice AI receptionist",
				body: [
					"It answers phone calls and books, reschedules and cancels appointments through {fact:va-tools} tools. A person can watch any call live and take it over. It answers clinic questions from documents (RAG).",
				],
				proofLabel: "Measured honestly",
				proofs: [
					"{fact:va-evalset|simulated calls in every run of my eval harness.}",
					"{fact:va-audit|my reported pass rate after I audited my own grader. The lower number is the one I report.}",
				],
				links: [
					{ label: "How it works", href: "/work/voice-agent-evals-rag/", event: "home-voice" },
					{ label: "Watch the demo (Loom)", href: LOOM, event: "home-voice-loom" },
					{
						label: "Code",
						href: "https://github.com/kiran-venkat/voice-agent",
						event: "home-voice-code",
					},
				],
				stack: "Python · LiveKit · Deepgram · Claude · Twilio · Next.js · PostgreSQL",
			},
		],
	},
	how: {
		heading: "How I work",
		items: [
			{
				title: "Money has to add up even when things fail.",
				text: "Retries, crashes and two requests at once are where billing breaks, so I design for them first: store before acknowledging, charge once per ID, and let the database refuse an overspend.",
				links: [
					{ label: "Store before you acknowledge", href: "/notes/store-before-ack/" },
					{
						label: "Reserve credits in Postgres, not Redis",
						href: "/notes/reserve-in-postgres-not-redis/",
					},
				],
			},
			{
				title: "Measure, don’t claim.",
				text: "I report the number the test gives, even when it’s lower. I keep the simpler option when the fancy one loses on the data.",
				links: [
					{
						label: "Auditing my eval grader moved the score both ways",
						href: "/notes/auditing-the-eval-grader/",
					},
					{
						label: "When hybrid search and a reranker lost",
						href: "/notes/when-hybrid-search-lost/",
					},
				],
			},
			{
				title: "Own it end to end.",
				text: "From the Postgres ledger to the React billing SDK, and from working out requirements with customers and sales to fixing the escalation myself.",
				links: [{ label: "How SparrowPay works", href: "/work/sparrowpay/" }],
			},
		],
	},
	demo: {
		heading: "See it working",
		title: "Try to overspend this wallet",
		lead: "Fire a burst of requests at one 100-credit wallet and watch two designs side by side. The naive one lets the balance go below zero. The one I built stops at exactly zero. Then start a real Postgres in your browser and watch the database itself refuse the overspend.",
		href: "/demo/overspend/",
	},
	notes: {
		heading: "Notes",
		intro: "Short write-ups of decisions I made and what the numbers said.",
		all: "All notes",
	},
	contact: {
		heading: "Hiring for backend, payments or AI infrastructure?",
		lead: "I’m available immediately, in Chennai or remote, and I’d like to hear about it.",
		cv: "CV",
		linkedin: "LinkedIn",
		github: "GitHub",
	},
};
