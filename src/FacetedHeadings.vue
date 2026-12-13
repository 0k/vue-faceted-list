<script setup lang="ts" generic="T">
import { shallowRef } from "vue";
import { ICON_ARROW } from "./icons.js";
import type { ListLayout } from "./layout.js";
import type { FacetedListModel } from "./list.js";
import { resizeColumns, type Column, type ColumnSpan } from "./model.js";
import type { HeadingScope } from "./scopes.js";

/**
 * The heading row, which is the sort control: a click on a heading sorts by it, a second
 * click reverses, an arrow shows the key and the direction.  The first heading also holds
 * the headings of the columns moved under the first column, so sorting by them stays reachable.
 * With `resizable`, a handle on the border after each heading but the last resizes the
 * two columns it separates (`resizeColumns`).
 */
const props = withDefaults(defineProps<{
  list: FacetedListModel<T>;
  layout: ListLayout<T>;
  /** ARIA role of the row and of its cells; a list that is not a table passes `presentation`. */
  rowRole?: string;
  cellRole?: string;
  /** Offer a handle on each border between two headings to resize the columns. */
  resizable?: boolean;
}>(), { rowRole: "row", cellRole: "columnheader", resizable: false });

/** Movement of one Left or Right press on a focused border, in pixels; with Shift. */
const KEY_STEP = 8;
const KEY_STEP_LARGE = 32;
const row = shallowRef<HTMLElement | null>(null);
/** The drag in progress: its pointer, where it started, the border, and the columns as they were. */
let drag: { pointer: number; startX: number; border: number; spans: ColumnSpan[] } | null = null;

/** Every laid-out column's width as drawn now, measured on its heading. */
function measure(): ColumnSpan[] {
  const cells = row.value ? [...row.value.children].filter(cell => cell.classList.contains("vfl-heading")) : [];
  return props.layout.columns.value.map((entry, index) => ({
    key: entry.column.key, flexible: entry.flexible, width: cells[index]?.getBoundingClientRect().width ?? 0,
  }));
}
function startResize(border: number, event: PointerEvent): void {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const handle = event.currentTarget as HTMLElement;
  if (typeof handle.setPointerCapture === "function") handle.setPointerCapture(event.pointerId);
  drag = { pointer: event.pointerId, startX: event.clientX, border, spans: measure() };
  handle.classList.add("vfl-resize--active");
}
function moveResize(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.pointer) return;
  props.list.setWidths(resizeColumns(drag.spans, drag.border, event.clientX - drag.startX));
}
function endResize(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.pointer) return;
  drag = null;
  const handle = event.currentTarget as HTMLElement;
  handle.classList.remove("vfl-resize--active");
  if (typeof handle.hasPointerCapture === "function" && handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
}
function resetResize(border: number): void {
  const columns = props.layout.columns.value;
  props.list.resetWidths([columns[border]!.column.key, columns[border + 1]!.column.key]);
}
function keyResize(border: number, event: KeyboardEvent): void {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    props.list.setWidths(resizeColumns(measure(), border, event.key === "ArrowRight" ? step : -step));
  } else if (event.key === "Enter") resetResize(border);
  else return;
  event.preventDefault();
}

defineSlots<{ [name: `heading-${string}`]: (scope: HeadingScope<T>) => unknown }>();

function hint(column: Column<T>): string {
  const direction = props.list.directionOf(column.key);
  const action = direction ? props.list.labels.sortedBy(column.label, direction) : props.list.labels.sortBy(column.label);
  return column.hint ? `${column.hint}. ${action}` : action;
}
function ariaSort(column: Column<T>): "ascending" | "descending" | "none" | undefined {
  if (!column.sort || props.cellRole !== "columnheader") return undefined;
  const direction = props.list.directionOf(column.key);
  return direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none";
}
</script>

<template>
  <div ref="row" class="vfl-row vfl-headings" :role="rowRole">
    <div
      v-for="(entry, index) in layout.columns.value"
      :key="entry.column.key"
      class="vfl-cell vfl-heading"
      :class="[`vfl-cell--${entry.column.align ?? 'start'}`, { 'vfl-cell--main': index === 0, 'vfl-cell--compact': entry.compact }]"
      :role="cellRole"
      :data-column="entry.column.key"
      :aria-sort="ariaSort(entry.column)"
    >
      <template v-for="(column, at) in index === 0 ? [entry.column, ...layout.under.value] : [entry.column]" :key="column.key">
        <span v-if="at > 0" class="vfl-heading-separator" aria-hidden="true">·</span>
        <slot
          :name="`heading-${column.key}`"
          :column="column"
          :compact="entry.compact"
          :direction="list.directionOf(column.key)"
          :sort="() => list.sortBy(column.key)"
        >
          <button
            v-if="column.sort"
            type="button"
            class="vfl-sort"
            :class="{ 'vfl-sort--active': list.directionOf(column.key) !== null }"
            :data-sort="column.key"
            :title="hint(column)"
            @click="list.sortBy(column.key)"
          >
            <span class="vfl-sort-label">{{ entry.compact ? column.compactLabel ?? column.label : column.label }}</span>
            <svg v-if="list.directionOf(column.key)" class="vfl-sort-arrow" viewBox="0 0 24 24" aria-hidden="true">
              <path :d="ICON_ARROW" fill="currentColor" :transform="`rotate(${list.directionOf(column.key) === 'asc' ? 90 : -90} 12 12)`" />
            </svg>
          </button>
          <span v-else class="vfl-heading-text" :title="column.hint">{{ entry.compact ? column.compactLabel ?? column.label : column.label }}</span>
        </slot>
      </template>
      <span
        v-if="resizable && index < layout.columns.value.length - 1"
        class="vfl-resize"
        role="separator"
        aria-orientation="vertical"
        tabindex="0"
        :aria-label="list.labels.resizeColumn(entry.column.label)"
        :title="`${list.labels.resizeColumn(entry.column.label)}. ${list.labels.resizeHint}`"
        :data-resize="entry.column.key"
        @pointerdown="startResize(index, $event)"
        @pointermove="moveResize"
        @pointerup="endResize"
        @pointercancel="endResize"
        @lostpointercapture="endResize"
        @dblclick.stop="resetResize(index)"
        @click.stop
        @keydown="keyResize(index, $event)"
      ></span>
    </div>
  </div>
</template>
