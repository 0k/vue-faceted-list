# @0k/vue-faceted-list

Live examples: [grouped, filtered, sortable
lists](https://0k.github.io/vue-faceted-list/).

## Purpose

`@0k/vue-faceted-list` is a Vue 3 widget for any list or table of many
items that share attributes: attributes to group and filter by (type,
provider, status, owner) and attributes to compare by (size, score,
price, date).

One model owns the grouping, the filters, the sort, the folds and the
open row. Thin components draw the controls. The page supplies its
items, its keys and its columns, and draws its own cells, rows, group
values and row detail through typed slots.

![](https://raw.githubusercontent.com/0k/vue-faceted-list/master/doc/images/models.png)

What the list does, top to bottom:

- **Toolbar line**: the grouping control on the left, the filter builder
  on the right. There is no sort control here.
- **Filter pills**: the active filters, when there are any.
- **Column headings**: they are the sort control, and they stay visible
  while the list scrolls.
- **Rows**, with group header rows when the list is grouped.

The rules it applies:

- **Grouping.** One segmented control lists the keys. A click adds a
  key, a second click removes it. Keys nest in click order; with two or
  more, each shows its rank. A group header shows a fold control, the
  group's name, a rule, a "Show only" control, then the group's values
  under the columns.
- **Filtering.** Every grouping key is also a filter kind, next to "Text
  contains…". Values show their item counts. Filters combine with AND
  and are edited or removed from their pills.
- **A key fixed by a filter** stays pressed in the grouping control,
  dimmed and struck through, and forms no level. It takes its place back
  when the filter goes.
- **Sorting.** A click on a heading sorts by it, a second click
  reverses. A text column starts ascending, a numeric column with its
  largest or best value. Rows are sorted inside their group; groups are
  ordered by their own value for a numeric sort, by name otherwise.
  Items without a value come last in both directions.
- **Say each thing once.** A row is told which keys its group headers
  and the filters already state, so it shows only what remains. A column
  bound to a key disappears while that key is stated. A group is named
  without its enclosing group.
- **Group headers carry the columns.** Each column declares what a group
  shows under it: a total, the range it spans, or its best member. The
  header's name, rule and "Show only" run across the columns that show
  nothing for a group, up to the first group value.
- **Single-item groups**, when the list asks for it (`mergeSingles`): a
  group holding one item is not drawn. The item takes its place, on one
  line, and says itself what the header would have said.
- **Rows and their detail.** A click on a row opens its detail under it,
  at the row's own width; opening another closes the first. Ticking or
  selecting stays a separate control inside the row.
- **Narrow widths.** A column moves under the first one or takes a
  compact form below a width you choose. The headings stay and sorting
  by a moved column stays reachable. The list measures itself; it does
  not look at the window.
- **Column widths**, when the list asks for it (`resizable`): dragging
  the border between two headings moves that border with the pointer.
  The column on its left gains what the one on its right gives, so the
  other columns keep their width. Left and Right move a focused border;
  a double click or Enter gives both columns back their declared width.
  The widths are part of the list's state.

![](https://raw.githubusercontent.com/0k/vue-faceted-list/master/doc/images/prompt-parts.png)

## Install

``` bash
npm install @0k/vue-faceted-list
```

Vue `^3.5.0` is a peer dependency. The package is ESM only and has no
other dependency. Import the stylesheet once, yourself: the JavaScript
entry does not import it.

## Usage

``` vue
<script setup lang="ts">
import { FacetedBar, FacetedList, useFacetedList, type Column, type Facet } from "@0k/vue-faceted-list";
import "@0k/vue-faceted-list/style.css";

interface Part { id: string; type: string; origin: string; name: string; tokens: number; text: string }

const parts: Part[] = [
  { id: "core", type: "Harness", origin: "Built-in", name: "Core prompt", tokens: 3120, text: "You are…" },
  { id: "rules", type: "Files", origin: "Project", name: "rules.md", tokens: 2840, text: "# Rules" },
  { id: "local", type: "Files", origin: "Config", name: "local.md", tokens: 1190, text: "# Local" },
];

// Keys: each one is a grouping key and a filter kind.
const facets: Facet<Part>[] = [
  { key: "type", label: "Type", value: part => part.type },
  { key: "origin", label: "Origin", value: part => part.origin },
];

const columns: Column<Part>[] = [
  { key: "name", label: "Source", sort: part => part.name },
  // Bound to its key: hidden while the list is grouped or filtered by origin.
  { key: "origin", label: "Origin", sort: part => part.origin, facet: "origin", narrow: { below: 640, as: "under" } },
  { key: "tokens", label: "Tokens", sort: part => part.tokens, aggregate: "total", align: "end" },
  { key: "size", label: "Size", sort: part => part.tokens, aggregate: "total", width: "minmax(4rem, 25%)" },
];

const list = useFacetedList<Part>({
  items: parts,
  id: part => part.id,
  facets,
  columns,
  initial: { grouping: ["type"], sort: { key: "tokens", direction: "desc" } },
});
</script>

<template>
  <FacetedList :list="list" label="Prompt parts" noun="part">
    <template #cell-size="{ item, scale }">
      <FacetedBar :value="item.tokens" :scale="scale" :hint="`${item.tokens} tokens`" />
    </template>
    <template #group-cell-size="{ value, scale }">
      <FacetedBar v-if="value?.kind === 'total'" :value="value.value" :scale="scale" />
    </template>
    <template #detail="{ item }">
      <pre>{{ item.text }}</pre>
    </template>
  </FacetedList>
</template>
```

The component is generic: `item` in every slot has the type you gave
`useFacetedList`.

Set `--vfl-bg` to the colour behind the list (see
<span class="spurious-link" target="*Theming">*Theming*</span>): the
sticky headings and the filter builder's list need an opaque surface.

## The model: `useFacetedList`

`useFacetedList(options)` returns the list's state and everything
derived from it. Every member is a ref or a function, so the model can
be destructured and used without the components.

### Options

| Option         | Type                                      |                                                                                                                                                                                                   |
|----------------|-------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `items`        | `T[]`, a ref or a getter                  | The items, before filtering                                                                                                                                                                       |
| `id`           | `(item) => string`                        | A stable identity for each item                                                                                                                                                                   |
| `facets`       | `Facet<T>[]`, a ref or a getter           | The keys to group and filter by                                                                                                                                                                   |
| `columns`      | `Column<T>[]`, a ref or a getter          | The columns                                                                                                                                                                                       |
| `searchText`   | `(item) => string`                        | What a text filter searches. Default: the key values and the text columns                                                                                                                         |
| `initial`      | `{ grouping?, filters?, sort?, widths? }` | The view the list starts with                                                                                                                                                                     |
| `startOpen`    | `boolean` or `(group) => boolean`         | Whether groups start open (default) or folded                                                                                                                                                     |
| `mergeSingles` | `boolean` or `readonly string[]`          | `true` merges every single-item group; an array merges only groups of the named keys. Default: `false` (see <span class="spurious-link" target="*Single-item groups">*Single-item groups*</span>) |
| `labels`       | `Partial<FacetedListLabels>`              | Rewordings or translations                                                                                                                                                                        |

A definition the list cannot work with (two keys or two columns of the
same name, a key named `text`, a column bound to an unknown key) throws
when the list is created.

### Keys: `Facet<T>`

| Field                                  |                                                                                                                                 |
|----------------------------------------|---------------------------------------------------------------------------------------------------------------------------------|
| `key`, `label`                         | Identity and name of the key                                                                                                    |
| `value(item)`                          | The item's value, or an array of values: the item is then listed in each of their groups                                        |
| `valueLabel(value, { stated, items })` | How a value reads where it is written. `stated` holds the keys stated above: use it to name a group without its enclosing group |
| `implies`                              | Keys whose value follows from this one (a product line implies its family): stated with it and suspended with it                |
| `multiple`                             | The filter builder ticks several values of this kind; an item matches any of them                                               |
| `values`                               | The values the builder offers, in this order, also those no item has. Default: the items' values, most frequent first           |
| `compare(a, b)`                        | Order of two values when groups are ordered by name. Default: alphabetical                                                      |
| `group: false`                         | A filter kind only                                                                                                              |
| `filter: false`                        | A grouping key only                                                                                                             |

### Columns: `Column<T>`

| Field                          |                                                                                                                                                                                                                                                        |
|--------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `key`, `label`                 | Identity and heading of the column. The first column is the main one: it takes the indent of nested rows and the group's name                                                                                                                          |
| `hint`                         | Hover hint of the heading                                                                                                                                                                                                                              |
| `sort(item)`                   | The value rows are ordered by: a string, a number, or `null` for "no value". Without it the heading is plain text                                                                                                                                      |
| `first`                        | Direction of the first click. Default: `asc` for text, `desc` for numbers. Set `asc` when the best value is the smallest (a price)                                                                                                                     |
| `aggregate`                    | What a group shows under the column, from the numeric `sort` values: `total`, `range` or `best`; or your own `(items) => value`. A column without it (and without a `group-cell-<key>` slot) shows nothing on group headers: the header runs across it |
| `extent(item)`                 | For `range`: the span one item covers, as `[min, max]`                                                                                                                                                                                                 |
| `groupSort(items)`             | The value a group is ordered by. Default: its total for `total`, else its best member                                                                                                                                                                  |
| `facet`                        | The key this column displays: the column disappears while a group or a filter states that key                                                                                                                                                          |
| `text(item)`, `format(number)` | Text of the default cell; number format of the default cells                                                                                                                                                                                           |
| `width`                        | Grid track: a length, `fr` or `minmax()`, or a function of `{ width, compact }`. Never a content size (`auto`, `max-content`): each row is its own grid. Default: `minmax(0, 1fr)` for the first column, `6rem` for the others, `2rem` when compact    |
| `align`                        | `start`, `center` or `end`                                                                                                                                                                                                                             |
| `narrow`                       | `{ below, as }`: below this list width (CSS pixels) the column moves `under` the first one, or takes its `compact` form                                                                                                                                |
| `compactLabel`                 | Heading of the compact form                                                                                                                                                                                                                            |

### State and actions

| Member                                                                 |                                                                                                                      |
|------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------|
| `grouping`, `filters`, `sort`, `widths`                                | The chosen view (refs); `widths` holds the widths the user gave columns, in CSS pixels, by column key                |
| `state`, `setState(state)`                                             | The same as plain data, to store or to link; restoring drops what the list no longer has                             |
| `groupingFacets`, `activeGrouping`                                     | The keys offered for grouping; those forming a level now                                                             |
| `toggleGrouping(key)`, `clearGrouping()`                               | Add or remove a key; remove them all                                                                                 |
| `isSuspended(key)`, `rankOf(key)`                                      | A filter fixes the key; the key's rank among the levels                                                              |
| `filterKinds`, `pills`                                                 | What the filter builder offers; one pill per filter                                                                  |
| `setFilter(kind, values, replaceId?)`                                  | Set a key's filter (one per key; no value removes it) or add a text filter (kind `text`)                             |
| `toggleFilterValue(kind, value)`, `removeFilter(id)`, `clearFilters()` |                                                                                                                      |
| `showOnly(group)`                                                      | Add a group's own value as a filter                                                                                  |
| `editingFilter`                                                        | The filter being edited in the builder                                                                               |
| `sortBy(key)`, `directionOf(key)`                                      | Sort by a column, or reverse; a column's direction                                                                   |
| `setWidths(widths)`, `resetWidths(keys?)`                              | Give columns widths in pixels (other columns keep theirs); give the named columns, or all, back their declared width |
| `items`, `filtered`, `noMatch`                                         | All items; the kept ones; the filters keep nothing                                                                   |
| `stated`                                                               | The keys the filters fix                                                                                             |
| `visibleColumns`                                                       | The columns not bound to a stated or grouped key                                                                     |
| `rows`                                                                 | Group headers and items in display order                                                                             |
| `scales`                                                               | The scale every bar of a column shares, by column key                                                                |
| `toggleGroup(id)`, `setGroupOpen(id, open)`                            | Fold or unfold                                                                                                       |
| `openRowId`, `toggleRow(row)`, `closeRow()`                            | The one row whose detail is open                                                                                     |
| `reveal(itemId, { clearFilters? })`                                    | Unfold the way to an item and open it                                                                                |
| `facets`, `columns`, `labels`                                          | The definition in use                                                                                                |

A row of `rows` is either `{ kind: "group", id, depth, facet, value,
label, items, open, stated, values }` or `{ kind: "item", id, depth,
itemId, item, stated, merged }`. `stated` is a `Map` from key to value:
the keys that the enclosing group headers and the filters already say.
`values` holds, by column key, `{ kind: "total" | "best", value }`,
`{ kind: "range", min, max }` or `{ kind: "custom", value }`.

### Single-item groups

With `mergeSingles: true`, a group that holds exactly one item gets no
header. Its item is listed where the header would have been, at the
group's level, and nested groups holding that same single item are
merged with it.

Use `mergeSingles: ["line"]` to merge singleton product lines while
keeping their provider and family headers. Unlisted keys retain their
headers, even below a merged key. An empty array merges nothing.

- The merged keys are **not** in the row's `stated`: the row has to say
  them. A cell written with `stated` does so without further work (a row
  under a "Fable" header reads "5.2"; a lone "Haiku 5.5" reads in full).
- `row.merged` lists the merged groups, outermost first, as
  `{ facet, value, label }`, for a cell that wants to write their names.
- A column bound to a merged key (`facet`) is hidden by the grouping:
  for that row its value is written under the first cell.
- Sorting and the order of siblings do not change: the row stands where
  its group stood.

### One scale per column

`scales` gives each column the scale its bars share. A `total` column is
measured against the largest displayed top-level row (a group when
grouped, an item otherwise), recomputed after filtering. Any other
column spans the displayed items. Pass your own scale to `FacetedBar`
when the column has a fixed one.

### Column widths

With `resizable` on `FacetedList`, the border after each heading but the
last carries a handle (`vfl-resize`, a `separator` with a spoken name).
Dragging it moves the border with the pointer: the column on its left
gains what the one on its right gives, both staying at least
`MIN_COLUMN_WIDTH` (24) pixels wide. Left and Right move a focused
border by 8 pixels, 32 with Shift; a double click or Enter gives both
columns back their declared width.

A flexible neighbour (an `fr` track, such as the first column's default
`minmax(0, 1fr)`) stays flexible when no other flexible column would
remain, and then takes the movement alone: the list keeps filling its
width. Otherwise it gets a width in pixels too.

The widths are stored in `list.widths`, in CSS pixels, and travel with
`state`: store the state (below) to keep them. A column takes its width
in its full form only; compact, it keeps its compact track. The rule is
the pure function `resizeColumns(columns, border, delta)`, over the
measured `{ key, width, flexible }` of the laid-out columns.

### Storing the view

``` typescript
import { watch } from "vue";

const saved = localStorage.getItem("parts-view");
if (saved) list.setState(JSON.parse(saved));
watch(list.state, state => localStorage.setItem("parts-view", JSON.stringify(state)));
```

## Components

### `FacetedList`

The whole list.

| Prop             | Default  |                                                                                                                                                                                                                                                                    |
|------------------|----------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `list`           | required | The model from `useFacetedList`                                                                                                                                                                                                                                    |
| `label`          |          | Spoken name of the list                                                                                                                                                                                                                                            |
| `noun`           | `item`   | What one item is called: "No *noun* matches the filters."                                                                                                                                                                                                          |
| `toolbar`        | `true`   | Show the toolbar and the pills                                                                                                                                                                                                                                     |
| `headings`       | `true`   | Show the column headings                                                                                                                                                                                                                                           |
| `group-headers`  | `fold`   | `static`: plain headers, always open, without controls, skipped by the keyboard                                                                                                                                                                                    |
| `navigation`     | `rows`   | `external`: an outside field drives the highlighted row (see <span class="spurious-link" target="*A picker">*A picker*</span>)                                                                                                                                     |
| `sticky-toolbar` | `false`  | Keep the toolbar and pills visible with the headings                                                                                                                                                                                                               |
| `menu-teleport`  |          | Selector or element to move the filter builder's list to, when an ancestor would clip it. Set the `--vfl-*` properties there too                                                                                                                                   |
| `row-class`      |          | `(item, row) => classes`: classes for one item's row and for the detail under it, to mark a row (in use, disabled). Set `--vfl-row-bg`, `--vfl-row-hover-bg`, `--vfl-row-open-bg` and `--vfl-detail-bg` on that class to give the row and its detail their own box |
| `resizable`      | `false`  | Let the user resize the columns (see <span class="spurious-link" target="*Column widths">*Column widths*</span>)                                                                                                                                                   |

Event: `activate(item, row)` when a row is clicked or activated with
Enter.

| Slot                      | Scope                                                               |                                                                                                                                                                  |
|---------------------------|---------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `cell-<column key>`       | `{ item, row, column, stated, compact, under, scale, width, open }` | One cell                                                                                                                                                         |
| `cell`                    | same                                                                | Any cell without its own slot                                                                                                                                    |
| `row`                     | `{ item, row, stated, columns, under, scales, width, open }`        | The whole row. Give your element the class `vfl-row-free` to span every column, or lay cells out on the shared tracks; give each of your cells `role="gridcell"` |
| `detail`                  | same as `row`                                                       | The detail under an open row. Without this slot rows do not open                                                                                                 |
| `group-cell-<column key>` | `{ group, column, value, compact, scale, width }`                   | A group's value under one column. Giving this slot to a column without `aggregate` gives it its own cell on group headers                                        |
| `group-cell`              | same                                                                | Any group value without its own slot                                                                                                                             |
| `group-name`              | `{ group, toggle, showOnly, columns, scales, width }`               | The group's name                                                                                                                                                 |
| `group-meta`              | same                                                                | Between the name and the rule: a count, for instance. It gives way before the name is cut                                                                        |
| `group`                   | same                                                                | The whole header row                                                                                                                                             |
| `heading-<column key>`    | `{ column, compact, direction, sort }`                              | One heading                                                                                                                                                      |
| `toolbar`                 |                                                                     | Extra controls left of the filter builder                                                                                                                        |
| `empty`                   |                                                                     | Shown when the list has no item at all                                                                                                                           |

Exposed: `scrollToItem(itemId)`, `consumeEscape()` (closes the filter
builder if it is open and returns `true`, so a dialog does not also
close on that key), and for a picker `moveActive(delta)`,
`highlightFirst()`, `activateActive()`, `activeDescendant`.

A press on a link, button, input, select, label or any element marked
`data-vfl-control` inside a row belongs to that control: it never opens
the row.

Every row is rendered: there is no virtual scrolling. The widget is
meant for lists of tens to a few hundred items.

### Parts

Each part takes the model as `list` and can be placed on its own.

| Component            |                                                                                                                      |
|----------------------|----------------------------------------------------------------------------------------------------------------------|
| `FacetedGrouping`    | The grouping control                                                                                                 |
| `FacetedFilterMenu`  | The filter builder. Prop `teleport`; exposes `show()`, `close()`, `consumeEscape()`                                  |
| `FacetedFilterPills` | The pills                                                                                                            |
| `FacetedHeadings`    | The heading row. Also takes `layout` from `useListLayout`                                                            |
| `FacetedGroupHeader` | Fold control, name, rule and "Show only" of one `group`. Prop `interactive`; slots: default (the name), `meta`       |
| `FacetedBar`         | A bar on a shared scale: props `value`, `from`, `scale`, `mark` (a mark at `value` instead of a filled span), `hint` |

`useListLayout(list, elementRef)` measures an element and returns
`{ width, columns, under, template }`: the columns that keep a grid
track (each with its `track` and whether it is `flexible`, an `fr`
track), those moved under the first one, and the `grid-template-columns`
value. `layoutColumns(columns, width, widths?)` is the same rule as a
pure function; a column with a width in `widths` takes it, in pixels, in
its full form. `headerSpan(columns, showsGroupValue)` gives the number
of grid tracks a group header takes. `cellText(column, item)` and
`groupText(column, value)` give the text of the default cells.

### A picker

The same list works as a drop-down picker whose field keeps the focus:

``` vue
<FacetedList ref="options" :list="list" :toolbar="false" :headings="false"
  group-headers="static" navigation="external" @activate="choose" />
<input v-model="query" role="combobox" :aria-activedescendant="options?.activeDescendant ?? undefined"
  @keydown.down.prevent="options?.moveActive(1)"
  @keydown.up.prevent="options?.moveActive(-1)"
  @keydown.enter.prevent="options?.activateActive()" />
```

Rows are then options of a listbox. Headers are plain text: Up and Down
skip them. Feed the field to the list with
`list.setFilter(TEXT_KIND, [query], previousTextFilterId)` and call
`highlightFirst()` after the list changed.

### Keyboard and accessibility

- The list is a `treegrid`: rows carry `aria-level`, group headers and
  rows with a detail carry `aria-expanded`, headings carry `aria-sort`.
- One row is in the tab order. Up and Down move between rows and group
  headers, Home and End go to the ends, Enter or Space opens a row's
  detail or folds a header, Left and Right fold and unfold a header.
- The filter builder is a combobox with a listbox: Up and Down walk the
  choices, Enter takes one, Backspace on an empty field goes back to the
  kinds, Delete removes a listed filter, Escape closes.
- Every icon control has a spoken name and a hover hint. Give your own
  marks and compact symbols a `title` stating the exact value.

### Without the components

The rules are pure functions over plain data, usable without Vue
reactivity: `computeView(definition, items, state, isOpen)` returns the
kept items, the stated keys, the grouping levels, the shown columns and
the rows. Its parts are exported too: `filterItems`, `filterStated`,
`filterKinds`, `filterLabel`, `nextSort`, `columnScale`, `groupPathOf`,
`sanitizeState`, `checkDefinition`, `facetValues`, `searchWords`,
`resizeColumns`. The constant `TEXT_KIND` is the kind of text filters.

### Labels

Every visible or spoken string is in `defaultLabels` (English). Pass
`labels` to `useFacetedList` to reword or translate any of them:

``` typescript
const list = useFacetedList({
  items, id, facets, columns,
  labels: { group: "Grouper", noMatch: noun => `Aucun ${noun} ne correspond aux filtres.` },
});
```

## Theming

The stylesheet defines no custom property: each rule reads a `--vfl-*`
property with a neutral fallback. Set the ones you want on any ancestor
of the list. Boxes are told apart by their background alone; nothing
draws a 1px frame.

| Property                                                                      | Fallback                              |                                                                                                                                                                     |
|-------------------------------------------------------------------------------|---------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `--vfl-bg`                                                                    | `#fff`                                | Colour behind the list: background of the sticky headings and toolbar. **Set it**                                                                                   |
| `--vfl-accent`                                                                | `#4a90e2`                             | Sort arrow, focus ring, ticks, bars, a hovered or dragged column-resize handle                                                                                      |
| `--vfl-muted`                                                                 | `#8a8f98`                             | Secondary text: headings, counts, unpressed keys                                                                                                                    |
| `--vfl-heading-active`                                                        | inherited colour                      | Heading the list is sorted by, and hovered heading                                                                                                                  |
| `--vfl-control-bg`                                                            | `rgba(128, 128, 128, 0.16)`           | Control surface: segmented control, filter field, hovered icon                                                                                                      |
| `--vfl-pressed-bg`                                                            | `rgba(128, 128, 128, 0.34)`           | Pressed grouping key                                                                                                                                                |
| `--vfl-control-height`                                                        | `1.9rem`                              | Height of the toolbar controls                                                                                                                                      |
| `--vfl-control-font-size`                                                     | `0.85em`                              | Text of the toolbar controls and of the builder's list                                                                                                              |
| `--vfl-toolbar-padding`                                                       | `0.15rem 0`                           |                                                                                                                                                                     |
| `--vfl-icon-size`                                                             | `1.05em`                              |                                                                                                                                                                     |
| `--vfl-touch-target`                                                          | `0px`                                 | Size of the transparent touch area around the toolbar, pill, heading and group-header controls (set `44px` on a touch screen); a group header's controls widen only |
| `--vfl-radius`                                                                | `6px`                                 | Corner radius of controls, rows and detail                                                                                                                          |
| `--vfl-filter-width`                                                          | `18rem`                               | Width of the open filter builder                                                                                                                                    |
| `--vfl-menu-bg`                                                               | `--vfl-bg`                            | Surface of the builder's list, under a control tint                                                                                                                 |
| `--vfl-menu-shadow`                                                           | `0 6px 16px rgba(0, 0, 0, 0.3)`       |                                                                                                                                                                     |
| `--vfl-menu-z`                                                                | `20`                                  | Stacking of the builder's list                                                                                                                                      |
| `--vfl-pill-bg`, `--vfl-pill-text-bg`                                         | grey tint, blue tint                  | Pill of a key filter, of a text filter                                                                                                                              |
| `--vfl-pill-color`, `--vfl-pill-font-size`                                    | inherited, `0.8em`                    |                                                                                                                                                                     |
| `--vfl-pills-padding`                                                         | `0.15rem 0 0.3rem`                    |                                                                                                                                                                     |
| `--vfl-heading-font-size`, `--vfl-heading-spacing`, `--vfl-heading-transform` | `0.75em`, `0.04em`, `uppercase`       | Heading text                                                                                                                                                        |
| `--vfl-sticky-top`                                                            | `0px`                                 | Where the headings stick: the height of your own sticky block above the list                                                                                        |
| `--vfl-column-gap`                                                            | `0.75rem`                             |                                                                                                                                                                     |
| `--vfl-row-height`                                                            | `1.75rem`                             | Minimum height of a row                                                                                                                                             |
| `--vfl-group-height`, `--vfl-headings-height`                                 | `--vfl-row-height`                    | Minimum height of a group header, of the column headings                                                                                                            |
| `--vfl-row-padding`                                                           | `0.4rem`                              | Left and right padding of every row                                                                                                                                 |
| `--vfl-indent`                                                                | `18px`                                | Indent per nesting level                                                                                                                                            |
| `--vfl-row-bg`, `--vfl-row-hover-bg`, `--vfl-row-open-bg`                     | none, grey tints                      | A row's own box                                                                                                                                                     |
| `--vfl-row-control`                                                           | `1.5rem`                              | Size of the icon controls in a group header                                                                                                                         |
| `--vfl-group-weight`                                                          | `600`                                 | Weight of a group's name                                                                                                                                            |
| `--vfl-static-height`                                                         | `1.25rem`                             | Height of a static group header                                                                                                                                     |
| `--vfl-rule`                                                                  | `rgba(128, 128, 128, 0.35)`           | A group header's rule, and the line of a column-resize handle                                                                                                       |
| `--vfl-detail-bg`, `--vfl-detail-padding`                                     | grey tint, `0.5rem 0.75rem`           | The detail under a row                                                                                                                                              |
| `--vfl-bar-track`, `--vfl-bar-fill`, `--vfl-bar-height`                       | grey tint, `--vfl-accent`, `0.45rem`  | Bars. Set `--vfl-bar-fill` on one bar to colour it                                                                                                                  |
| `--vfl-check-size`, `--vfl-check-bg`, `--vfl-check-mark`                      | `1rem`, grey tint, a white check mark | Tick box (`vfl-check`): its size, its unticked background, and the image of its mark. Ticked, it is filled with `--vfl-accent`                                      |

Useful classes for your own cells:

- `vfl-text`: one line, cut with an ellipsis;
- `vfl-row-free`: span every column in a `row` slot;
- `vfl-check`, on an `<input type="checkbox">`: a tick box drawn by the
  stylesheet, identical in every browser engine (the native one is white
  on a dark list in some engines).

![](https://raw.githubusercontent.com/0k/vue-faceted-list/master/doc/images/tasks-narrow.png)

## Browser support

Built for Chromium 91 and later (the Android System WebView baseline),
current Firefox and Safari. The stylesheet uses no `color-mix()`, no
container query, no `:has()` and no nesting; widths are measured with
`ResizeObserver`.

## Development

``` bash
npm install
npm run check    # unit tests, types, build, packed-package test, examples, Chromium 91 scan, real-browser tests
npm run site     # the examples, served locally
```

The real-browser tests need Python with Playwright
(`python3 -m pip install -r test/requirements.txt`) and Google Chrome.
`python3 test/browser.py --capture` rewrites the images under
`doc/images/`.

## License

MIT


## Changelog


### 0.1.0 (2026-12-13)

#### New

* Let users resize the columns by dragging the borders between headings. [Valentin Lab]

  With the new ``resizable`` prop of ``FacetedList``, the border after each
  heading but the last carries a handle. Dragging it moves the border with the
  pointer: the column on its left gains what the one on its right gives, so the
  other columns keep their width, and both stay at least ``MIN_COLUMN_WIDTH``
  (24) pixels wide. A flexible neighbour (an ``fr`` track) takes the movement
  alone when no other flexible column would remain, so the list keeps filling
  its width. Left and Right move a focused border by 8 pixels (32 with Shift);
  a double click or Enter gives both columns back their declared width.

  The widths, in CSS pixels by column key, are part of the list's state
  (``state.widths``, ``initial.widths``, ``setWidths()``, ``resetWidths()``),
  so a page that stores the state keeps them. ``layoutColumns()`` takes them as
  a third argument and tells which tracks are flexible; the rule itself is the
  pure function ``resizeColumns()``. Two labels name and explain the handle,
  ``resizeColumn`` and ``resizeHint``: a host that builds a complete
  ``FacetedListLabels`` adds them.

* Let lists merge single-item groups only for selected keys. [Valentin Lab]

  Accept an array of grouping keys in ``mergeSingles`` to omit only
  those single-item headers. Keep headers for unlisted keys, including
  nested ones, and carry merged values on the item's row.

  ``true`` merges every key; ``false`` or an empty array keeps every
  header. Lists can keep their contextual headers while displaying
  single-item product lines without an extra header.

* Let a host lower group headers and headings, and widen touch areas without larger controls. [Valentin Lab]

  ``--vfl-group-height`` and ``--vfl-headings-height`` set the minimum height
  of a group header and of the column headings; both default to
  ``--vfl-row-height``, so a list that sets neither looks as before.

  ``--vfl-touch-target`` (``0px`` by default) gives the toolbar, pill, heading
  and group-header controls a transparent touch area of that size, centred on
  the control, without drawing the control larger: a host sets it to ``44px``
  on a touch screen. A group header's controls only widen, so their area never
  reaches into the next header, and the options of the filter builder's list
  get none, since they are stacked rows.

* Let the page mark a row and its detail with ``row-class`` [Valentin Lab]

  ``FacetedList`` takes a ``row-class`` prop: a function of an item and its
  row that returns classes for that item's row and for the detail opened
  under it. A page marks rows this way (in use, disabled, selected), and
  gives such a row and its detail their own box by setting
  ``--vfl-row-bg``, ``--vfl-row-hover-bg``, ``--vfl-row-open-bg`` and
  ``--vfl-detail-bg`` on that class.

* Add a Vue 3 list widget with nested grouping, filters, sortable headings and group values. [Valentin Lab]

  ``useFacetedList`` owns the view of a list of items that share attributes:
  the grouping keys, the filters, the sort, the folds and the open row.
  ``FacetedList`` draws it, and the page draws its own cells, rows, group
  values and row detail through slots typed with its item type.

  - Grouping keys nest in click order and each one is also a filter kind,
    next to "Text contains…". Filters show as pills, combine with AND, and a
    key that a filter keeps to one value is suspended until the filter goes.
  - The column headings are the sort control. Rows are sorted inside their
    group; groups by their own value for a numeric sort, by name otherwise.
    Items without a value come last in both directions.
  - A group header carries each column's value for the group: a total, a
    range or the best member (``aggregate``), drawn through ``group-cell``
    slots. Its name, rule and "Show only" run across the columns that show
    nothing for a group. ``scales`` gives every bar of a column one scale,
    and ``FacetedBar`` draws on it.
  - With ``mergeSingles``, a group holding a single item is not drawn: the
    item takes its place on one line and names itself in full.
  - Rows are told which keys their group headers and the filters already
    state (``stated``), a column bound to a key (``facet``) disappears while
    that key is stated, and ``valueLabel`` names a group without its
    enclosing group.
  - A click on a row opens its detail under it, one at a time; a control
    inside a row keeps its own click. The ``vfl-check`` class draws a tick
    box that looks the same in every browser engine.
  - Below a width chosen per column (``narrow``), a column moves under the
    first one or takes a compact form. The list measures itself.
  - ``group-headers="static"`` and ``navigation="external"`` turn the list
    into a picker driven by an outside field.
  - The rules are also exported as pure functions (``computeView`` and its
    parts), and the controls as separate components (``FacetedGrouping``,
    ``FacetedFilterMenu``, ``FacetedFilterPills``, ``FacetedHeadings``,
    ``FacetedGroupHeader``).

  The package is ESM only, built for Chromium 91 and later, with ``vue``
  ``^3.5.0`` as its only peer. Its stylesheet is a separate export
  (``@0k/vue-faceted-list/style.css``) themed through ``--vfl-*`` custom
  properties.


