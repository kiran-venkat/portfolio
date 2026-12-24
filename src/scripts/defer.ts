// "After first paint" gate for non-critical JS (plan §13: home JS loads after first paint).
// Waits for window load, then two animation frames (so at least one frame has painted),
// then idle time. whenNear() additionally waits until the target is within ~1.5 viewports.

export function afterPaint(fn: () => void) {
	const idle = () => {
		const ric = (
			window as unknown as {
				requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
			}
		).requestIdleCallback;
		if (ric) ric(fn, { timeout: 1500 });
		else setTimeout(fn, 120);
	};
	const frames = () => requestAnimationFrame(() => requestAnimationFrame(idle));
	if (document.readyState === "complete") frames();
	else window.addEventListener("load", frames, { once: true });
}

export function whenNear(selector: string, fn: () => void, margin = "150% 0px") {
	afterPaint(() => {
		const el = document.querySelector(selector);
		if (!el) return;
		if (!("IntersectionObserver" in window)) {
			fn();
			return;
		}
		const io = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					io.disconnect();
					fn();
				}
			},
			{ rootMargin: margin },
		);
		io.observe(el);
	});
}
