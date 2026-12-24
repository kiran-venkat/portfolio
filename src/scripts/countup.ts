// "Numbers roll in": count up from 0 to the fact's display value, once, when it enters the
// viewport. The server-rendered text is already the exact display string, so JS-off and
// reduced-motion readers see it as is; aria-label keeps the exact value for screen readers.
// Vanilla rAF + IntersectionObserver: no animation library for one tween. Idempotent: several
// components may call it on one page.

const D = 800; // ms (the prototype used 1100; planner decision 2026-12-24)
const ease = (t: number) => 1 - (1 - t) ** 3.2; // close to cubic-bezier(0.2, 0.8, 0.2, 1)
const NUM = /^([^0-9]*?)([0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/;

export function countUpOnView(selector = "[data-count]") {
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	if (!("IntersectionObserver" in window)) return;
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!e.isIntersecting) continue;
				io.unobserve(e.target);
				run(e.target as HTMLElement);
			}
		},
		{ threshold: 0.3 },
	);

	for (const el of document.querySelectorAll<HTMLElement>(selector)) {
		if (el.dataset.countArmed) continue;
		const final = el.textContent?.trim() ?? "";
		const m = final.match(NUM);
		if (!m || /[0-9]/.test(m[3] ?? "")) continue;
		el.dataset.countArmed = "1";
		el.setAttribute("aria-label", final);
		el.dataset.countFinal = final;
		io.observe(el);
	}

	function run(el: HTMLElement) {
		const final = el.dataset.countFinal ?? "";
		const [, pre = "", num = "", suf = ""] = final.match(NUM) ?? [];
		const target = Number(num.replace(/,/g, ""));
		const decimals = num.includes(".") ? (num.split(".")[1]?.length ?? 0) : 0;
		const grouped = num.includes(",");
		const fmt = (v: number) => {
			const s = v.toFixed(decimals);
			return grouped ? Number(s).toLocaleString("en-US", { minimumFractionDigits: decimals }) : s;
		};
		el.style.display = "inline-block";
		el.style.minWidth = `${el.getBoundingClientRect().width}px`;
		const t0 = performance.now();
		const step = (now: number) => {
			const k = Math.min(1, (now - t0) / D);
			el.textContent = k < 1 ? `${pre}${fmt(target * ease(k))}${suf}` : final;
			if (k < 1) requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
	}
}
