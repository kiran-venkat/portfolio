// Pinned scroll journey for D2 (moved out of RequestJourney.astro so GSAP loads only
// when the journey is near the viewport, after first paint). See src/scripts/defer.ts.
import { gsap } from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

export function init() {
	gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin, SplitText);
	const root = document.querySelector<HTMLElement>("[data-journey]");
	if (root) {
		const mm = gsap.matchMedia();
		mm.add("(min-width: 961px) and (prefers-reduced-motion: no-preference)", () => {
			root.classList.add("is-live");
			const n = 5;
			const at = (sel: string, i: number) =>
				Array.from(root.querySelectorAll(`${sel}[data-step="${i}"]`));
			const posts = Array.from(root.querySelectorAll<SVGGElement>(".post:not(.muted), .total"));
			const steps = Array.from(root.querySelectorAll<HTMLElement>(".jr-step"));
			const titleSplits = steps.map((s) =>
				SplitText.create(s.querySelector("h3")!, { type: "chars" }),
			);
			gsap.set(root.querySelectorAll(".ink path"), { drawSVG: "0%" });
			gsap.set(posts, { autoAlpha: 0 });
			gsap.set(root.querySelectorAll(".node"), { autoAlpha: 0.25 });
			gsap.set(root.querySelector(".jr-check"), { autoAlpha: 0, y: 8 });
			gsap.set(steps, { autoAlpha: 0 });
			gsap.set(steps[0]!, { autoAlpha: 1 });
			const setIdx = (i: number) => {
				root.dataset.active = String(i);
			};
			setIdx(0);
			let activeAt = () => 0;
			let restAt = () => 0;
			const tl = gsap.timeline({
				defaults: { ease: "none" },
				// Timeline (not ScrollTrigger) update: fires through the scrub catch-up too.
				onUpdate: () => setIdx(activeAt()),
				scrollTrigger: {
					trigger: root.querySelector(".jr-stage"),
					start: "top top",
					end: () => `+=${window.innerHeight * 3.4}`,
					pin: true,
					scrub: 0.8,
					snap: {
						snapTo: () => restAt(),
						duration: { min: 0.2, max: 0.6 },
						delay: 0.08,
						ease: "power2.inOut",
					},
				},
			});
			// Active step = the last label the playhead has passed (labels are uneven in length).
			activeAt = () => {
				const t = tl.time() + 0.02;
				let k = 0;
				for (let i = 0; i < n; i++) if ((tl.labels[`s${i}`] ?? Infinity) <= t) k = i;
				return k;
			};
			// Snap to where a step has finished (just before the next label), from the current scroll
			// position. Ignores scroll velocity, so a fast flick never jumps back to step 1.
			restAt = () => {
				const d = tl.duration();
				const p = tl.scrollTrigger?.progress ?? 0;
				const pts = [0];
				for (let i = 0; i < n; i++)
					pts.push(i < n - 1 ? ((tl.labels[`s${i + 1}`] ?? d) - 0.12) / d : 1);
				// Directional: keep going the way the reader was scrolling, to the next finished step.
				const dir = tl.scrollTrigger?.direction ?? 1;
				if (dir > 0) return pts.find((x) => x >= p - 0.002) ?? 1;
				return [...pts].reverse().find((x) => x <= p + 0.002) ?? 0;
			};
			for (let i = 0; i < n; i++) {
				tl.addLabel(`s${i}`);
				if (i > 0) {
					tl.to(steps[i - 1]!, { autoAlpha: 0, y: -16, duration: 0.15 }, `s${i}`);
					tl.fromTo(
						steps[i]!,
						{ autoAlpha: 0, y: 16 },
						{ autoAlpha: 1, y: 0, duration: 0.2 },
						`s${i}+=0.08`,
					);
					tl.from(
						titleSplits[i]!.chars,
						{ yPercent: 60, autoAlpha: 0, stagger: 0.012, duration: 0.18 },
						`s${i}+=0.08`,
					);
				}
				const paths = at(".ink path", i);
				// Each line is a pair (paper halo, then ink): the pair draws together, pairs 0.08 apart.
				if (paths.length)
					tl.to(
						paths,
						{ drawSVG: "100%", duration: 0.45, stagger: (k) => Math.floor(k / 2) * 0.08 },
						`s${i}`,
					);
				const nodesI = at(".node", i);
				if (nodesI.length) tl.to(nodesI, { autoAlpha: 1, duration: 0.05 }, `s${i}`);
				const p = posts.filter((el) => el.dataset.step === String(i));
				if (p.length) tl.to(p, { autoAlpha: 1, duration: 0.06, stagger: 0.14 }, `s${i}+=0.3`);
				if (i === 4)
					tl.to(
						root.querySelector(".jr-check"),
						{ autoAlpha: 1, y: 0, duration: 0.15 },
						`s${i}+=0.35`,
					);
				tl.to({}, { duration: 0.45 });
			}
			return () => {
				root.classList.remove("is-live");
				delete root.dataset.active;
				for (const s of titleSplits) s.revert();
			};
		});
	}
}
