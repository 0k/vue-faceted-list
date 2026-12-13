/**
 * The list's rules as pure functions: which items the filters keep, how the
 * grouping keys nest, how rows and groups are ordered, which keys are already
 * stated above a row, and what a group shows under each column.  No Vue here.
 */

/** Kind of a text filter.  A key cannot be named `text`. */
export const TEXT_KIND = "text";

export type Direction = "asc" | "desc";
export type SortValue = string | number | null | undefined;

/** Keys already said above a row, by an enclosing group header or a single-value filter: key → value. */
export type Stated = ReadonlyMap<string, string>;

export interface LabelContext<T> {
  /** Keys stated above the place where the label is written. */
  stated: Stated;
  /** The items holding the value. */
  items: readonly T[];
}

/** An attribute the items share: a grouping key and, with the same name, a filter kind. */
export interface Facet<T> {
  key: string;
  label: string;
  /** The item's value, or its values: the item is then listed in each of their groups. */
  value: (item: T) => string | readonly string[];
  /** How a value reads where it is written.  Use `stated` to drop what an enclosing group already says. */
  valueLabel?: (value: string, context: LabelContext<T>) => string;
  /** `false`: a filter kind only, not offered for grouping. */
  group?: boolean;
  /** `false`: a grouping key only, not offered as a filter kind. */
  filter?: boolean;
  /** The filter builder ticks several values of this kind (any of them matches). */
  multiple?: boolean;
  /** The values the filter builder offers, in this order, also those no item has.  Default: the items' values, most frequent first. */
  values?: readonly string[];
  /** Order of two values of this key when groups are ordered by name.  Default: their labels, alphabetically. */
  compare?: (a: string, b: string) => number;
  /** Keys whose value follows from this one: stated with it, and suspended with it. */
  implies?: readonly string[];
}

/** What a group shows under a column: its total, the range it spans, or its best member's value. */
export type Aggregate = "total" | "range" | "best";

export interface ColumnContext {
  /** Measured width of the list, in CSS pixels. */
  width: number;
  /** The column is in its compact form. */
  compact: boolean;
}

export interface Column<T> {
  key: string;
  label: string;
  /** Hover hint of the heading: what the column measures. */
  hint?: string;
  /** The value rows are ordered by.  Without it the heading is not a sort control.  `null`: no value, listed last. */
  sort?: (item: T) => SortValue;
  /** Direction of the first click.  Default: ascending for text, descending for numbers. */
  first?: Direction;
  /** What a group header shows under this column, computed from the numeric `sort` values, or by your function. */
  aggregate?: Aggregate | ((items: readonly T[]) => unknown);
  /** For `range`: the span one item covers.  Default: its single `sort` value. */
  extent?: (item: T) => readonly [number, number] | null | undefined;
  /** The value a group is ordered by under this column.  Default: its total (`total`), else its best member. */
  groupSort?: (items: readonly T[]) => number | null | undefined;
  /** The key this column displays: the column disappears while a group or a filter states that key. */
  facet?: string;
  /** Text of the default cell.  Default: the `sort` value. */
  text?: (item: T) => string;
  /** Formats a number in the default cells and group cells. */
  format?: (value: number) => string;
  /** Grid track of the column: a length, `fr` or `minmax()`, never a content size.  Default: `minmax(0, 1fr)` for the first column, `6rem` for the others. */
  width?: string | ((context: ColumnContext) => string);
  align?: "start" | "center" | "end";
  /** Below this list width the column moves under the first column (`under`) or takes its compact form (`compact`). */
  narrow?: { below: number; as: "under" | "compact" };
  /** Heading text of the compact form.  Default: the label. */
  compactLabel?: string;
}

export interface Filter {
  /** Identity of the filter, for its pill. */
  id: string;
  /** `text`, or a key. */
  kind: string;
  /** The kept values of the key (any of them), or the single searched text. */
  values: string[];
}

export interface Sort { key: string; direction: Direction }

export interface ListDefinition<T> {
  /** A stable identity for each item. */
  id: (item: T) => string;
  facets: readonly Facet<T>[];
  columns: readonly Column<T>[];
  /** Everything a text filter may find in an item.  Default: its key values and its text columns. */
  searchText?: (item: T) => string;
  /** Merge single-item groups of every key (`true`), or only the named keys. */
  mergeSingles?: boolean | readonly string[];
}

/** What the user chose; plain data, safe to store or to put in a URL. */
export interface ListState {
  /** Grouping keys in the order they were chosen. */
  grouping: string[];
  filters: Filter[];
  sort: Sort | null;
  /** Widths the user gave columns, in CSS pixels, by column key.  A column without one keeps its declared track. */
  widths: Record<string, number>;
}

export type GroupValue =
  | { kind: "total"; value: number | null }
  | { kind: "best"; value: number | null }
  | { kind: "range"; min: number | null; max: number | null }
  | { kind: "custom"; value: unknown };

export interface GroupRow<T> {
  kind: "group";
  id: string;
  /** Id of the enclosing group row. */
  parent: string | null;
  depth: number;
  facet: Facet<T>;
  value: string;
  /** The value as written on this header, without what the enclosing groups state. */
  label: string;
  /** Every item of the group, folded or not, in row order. */
  items: readonly T[];
  open: boolean;
  /** Keys stated from this header down, this group's own included. */
  stated: Stated;
  /** What the header shows under each column that declares an aggregate. */
  values: Readonly<Record<string, GroupValue>>;
}

/** A group that held a single item and was merged into that item's row. */
export interface MergedGroup<T> {
  facet: Facet<T>;
  value: string;
  /** The value as its header would have read. */
  label: string;
}

export interface ItemRow<T> {
  kind: "item";
  id: string;
  parent: string | null;
  depth: number;
  itemId: string;
  item: T;
  /** Keys stated by the enclosing group headers and by the filters: do not repeat them in the row. */
  stated: Stated;
  /** The single-item groups merged into this row, outermost first: their keys are not stated, the row says them. */
  merged: readonly MergedGroup<T>[];
}

export type Row<T> = GroupRow<T> | ItemRow<T>;

export interface FilterOption { value: string; label: string; count: number; selected: boolean }

export interface FilterKind {
  key: string;
  label: string;
  /** The kind takes typed text rather than one of `options`. */
  text: boolean;
  multiple: boolean;
  options: FilterOption[];
}

export interface Scale { min: number; max: number }

export interface ListView<T> {
  /** The items the filters keep. */
  filtered: T[];
  /** Keys fixed by the filters. */
  stated: Stated;
  /** The grouping keys that form a level: the chosen ones without those the filters fix. */
  active: string[];
  /** The columns shown: all of them without those bound to a stated or grouped key. */
  columns: Column<T>[];
  rows: Row<T>[];
}

const NO_STATED: Stated = new Map();
const NO_MERGED: readonly never[] = [];
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function fail(message: string): never { throw new Error(`faceted list: ${message}`); }

function duplicate(keys: readonly string[]): string | undefined {
  return keys.find((key, index) => keys.indexOf(key) !== index);
}

/** Fails on a definition the list cannot work with; call it once when the list is created. */
export function checkDefinition<T>(list: ListDefinition<T>): void {
  const facets = list.facets.map(facet => facet.key);
  const columns = list.columns.map(column => column.key);
  const twice = duplicate(facets);
  if (twice !== undefined) fail(`two keys are named "${twice}"`);
  const again = duplicate(columns);
  if (again !== undefined) fail(`two columns are named "${again}"`);
  if (facets.includes(TEXT_KIND)) fail(`a key cannot be named "${TEXT_KIND}": it is the kind of text filters`);
  for (const facet of list.facets) {
    for (const implied of facet.implies ?? []) {
      if (!facets.includes(implied)) fail(`key "${facet.key}" implies the unknown key "${implied}"`);
    }
  }
  for (const column of list.columns) {
    if (column.facet !== undefined && !facets.includes(column.facet)) fail(`column "${column.key}" is bound to the unknown key "${column.facet}"`);
  }
}

function facetOf<T>(list: ListDefinition<T>, key: string): Facet<T> {
  return list.facets.find(facet => facet.key === key) ?? fail(`unknown key "${key}"`);
}

function columnOf<T>(list: ListDefinition<T>, key: string): Column<T> {
  return list.columns.find(column => column.key === key) ?? fail(`unknown column "${key}"`);
}

/** The distinct values an item has for a key. */
export function facetValues<T>(facet: Facet<T>, item: T): string[] {
  const value = facet.value(item);
  return typeof value === "string" ? [value] : [...new Set(value)];
}

/** The words of a searched text: lower case, split on blanks. */
export function searchWords(text: string): string[] {
  return text.toLowerCase().split(/\s+/).filter(Boolean);
}

function numberOf(value: SortValue): number | null {
  return typeof value === "number" && !Number.isNaN(value) ? value : null;
}

function defaultSearchText<T>(list: ListDefinition<T>, item: T): string {
  const texts: string[] = [];
  for (const facet of list.facets) {
    for (const value of facetValues(facet, item)) {
      texts.push(value);
      if (facet.valueLabel) texts.push(facet.valueLabel(value, { stated: NO_STATED, items: [item] }));
    }
  }
  for (const column of list.columns) {
    if (column.text) texts.push(column.text(item));
    const value = column.sort?.(item);
    if (typeof value === "string") texts.push(value);
  }
  return texts.join("\n");
}

function keeps<T>(list: ListDefinition<T>, filter: Filter, item: T): boolean {
  if (filter.kind === TEXT_KIND) {
    const words = filter.values.flatMap(searchWords);
    if (!words.length) return true;
    const text = (list.searchText ?? (subject => defaultSearchText(list, subject)))(item).toLowerCase();
    return words.every(word => text.includes(word));
  }
  if (!filter.values.length) return true;
  const values = facetValues(facetOf(list, filter.kind), item);
  return filter.values.some(value => values.includes(value));
}

/** The items every filter keeps. */
export function filterItems<T>(list: ListDefinition<T>, items: readonly T[], filters: readonly Filter[]): T[] {
  return items.filter(item => filters.every(filter => keeps(list, filter, item)));
}

/** Adds to `stated` the keys that `key` implies, read from one item of the set. */
function stateImplied<T>(list: ListDefinition<T>, stated: Map<string, string>, key: string, sample: T | undefined): void {
  if (sample === undefined) return;
  for (const implied of facetOf(list, key).implies ?? []) {
    if (stated.has(implied)) continue;
    const values = facetValues(facetOf(list, implied), sample);
    if (values.length !== 1) continue;
    stated.set(implied, values[0]!);
    stateImplied(list, stated, implied, sample);
  }
}

/** The keys the filters fix: those kept to a single value, and the keys these imply. */
export function filterStated<T>(list: ListDefinition<T>, filters: readonly Filter[], filtered: readonly T[]): Stated {
  const stated = new Map<string, string>();
  for (const filter of filters) {
    if (filter.kind === TEXT_KIND || filter.values.length !== 1) continue;
    stated.set(filter.kind, filter.values[0]!);
  }
  for (const key of [...stated.keys()]) stateImplied(list, stated, key, filtered[0]);
  return stated;
}

/** The first non-empty sort value of a column tells whether it holds numbers. */
function isNumeric<T>(column: Column<T>, items: readonly T[]): boolean {
  for (const item of items) {
    const value = column.sort?.(item);
    if (value === null || value === undefined) continue;
    return typeof value === "number";
  }
  return false;
}

/** The sort after a click on a heading: the same one reverses, another starts in its natural direction. */
export function nextSort<T>(list: ListDefinition<T>, items: readonly T[], current: Sort | null, key: string): Sort {
  const column = columnOf(list, key);
  if (!column.sort) fail(`column "${key}" has no sort value`);
  if (current?.key === key) return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  return { key, direction: column.first ?? (isNumeric(column, items) ? "desc" : "asc") };
}

function missing(value: SortValue): boolean {
  return value === null || value === undefined || (typeof value === "number" && Number.isNaN(value));
}

/** Orders two sort values; a missing one comes last in both directions. */
function compareValues(a: SortValue, b: SortValue, direction: Direction): number {
  const lacksA = missing(a);
  const lacksB = missing(b);
  if (lacksA || lacksB) return lacksA === lacksB ? 0 : lacksA ? 1 : -1;
  const order = typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
  return direction === "asc" ? order : -order;
}

function numbers<T>(column: Column<T>, items: readonly T[]): number[] {
  const values: number[] = [];
  for (const item of items) {
    const value = numberOf(column.sort?.(item));
    if (value !== null) values.push(value);
  }
  return values;
}

/** A column's best value among numbers: the largest when it starts descending, else the smallest. */
function best<T>(column: Column<T>, values: readonly number[]): number | null {
  if (!values.length) return null;
  return (column.first ?? "desc") === "desc" ? Math.max(...values) : Math.min(...values);
}

function groupSortValue<T>(column: Column<T>, items: readonly T[]): number | null {
  if (column.groupSort) return numberOf(column.groupSort(items));
  const values = numbers(column, items);
  if (column.aggregate === "total") return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
  return best(column, values);
}

function extentOf<T>(column: Column<T>, item: T): readonly [number, number] | null {
  if (column.extent) return column.extent(item) ?? null;
  const value = numberOf(column.sort?.(item));
  return value === null ? null : [value, value];
}

function span<T>(column: Column<T>, items: readonly T[]): Scale | null {
  let min = Infinity;
  let max = -Infinity;
  for (const item of items) {
    const extent = extentOf(column, item);
    if (!extent) continue;
    min = Math.min(min, extent[0]);
    max = Math.max(max, extent[1]);
  }
  return min === Infinity ? null : { min, max };
}

function groupValue<T>(column: Column<T>, items: readonly T[]): GroupValue | undefined {
  const aggregate = column.aggregate;
  if (aggregate === undefined) return undefined;
  if (typeof aggregate === "function") return { kind: "custom", value: aggregate(items) };
  if (aggregate === "range") {
    const range = span(column, items);
    return { kind: "range", min: range ? range.min : null, max: range ? range.max : null };
  }
  const values = numbers(column, items);
  if (aggregate === "total") return { kind: "total", value: values.length ? values.reduce((sum, value) => sum + value, 0) : null };
  return { kind: "best", value: best(column, values) };
}

function groupValues<T>(list: ListDefinition<T>, items: readonly T[]): Record<string, GroupValue> {
  const values: Record<string, GroupValue> = {};
  for (const column of list.columns) {
    const value = groupValue(column, items);
    if (value) values[column.key] = value;
  }
  return values;
}

/** Id of a group row: its path of keys and values from the top. */
function groupId(path: readonly string[]): string { return JSON.stringify(path); }

interface Bucket<T> { value: string; label: string; items: T[] }

/** The rows of the list: group headers and items, in display order; a folded group has no rows under it. */
function buildRows<T>(
  list: ListDefinition<T>, items: readonly T[], active: readonly string[], sort: Sort | null,
  stated: Stated, isOpen: (group: GroupRow<T>) => boolean,
): Row<T>[] {
  const sortColumn = sort ? columnOf(list, sort.key) : null;
  if (sortColumn && !sortColumn.sort) fail(`column "${sortColumn.key}" has no sort value`);
  const numeric = sortColumn !== null && isNumeric(sortColumn, items);
  const ordered = sort && sortColumn?.sort
    ? [...items].sort((a, b) => compareValues(sortColumn.sort!(a), sortColumn.sort!(b), sort.direction))
    : [...items];
  const rows: Row<T>[] = [];

  function orderGroups(facet: Facet<T>, buckets: Bucket<T>[]): Bucket<T>[] {
    const byName = (a: Bucket<T>, b: Bucket<T>): number => facet.compare ? facet.compare(a.value, b.value) : collator.compare(a.label, b.label);
    if (!sort || !sortColumn) return facet.compare ? [...buckets].sort(byName) : buckets;
    if (!numeric) return [...buckets].sort((a, b) => sort.direction === "asc" ? byName(a, b) : -byName(a, b));
    return [...buckets].sort((a, b) =>
      compareValues(groupSortValue(sortColumn, a.items), groupSortValue(sortColumn, b.items), sort.direction) || byName(a, b));
  }

  /** The group a lone item was found in, and the groups it would have had under it, as its row names them. */
  function mergedInto(item: T, depth: number, first: MergedGroup<T>, above: Stated): MergedGroup<T>[] {
    const merged = [first];
    const said = new Map(above);
    said.set(first.facet.key, first.value);
    stateImplied(list, said, first.facet.key, item);
    for (const key of active.slice(depth + 1)) {
      const facet = facetOf(list, key);
      const values = facetValues(facet, item);
      for (const value of values) {
        merged.push({ facet, value, label: facet.valueLabel ? facet.valueLabel(value, { stated: said, items: [item] }) : value });
      }
      if (values.length === 1) {
        said.set(key, values[0]!);
        stateImplied(list, said, key, item);
      }
    }
    return merged;
  }

  function level(members: readonly T[], depth: number, path: readonly string[], above: Stated, parent: string | null,
    visualDepth = depth, inheritedMerged: readonly MergedGroup<T>[] = NO_MERGED): void {
    const key = active[depth];
    if (key === undefined) {
      for (const item of members) {
        const itemId = list.id(item);
        rows.push({ kind: "item", id: JSON.stringify([...path, itemId]), parent, depth: visualDepth, itemId, item, stated: above, merged: inheritedMerged });
      }
      return;
    }
    const facet = facetOf(list, key);
    const byValue = new Map<string, T[]>();
    for (const item of members) {
      for (const value of facetValues(facet, item)) {
        const bucket = byValue.get(value);
        if (bucket) bucket.push(item);
        else byValue.set(value, [item]);
      }
    }
    const buckets = [...byValue].map(([value, bucket]): Bucket<T> => ({
      value, items: bucket, label: facet.valueLabel ? facet.valueLabel(value, { stated: above, items: bucket }) : value,
    }));
    for (const bucket of orderGroups(facet, buckets)) {
      const groupPath = [...path, key, bucket.value];
      const only = bucket.items[0];
      const canMerge = list.mergeSingles === true || (Array.isArray(list.mergeSingles) && list.mergeSingles.includes(key));
      if (canMerge && bucket.items.length === 1 && only !== undefined) {
        const allBelowMerge = list.mergeSingles === true || active.slice(depth + 1).every(next => Array.isArray(list.mergeSingles) && list.mergeSingles.includes(next));
        if (!allBelowMerge) {
          level(bucket.items, depth + 1, groupPath, above, parent, visualDepth,
            [...inheritedMerged, { facet, value: bucket.value, label: bucket.label }]);
          continue;
        }
        // One item: its row stands where the header would have, and says itself what the header would have said.
        const itemId = list.id(only);
        const merged = [...inheritedMerged, ...mergedInto(only, depth, { facet, value: bucket.value, label: bucket.label }, above)];
        rows.push({ kind: "item", id: JSON.stringify([...groupPath, itemId]), parent, depth: visualDepth, itemId, item: only, stated: above, merged });
        continue;
      }
      const below = new Map(above);
      below.set(key, bucket.value);
      stateImplied(list, below, key, bucket.items[0]);
      const group: GroupRow<T> = {
        kind: "group", id: groupId(groupPath), parent, depth: visualDepth, facet, value: bucket.value, label: bucket.label,
        items: bucket.items, open: false, stated: below, values: groupValues(list, bucket.items),
      };
      group.open = isOpen(group);
      rows.push(group);
      if (group.open) level(bucket.items, depth + 1, groupPath, below, group.id, visualDepth + 1, inheritedMerged);
    }
  }

  level(ordered, 0, [], stated, null);
  return rows;
}

/** Everything the list displays for a state: kept items, stated keys, grouping levels, columns and rows. */
export function computeView<T>(
  list: ListDefinition<T>, items: readonly T[], state: ListState, isOpen: (group: GroupRow<T>) => boolean,
): ListView<T> {
  const filtered = filterItems(list, items, state.filters);
  const stated = filterStated(list, state.filters, filtered);
  const active = state.grouping.filter(key => facetOf(list, key).group !== false && !stated.has(key));
  const columns = list.columns.filter(column => column.facet === undefined || (!stated.has(column.facet) && !active.includes(column.facet)));
  return { filtered, stated, active, columns, rows: buildRows(list, filtered, active, state.sort, stated, isOpen) };
}

/** The ids of the group rows enclosing an item, outermost first (its first group when it has several). */
export function groupPathOf<T>(list: ListDefinition<T>, items: readonly T[], state: ListState, itemId: string): string[] {
  const filtered = filterItems(list, items, state.filters);
  const item = filtered.find(candidate => list.id(candidate) === itemId);
  if (item === undefined) return [];
  const stated = filterStated(list, state.filters, filtered);
  const path: string[] = [];
  const ids: string[] = [];
  for (const key of state.grouping) {
    const facet = facetOf(list, key);
    if (facet.group === false || stated.has(key)) continue;
    const value = facetValues(facet, item)[0];
    if (value === undefined) return ids;
    path.push(key, value);
    ids.push(groupId(path));
  }
  return ids;
}

/** A value written in full, as in a filter pill or the filter builder. */
function fullLabel<T>(facet: Facet<T>, value: string, items: readonly T[]): string {
  return facet.valueLabel ? facet.valueLabel(value, { stated: NO_STATED, items }) : value;
}

/** The filter builder's kinds: text first, then every key with its values and their item counts. */
export function filterKinds<T>(list: ListDefinition<T>, items: readonly T[], filters: readonly Filter[], textLabel = "Text contains…"): FilterKind[] {
  const kinds: FilterKind[] = [{ key: TEXT_KIND, label: textLabel, text: true, multiple: false, options: [] }];
  for (const facet of list.facets) {
    if (facet.filter === false) continue;
    const holders = new Map<string, T[]>();
    for (const value of facet.values ?? []) holders.set(value, []);
    for (const item of items) {
      for (const value of facetValues(facet, item)) {
        const bucket = holders.get(value);
        if (bucket) bucket.push(item);
        else if (!facet.values) holders.set(value, [item]);
      }
    }
    const selected = new Set(filters.filter(filter => filter.kind === facet.key).flatMap(filter => filter.values));
    const options = [...holders].map(([value, bucket]): FilterOption => ({
      value, label: fullLabel(facet, value, bucket), count: bucket.length, selected: selected.has(value),
    }));
    if (!facet.values) options.sort((a, b) => b.count - a.count || collator.compare(a.label, b.label));
    kinds.push({ key: facet.key, label: facet.label, text: false, multiple: facet.multiple === true, options });
  }
  return kinds;
}

/** A filter as its pill reads: `Type: Files, Tools`, `Text: md`. */
export function filterLabel<T>(list: ListDefinition<T>, filter: Filter, items: readonly T[], textLabel = "Text"): string {
  if (filter.kind === TEXT_KIND) return `${textLabel}: ${filter.values.join(" ")}`;
  const facet = facetOf(list, filter.kind);
  const labels = filter.values.map(value => fullLabel(facet, value, items.filter(item => facetValues(facet, item).includes(value))));
  return `${facet.label}: ${labels.join(", ")}`;
}

/**
 * The one scale every bar of a column shares.  A quantity is measured against the largest
 * displayed top-level row (group or item); any other column spans the displayed items.
 */
export function columnScale<T>(list: ListDefinition<T>, key: string, rows: readonly Row<T>[], filtered: readonly T[]): Scale | null {
  const column = columnOf(list, key);
  if (column.aggregate !== "total") return span(column, filtered);
  let max: number | null = null;
  for (const row of rows) {
    if (row.depth !== 0) continue;
    const total = row.kind === "group" ? groupValue(column, row.items) : undefined;
    const value = row.kind === "group" ? (total?.kind === "total" ? total.value : null) : numberOf(column.sort?.(row.item));
    if (value !== null && (max === null || value > max)) max = value;
  }
  return max === null ? null : { min: 0, max };
}

/** A stored state reduced to what this list still has: unknown keys, kinds and columns are dropped. */
export function sanitizeState<T>(list: ListDefinition<T>, state: Partial<ListState>): ListState {
  const groupable = new Set(list.facets.filter(facet => facet.group !== false).map(facet => facet.key));
  const kinds = new Set([TEXT_KIND, ...list.facets.filter(facet => facet.filter !== false).map(facet => facet.key)]);
  const grouping = (state.grouping ?? []).filter((key, index, keys) => groupable.has(key) && keys.indexOf(key) === index);
  const filters = (state.filters ?? [])
    .filter(filter => kinds.has(filter.kind) && filter.values.some(value => value.trim() !== ""))
    .map(filter => ({ id: filter.id, kind: filter.kind, values: [...filter.values] }));
  const column = state.sort ? list.columns.find(candidate => candidate.key === state.sort!.key) : undefined;
  const sort = state.sort && column?.sort ? { key: state.sort.key, direction: state.sort.direction } : null;
  const columns = new Set(list.columns.map(candidate => candidate.key));
  const widths: Record<string, number> = {};
  for (const [key, width] of Object.entries(state.widths ?? {})) {
    if (columns.has(key) && typeof width === "number" && Number.isFinite(width) && width > 0) widths[key] = Math.max(MIN_COLUMN_WIDTH, Math.round(width));
  }
  return { grouping, filters, sort, widths };
}

/** Narrowest a column gets when the user resizes it, in CSS pixels. */
export const MIN_COLUMN_WIDTH = 24;

/** A laid-out column as measured when a resize starts. */
export interface ColumnSpan {
  key: string;
  /** Measured width, in CSS pixels. */
  width: number;
  /** Its track is flexible (`fr`): it takes what the other columns leave. */
  flexible: boolean;
}

/**
 * The widths to store after the border between column `border` and the next one moved by
 * `delta` pixels.  The border follows the pointer: the column on its left gains what the one
 * on its right gives, so the other columns keep their width.  A flexible neighbour stays
 * flexible when no other flexible column would remain, and then takes the movement alone.
 * Both neighbours stay at least `MIN_COLUMN_WIDTH` wide.
 */
export function resizeColumns(columns: readonly ColumnSpan[], border: number, delta: number): Record<string, number> {
  const left = columns[border];
  const right = columns[border + 1];
  if (!left || !right) throw new Error(`faceted list: no border ${border}`);
  const lowest = MIN_COLUMN_WIDTH - left.width;
  const highest = right.width - MIN_COLUMN_WIDTH;
  const moved = lowest > highest ? 0 : Math.min(Math.max(delta, lowest), highest);
  const othersFlex = columns.some((column, index) => column.flexible && index !== border && index !== border + 1);
  const keepsFlexing = othersFlex ? null : right.flexible ? right : left.flexible ? left : null;
  const widths: Record<string, number> = {};
  if (left !== keepsFlexing) widths[left.key] = Math.round(left.width + moved);
  if (right !== keepsFlexing) widths[right.key] = Math.round(right.width - moved);
  return widths;
}
