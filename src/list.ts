import { computed, shallowRef, toValue, type ComputedRef, type MaybeRefOrGetter, type Ref, type ShallowRef } from "vue";
import { defaultLabels, type FacetedListLabels } from "./labels.js";
import {
  TEXT_KIND, checkDefinition, columnScale, computeView, filterKinds, filterLabel, groupPathOf, nextSort, sanitizeState,
  type Column, type Direction, type Facet, type Filter, type FilterKind, type GroupRow, type ItemRow, type ListDefinition, type ListState,
  type Row, type Scale, type Sort, type Stated,
} from "./model.js";

/** A filter as given by a page: its identity is assigned by the list. */
export interface FilterInput { id?: string; kind: string; values: readonly string[] }

export interface FacetedListOptions<T> {
  items: MaybeRefOrGetter<readonly T[]>;
  /** A stable identity for each item. */
  id: (item: T) => string;
  /** The attributes to group and filter by. */
  facets: MaybeRefOrGetter<readonly Facet<T>[]>;
  columns: MaybeRefOrGetter<readonly Column<T>[]>;
  /** Everything a text filter may find in an item.  Default: its key values and its text columns. */
  searchText?: (item: T) => string;
  /** The grouping, filters, sort and column widths the list starts with. */
  initial?: { grouping?: readonly string[]; filters?: readonly FilterInput[]; sort?: Sort | null; widths?: Readonly<Record<string, number>> };
  /** Whether groups start open (default) or folded; a function decides per group. */
  startOpen?: boolean | ((group: GroupRow<T>) => boolean);
  /** Merge single-item groups of every key (`true`), or only the named keys. */
  mergeSingles?: ListDefinition<T>["mergeSingles"];
  /** Rewordings or translations of the widget's strings. */
  labels?: Partial<FacetedListLabels>;
}

export interface FilterPill { id: string; kind: string; label: string }

/** The list's state and everything derived from it.  Every member is a ref or a function. */
export interface FacetedListModel<T> {
  labels: FacetedListLabels;
  facets: ComputedRef<readonly Facet<T>[]>;
  columns: ComputedRef<readonly Column<T>[]>;
  /** Every item, before filtering. */
  items: ComputedRef<readonly T[]>;

  /** Chosen grouping keys, in click order (those a filter suspends included). */
  grouping: ShallowRef<string[]>;
  filters: ShallowRef<Filter[]>;
  sort: ShallowRef<Sort | null>;
  /** Widths the user gave columns, in pixels, by column key. */
  widths: ShallowRef<Readonly<Record<string, number>>>;
  /** The four above as plain data, to store or to put in a URL. */
  state: ComputedRef<ListState>;
  /** Restores a stored state; what the list no longer has is dropped. */
  setState: (state: Partial<Omit<ListState, "filters">> & { filters?: readonly FilterInput[] }) => void;

  /** The keys offered for grouping. */
  groupingFacets: ComputedRef<Facet<T>[]>;
  /** The grouping keys forming a level now. */
  activeGrouping: ComputedRef<string[]>;
  /** Adds the key to the grouping, or removes it. */
  toggleGrouping: (key: string) => void;
  clearGrouping: () => void;
  /** The key is chosen but forms no level: a filter keeps it to one value. */
  isSuspended: (key: string) => boolean;
  /** Rank of a key among the levels, from 1; `null` with fewer than two levels. */
  rankOf: (key: string) => number | null;

  /** What the filter builder offers: text, then every key with its values and counts. */
  filterKinds: ComputedRef<FilterKind[]>;
  pills: ComputedRef<FilterPill[]>;
  /**
   * Sets the filter of a kind.  A key has one filter: the new values replace it, none removes it.
   * Text filters add up.  `replaceId` names an edited filter the new one takes the place of.
   */
  setFilter: (kind: string, values: readonly string[], replaceId?: string) => void;
  /** Ticks or unticks one value in a key's filter. */
  toggleFilterValue: (kind: string, value: string) => void;
  removeFilter: (id: string) => void;
  clearFilters: () => void;
  /** Adds the group's own value as a filter. */
  showOnly: (group: GroupRow<T>) => void;
  /** The filter being edited in the builder, highlighted among the pills. */
  editingFilter: Ref<string | null>;

  /** Sorts by a column; the same column again reverses. */
  sortBy: (key: string) => void;
  directionOf: (key: string) => Direction | null;

  /** Gives columns widths in pixels (see `resizeColumns`); other columns keep theirs. */
  setWidths: (widths: Readonly<Record<string, number>>) => void;
  /** Returns the named columns, or every column, to their declared width. */
  resetWidths: (keys?: readonly string[]) => void;

  /** The items the filters keep. */
  filtered: ComputedRef<T[]>;
  /** The filters keep nothing although the list has items. */
  noMatch: ComputedRef<boolean>;
  /** Keys the filters fix. */
  stated: ComputedRef<Stated>;
  /** The columns shown: without those bound to a stated or grouped key. */
  visibleColumns: ComputedRef<Column<T>[]>;
  /** Group headers and items in display order. */
  rows: ComputedRef<Row<T>[]>;
  /** The scale every bar of a column shares, by column key. */
  scales: ComputedRef<Readonly<Record<string, Scale | null>>>;

  toggleGroup: (id: string) => void;
  /** Folds or unfolds a displayed group; `false` when it is not displayed. */
  setGroupOpen: (id: string, open: boolean) => boolean;

  /** The row whose detail is open. */
  openRowId: ComputedRef<string | null>;
  /** Opens a row's detail, closing any other; the open row closes. */
  toggleRow: (row: ItemRow<T>) => void;
  closeRow: () => void;
  /** Unfolds the groups down to an item and opens it.  Returns its row id, `null` when the filters hide it. */
  reveal: (itemId: string, options?: { clearFilters?: boolean }) => string | null;
}

/** Owns a list's grouping, filters, sort, folds and open row, and derives its rows. */
export function useFacetedList<T>(options: FacetedListOptions<T>): FacetedListModel<T> {
  const labels: FacetedListLabels = { ...defaultLabels, ...options.labels };
  const definition = computed<ListDefinition<T>>(() => {
    const list: ListDefinition<T> = {
      id: options.id, facets: toValue(options.facets), columns: toValue(options.columns),
      ...(options.searchText ? { searchText: options.searchText } : {}),
      ...(options.mergeSingles !== undefined ? { mergeSingles: options.mergeSingles } : {}),
    };
    checkDefinition(list);
    return list;
  });
  const items = computed(() => toValue(options.items));

  let sequence = 0;
  const withId = (filter: FilterInput): Filter => ({ id: filter.id ?? `filter-${++sequence}`, kind: filter.kind, values: [...filter.values] });
  const initial = sanitizeState(definition.value, {
    grouping: [...(options.initial?.grouping ?? [])],
    filters: (options.initial?.filters ?? []).map(withId),
    sort: options.initial?.sort ?? null,
    widths: { ...options.initial?.widths },
  });
  const grouping = shallowRef(initial.grouping);
  const filters = shallowRef(initial.filters);
  const sort = shallowRef(initial.sort);
  const widths = shallowRef<Readonly<Record<string, number>>>(initial.widths);
  const state = computed<ListState>(() => ({ grouping: grouping.value, filters: filters.value, sort: sort.value, widths: { ...widths.value } }));

  /** Groups whose fold differs from how they start. */
  const toggled = shallowRef<ReadonlySet<string>>(new Set());
  const startsOpen = (group: GroupRow<T>): boolean => typeof options.startOpen === "function" ? options.startOpen(group) : options.startOpen ?? true;
  const view = computed(() => computeView(definition.value, items.value, state.value, group => startsOpen(group) !== toggled.value.has(group.id)));
  const rows = computed(() => view.value.rows);

  function setState(next: Partial<Omit<ListState, "filters">> & { filters?: readonly FilterInput[] }): void {
    const clean = sanitizeState(definition.value, {
      grouping: next.grouping ?? grouping.value, sort: next.sort === undefined ? sort.value : next.sort,
      filters: next.filters ? next.filters.map(withId) : filters.value,
      widths: next.widths ?? widths.value,
    });
    if (clean.grouping.join("\n") !== grouping.value.join("\n")) toggled.value = new Set();
    grouping.value = clean.grouping;
    filters.value = clean.filters;
    sort.value = clean.sort;
    widths.value = clean.widths;
  }

  function setWidths(next: Readonly<Record<string, number>>): void {
    widths.value = sanitizeState(definition.value, { widths: { ...widths.value, ...next } }).widths;
  }
  function resetWidths(keys?: readonly string[]): void {
    if (!keys) {
      widths.value = {};
      return;
    }
    const kept = { ...widths.value };
    for (const key of keys) delete kept[key];
    widths.value = kept;
  }

  const groupingFacets = computed(() => definition.value.facets.filter(facet => facet.group !== false));
  function toggleGrouping(key: string): void {
    if (!groupingFacets.value.some(facet => facet.key === key)) throw new Error(`faceted list: cannot group by "${key}"`);
    grouping.value = grouping.value.includes(key) ? grouping.value.filter(chosen => chosen !== key) : [...grouping.value, key];
    toggled.value = new Set();
  }
  function clearGrouping(): void {
    grouping.value = [];
    toggled.value = new Set();
  }
  const isSuspended = (key: string): boolean => grouping.value.includes(key) && view.value.stated.has(key);
  function rankOf(key: string): number | null {
    const active = view.value.active;
    const index = active.indexOf(key);
    return active.length > 1 && index >= 0 ? index + 1 : null;
  }

  function kindOf(kind: string): FilterKind {
    const found = kinds.value.find(candidate => candidate.key === kind);
    if (!found) throw new Error(`faceted list: unknown filter kind "${kind}"`);
    return found;
  }
  const kinds = computed(() => filterKinds(definition.value, items.value, filters.value, labels.textContains));
  const pills = computed(() => filters.value.map(filter => ({
    id: filter.id, kind: filter.kind, label: filterLabel(definition.value, filter, items.value, labels.text),
  })));
  function setFilter(kind: string, values: readonly string[], replaceId?: string): void {
    kindOf(kind);
    const isText = kind === TEXT_KIND;
    const kept = isText ? values.map(value => value.trim()).filter(Boolean).slice(0, 1) : [...new Set(values)];
    // The new filter takes the place of the one it replaces: the edited one, or the key's previous filter.
    const replaced = (filter: Filter): boolean => filter.id === replaceId || (!isText && filter.kind === kind);
    const at = filters.value.findIndex(replaced);
    const others = filters.value.filter(filter => !replaced(filter));
    const repeated = isText && others.some(filter => filter.kind === TEXT_KIND && filter.values[0] === kept[0]);
    if (!kept.length || repeated) {
      filters.value = others;
      return;
    }
    // It also keeps that filter's identity, so its pill stays the same pill.
    const next = at < 0 ? withId({ kind, values: kept }) : { id: filters.value[at]!.id, kind, values: kept };
    const position = at < 0 ? others.length : Math.min(at, others.length);
    filters.value = [...others.slice(0, position), next, ...others.slice(position)];
  }
  function toggleFilterValue(kind: string, value: string): void {
    const current = filters.value.find(filter => filter.kind === kind)?.values ?? [];
    setFilter(kind, current.includes(value) ? current.filter(kept => kept !== value) : [...current, value]);
  }
  const editingFilter = shallowRef<string | null>(null);
  function removeFilter(id: string): void {
    filters.value = filters.value.filter(filter => filter.id !== id);
    if (editingFilter.value === id) editingFilter.value = null;
  }
  function clearFilters(): void {
    filters.value = [];
    editingFilter.value = null;
  }
  const showOnly = (group: GroupRow<T>): void => setFilter(group.facet.key, [group.value]);

  function sortBy(key: string): void { sort.value = nextSort(definition.value, items.value, sort.value, key); }
  const directionOf = (key: string): Direction | null => sort.value?.key === key ? sort.value.direction : null;

  const scales = computed(() => {
    const byColumn: Record<string, Scale | null> = {};
    for (const column of definition.value.columns) {
      if (column.sort || column.extent) byColumn[column.key] = columnScale(definition.value, column.key, rows.value, view.value.filtered);
    }
    return byColumn;
  });

  function toggleGroup(id: string): void {
    const next = new Set(toggled.value);
    if (!next.delete(id)) next.add(id);
    toggled.value = next;
  }
  function setGroupOpen(id: string, open: boolean): boolean {
    const group = rows.value.find(row => row.kind === "group" && row.id === id);
    if (group?.kind !== "group") return false;
    if (group.open !== open) toggleGroup(id);
    return true;
  }

  /** The open item, and the row it was opened in (an item can have several rows). */
  const opened = shallowRef<{ itemId: string; rowId: string | null } | null>(null);
  const openRowId = computed(() => {
    const open = opened.value;
    if (!open) return null;
    const itemRows = rows.value.filter(row => row.kind === "item" && row.itemId === open.itemId);
    return (itemRows.find(row => row.id === open.rowId) ?? itemRows[0])?.id ?? null;
  });
  function toggleRow(row: ItemRow<T>): void {
    opened.value = openRowId.value === row.id ? null : { itemId: row.itemId, rowId: row.id };
  }
  function closeRow(): void { opened.value = null; }
  function reveal(itemId: string, revealOptions: { clearFilters?: boolean } = {}): string | null {
    if (revealOptions.clearFilters) clearFilters();
    const path = groupPathOf(definition.value, items.value, state.value, itemId);
    for (const id of path) setGroupOpen(id, true);
    const row = rows.value.find(candidate => candidate.kind === "item" && candidate.itemId === itemId);
    if (!row) return null;
    opened.value = { itemId, rowId: row.id };
    return row.id;
  }

  return {
    labels, items, grouping, filters, sort, state, setState,
    facets: computed(() => definition.value.facets), columns: computed(() => definition.value.columns),
    groupingFacets, activeGrouping: computed(() => view.value.active), toggleGrouping, clearGrouping, isSuspended, rankOf,
    filterKinds: kinds, pills, setFilter, toggleFilterValue, removeFilter, clearFilters, showOnly, editingFilter,
    sortBy, directionOf, widths, setWidths, resetWidths,
    filtered: computed(() => view.value.filtered), noMatch: computed(() => items.value.length > 0 && view.value.filtered.length === 0),
    stated: computed(() => view.value.stated), visibleColumns: computed(() => view.value.columns), rows, scales,
    toggleGroup, setGroupOpen, openRowId, toggleRow, closeRow, reveal,
  };
}
