import { useEffect, useMemo, useRef, useState } from "react";
import { type Cycle, eventIndexAt, type Snapshot, simulateCycle, snapshotAt } from "./sim";

const BASE_SEED = 42;
const GAP_MS = 2600; // pause at the end of a cycle before the wallet is topped up

export interface SimClock {
	cycle: Cycle;
	cycleNo: number;
	snap: Snapshot;
	/** ms since cycle start, updated every frame (read it inside rAF consumers, not render) */
	timeRef: React.RefObject<number>;
	playing: boolean;
	reduced: boolean;
	toppingUp: boolean;
	toggle: () => void;
	/** true only when the user pressed pause (not when off-screen or hidden) */
	userPaused: boolean;
	/** callback ref: every element registered here counts for "on screen" */
	watch: (el: Element | null) => void;
	rootRef: React.RefObject<HTMLElement | null>;
}

/**
 * Plays the deterministic simulation. Renders the poster frame on the server and
 * on first client render (so hydration matches), then continues from the poster
 * moment. Pauses off-screen, when the tab is hidden, or when the user pauses.
 * With reduced motion it never starts: the poster frame is the complete static frame.
 */
export function useLedgerSim(logSize = 4, speed = 1): SimClock {
	const [cycleNo, setCycleNo] = useState(0);
	const cycle = useMemo(() => simulateCycle(BASE_SEED + cycleNo), [cycleNo]);
	const first = useMemo(() => simulateCycle(BASE_SEED), []);
	const [snap, setSnap] = useState<Snapshot>(() => snapshotAt(first, first.posterT, logSize));
	const timeRef = useRef(first.posterT);
	const [userPaused, setUserPaused] = useState(false);
	const [visible, setVisible] = useState(true);
	const [onScreen, setOnScreen] = useState(true);
	const [reduced, setReduced] = useState(false);
	const [toppingUp, setToppingUp] = useState(false);
	const rootRef = useRef<HTMLElement | null>(null);
	const watched = useRef(new Set<Element>());
	const ioRef = useRef<IntersectionObserver | null>(null);
	const visibleSet = useRef(new Set<Element>());
	const lastIdx = useRef(-2);
	const toppingRef = useRef(false);
	const cycleRef = useRef(cycle);
	cycleRef.current = cycle;

	useEffect(() => {
		const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
		const on = () => setReduced(mq.matches);
		on();
		mq.addEventListener("change", on);
		const vis = () => setVisible(document.visibilityState === "visible");
		vis();
		document.addEventListener("visibilitychange", vis);
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (e.isIntersecting) visibleSet.current.add(e.target);
					else visibleSet.current.delete(e.target);
				}
				setOnScreen(visibleSet.current.size > 0);
			},
			{ threshold: 0.05 },
		);
		ioRef.current = io;
		if (rootRef.current) watched.current.add(rootRef.current);
		for (const el of watched.current) io.observe(el);
		return () => {
			mq.removeEventListener("change", on);
			document.removeEventListener("visibilitychange", vis);
			io.disconnect();
			ioRef.current = null;
		};
	}, []);

	const playing = !reduced && !userPaused && visible && onScreen;

	useEffect(() => {
		if (!playing) return;
		let raf = 0;
		let prev = performance.now();
		const tick = (now: number) => {
			const dt = Math.min(64, now - prev) * speed;
			prev = now;
			timeRef.current += dt;
			const c = cycleRef.current;
			const t = timeRef.current;
			if (t > c.end + GAP_MS) {
				// top up and start the next seeded cycle
				timeRef.current = 0;
				lastIdx.current = -2;
				setToppingUp(false);
				setCycleNo((n) => n + 1);
			} else {
				if (t > c.end + GAP_MS * 0.45 && !toppingRef.current) {
					toppingRef.current = true;
					setToppingUp(true);
				}
				const idx = eventIndexAt(c, t);
				if (idx !== lastIdx.current) {
					lastIdx.current = idx;
					setSnap(snapshotAt(c, t, logSize));
				}
			}
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	}, [playing, logSize, speed]);

	useEffect(() => {
		toppingRef.current = false;
		if (cycleNo === 0) return; // keep the poster frame on first mount
		setSnap(snapshotAt(cycle, 0, logSize));
	}, [cycle, cycleNo, logSize]);

	// Reduced motion: hold the complete static poster frame of the first cycle.
	useEffect(() => {
		if (reduced) {
			timeRef.current = first.posterT;
			setToppingUp(false);
			setSnap(snapshotAt(first, first.posterT, logSize));
		}
	}, [reduced, first, logSize]);

	return {
		cycle: reduced ? first : cycle,
		cycleNo,
		snap,
		timeRef,
		playing,
		reduced,
		toppingUp,
		toggle: () => setUserPaused((p) => !p),
		userPaused,
		watch: (el: Element | null) => {
			if (!el || watched.current.has(el)) return;
			watched.current.add(el);
			ioRef.current?.observe(el);
		},
		rootRef,
	};
}
