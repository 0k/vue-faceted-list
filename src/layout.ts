import { computed, onBeforeUnmount, shallowRef, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type Ref, type ShallowRef } from "vue";
import type { FacetedListModel } from "./list.js";
import type { Column, GroupValue } from "./model.js";

/** A column that has its own grid track at the current width. */
export interface LaidOutColumn<T> {
  column: Column<T>;
  /** The column is in its compact form. */
  compact: boolean;
  /** Its `grid-template-columns` track. */
  track: string;
  /** The track flexes (`fr`): it takes what the other columns leave. */
  flexible: boolean;
}

export interface ColumnLayout<T> {
  /** The columns with a track, in order; the first one is the main column. */
  columns: LaidOutColumn<T>[];
  /** The columns moved under the main one. */
  under: Column<T>[];
  /** The `grid-template-columns` value every row shares. */
  template: string;
}

export interface ListLayout<T> {
  /** Measured width of the list in CSS pixels; 0 until it is measured. */
  width: ShallowRef<number>;
  columns: ComputedRef<LaidOutColumn<T>[]>;
  under: ComputedRef<Column<T>[]>;
  template: ComputedRef<string>;
}

const MAIN_TRACK = "minmax(0, 1fr)";
const FLEXIBLE = /\d\s*fr\b/;
const COLUMN_TRACK = "6rem";
const COMPACT_TRACK = "2rem";

/**
 * Which columns keep a track at a list width, which move under the first one, and which
 * are compact.  A width of 0 means "not measured yet": nothing is narrowed.  A column the
 * user resized (`widths`, in pixels) takes that width in its full form.
 */
export function layoutColumns<T>(columns: readonly Column<T>[], width: number, widths: Readonly<Record<string, number>> = {}): ColumnLayout<T> {
  const narrowed = (column: Column<T>): boolean => column.narrow !== undefined && width > 0 && width < column.narrow.below;
  const laidOut: LaidOutColumn<T>[] = [];
  const under: Column<T>[] = [];
  columns.forEach((column, index) => {
    const isMain = index === 0;
    const narrow = !isMain && narrowed(column);
    if (narrow && column.narrow!.as === "under") {
      under.push(column);
      return;
    }
    const compact = narrow && column.narrow!.as === "compact";
    // A fixed width is the full form's: the compact form takes the compact track unless a function says otherwise.
    const declared = typeof column.width === "function" ? column.width({ width, compact }) : compact ? undefined : column.width;
    const chosen = compact ? undefined : widths[column.key];
    const track = chosen !== undefined ? `${chosen}px` : declared ?? (isMain ? MAIN_TRACK : compact ? COMPACT_TRACK : COLUMN_TRACK);
    laidOut.push({ column, compact, track, flexible: FLEXIBLE.test(track) });
  });
  return { columns: laidOut, under, template: laidOut.map(entry => entry.track).join(" ") };
}

/**
 * How many grid tracks a group header takes: its own, plus the columns right after it that
 * show nothing for a group.  Its name, rule and "Show only" then run up to the first group value.
 */
export function headerSpan<T>(columns: readonly LaidOutColumn<T>[], showsGroupValue: (column: Column<T>) => boolean): number {
  let span = 1;
  while (span < columns.length && !showsGroupValue(columns[span]!.column)) span++;
  return span;
}

/** Measures an element and lays the list's columns out for its width.  `list` may be a ref or a getter. */
export function useListLayout<T>(list: MaybeRefOrGetter<FacetedListModel<T>>, element: Ref<HTMLElement | null>): ListLayout<T> {
  const width = shallowRef(0);
  let observer: ResizeObserver | null = null;
  const stop = watch(element, target => {
    observer?.disconnect();
    observer = null;
    if (!target) return;
    const measure = (): void => { width.value = Math.round(target.getBoundingClientRect().width); };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    observer = new ResizeObserver(measure);
    observer.observe(target);
  }, { immediate: true, flush: "post" });
  onBeforeUnmount(() => {
    stop();
    observer?.disconnect();
    observer = null;
  });
  const layout = computed(() => layoutColumns(toValue(list).visibleColumns.value, width.value, toValue(list).widths.value));
  return {
    width,
    columns: computed(() => layout.value.columns),
    under: computed(() => layout.value.under),
    template: computed(() => layout.value.template),
  };
}

const numberFormat = new Intl.NumberFormat("en-US");

function formatNumber<T>(column: Column<T>, value: number): string {
  return column.format ? column.format(value) : numberFormat.format(value);
}

/** Text of a default cell: the column's `text`, else its sort value. */
export function cellText<T>(column: Column<T>, item: T): string {
  if (column.text) return column.text(item);
  const value = column.sort?.(item);
  if (value === null || value === undefined) return "";
  return typeof value === "number" ? formatNumber(column, value) : value;
}

/** Text of a default group cell: the total, the best value, or `min–max`. */
export function groupText<T>(column: Column<T>, value: GroupValue | undefined): string {
  if (!value) return "";
  if (value.kind === "range") {
    if (value.min === null || value.max === null) return "";
    return value.min === value.max ? formatNumber(column, value.min) : `${formatNumber(column, value.min)}–${formatNumber(column, value.max)}`;
  }
  if (value.kind === "custom") return typeof value.value === "string" || typeof value.value === "number" ? String(value.value) : "";
  return value.value === null ? "" : formatNumber(column, value.value);
}
