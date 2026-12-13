import { describe, expect, it } from "vitest";
import { ref } from "vue";
import { useFacetedList, type FacetedListOptions } from "../src/list.js";
import type { GroupRow, ItemRow, Row } from "../src/model.js";
import { modelColumns, modelFacets, models, partColumns, partFacets, parts, type Model, type Part } from "./fixtures.js";

function partsList(options: Partial<FacetedListOptions<Part>> = {}) {
  return useFacetedList<Part>({ items: parts, id: part => part.id, facets: partFacets, columns: partColumns, ...options });
}
function modelsList(options: Partial<FacetedListOptions<Model>> = {}) {
  return useFacetedList<Model>({ items: models, id: model => model.id, facets: modelFacets, columns: modelColumns, ...options });
}
function outline<T extends { id: string }>(rows: readonly Row<T>[]): string[] {
  return rows.map(row => "  ".repeat(row.depth) + (row.kind === "group" ? `[${row.label}]` : row.item.id));
}
function group<T>(rows: readonly Row<T>[], value: string): GroupRow<T> {
  const found = rows.find(row => row.kind === "group" && row.value === value);
  if (found?.kind !== "group") throw new Error(`no group ${value}`);
  return found;
}
function item<T extends { id: string }>(rows: readonly Row<T>[], id: string): ItemRow<T> {
  const found = rows.find(row => row.kind === "item" && row.item.id === id);
  if (found?.kind !== "item") throw new Error(`no row ${id}`);
  return found;
}

describe("grouping control", () => {
  it("adds a key on a click and removes it on a second click, keeping the click order", () => {
    const list = partsList();
    list.toggleGrouping("prov");
    list.toggleGrouping("type");
    expect(list.grouping.value).toEqual(["prov", "type"]);
    list.toggleGrouping("prov");
    expect(list.grouping.value).toEqual(["type"]);
  });

  it("removes every key at once", () => {
    const list = partsList({ initial: { grouping: ["type", "prov"] } });
    list.clearGrouping();
    expect(list.grouping.value).toEqual([]);
    expect(outline(list.rows.value)).toHaveLength(parts.length);
  });

  it("ranks the keys that form a level, and suspends the one a filter fixes without forgetting it", () => {
    const list = partsList({ initial: { grouping: ["type", "prov"] } });
    expect([list.rankOf("type"), list.rankOf("prov")]).toEqual([1, 2]);
    list.setFilter("type", ["Files"]);
    expect(list.isSuspended("type")).toBe(true);
    expect(list.grouping.value).toEqual(["type", "prov"]);
    expect([list.rankOf("type"), list.rankOf("prov")]).toEqual([null, null]);
    list.removeFilter(list.filters.value[0]!.id);
    expect(list.isSuspended("type")).toBe(false);
    expect([list.rankOf("type"), list.rankOf("prov")]).toEqual([1, 2]);
  });

  it("offers for grouping only the keys that allow it", () => {
    expect(modelsList().groupingFacets.value.map(facet => facet.key)).toEqual(["provider", "family", "line"]);
  });

  it("refuses to group by an unknown key", () => {
    expect(() => partsList().toggleGrouping("colour")).toThrow(/colour/);
  });
});

describe("folding", () => {
  it("starts groups open unless the page chooses folded", () => {
    expect(outline(partsList({ initial: { grouping: ["type"] } }).rows.value)).toContain("  core");
    expect(outline(partsList({ initial: { grouping: ["type"] }, startOpen: false }).rows.value)).toEqual([
      "[Harness]", "[Environment]", "[Files]", "[Tools]",
    ]);
  });

  it("folds and unfolds one group on demand", () => {
    const list = partsList({ initial: { grouping: ["type"] }, startOpen: false });
    list.toggleGroup(group(list.rows.value, "Files").id);
    expect(outline(list.rows.value)).toEqual(["[Harness]", "[Environment]", "[Files]", "  rules", "  local", "  notes", "[Tools]"]);
    list.toggleGroup(group(list.rows.value, "Files").id);
    expect(outline(list.rows.value)).not.toContain("  rules");
  });

  it("lets the page decide per group whether it starts open", () => {
    const list = partsList({ initial: { grouping: ["type"] }, startOpen: row => row.value === "Tools" });
    expect(outline(list.rows.value)).toEqual(["[Harness]", "[Environment]", "[Files]", "[Tools]", "  search"]);
  });
});

describe("filters", () => {
  it("replaces the filter of the same key rather than adding a second one", () => {
    const list = partsList();
    list.setFilter("type", ["Files"]);
    list.setFilter("prov", ["Project"]);
    list.setFilter("type", ["Tools"]);
    expect(list.filters.value.map(filter => [filter.kind, filter.values])).toEqual([["type", ["Tools"]], ["prov", ["Project"]]]);
  });

  it("ticks and unticks one value of a key, and drops the filter with its last value", () => {
    const list = modelsList();
    list.toggleFilterValue("tag", "api");
    list.toggleFilterValue("tag", "plus");
    expect(list.filters.value.map(filter => filter.values)).toEqual([["api", "plus"]]);
    list.toggleFilterValue("tag", "api");
    list.toggleFilterValue("tag", "plus");
    expect(list.filters.value).toEqual([]);
  });

  it("keeps several text filters, trims them, and ignores an empty or repeated one", () => {
    const list = partsList();
    list.setFilter("text", ["  md "]);
    list.setFilter("text", ["project"]);
    list.setFilter("text", ["md"]);
    list.setFilter("text", ["   "]);
    expect(list.filters.value.map(filter => filter.values)).toEqual([["md"], ["project"]]);
    expect(outline(list.rows.value)).toEqual(["rules", "notes"]);
  });

  it("replaces the edited filter in place", () => {
    const list = partsList();
    list.setFilter("text", ["md"]);
    list.setFilter("type", ["Files"]);
    list.setFilter("text", ["core"], list.filters.value[0]!.id);
    expect(list.filters.value.map(filter => [filter.kind, filter.values])).toEqual([["text", ["core"]], ["type", ["Files"]]]);
  });

  it("shows one pill per filter, worded with its kind and values", () => {
    const list = partsList();
    list.setFilter("type", ["Files"]);
    list.setFilter("text", ["md"]);
    expect(list.pills.value.map(pill => [pill.kind, pill.label])).toEqual([["type", "Type: Files"], ["text", "Text: md"]]);
    expect(list.pills.value.map(pill => pill.id)).toEqual(list.filters.value.map(filter => filter.id));
  });

  it("adds the group's own value as a filter on Show only", () => {
    const list = partsList({ initial: { grouping: ["type"] } });
    list.showOnly(group(list.rows.value, "Files"));
    expect(list.filters.value.map(filter => [filter.kind, filter.values])).toEqual([["type", ["Files"]]]);
    expect(outline(list.rows.value)).toEqual(["rules", "local", "notes"]);
  });

  it("removes one filter, or all of them", () => {
    const list = partsList();
    list.setFilter("type", ["Files"]);
    list.setFilter("prov", ["Project"]);
    list.removeFilter(list.filters.value[0]!.id);
    expect(list.filters.value.map(filter => filter.kind)).toEqual(["prov"]);
    list.clearFilters();
    expect(list.filters.value).toEqual([]);
  });

  it("tells an empty result from an empty list", () => {
    const list = partsList();
    expect(list.noMatch.value).toBe(false);
    list.setFilter("text", ["nothing-like-this"]);
    expect(list.noMatch.value).toBe(true);
    expect(useFacetedList<Part>({ items: [], id: part => part.id, facets: partFacets, columns: partColumns }).noMatch.value).toBe(false);
  });

  it("refuses a filter of an unknown kind", () => {
    expect(() => partsList().setFilter("colour", ["red"])).toThrow(/colour/);
  });
});

describe("sorting", () => {
  it("sorts by the clicked heading and reverses on the second click", () => {
    const list = partsList();
    list.sortBy("tokens");
    expect(list.sort.value).toEqual({ key: "tokens", direction: "desc" });
    expect(outline(list.rows.value)[0]).toBe("core");
    list.sortBy("tokens");
    expect(list.sort.value).toEqual({ key: "tokens", direction: "asc" });
    expect(outline(list.rows.value)[0]).toBe("local");
  });

  it("tells each heading its sort direction", () => {
    const list = partsList({ initial: { sort: { key: "name", direction: "asc" } } });
    expect([list.directionOf("name"), list.directionOf("tokens")]).toEqual(["asc", null]);
  });
});

describe("a row's detail", () => {
  it("opens one row at a time and closes it on a second click", () => {
    const list = partsList();
    const [core, env] = [item(list.rows.value, "core"), item(list.rows.value, "env")];
    list.toggleRow(core);
    expect(list.openRowId.value).toBe(core.id);
    list.toggleRow(env);
    expect(list.openRowId.value).toBe(env.id);
    list.toggleRow(env);
    expect(list.openRowId.value).toBeNull();
  });

  it("keeps the same item open when the grouping changes its row", () => {
    const list = partsList();
    list.toggleRow(item(list.rows.value, "rules"));
    list.toggleGrouping("type");
    expect(list.openRowId.value).toBe(item(list.rows.value, "rules").id);
  });

  it("opens only one row of an item listed in two groups", () => {
    const tagged = useFacetedList<Model>({
      items: models, id: model => model.id, columns: modelColumns, initial: { grouping: ["tag"] },
      facets: [{ key: "tag", label: "Tag", value: model => model.tags }],
    });
    const rows = tagged.rows.value.filter(row => row.kind === "item" && row.item.id === "fable-5.2") as ItemRow<Model>[];
    expect(rows).toHaveLength(2);
    tagged.toggleRow(rows[1]!);
    expect(tagged.openRowId.value).toBe(rows[1]!.id);
  });

  it("reveals an item: unfolds the way to it and opens it", () => {
    const list = partsList({ initial: { grouping: ["type", "prov"] }, startOpen: false });
    const rowId = list.reveal("local");
    expect(outline(list.rows.value)).toEqual(["[Harness]", "[Environment]", "[Files]", "  [Project]", "  [Config]", "    local", "[Tools]"]);
    expect(rowId).toBe(item(list.rows.value, "local").id);
    expect(list.openRowId.value).toBe(rowId);
  });

  it("reveals an item the filters hide only when asked to clear them", () => {
    const list = partsList({ initial: { filters: [{ kind: "type", values: ["Tools"] }] } });
    expect(list.reveal("core")).toBeNull();
    expect(list.reveal("core", { clearFilters: true })).toBe(item(list.rows.value, "core").id);
    expect(list.filters.value).toEqual([]);
  });
});

describe("merged single-item groups", () => {
  it("passes selected singleton keys through without merging other keys", () => {
    const list = partsList({ items: parts.slice(0, 1), initial: { grouping: ["type", "prov"] }, mergeSingles: ["prov"] });
    expect(outline(list.rows.value)).toEqual(["[Harness]", "  core"]);
    expect(item(list.rows.value, "core").merged.map(group => group.facet.key)).toEqual(["prov"]);
  });

  it("are merged when the list asks for it", () => {
    const list = partsList({ initial: { grouping: ["type"] }, mergeSingles: true });
    expect(outline(list.rows.value)).toEqual(["core", "env", "[Files]", "  rules", "  local", "  notes", "search"]);
  });

  it("can still be revealed and opened", () => {
    const list = partsList({ initial: { grouping: ["type", "prov"] }, startOpen: false, mergeSingles: true });
    const rowId = list.reveal("core");
    expect(rowId).toBe(item(list.rows.value, "core").id);
    expect(list.openRowId.value).toBe(rowId);
    expect(list.reveal("local")).toBe(item(list.rows.value, "local").id);
    expect(outline(list.rows.value)).toEqual(["core", "env", "[Files]", "  [Project]", "  local", "search"]);
  });
});

describe("shared scale and reactivity", () => {
  it("gives every bar of a column one scale, recomputed after filtering", () => {
    const list = partsList({ initial: { grouping: ["prov"] } });
    expect(list.scales.value.tokens).toEqual({ min: 0, max: 1300 });
    list.setFilter("type", ["Files"]);
    expect(list.scales.value.tokens).toEqual({ min: 0, max: 400 });
  });

  it("follows the items it was given", () => {
    const items = ref<Part[]>([parts[0]!]);
    const list = useFacetedList<Part>({ items, id: part => part.id, facets: partFacets, columns: partColumns });
    expect(outline(list.rows.value)).toEqual(["core"]);
    items.value = [parts[0]!, parts[5]!];
    expect(outline(list.rows.value)).toEqual(["core", "search"]);
  });

  it("drops the column of a key a group states", () => {
    const list = partsList({ initial: { grouping: ["prov"] } });
    expect(list.visibleColumns.value.map(column => column.key)).toEqual(["name", "tokens"]);
  });
});

describe("state to store and restore", () => {
  it("round-trips through plain data", () => {
    const list = partsList({ initial: { grouping: ["type"], filters: [{ kind: "prov", values: ["Project"] }], sort: { key: "tokens", direction: "asc" } } });
    const saved = JSON.parse(JSON.stringify(list.state.value)) as typeof list.state.value;
    const other = partsList();
    other.setState(saved);
    expect(other.state.value).toEqual(list.state.value);
    expect(outline(other.rows.value)).toEqual(outline(list.rows.value));
  });

  it("ignores what a restored state names and the list does not have", () => {
    const list = partsList();
    list.setState({ grouping: ["gone", "type"], filters: [{ id: "x", kind: "gone", values: ["y"] }], sort: { key: "gone", direction: "asc" } });
    expect(list.state.value).toEqual({ grouping: ["type"], filters: [], sort: null, widths: {} });
  });

  it("refuses a definition with a duplicate key", () => {
    expect(() => partsList({ facets: [...partFacets, partFacets[0]!] }).rows.value).toThrow(/type/);
  });
});

describe("column widths", () => {
  it("are part of the state: they start from the initial ones, add up, and are restored with it", () => {
    const list = partsList({ initial: { widths: { tokens: 90 } } });
    expect(list.widths.value).toEqual({ tokens: 90 });
    list.setWidths({ prov: 120 });
    expect(list.state.value.widths).toEqual({ tokens: 90, prov: 120 });
    const other = partsList();
    other.setState(JSON.parse(JSON.stringify(list.state.value)) as typeof list.state.value);
    expect(other.widths.value).toEqual({ tokens: 90, prov: 120 });
  });

  it("return columns to their declared width, some or all", () => {
    const list = partsList({ initial: { widths: { tokens: 90, prov: 120, name: 200 } } });
    list.resetWidths(["tokens", "prov"]);
    expect(list.widths.value).toEqual({ name: 200 });
    list.resetWidths();
    expect(list.widths.value).toEqual({});
  });

  it("keep no width for a column the list does not have", () => {
    const list = partsList();
    list.setWidths({ gone: 50, tokens: 70 });
    expect(list.widths.value).toEqual({ tokens: 70 });
  });
});
