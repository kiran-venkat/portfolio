declare namespace App {
	interface Locals {
		/**
		 * The fact ids this page declares (work/notes frontmatter facts[]). Set by the page before
		 * rendering; Fact refuses an undeclared id, and SourceMark numbers marks by their index here.
		 */
		declaredFacts?: readonly string[];
	}
}
