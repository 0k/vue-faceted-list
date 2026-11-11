<script setup lang="ts" generic="T">
import { ICON_ARROW } from "./icons.js";
import type { ListLayout } from "./layout.js";
import type { FacetedListModel } from "./list.js";
import type { Column } from "./model.js";
import type { HeadingScope } from "./scopes.js";

/**
 * The heading row, which is the sort control: a click on a heading sorts by it, a second
 * click reverses, an arrow shows the key and the direction.  The first heading also holds
 * the headings of the columns moved under the first column, so sorting by them stays reachable.
 */
const props = withDefaults(defineProps<{
  list: FacetedListModel<T>;
  layout: ListLayout<T>;
  /** ARIA role of the row and of its cells; a list that is not a table passes `presentation`. */
  rowRole?: string;
  cellRole?: string;
}>(), { rowRole: "row", cellRole: "columnheader" });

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
  <div class="vfl-row vfl-headings" :role="rowRole">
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
    </div>
  </div>
</template>
