import { describe, expect, it } from "vitest";
import {
  MIN_COLUMN_WIDTH, checkDefinition, columnScale, computeView, filterKinds, filterLabel, groupPathOf, nextSort, resizeColumns, sanitizeState,
  type ColumnSpan,
  type Filter, type ListDefinition, type ListState, type Row, type Sort,
} from "../src/model.js";
import { modelList, models, partList, parts, type Model, type Part } from "./fixtures.js";

const OPEN = (): boolean => true;
const FOLDED = (): boolean => false;

function state(partial: Partial<ListState> = {}): ListState {
  return { grouping: [], filters: [], sort: null, widths: {}, ...partial };
}
function filter(kind: string, ...values: string[]): Filter {
  return { id: `${kind}:${values.join("+")}`, kind, values };
}
/** One line per row: `[Group label]` or the item id, indented by depth. */
function outline<T extends { id: string }>(rows: readonly Row<T>[]): string[] {
  return rows.map(row => "  ".repeat(row.depth) + (row.kind === "group" ? `[${row.label}]` : row.item.id));
}
function view<T extends { id: string }>(list: ListDefinition<T>, items: readonly T[], partial: Partial<ListState> = {}, isOpen = OPEN) {
  return computeView(list, items, state(partial), isOpen);
}
const byTokens: Sort = { key: "tokens", direction: "desc" };

describe("grouping", () => {
  it("lists items flat, in the given order, without a grouping key or a sort", () => {
    expect(outline(view(partList, parts).rows)).toEqual(["core", "env", "rules", "local", "notes", "search"]);
  });

  it("nests the keys in the order they were chosen", () => {
    expect(outline(view(partList, parts, { grouping: ["type", "prov"] }).rows)).toEqual([
      "[Harness]", "  [Built-in]", "    core",
      "[Environment]", "  [Built-in]", "    env",
      "[Files]", "  [Project]", "    rules", "    notes", "  [Config]", "    local",
      "[Tools]", "  [Built-in]", "    search",
    ]);
    expect(outline(view(partList, parts, { grouping: ["prov", "type"] }).rows).slice(0, 4)).toEqual([
      "[Built-in]", "  [Harness]", "    core", "  [Environment]",
    ]);
  });

  it("shows a folded group's header without its rows, and still gives it every item", () => {
    const rows = view(partList, parts, { grouping: ["type"] }, FOLDED).rows;
    expect(outline(rows)).toEqual(["[Harness]", "[Environment]", "[Files]", "[Tools]"]);
    const files = rows[2]!;
    expect(files.kind === "group" && files.items.map(part => part.id)).toEqual(["rules", "local", "notes"]);
    expect(files.kind === "group" && files.open).toBe(false);
  });

  it("puts an item with several values of a key in each of their groups", () => {
    const tags: ListDefinition<Model> = { ...modelList, facets: [{ key: "tag", label: "Tag", value: model => model.tags }] };
    expect(outline(view(tags, models, { grouping: ["tag"] }).rows)).toEqual([
      "[new]", "  fable-5.2",
      "[api]", "  fable-5.2", "  fable-5.1", "  opus-5.5",
      "[plus]", "  astra-6", "  luna-6",
    ]);
  });

  it("gives every row a distinct id, also for an item listed in two groups", () => {
    const tags: ListDefinition<Model> = { ...modelList, facets: [{ key: "tag", label: "Tag", value: model => model.tags }] };
    const ids = view(tags, models, { grouping: ["tag"] }).rows.map(row => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("merging single-item groups, when the list asks for it", () => {
  const merging: ListDefinition<Part> = { ...partList, mergeSingles: true };
  const item = (rows: readonly Row<Part>[], id: string) => {
    const row = rows.find(candidate => candidate.kind === "item" && candidate.item.id === id);
    if (row?.kind !== "item") throw new Error(`no row ${id}`);
    return row;
  };

  it("draws no header for a group holding one item: the item takes its place, at the group's level", () => {
    expect(outline(view(merging, parts, { grouping: ["type"] }).rows)).toEqual([
      "core", "env", "[Files]", "  rules", "  local", "  notes", "search",
    ]);
  });

  it("does so for a folded list too", () => {
    expect(outline(view(merging, parts, { grouping: ["type"] }, FOLDED).rows)).toEqual(["core", "env", "[Files]", "search"]);
  });

  it("merges the whole chain of nested groups that hold the same single item", () => {
    const rows = view(merging, parts, { grouping: ["type", "prov"] }).rows;
    expect(outline(rows)).toEqual(["core", "env", "[Files]", "  [Project]", "    rules", "    notes", "  local", "search"]);
    expect(item(rows, "core").merged.map(group => [group.facet.key, group.value, group.label])).toEqual([["type", "Harness", "Harness"], ["prov", "Built-in", "Built-in"]]);
    expect(item(rows, "local").merged.map(group => [group.facet.key, group.value])).toEqual([["prov", "Config"]]);
    expect(item(rows, "rules").merged).toEqual([]);
  });

  it("leaves the merged group's key unstated for that row, so the row says it itself", () => {
    const rows = view(merging, parts, { grouping: ["type", "prov"] }).rows;
    expect([...item(rows, "core").stated]).toEqual([]);
    expect([...item(rows, "local").stated]).toEqual([["type", "Files"]]);
  });

  it("keeps the place the group would have had under a numeric sort", () => {
    expect(outline(view(merging, parts, { grouping: ["type"], sort: byTokens }).rows)).toEqual([
      "core", "[Files]", "  rules", "  local", "  notes", "search", "env",
    ]);
  });

  it("keeps every row id distinct when one item is the single member of two groups", () => {
    const tags: ListDefinition<Model> = { ...modelList, mergeSingles: true, facets: [{ key: "tag", label: "Tag", value: model => model.tags }] };
    const rows = view(tags, models.slice(0, 2), { grouping: ["tag"] }).rows;
    expect(outline(rows)).toEqual(["fable-5.2", "[api]", "  fable-5.2", "  fable-5.1"]);
    expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
  });

  it("is off unless asked: a single-item group keeps its header", () => {
    expect(outline(view(partList, parts, { grouping: ["type"] }).rows).slice(0, 2)).toEqual(["[Harness]", "  core"]);
  });

  it("merges only named keys and keeps singleton enclosing headers", () => {
    const rows = view({ ...partList, mergeSingles: ["prov"] }, parts.slice(0, 1), { grouping: ["type", "prov"] }).rows;
    expect(outline(rows)).toEqual(["[Harness]", "  core"]);
    expect([...item(rows, "core").stated]).toEqual([["type", "Harness"]]);
    expect(item(rows, "core").merged.map(group => group.facet.key)).toEqual(["prov"]);
  });

  it("does not swallow an unselected nested key when an outer key merges", () => {
    const rows = view({ ...partList, mergeSingles: ["type"] }, parts.slice(0, 1), { grouping: ["type", "prov"] }).rows;
    expect(outline(rows)).toEqual(["[Built-in]", "  core"]);
    expect([...item(rows, "core").stated]).toEqual([["prov", "Built-in"]]);
    expect(item(rows, "core").merged.map(group => group.facet.key)).toEqual(["type"]);
  });

  it("an empty key array merges nothing, while naming every key matches true", () => {
    const grouping = ["type", "prov"];
    expect(view({ ...partList, mergeSingles: [] }, parts, { grouping })).toEqual(view(partList, parts, { grouping }));
    expect(view({ ...partList, mergeSingles: grouping }, parts, { grouping }).rows).toEqual(view(merging, parts, { grouping }).rows);
  });
});

describe("a grouping key whose value a filter fixes", () => {
  it("forms no level while the filter keeps a single value, and keeps its place in the grouping", () => {
    const fixed = view(partList, parts, { grouping: ["type", "prov"], filters: [filter("type", "Files")] });
    expect(fixed.active).toEqual(["prov"]);
    expect(outline(fixed.rows)).toEqual(["[Project]", "  rules", "  notes", "[Config]", "  local"]);
  });

  it("forms its level again once the filter is removed", () => {
    expect(view(partList, parts, { grouping: ["type", "prov"] }).active).toEqual(["type", "prov"]);
  });

  it("still forms its level when the filter keeps two values", () => {
    const two = view(partList, parts, { grouping: ["type"], filters: [filter("type", "Files", "Tools")] });
    expect(two.active).toEqual(["type"]);
    expect(outline(two.rows)).toEqual(["[Files]", "  rules", "  local", "  notes", "[Tools]", "  search"]);
  });

  it("is also suspended when another filter implies its value", () => {
    const implied = view(modelList, models, { grouping: ["family", "provider"], filters: [filter("line", "Claude Fable")] });
    expect(implied.active).toEqual(["provider"]);
    expect(implied.stated.get("family")).toBe("Claude");
  });
});

describe("filtering", () => {
  it("combines all filters with AND", () => {
    const both = view(partList, parts, { filters: [filter("type", "Files"), filter("prov", "Project")] });
    expect(outline(both.rows)).toEqual(["rules", "notes"]);
  });

  it("keeps the items holding any of the values of one filter", () => {
    expect(outline(view(partList, parts, { filters: [filter("type", "Harness", "Tools")] }).rows)).toEqual(["core", "search"]);
  });

  it("matches an item holding the value among several", () => {
    expect(outline(view(modelList, models, { filters: [filter("tag", "plus")] }).rows)).toEqual(["astra-6", "luna-6"]);
  });

  it("matches text when every word is found, whatever the case", () => {
    expect(outline(view(partList, parts, { filters: [filter("text", "MD project")] }).rows)).toEqual(["rules", "notes"]);
    expect(outline(view(partList, parts, { filters: [filter("text", "md nothing")] }).rows)).toEqual([]);
  });

  it("searches the text the list supplies when it supplies one", () => {
    const named: ListDefinition<Part> = { ...partList, searchText: part => part.id };
    expect(outline(view(named, parts, { filters: [filter("text", "project")] }).rows)).toEqual([]);
    expect(outline(view(named, parts, { filters: [filter("text", "rul")] }).rows)).toEqual(["rules"]);
  });

  it("offers text first, then every key, each value with its item count", () => {
    const kinds = filterKinds(partList, parts, []);
    expect(kinds.map(kind => [kind.key, kind.text])).toEqual([["text", true], ["type", false], ["prov", false]]);
    expect(kinds[1]!.options.map(option => [option.label, option.count])).toEqual([["Files", 3], ["Environment", 1], ["Harness", 1], ["Tools", 1]]);
  });

  it("marks the values an active filter already holds", () => {
    const kinds = filterKinds(partList, parts, [filter("type", "Files")]);
    expect(kinds[1]!.options.filter(option => option.selected).map(option => option.value)).toEqual(["Files"]);
  });

  it("offers a key's declared values in their declared order, even without items", () => {
    const status: ListDefinition<Part> = {
      ...partList, facets: [{ key: "type", label: "Type", value: part => part.type, values: ["Tools", "Files", "Absent"] }],
    };
    expect(filterKinds(status, parts, [])[1]!.options.map(option => [option.value, option.count])).toEqual([["Tools", 1], ["Files", 3], ["Absent", 0]]);
  });

  it("labels a filter with its kind and its values", () => {
    expect(filterLabel(partList, filter("type", "Files", "Tools"), parts)).toBe("Type: Files, Tools");
    expect(filterLabel(partList, filter("text", "md"), parts)).toBe("Text: md");
  });

  it("refuses a filter of a kind the list does not have", () => {
    expect(() => view(partList, parts, { filters: [filter("colour", "red")] })).toThrow(/colour/);
  });
});

describe("sorting", () => {
  it("starts a text column ascending and a numeric column with its largest value", () => {
    expect(nextSort(partList, parts, null, "name")).toEqual({ key: "name", direction: "asc" });
    expect(nextSort(partList, parts, null, "tokens")).toEqual({ key: "tokens", direction: "desc" });
  });

  it("starts a column in its declared direction when the best value is the smallest", () => {
    expect(nextSort(modelList, models, null, "cost")).toEqual({ key: "cost", direction: "asc" });
  });

  it("reverses on a second click of the same heading", () => {
    expect(nextSort(partList, parts, { key: "tokens", direction: "desc" }, "tokens")).toEqual({ key: "tokens", direction: "asc" });
    expect(nextSort(partList, parts, { key: "tokens", direction: "asc" }, "name")).toEqual({ key: "name", direction: "asc" });
  });

  it("refuses to sort by a column without a sort value", () => {
    const fixed: ListDefinition<Part> = { ...partList, columns: [{ key: "status", label: "Status" }] };
    expect(() => nextSort(fixed, parts, null, "status")).toThrow(/status/);
  });

  it("orders text without regard to case and numbers by value", () => {
    expect(outline(view(partList, parts, { sort: { key: "name", direction: "asc" } }).rows)).toEqual(["core", "env", "local", "notes", "rules", "search"]);
    expect(outline(view(partList, parts, { sort: byTokens }).rows)).toEqual(["core", "rules", "search", "env", "local", "notes"]);
  });

  it("keeps items without a value last in both directions", () => {
    const up = view(partList, parts, { sort: { key: "tokens", direction: "asc" } }).rows;
    expect(outline(up)).toEqual(["local", "env", "search", "rules", "core", "notes"]);
    expect(outline(view(partList, parts, { sort: byTokens }).rows).pop()).toBe("notes");
  });

  it("sorts rows inside their group, and groups by their total for a quantity", () => {
    expect(outline(view(partList, parts, { grouping: ["type"], sort: byTokens }).rows)).toEqual([
      "[Harness]", "  core",
      "[Files]", "  rules", "  local", "  notes",
      "[Tools]", "  search",
      "[Environment]", "  env",
    ]);
  });

  it("orders groups by their best member for a score, and puts a group without a value last", () => {
    const high = view(modelList, models, { grouping: ["line"], sort: { key: "score", direction: "desc" } }, FOLDED);
    expect(outline(high.rows)).toEqual(["[Claude Fable]", "[Claude Opus]", "[GPT Astra]", "[GPT Luna]"]);
    const cheap = view(modelList, models, { grouping: ["line"], sort: { key: "cost", direction: "asc" } }, FOLDED);
    expect(outline(cheap.rows)).toEqual(["[GPT Luna]", "[Claude Opus]", "[GPT Astra]", "[Claude Fable]"]);
    const unscored = models.filter(model => model.id !== "fable-5.2");
    const last = view(modelList, unscored, { grouping: ["line"], sort: { key: "score", direction: "asc" } }, FOLDED);
    expect(outline(last.rows)).toEqual(["[GPT Luna]", "[GPT Astra]", "[Claude Opus]", "[Claude Fable]"]);
  });

  it("orders groups by name for a text sort, following its direction", () => {
    const down = view(partList, parts, { grouping: ["type"], sort: { key: "name", direction: "desc" } }, FOLDED);
    expect(outline(down.rows)).toEqual(["[Tools]", "[Harness]", "[Files]", "[Environment]"]);
  });
});

describe("saying each thing once", () => {
  it("tells a row which keys its enclosing groups state", () => {
    const rows = view(partList, parts, { grouping: ["type", "prov"] }).rows;
    const core = rows.find(row => row.kind === "item" && row.item.id === "core")!;
    expect([...core.stated]).toEqual([["type", "Harness"], ["prov", "Built-in"]]);
  });

  it("tells every row which keys a filter fixes", () => {
    const fixed = view(partList, parts, { filters: [filter("prov", "Project")] });
    expect([...fixed.stated]).toEqual([["prov", "Project"]]);
    expect(fixed.rows.every(row => row.stated.get("prov") === "Project")).toBe(true);
  });

  it("does not fix a key whose filter keeps several values", () => {
    expect([...view(partList, parts, { filters: [filter("prov", "Project", "Config")] }).stated]).toEqual([]);
  });

  it("names a group without repeating its enclosing group", () => {
    expect(outline(view(modelList, models, { grouping: ["family", "line"] }, FOLDED).rows)).toEqual(["[Claude]", "[GPT]"]);
    const nested = view(modelList, models, { grouping: ["family", "line"] }).rows.filter(row => row.kind === "group");
    expect(nested.map(row => row.label)).toEqual(["Claude", "Fable", "Opus", "GPT", "Astra", "Luna"]);
  });

  it("names a group in full without that enclosing group", () => {
    const flat = view(modelList, models, { grouping: ["line"] }, FOLDED).rows;
    expect(flat.map(row => row.kind === "group" && row.label)).toEqual(["Claude Fable", "Claude Opus", "GPT Astra", "GPT Luna"]);
  });

  it("states the keys a group's key implies", () => {
    const rows = view(modelList, models, { grouping: ["line"] }).rows;
    const fable = rows.find(row => row.kind === "item" && row.item.id === "fable-5.2")!;
    expect(fable.stated.get("line")).toBe("Claude Fable");
    expect(fable.stated.get("family")).toBe("Claude");
  });

  it("drops a column bound to a key that a group or a filter states", () => {
    expect(view(partList, parts).columns.map(column => column.key)).toEqual(["name", "prov", "tokens"]);
    expect(view(partList, parts, { grouping: ["prov"] }).columns.map(column => column.key)).toEqual(["name", "tokens"]);
    expect(view(partList, parts, { filters: [filter("prov", "Project")] }).columns.map(column => column.key)).toEqual(["name", "tokens"]);
  });
});

describe("group headers carry the columns", () => {
  it("totals a quantity over the whole group, folded or not", () => {
    const rows = view(partList, parts, { grouping: ["type"] }, FOLDED).rows;
    const files = rows.find(row => row.kind === "group" && row.value === "Files")!;
    expect(files.kind === "group" && files.values.tokens).toEqual({ kind: "total", value: 450 });
  });

  it("gives the range of a score across the members' own ranges", () => {
    const rows = view(modelList, models, { grouping: ["family"] }, FOLDED).rows;
    expect(rows[0]!.kind === "group" && rows[0]!.values.score).toEqual({ kind: "range", min: 35, max: 65 });
  });

  it("gives the best member value in the column's own direction", () => {
    const rows = view(modelList, models, { grouping: ["family"] }, FOLDED).rows;
    expect(rows[0]!.kind === "group" && rows[0]!.values.cost).toEqual({ kind: "best", value: 0.98 });
  });

  it("says a group has no value when no member has one", () => {
    const none = models.filter(model => model.id === "fable-5.1");
    const rows = view(modelList, none, { grouping: ["family"] }, FOLDED).rows;
    expect(rows[0]!.kind === "group" && [rows[0]!.values.score, rows[0]!.values.cost]).toEqual([
      { kind: "range", min: null, max: null }, { kind: "best", value: null },
    ]);
  });

  it("hands a custom aggregate the group's items", () => {
    const counted: ListDefinition<Part> = { ...partList, columns: [{ key: "count", label: "Count", aggregate: items => items.length }] };
    const rows = view(counted, parts, { grouping: ["type"] }, FOLDED).rows;
    expect(rows[2]!.kind === "group" && rows[2]!.values.count).toEqual({ kind: "custom", value: 3 });
  });

  it("scales a quantity on the largest displayed top-level row", () => {
    const grouped = view(partList, parts, { grouping: ["prov"] });
    expect(columnScale(partList, "tokens", grouped.rows, grouped.filtered)).toEqual({ min: 0, max: 1300 });
    const flat = view(partList, parts, { filters: [filter("type", "Files")] });
    expect(columnScale(partList, "tokens", flat.rows, flat.filtered)).toEqual({ min: 0, max: 400 });
  });

  it("scales a score on the extent of all displayed items", () => {
    const all = view(modelList, models);
    expect(columnScale(modelList, "score", all.rows, all.filtered)).toEqual({ min: 9, max: 65 });
  });
});

describe("definition and saved state", () => {
  it("refuses two keys or two columns of the same name, and the reserved text kind", () => {
    expect(() => checkDefinition({ ...partList, facets: [...partList.facets, partList.facets[0]!] })).toThrow(/type/);
    expect(() => checkDefinition({ ...partList, columns: [...partList.columns, partList.columns[0]!] })).toThrow(/name/);
    expect(() => checkDefinition({ ...partList, facets: [{ key: "text", label: "Text", value: () => "" }] })).toThrow(/text/);
  });

  it("refuses a column or an implication naming an unknown key", () => {
    expect(() => checkDefinition({ ...partList, columns: [{ key: "x", label: "X", facet: "nope" }] })).toThrow(/nope/);
    expect(() => checkDefinition({ ...partList, facets: [{ key: "a", label: "A", value: () => "", implies: ["nope"] }] })).toThrow(/nope/);
  });

  it("drops from a saved state what the list no longer has", () => {
    const saved = { grouping: ["type", "gone", "type"], filters: [filter("gone", "x"), filter("type", "Files"), filter("type")], sort: { key: "gone", direction: "asc" as const } };
    expect(sanitizeState(partList, saved)).toEqual({ grouping: ["type"], filters: [filter("type", "Files")], sort: null, widths: {} });
  });

  it("finds the groups enclosing an item, to unfold the way to it", () => {
    const path = groupPathOf(partList, parts, state({ grouping: ["type", "prov"] }), "local");
    const rows = view(partList, parts, { grouping: ["type", "prov"] }).rows;
    const local = rows.find(row => row.kind === "item" && row.item.id === "local")!;
    const ancestors = rows.filter(row => row.kind === "group" && local.id.startsWith(row.id.slice(0, -1)));
    expect(path).toEqual(ancestors.map(row => row.id));
    expect(path).toHaveLength(2);
  });
});

describe("column widths", () => {
  const span = (key: string, width: number, flexible = false): ColumnSpan => ({ key, width, flexible });

  it("move the border with the pointer: the column on its left gains what the one on its right gives", () => {
    const columns = [span("name", 300, true), span("a", 100), span("b", 80), span("c", 60)];
    expect(resizeColumns(columns, 1, 30)).toEqual({ a: 130, b: 50 });
    expect(resizeColumns(columns, 1, -30)).toEqual({ a: 70, b: 110 });
    expect(resizeColumns(columns, 2, 12.4)).toEqual({ b: 92, c: 48 });
  });

  it("let the last flexible column take the movement alone, and keep it flexible", () => {
    expect(resizeColumns([span("name", 300, true), span("a", 100), span("b", 80)], 0, 40)).toEqual({ a: 60 });
    expect(resizeColumns([span("a", 100), span("b", 80), span("rest", 400, true)], 1, 25)).toEqual({ b: 105 });
  });

  it("fix a flexible neighbour while another flexible column remains to take the rest of the width", () => {
    expect(resizeColumns([span("name", 300, true), span("a", 100), span("rest", 200, true)], 0, 40)).toEqual({ name: 340, a: 60 });
  });

  it("keep the right neighbour flexible when the two neighbours are the only flexible columns", () => {
    expect(resizeColumns([span("a", 100), span("x", 200, true), span("y", 200, true)], 1, 50)).toEqual({ x: 250 });
  });

  it("keep both columns at least MIN_COLUMN_WIDTH wide", () => {
    const columns = [span("name", 300, true), span("a", 100), span("b", 80)];
    expect(resizeColumns(columns, 1, 500)).toEqual({ a: 180 - MIN_COLUMN_WIDTH, b: MIN_COLUMN_WIDTH });
    expect(resizeColumns(columns, 1, -500)).toEqual({ a: MIN_COLUMN_WIDTH, b: 180 - MIN_COLUMN_WIDTH });
    expect(resizeColumns(columns, 0, -500)).toEqual({ a: 400 - MIN_COLUMN_WIDTH });
  });

  it("refuse a border without a column on its right", () => {
    expect(() => resizeColumns([span("a", 10), span("b", 10)], 1, 5)).toThrow(/no border 1/);
  });

  it("keep in a saved state only the widths of known columns, in whole pixels, no narrower than the minimum", () => {
    const widths = { tokens: 81.6, gone: 90, name: Number.NaN, prov: 3, other: -4 };
    expect(sanitizeState(partList, { widths }).widths).toEqual({ tokens: 82, prov: MIN_COLUMN_WIDTH });
  });
});
