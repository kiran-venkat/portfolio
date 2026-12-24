// client:afterpaint: hydrate an island after window load + a painted frame + idle time,
// so its JS (React, the simulator) never competes with the page's first paint.
export default (load) => {
	const go = async () => {
		const hydrate = await load();
		await hydrate();
	};
	const idle = () =>
		"requestIdleCallback" in window
			? requestIdleCallback(go, { timeout: 1500 })
			: setTimeout(go, 120);
	const frames = () => requestAnimationFrame(() => requestAnimationFrame(idle));
	if (document.readyState === "complete") frames();
	else window.addEventListener("load", frames, { once: true });
};
