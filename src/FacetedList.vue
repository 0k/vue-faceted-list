<script setup lang="ts" generic="T">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, useSlots, watch } from "vue";
import FacetedFilterMenu from "./FacetedFilterMenu.vue";
import FacetedFilterPills from "./FacetedFilterPills.vue";
import FacetedGroupHeader from "./FacetedGroupHeader.vue";
import FacetedGrouping from "./FacetedGrouping.vue";
import FacetedHeadings from "./FacetedHeadings.vue";
import { cellText, groupText, headerSpan, useListLayout, type LaidOutColumn } from "./layout.js";
import type { FacetedListModel } from "./list.js";
import type { Column, GroupRow, ItemRow, Row } from "./model.js";
import type { CellScope, GroupCellScope, GroupScope, HeadingScope, RowScope } from "./scopes.js";

/**
 * The whole list: toolbar (grouping left, filter builder right), filter pills, column
 * headings, then group headers and rows.  The page supplies the list model and draws
 * its cells, rows, group values and row detail through slots.
 */
const props = withDefaults(defineProps<{
  /** The model from `useFacetedList`. */
  list: FacetedListModel<T>;
  /** Spoken name of the list. */
  label?: string;
  /** What one item is called, for "No <noun> matches the filters."  Default: `item`. */
  noun?: string;
  /** Show the toolbar and the filter pills. */
  toolbar?: boolean;
  /** Show the column headings. */
  headings?: boolean;
  /** `fold`: headers fold, filter and take the keyboard.  `static`: plain, always open, skipped by the keyboard. */
  groupHeaders?: "fold" | "static";
  /** `rows`: rows take the focus, Up and Down move it.  `external`: an outside field drives the highlighted row. */
  navigation?: "rows" | "external";
  /** Keep the toolbar and pills visible with the headings while the list scrolls. */
  stickyToolbar?: boolean;
  /** Where to move the filter builder's list when an ancestor would clip it. */
  menuTeleport?: string | HTMLElement | null;
  /** Classes for one item's row and for the detail under it: the page marks a row (in use, disabled) and themes it there. */
  rowClass?: (item: T, row: ItemRow<T>) => string | readonly string[] | Record<string, boolean> | undefined;
  /** Let the user resize the columns by dragging the borders between headings; the widths are in the list's state. */
  resizable?: boolean;
}>(), { toolbar: true, headings: true, groupHeaders: "fold", navigation: "rows", stickyToolbar: false, menuTeleport: null, resizable: false });

const emit = defineEmits<{
  /** A row was clicked, or activated with Enter. */
  activate: [item: T, row: ItemRow<T>];
}>();

defineSlots<{
  /** Extra controls on the toolbar line, left of the filter builder. */
  toolbar?: () => unknown;
  /** A whole group header row. */
  group?: (scope: GroupScope<T>) => unknown;
  /** The group's name. */
  "group-name"?: (scope: GroupScope<T>) => unknown;
  /** Something between the group's name and its rule, such as a count. */
  "group-meta"?: (scope: GroupScope<T>) => unknown;
  /** The group's value under any column without a `group-cell-<key>` slot. */
  "group-cell"?: (scope: GroupCellScope<T>) => unknown;
  /** A whole row, instead of one cell per column. */
  row?: (scope: RowScope<T>) => unknown;
  /** Any cell without a `cell-<key>` slot. */
  cell?: (scope: CellScope<T>) => unknown;
  /** The detail opened under a clicked row.  Without it rows do not open. */
  detail?: (scope: RowScope<T>) => unknown;
  /** Shown instead of the rows when the list has no item at all. */
  empty?: () => unknown;
  [name: `cell-${string}`]: (scope: CellScope<T>) => unknown;
  [name: `group-cell-${string}`]: (scope: GroupCellScope<T>) => unknown;
  [name: `heading-${string}`]: (scope: HeadingScope<T>) => unknown;
}>();

const slots = useSlots();
const uid = useId();
const root = shallowRef<HTMLElement | null>(null);
const top = shallowRef<HTMLElement | null>(null);
const menu = shallowRef<{ consumeEscape: () => boolean } | null>(null);
const layout = useListLayout(() => props.list, root);

const isStatic = computed(() => props.groupHeaders === "static");
const external = computed(() => props.navigation === "external");
const hasDetail = computed(() => slots.detail !== undefined);
const headingSlots = computed(() => Object.keys(slots).filter((name): name is `heading-${string}` => name.startsWith("heading-")));
/** In a list driven from an outside field, rows are options of a listbox, not rows of a table. */
const roles = computed(() => external.value
  ? { table: "listbox", row: "option", header: "presentation", cell: undefined, heading: "presentation" }
  : { table: "treegrid", row: "row", header: "row", cell: "gridcell", heading: "columnheader" });

// The toolbar's height, so that sticky headings stop right under a sticky toolbar.
const topHeight = ref(0);
let topObserver: ResizeObserver | null = null;
watch(top, element => {
  topObserver?.disconnect();
  topObserver = null;
  if (!element) return;
  const measure = (): void => { topHeight.value = element.getBoundingClientRect().height; };
  measure();
  if (typeof ResizeObserver === "undefined") return;
  topObserver = new ResizeObserver(measure);
  topObserver.observe(element);
}, { immediate: true, flush: "post" });
onBeforeUnmount(() => topObserver?.disconnect());

const rootStyle = computed(() => ({
  "--vfl-columns": layout.template.value,
  ...(props.stickyToolbar ? { "--vfl-top-height": `${topHeight.value}px` } : {}),
}));

/** A column shows a value on group headers when it declares an aggregate or the page draws one for it. */
const groupSpan = computed(() => headerSpan(layout.columns.value, column => column.aggregate !== undefined || slots[`group-cell-${column.key}`] !== undefined));
/**
 * The columns written under a row's first cell: those moved there at this width, and, for a row that
 * stands for a merged group, the columns the grouping hides (the row would otherwise not say that key).
 */
function underOf(row: ItemRow<T>): Column<T>[] {
  if (!row.merged.length) return layout.under.value;
  const shown = props.list.visibleColumns.value;
  const hidden = props.list.columns.value.filter(column =>
    column.facet !== undefined && !shown.includes(column) && row.merged.some(group => group.facet.key === column.facet));
  return [...layout.under.value, ...hidden];
}

function groupScope(group: GroupRow<T>): GroupScope<T> {
  return {
    group, toggle: () => props.list.toggleGroup(group.id), showOnly: () => props.list.showOnly(group),
    columns: layout.columns.value, scales: props.list.scales.value, width: layout.width.value,
  };
}
function groupCellScope(group: GroupRow<T>, entry: LaidOutColumn<T>): GroupCellScope<T> {
  return {
    group, column: entry.column, value: group.values[entry.column.key], compact: entry.compact,
    scale: props.list.scales.value[entry.column.key] ?? null, width: layout.width.value,
  };
}
function rowScope(row: ItemRow<T>): RowScope<T> {
  return {
    item: row.item, row, stated: row.stated, columns: layout.columns.value, under: underOf(row),
    scales: props.list.scales.value, width: layout.width.value, open: props.list.openRowId.value === row.id,
  };
}
function cellScope(row: ItemRow<T>, column: Column<T>, compact: boolean, under: boolean): CellScope<T> {
  return {
    item: row.item, row, column, stated: row.stated, compact, under,
    scale: props.list.scales.value[column.key] ?? null, width: layout.width.value, open: props.list.openRowId.value === row.id,
  };
}
const cellClass = (entry: LaidOutColumn<T>, index: number): (string | Record<string, boolean>)[] =>
  [`vfl-cell--${entry.column.align ?? "start"}`, { "vfl-cell--main": index === 0, "vfl-cell--compact": entry.compact }];

/** The rows the keyboard visits: items, and group headers unless they are static. */
const activeId = ref<string | null>(null);
const navigable = computed(() => props.list.rows.value.filter(row => row.kind === "item" || !isStatic.value));
const rowIndex = (id: string): number => props.list.rows.value.findIndex(row => row.id === id);
const domId = (index: number): string => `${uid}-row-${index}`;
const activeRow = computed(() => navigable.value.find(row => row.id === activeId.value) ?? null);
/** DOM id of the highlighted row, for the outside field's `aria-activedescendant`. */
const activeDescendant = computed(() => activeRow.value ? domId(rowIndex(activeRow.value.id)) : null);

function elementOf(row: Row<T>): HTMLElement | null {
  return root.value?.querySelector<HTMLElement>(`[id="${domId(rowIndex(row.id))}"]`) ?? null;
}
function tabindexOf(row: Row<T>): number | undefined {
  if (external.value || (row.kind === "group" && isStatic.value)) return undefined;
  return row.id === (activeRow.value ?? navigable.value[0])?.id ? 0 : -1;
}
function setActive(row: Row<T>, focus: boolean): void {
  activeId.value = row.id;
  void nextTick(() => {
    const element = elementOf(row);
    if (!element) return;
    if (focus) element.focus();
    else if (typeof element.scrollIntoView === "function") element.scrollIntoView({ block: "nearest" });
  });
}
/** Moves the highlight by `delta` rows; an outside field's highlight wraps around, row focus stops at the ends. */
function moveActive(delta: number): void {
  const rows = navigable.value;
  if (!rows.length) return;
  const current = activeRow.value ? rows.indexOf(activeRow.value) : -1;
  const wanted = current < 0 ? (delta > 0 ? 0 : rows.length - 1) : current + delta;
  const index = external.value ? (wanted + rows.length) % rows.length : Math.min(rows.length - 1, Math.max(0, wanted));
  setActive(rows[index]!, !external.value);
}
function activate(row: Row<T>): void {
  if (row.kind === "group") {
    props.list.toggleGroup(row.id);
    return;
  }
  emit("activate", row.item, row);
  if (hasDetail.value) props.list.toggleRow(row);
}
/** Highlights the first row, as after the outside field changed what is listed. */
function highlightFirst(): void {
  const first = navigable.value[0];
  if (first) setActive(first, false);
  else activeId.value = null;
}
/** Activates the highlighted row, as Enter does. */
function activateActive(): void {
  if (activeRow.value) activate(activeRow.value);
}

const CONTROLS = "a[href], button, input, select, textarea, label, summary, [contenteditable], [data-vfl-control]";
/** A press on a control inside a row is that control's: ticking a box never opens the row. */
function onControl(event: Event): boolean {
  const target = event.target;
  const row = event.currentTarget;
  if (!(target instanceof Element) || !(row instanceof Element)) return false;
  const control = target.closest(CONTROLS);
  return control !== null && control !== row && row.contains(control);
}
function onRowClick(row: Row<T>, event: MouseEvent): void {
  if (onControl(event) || (row.kind === "group" && isStatic.value)) return;
  if (!external.value) activeId.value = row.id;
  activate(row);
}
function onRowKey(row: Row<T>, event: KeyboardEvent): void {
  // Keys typed in a control inside the row belong to that control.
  if (external.value || event.target !== event.currentTarget) return;
  if (event.key === "ArrowDown") moveActive(1);
  else if (event.key === "ArrowUp") moveActive(-1);
  else if (event.key === "Home") setActive(navigable.value[0]!, true);
  else if (event.key === "End") setActive(navigable.value[navigable.value.length - 1]!, true);
  else if (event.key === "Enter" || event.key === " ") activate(row);
  else if (event.key === "ArrowRight" && row.kind === "group" && !row.open) props.list.toggleGroup(row.id);
  else if (event.key === "ArrowLeft" && row.kind === "group" && row.open) props.list.toggleGroup(row.id);
  else return;
  event.preventDefault();
}

/** Scrolls an item's row into view (after `list.reveal`, for instance). */
function scrollToItem(itemId: string): void {
  void nextTick(() => {
    const row = props.list.rows.value.find(candidate => candidate.kind === "item" && candidate.itemId === itemId);
    const element = row ? elementOf(row) : null;
    if (element && typeof element.scrollIntoView === "function") element.scrollIntoView({ block: "center", behavior: "smooth" });
  });
}
/** Closes the filter builder if it is open; `true` when it did, so the page does not also act on Escape. */
function consumeEscape(): boolean { return menu.value?.consumeEscape() ?? false; }

defineExpose({ moveActive, highlightFirst, activateActive, activeDescendant, scrollToItem, consumeEscape });
</script>

<template>
  <div ref="root" class="vfl" :class="{ 'vfl--sticky-toolbar': stickyToolbar }" :style="rootStyle">
    <div v-if="toolbar" ref="top" class="vfl-top">
      <div class="vfl-toolbar">
        <FacetedGrouping :list="list" />
        <span class="vfl-toolbar-end">
          <slot name="toolbar"></slot>
          <FacetedFilterMenu ref="menu" :list="list" :teleport="menuTeleport ?? null" />
        </span>
      </div>
      <FacetedFilterPills :list="list" />
    </div>
    <div class="vfl-table" :role="roles.table" :aria-label="label">
      <FacetedHeadings v-if="headings" :list="list" :layout="layout" :row-role="roles.header" :cell-role="roles.heading" :resizable="resizable === true">
        <template v-for="name in headingSlots" :key="name" #[name]="scope">
          <slot :name="name" v-bind="scope"></slot>
        </template>
      </FacetedHeadings>
      <template v-for="(row, index) in list.rows.value" :key="row.id">
        <div
          v-if="row.kind === 'group'"
          :id="domId(index)"
          class="vfl-row vfl-group"
          :class="{ 'vfl-group--static': isStatic, 'vfl-row--active': activeRow?.id === row.id }"
          :role="isStatic ? roles.header : roles.row"
          :aria-level="external ? undefined : row.depth + 1"
          :aria-expanded="isStatic || external ? undefined : row.open"
          :tabindex="tabindexOf(row)"
          :data-group="row.id"
          :data-group-key="row.facet.key"
          :style="{ '--vfl-depth': row.depth }"
          @click="onRowClick(row, $event)"
          @keydown="onRowKey(row, $event)"
          @focus="activeId = row.id"
        >
          <slot name="group" v-bind="groupScope(row)">
            <template v-for="(entry, at) in layout.columns.value" :key="entry.column.key">
              <div
                v-if="at === 0"
                class="vfl-cell"
                :class="cellClass(entry, at)"
                :role="roles.cell"
                :data-column="entry.column.key"
                :aria-colspan="groupSpan > 1 && roles.cell ? groupSpan : undefined"
                :style="groupSpan > 1 ? { gridColumn: `1 / span ${groupSpan}` } : undefined"
              >
                <FacetedGroupHeader :list="list" :group="row" :interactive="!isStatic">
                  <slot name="group-name" v-bind="groupScope(row)">{{ row.label }}</slot>
                  <template v-if="$slots['group-meta']" #meta><slot name="group-meta" v-bind="groupScope(row)"></slot></template>
                </FacetedGroupHeader>
              </div>
              <div v-else-if="at >= groupSpan" class="vfl-cell" :class="cellClass(entry, at)" :role="roles.cell" :data-column="entry.column.key">
                <slot :name="`group-cell-${entry.column.key}`" v-bind="groupCellScope(row, entry)">
                  <slot name="group-cell" v-bind="groupCellScope(row, entry)">
                    <span class="vfl-text">{{ groupText(entry.column, row.values[entry.column.key]) }}</span>
                  </slot>
                </slot>
              </div>
            </template>
          </slot>
        </div>
        <template v-else>
          <div
            :id="domId(index)"
            class="vfl-row vfl-item"
            :class="[{ 'vfl-item--open': list.openRowId.value === row.id, 'vfl-row--active': activeRow?.id === row.id }, rowClass?.(row.item, row)]"
            :role="roles.row"
            :aria-level="external ? undefined : row.depth + 1"
            :aria-expanded="hasDetail && !external ? list.openRowId.value === row.id : undefined"
            :aria-selected="external ? activeRow?.id === row.id : undefined"
            :tabindex="tabindexOf(row)"
            :data-row="row.itemId"
            :style="{ '--vfl-depth': row.depth }"
            @click="onRowClick(row, $event)"
            @keydown="onRowKey(row, $event)"
            @focus="activeId = row.id"
          >
            <slot name="row" v-bind="rowScope(row)">
              <div
                v-for="(entry, at) in layout.columns.value"
                :key="entry.column.key"
                class="vfl-cell"
                :class="cellClass(entry, at)"
                :role="roles.cell"
                :data-column="entry.column.key"
              >
                <span v-if="at === 0" class="vfl-main">
                  <slot :name="`cell-${entry.column.key}`" v-bind="cellScope(row, entry.column, entry.compact, false)">
                    <slot name="cell" v-bind="cellScope(row, entry.column, entry.compact, false)">
                      <span class="vfl-text">{{ cellText(entry.column, row.item) }}</span>
                    </slot>
                  </slot>
                </span>
                <slot v-else :name="`cell-${entry.column.key}`" v-bind="cellScope(row, entry.column, entry.compact, false)">
                  <slot name="cell" v-bind="cellScope(row, entry.column, entry.compact, false)">
                    <span class="vfl-text">{{ cellText(entry.column, row.item) }}</span>
                  </slot>
                </slot>
                <span v-if="at === 0 && underOf(row).length" class="vfl-under">
                  <span v-for="column in underOf(row)" :key="column.key" class="vfl-under-item" :data-column="column.key">
                    <slot :name="`cell-${column.key}`" v-bind="cellScope(row, column, false, true)">
                      <slot name="cell" v-bind="cellScope(row, column, false, true)">
                        <span class="vfl-text">{{ cellText(column, row.item) }}</span>
                      </slot>
                    </slot>
                  </span>
                </span>
              </div>
            </slot>
          </div>
          <div v-if="hasDetail && list.openRowId.value === row.id" class="vfl-detail-row" :class="rowClass?.(row.item, row)" :role="external ? undefined : 'row'" :style="{ '--vfl-depth': row.depth }">
            <div class="vfl-detail" :role="roles.cell">
              <slot name="detail" v-bind="rowScope(row)"></slot>
            </div>
          </div>
        </template>
      </template>
    </div>
    <p v-if="list.noMatch.value" class="vfl-empty" role="status">{{ list.labels.noMatch(noun ?? "item") }}</p>
    <p v-else-if="!list.items.value.length" class="vfl-empty"><slot name="empty">{{ list.labels.empty }}</slot></p>
  </div>
</template>
