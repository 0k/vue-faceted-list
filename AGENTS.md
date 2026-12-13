# @0k/vue-faceted-list

Vue 3 widget for lists and tables of many items that share attributes:
nested grouping, filters with pills, sortable column headings, group
headers that carry the columns' values. The model owns the state; thin
components draw the controls; hosts supply items, keys, columns, and
draw their cells, rows, group values and row detail through slots.

## Vocabulary (use these words, in code and docs)

- **key** (`Facet`): an attribute the items share. Every key is a
  grouping key and, with the same name, a filter kind.
- **stated**: a key whose value is already said above a row, by an
  enclosing group header or by a filter kept to a single value. Rows and
  group names do not repeat stated keys.
- **suspended**: a chosen grouping key that a filter fixes. It stays in
  the grouping, forms no level, and comes back when the filter goes.
- **main column**: the first column. It takes the indent, the group
  name, and the columns moved under it at narrow widths.
- **detail**: what opens under a clicked row, at the row's own width.

## The behaviour contract (user decisions; change only with the user's authorization)

- Layout, top to bottom: toolbar line (grouping control left, filter
  builder right, no sort control), filter pills, column headings, rows.
- Grouping keys nest in click order; a second click removes a key; two
  or more show their rank; one control clears them all.
- A group header shows, in this order: fold control, name, rule, "Show
  only", then the group's values under the columns. The header runs
  across the columns that show nothing for a group: never leave an empty
  column between "Show only" and the first group value.
- A group holding a single item is merged into that item's row only when
  the list asks for it (`mergeSingles`, off by default; user decision,
  2026-11-11). The merged row stands at the group's level and its merged
  keys are not `stated`.
- Every grouping key is a filter kind, next to "Text contains…".
  Categorical values show item counts. Filters combine with AND.
- The column headings are the only sort control: a click sorts, a
  second click reverses, an arrow shows key and direction. Text starts
  ascending, numbers with their largest or best value. Rows are sorted
  inside their group; groups by their own value for a numeric sort, by
  name otherwise. Items without a value come last in both directions.
- Say each thing once: stated keys are not repeated in rows, in columns
  bound to them, or in nested group names.
- Each column shows the group's value on the group header in the same
  form as in the rows; bars of one column share one scale.
- A row click opens its detail; opening another closes the first.
  Ticking, enabling or selecting is a separate control inside the row,
  never the row click.
- Narrow widths: secondary columns move under the main one or go
  compact; the headings stay; sorting by a moved column stays reachable.
- Column widths, only when the page asks for it (`resizable`; user
  decision, 2026-12-13): dragging the border between two headings moves
  that border with the pointer; the column on its left gains what the one
  on its right gives, so the other columns keep their width. A flexible
  neighbour takes the movement alone when no other flexible column would
  remain. Left and Right move a focused border; a double click or Enter
  restores both columns' declared widths. Widths are part of the state.
- An empty result says "No <thing> matches the filters."

## Rules

- `src/model.ts` holds every rule as pure functions over plain data, and
  imports nothing from Vue. `src/list.ts` adds the reactive state.
  Components hold no list rule: they render the model and forward
  gestures to it. A new behaviour starts in the model, with its tests.
- Components never import a stylesheet. `src/style.css` is the single
  stylesheet, copied to `dist/style.css` and exported separately.
- The stylesheet defines no custom property and no class without the
  `vfl` prefix; each rule reads `--vfl-*` with a neutral fallback. Every
  `--vfl-*` property is documented in `README.org` (a test checks it).
- Boxes are told apart by background alone: no 1px frame anywhere.
- Every row is its own CSS grid sharing `--vfl-columns`. Column tracks
  are lengths, `fr` or `minmax()`, never content sizes, or columns stop
  lining up between rows.
- Chromium 91 is the floor: no `color-mix()`, container queries,
  `:has()`, CSS nesting, subgrid, `Array.prototype.at`,
  `Object.hasOwn`, `structuredClone`. Measure widths with
  `ResizeObserver`; the list measures itself, never the window.
- Every visible or spoken string lives in `src/labels.ts`. Icon controls
  carry a spoken name and a hover hint.
- A press on a control inside a row never opens the row.
- Controls the widget's examples need inside rows are drawn by the
  stylesheet, never left to the engine: a native checkbox is white on a
  dark list in WebKit. Use `vfl-check`.
- No dependency besides the `vue` peer. Vue stays external in the build.
- The package names no consumer project, in code, tests, docs or sample
  data. Sample data is invented.
- Relative TypeScript imports carry the `.js` extension. The build
  qualifies component declaration imports as `.vue.js` so the types
  resolve under both `Bundler` and `NodeNext`.
- Write specification tests first: the model in `test/model.spec.ts`,
  the state in `test/list.spec.ts`, the DOM contract in
  `test/components.spec.ts`, and anything that needs layout in
  `test/browser.py` (real Chrome on the built example site).
- Run `npm run check` before delivery. It clears `dist/`: do not run it
  beside another build.

## Example site

`site/` is the live example, built against the package's `dist/` through
its public entries and never packaged. It must work under any URL path
prefix: relative asset URLs, and state kept in the query string. Its
options bar stays fixed at the top and each option is a query parameter.
`python3 test/browser.py --capture` rewrites the README images under
`doc/images/`; do not edit them by hand.

## Delivery

Published to npm as `@0k/vue-faceted-list` with `pkg`, from a git tag;
`package.json` keeps `%%version%%`. `README.md` is generated from
`README.org` at release and never committed. To try an unreleased
change in a host, link the checkout there (`npm link`) as an
uncommitted local override; never bump the version for it.
