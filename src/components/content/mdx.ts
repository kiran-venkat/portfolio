/** Components available to every work/note MDX body without imports. */
import Callout from "./Callout.astro";
import DecisionTable from "./DecisionTable.astro";
import Diagram from "./Diagram.astro";
import Fact from "./Fact.astro";
import Figure from "./Figure.astro";
import LedgerTable from "./LedgerTable.astro";
import PlotChart from "./PlotChart.astro";
import Sidenote from "./Sidenote.astro";
import SidenoteItem from "./SidenoteItem.astro";
import SidenoteList from "./SidenoteList.astro";
import TLDR from "./TLDR.astro";

export const mdxComponents = {
	Callout,
	DecisionTable,
	Diagram,
	Fact,
	Figure,
	LedgerTable,
	PlotChart,
	Sidenote,
	SidenoteItem,
	SidenoteList,
	TLDR,
};
