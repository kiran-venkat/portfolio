/**
 * Sätteri mdast plugin for <Sidenote> in MDX (Astro 7's default Markdown processor).
 * Numbers each <Sidenote> (n = 1, 2, …, shown as a, b, …) and appends one <SidenoteList> at the
 * end of the document holding a copy of every note. The list is the footnote form, shown below
 * 1100 px; at 1100 px and up the notes sit in the margin. Static: no JS at runtime.
 *
 * Written against Sätteri's plugin shape (defineMdastPlugin is an identity helper), so the
 * repo does not depend on Sätteri directly.
 */

type Jsx = {
	type: "mdxJsxTextElement" | "mdxJsxFlowElement";
	name: string | null;
	children: unknown[];
};
type Ctx = {
	data: Record<string, unknown>;
	setAttribute(node: unknown, name: string, value: unknown): void;
	appendChild(node: unknown, child: unknown): void;
};

const plain = <T>(node: T): T => JSON.parse(JSON.stringify(node)) as T;

function collect(node: Jsx, ctx: Ctx): void {
	if (node.name !== "Sidenote") return;
	const list = ctx.data.sidenotes as unknown[][];
	const children = plain(node.children);
	// A text-level note holds phrasing content; give the footnote copy a paragraph.
	list.push(node.type === "mdxJsxTextElement" ? [{ type: "paragraph", children }] : children);
	ctx.setAttribute(node, "n", String(list.length));
}

export function sidenotesPlugin() {
	return {
		name: "sidenotes",
		before(_root: unknown, ctx: Ctx) {
			ctx.data.sidenotes = [];
		},
		mdxJsxTextElement(node: unknown, ctx: Ctx) {
			collect(node as Jsx, ctx);
		},
		mdxJsxFlowElement(node: unknown, ctx: Ctx) {
			collect(node as Jsx, ctx);
		},
		after(root: unknown, ctx: Ctx) {
			const notes = (ctx.data.sidenotes ?? []) as unknown[][];
			if (notes.length === 0) return;
			ctx.appendChild(root, {
				type: "mdxJsxFlowElement",
				name: "SidenoteList",
				attributes: [],
				children: notes.map((children, i) => ({
					type: "mdxJsxFlowElement",
					name: "SidenoteItem",
					attributes: [{ type: "mdxJsxAttribute", name: "n", value: String(i + 1) }],
					children,
				})),
			});
		},
	};
}
