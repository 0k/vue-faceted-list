import type { LaidOutColumn } from "./layout.js";
import type { Column, Direction, GroupRow, GroupValue, ItemRow, Scale, Stated } from "./model.js";

/** What a heading slot receives. */
export interface HeadingScope<T> {
  column: Column<T>;
  /** The column is in its compact form. */
  compact: boolean;
  /** The list is sorted by this column, in this direction. */
  direction: Direction | null;
  /** Sorts by this column, or reverses. */
  sort: () => void;
}

/** What a cell slot receives. */
export interface CellScope<T> {
  item: T;
  row: ItemRow<T>;
  column: Column<T>;
  /** Keys already stated above the row, by a group header or a filter: do not repeat them. */
  stated: Stated;
  /** The column is in its compact form. */
  compact: boolean;
  /** The cell is drawn under the first column instead of in a column of its own. */
  under: boolean;
  /** The scale shared by every bar of this column. */
  scale: Scale | null;
  /** Measured width of the list, in CSS pixels. */
  width: number;
  /** The row's detail is open. */
  open: boolean;
}

/** What the `row` and `detail` slots receive. */
export interface RowScope<T> {
  item: T;
  row: ItemRow<T>;
  stated: Stated;
  /** The columns that have a grid track, in order. */
  columns: readonly LaidOutColumn<T>[];
  /** The columns moved under the first one. */
  under: readonly Column<T>[];
  /** The shared scales, by column key. */
  scales: Readonly<Record<string, Scale | null>>;
  width: number;
  open: boolean;
}

/** What the group header slots receive. */
export interface GroupScope<T> {
  group: GroupRow<T>;
  /** Folds or unfolds the group. */
  toggle: () => void;
  /** Adds the group's value as a filter. */
  showOnly: () => void;
  columns: readonly LaidOutColumn<T>[];
  scales: Readonly<Record<string, Scale | null>>;
  width: number;
}

/** What a group cell slot receives: the group's value under one column. */
export interface GroupCellScope<T> {
  group: GroupRow<T>;
  column: Column<T>;
  /** The column's aggregate over the group; `undefined` when the column declares none. */
  value: GroupValue | undefined;
  compact: boolean;
  scale: Scale | null;
  width: number;
}
