import type { Direction } from "./model.js";

/** Every visible or spoken string of the widget.  Pass a partial override to translate or reword. */
export interface FacetedListLabels {
  /** Word before the grouping keys. */
  group: string;
  /** Spoken name of the grouping control. */
  groupingKeys: string;
  /** Hint and spoken name of the control removing every grouping key. */
  clearGrouping: string;
  /** Hint of a grouping key that a filter keeps to one value. */
  suspended: (key: string) => string;
  /** Hint and spoken name of the closed filter builder. */
  addFilter: string;
  /** Placeholder of the builder while it lists the kinds. */
  addFilterPlaceholder: string;
  /** Placeholder of the builder while it lists a key's values. */
  searchValues: string;
  /** Name of the text kind in the builder. */
  textContains: string;
  /** Placeholder of the builder while text is typed. */
  textPlaceholder: string;
  /** Name of the text kind in a pill: `Text: …`. */
  text: string;
  /** Hint of the chip returning to the kinds. */
  backToKinds: string;
  /** Shown when the search matches no value. */
  noValue: string;
  /** Spoken name of the pills. */
  filters: string;
  editFilter: (filter: string) => string;
  removeFilter: (filter: string) => string;
  fold: (group: string) => string;
  unfold: (group: string) => string;
  showOnly: (group: string) => string;
  /** Hint of a heading the list is not sorted by. */
  sortBy: (column: string) => string;
  /** Hint of the heading the list is sorted by. */
  sortedBy: (column: string, direction: Direction) => string;
  /** Spoken name of the handle on the border after a column. */
  resizeColumn: (column: string) => string;
  /** Hint of that handle, after its name. */
  resizeHint: string;
  /** Shown when the filters keep nothing; `noun` names one item. */
  noMatch: (noun: string) => string;
  /** Shown when the list has no item at all. */
  empty: string;
}

export const defaultLabels: Readonly<FacetedListLabels> = Object.freeze({
  group: "Group",
  groupingKeys: "Grouping keys",
  clearGrouping: "No grouping",
  suspended: (key: string) => `Suspended: a filter already keeps a single ${key}`,
  addFilter: "Add filter",
  addFilterPlaceholder: "Add filter…",
  searchValues: "Search…",
  textContains: "Text contains…",
  textPlaceholder: "type, then Enter",
  text: "Text",
  backToKinds: "Back to the filter list",
  noValue: "No match",
  filters: "Filters",
  editFilter: (filter: string) => `Edit filter: ${filter}`,
  removeFilter: (filter: string) => `Remove filter: ${filter}`,
  fold: (group: string) => `Fold ${group}`,
  unfold: (group: string) => `Unfold ${group}`,
  showOnly: (group: string) => `Show only ${group}`,
  sortBy: (column: string) => `Sort by ${column}`,
  sortedBy: (column: string, direction: Direction) => `Sorted by ${column}, ${direction === "asc" ? "ascending" : "descending"}. Click to reverse.`,
  resizeColumn: (column: string) => `Resize ${column}`,
  resizeHint: "Drag, or press Left and Right; double-click resets.",
  noMatch: (noun: string) => `No ${noun} matches the filters.`,
  empty: "Nothing to show.",
});
