// Compiled by test/package-artifacts.mjs against the packed package only, as a consumer would.
import {
  FacetedBar, FacetedFilterMenu, FacetedFilterPills, FacetedGroupHeader, FacetedGrouping, FacetedHeadings, FacetedList,
  MIN_COLUMN_WIDTH, TEXT_KIND, cellText, checkDefinition, columnScale, computeView, defaultLabels, facetValues, filterItems, filterKinds, filterLabel,
  filterStated, groupPathOf, groupText, headerSpan, layoutColumns, nextSort, resizeColumns, sanitizeState, searchWords, useFacetedList,
  useListLayout, type CellScope, type ColumnSpan, type Column, type Facet, type FacetedListLabels, type FacetedListModel, type GroupCellScope, type GroupRow,
  type ListDefinition, type ListState, type MergedGroup, type Row, type Scale, type Stated,
} from "@0k/vue-faceted-list";

interface Part { id: string; type: string; name: string; tokens: number | null }

const parts: Part[] = [
  { id: "core", type: "Harness", name: "Core prompt", tokens: 900 },
  { id: "rules", type: "Files", name: "rules.md", tokens: 400 },
];
const facets: Facet<Part>[] = [{ key: "type", label: "Type", value: part => part.type }];
const columns: Column<Part>[] = [
  { key: "name", label: "Source", sort: part => part.name },
  { key: "tokens", label: "Tokens", sort: part => part.tokens, aggregate: "total", align: "end", narrow: { below: 480, as: "compact" } },
];

const list: FacetedListModel<Part> = useFacetedList<Part>({
  items: parts, id: part => part.id, facets, columns,
  initial: { grouping: ["type"], filters: [{ kind: TEXT_KIND, values: ["md"] }], sort: { key: "tokens", direction: "desc" } },
  startOpen: false,
  mergeSingles: true,
});
list.toggleGrouping("type");
list.setFilter("type", ["Files"]);
list.sortBy("tokens");
// Column widths: measured spans in, widths to store out.
const spans: ColumnSpan[] = [{ key: "name", width: 300, flexible: true }, { key: "tokens", width: 80, flexible: false }];
list.setWidths(resizeColumns(spans, 0, 10));
list.resetWidths(["tokens"]);
const minimum: number = MIN_COLUMN_WIDTH;
const state: ListState = list.state.value;
const widths: Readonly<Record<string, number>> = state.widths;
const rows: readonly Row<Part>[] = list.rows.value;
const scale: Scale | null = list.scales.value.tokens ?? null;
const merged: readonly MergedGroup<Part>[] = rows.flatMap(row => row.kind === "item" ? row.merged : []);

// The component is generic over the item type: its props and its slots know `Part`.
type ListProps = Parameters<typeof FacetedList<Part>>[0];
const props: ListProps = { list, noun: "part", groupHeaders: "fold", navigation: "rows", stickyToolbar: true, resizable: true, onActivate: item => item.id };
type ListSlots = NonNullable<Parameters<typeof FacetedList<Part>>[1]>["slots"];
const cell: NonNullable<ListSlots["cell"]> = (scope: CellScope<Part>) => `${scope.item.name}${scope.stated.has("type") ? "" : ` (${scope.item.type})`}`;
const tokens: ListSlots["cell-tokens"] = scope => scope.item.tokens;
const total: ListSlots["group-cell-tokens"] = (scope: GroupCellScope<Part>) => scope.value?.kind === "total" ? scope.value.value : null;

const definition: ListDefinition<Part> = { id: part => part.id, facets, columns };
checkDefinition(definition);
const view = computeView(definition, parts, sanitizeState(definition, state), (group: GroupRow<Part>) => group.depth === 0);
const stated: Stated = filterStated(definition, state.filters, filterItems(definition, parts, state.filters));
const labels: FacetedListLabels = { ...defaultLabels, group: "Grouper" };

export {
  FacetedBar, FacetedFilterMenu, FacetedFilterPills, FacetedGroupHeader, FacetedGrouping, FacetedHeadings, useListLayout,
  props, cell, tokens, total, rows, scale, merged, view, stated, labels, minimum, widths,
  cellText, headerSpan, columnScale, facetValues, filterKinds, filterLabel, groupPathOf, groupText, layoutColumns, nextSort, searchWords,
};
