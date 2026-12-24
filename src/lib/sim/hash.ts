/**
 * FNV-1a, 32 bit, fed incrementally. The canonical trace is ASCII, so one char code is one byte.
 * Not a cryptographic hash: it only has to tell two traces apart, cheaply and the same everywhere.
 */
const OFFSET = 0x811c9dc5;
const PRIME = 0x01000193;

export class Fnv1a {
	private h = OFFSET;

	update(text: string): this {
		let h = this.h;
		for (let i = 0; i < text.length; i++) {
			h ^= text.charCodeAt(i) & 0xff;
			h = Math.imul(h, PRIME);
		}
		this.h = h;
		return this;
	}

	/** 8 lowercase hex digits. */
	hex(): string {
		return (this.h >>> 0).toString(16).padStart(8, "0");
	}
}

export function fnv1a(text: string): string {
	return new Fnv1a().update(text).hex();
}
