import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, shallowRef, type Component, type Slots } from "vue";
import FacetedBar from "../src/FacetedBar.vue";
import FacetedList from "../src/FacetedList.vue";
import { layoutColumns } from "../src/layout.js";
import { useFacetedList, type FacetedListModel, type FacetedListOptions } from "../src/list.js";
import { modelColumns, modelFacets, models, partColumns, partFacets, parts, type Model, type Part } from "./fixtures.js";

type SlotMap = Record<string, (scope: Record<string, unknown>) => unknown>;

/** What the list exposes to the page that holds a reference to it. */
interface ListApi {
  moveActive: (delta: number) => void;
  activateActive: () => void;
  activeDescendant: string | null;
  consumeEscape: () => boolean;
}

// A generic component is a function of its type parameter; `h` takes it as a plain component.
const List = FacetedList as unknown as Component;

/** Mounts the list inside a host, the way a page uses it, and hands back what the list exposes. */
function mountList<T>(list: FacetedListModel<T>, props: Record<string, unknown> = {}, slots: SlotMap = {}): VueWrapper & { api: ListApi } {
  const exposed = shallowRef<ListApi | null>(null);
  const Host = defineComponent({
    setup: () => () => h(List, { ref: exposed, list, ...props }, slots as unknown as Slots),
  });
  const wrapper = mount(Host, { attachTo: document.body });
  if (!exposed.value) throw new Error("the list exposed nothing");
  return Object.assign(wrapper, { api: exposed.value });
}
function partsList(options: Partial<FacetedListOptions<Part>> = {}): FacetedListModel<Part> {
  return useFacetedList<Part>({ items: parts, id: part => part.id, facets: partFacets, columns: partColumns, ...options });
}
function modelsList(options: Partial<FacetedListOptions<Model>> = {}): FacetedListModel<Model> {
  return useFacetedList<Model>({ items: models, id: model => model.id, facets: modelFacets, columns: modelColumns, ...options });
}
const texts = (wrapper: VueWrapper, selector: string): string[] => wrapper.findAll(selector).map(node => node.text());
const rowIds = (wrapper: VueWrapper): string[] => wrapper.findAll(".vfl-item").map(node => node.attributes("data-row") ?? "");
const groupNames = (wrapper: VueWrapper): string[] => texts(wrapper, ".vfl-group-name");
/** The column keys of the cells a row has, in order. */
const columnsOf = (wrapper: VueWrapper, selector: string): (string | undefined)[] =>
  wrapper.get(selector).findAll(":scope > [data-column]").map(cell => cell.attributes("data-column"));
/** Makes every element measure `width` wide: jsdom computes no layout. */
function measureAs(width: number): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width, height: 20, top: 0, left: 0, right: width, bottom: 20, x: 0, y: 0, toJSON: () => ({}),
  });
}
afterEach(() => { vi.restoreAllMocks(); });

describe("layout, top to bottom", () => {
  it("puts the grouping control left and the filter builder right on one toolbar line, without a sort control", () => {
    const wrapper = mountList(partsList());
    const toolbar = wrapper.get(".vfl-toolbar");
    expect(toolbar.element.firstElementChild?.classList.contains("vfl-grouping")).toBe(true);
    expect(toolbar.element.lastElementChild?.querySelector(".vfl-filter")).not.toBeNull();
    expect(toolbar.find("[data-sort]").exists()).toBe(false);
  });

  it("orders toolbar, pills, headings, then rows", () => {
    const wrapper = mountList(partsList({ initial: { filters: [{ kind: "type", values: ["Files"] }] } }));
    const order = [...wrapper.element.querySelectorAll(".vfl-toolbar, .vfl-pills, .vfl-headings, .vfl-item")].map(node => node.classList[node.classList.length - 1]);
    expect(order.slice(0, 4)).toEqual(["vfl-toolbar", "vfl-pills", "vfl-headings", "vfl-item"]);
  });

  it("shows no pill line without a filter", () => {
    expect(mountList(partsList()).find(".vfl-pills").exists()).toBe(false);
  });

  it("can hide the toolbar and the headings", () => {
    const wrapper = mountList(partsList(), { toolbar: false, headings: false });
    expect(wrapper.find(".vfl-toolbar").exists()).toBe(false);
    expect(wrapper.find(".vfl-headings").exists()).toBe(false);
    expect(rowIds(wrapper)).toHaveLength(parts.length);
  });
});

describe("grouping control", () => {
  it("lists the keys; a click presses one, a second releases it", async () => {
    const wrapper = mountList(partsList());
    expect(texts(wrapper, ".vfl-segment")).toEqual(["Type", "Provenance"]);
    const type = wrapper.get('[data-group-key="type"]');
    expect(type.attributes("aria-pressed")).toBe("false");
    await type.trigger("click");
    expect(type.attributes("aria-pressed")).toBe("true");
    expect(groupNames(wrapper)).toEqual(["Harness", "Environment", "Files", "Tools"]);
    await type.trigger("click");
    expect(type.attributes("aria-pressed")).toBe("false");
    expect(wrapper.find(".vfl-group").exists()).toBe(false);
  });

  it("shows each key's rank only with two keys or more", async () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["prov"] } }));
    expect(wrapper.find(".vfl-segment sup").exists()).toBe(false);
    await wrapper.get('[data-group-key="type"]').trigger("click");
    expect(wrapper.get('[data-group-key="prov"] sup').text()).toBe("1");
    expect(wrapper.get('[data-group-key="type"] sup').text()).toBe("2");
  });

  it("offers a clear control only while a key is chosen", async () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] } }));
    await wrapper.get(".vfl-grouping-clear").trigger("click");
    expect(wrapper.find(".vfl-group").exists()).toBe(false);
    expect(wrapper.find(".vfl-grouping-clear").exists()).toBe(false);
  });

  it("keeps a key that a filter fixes pressed, marked suspended with a hint, and without a level", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"], filters: [{ kind: "type", values: ["Files"] }] } }));
    const type = wrapper.get('[data-group-key="type"]');
    expect(type.attributes("aria-pressed")).toBe("true");
    expect(type.classes()).toContain("vfl-segment--suspended");
    expect(type.attributes("title")).toBe("Suspended: a filter already keeps a single Type");
    expect(wrapper.find(".vfl-group").exists()).toBe(false);
  });
});

describe("column headings", () => {
  it("are the sort control: a click sorts, a second reverses, and an arrow shows the key and direction", async () => {
    const wrapper = mountList(partsList());
    const heading = wrapper.get('[role="columnheader"][data-column="tokens"]');
    expect(heading.attributes("aria-sort")).toBe("none");
    expect(wrapper.find(".vfl-sort-arrow").exists()).toBe(false);
    await wrapper.get('[data-sort="tokens"]').trigger("click");
    expect(heading.attributes("aria-sort")).toBe("descending");
    expect(heading.find(".vfl-sort-arrow").exists()).toBe(true);
    expect(wrapper.findAll(".vfl-sort-arrow")).toHaveLength(1);
    expect(rowIds(wrapper)[0]).toBe("core");
    await wrapper.get('[data-sort="tokens"]').trigger("click");
    expect(heading.attributes("aria-sort")).toBe("ascending");
    expect(rowIds(wrapper)[0]).toBe("local");
  });

  it("carry a hint saying what a click does", async () => {
    const wrapper = mountList(partsList());
    const button = wrapper.get('[data-sort="tokens"]');
    expect(button.attributes("title")).toBe("Sort by Tokens");
    await button.trigger("click");
    expect(button.attributes("title")).toBe("Sorted by Tokens, descending. Click to reverse.");
  });

  it("show a column without a sort value as plain text", () => {
    const list = useFacetedList<Part>({ items: parts, id: part => part.id, facets: partFacets, columns: [...partColumns, { key: "status", label: "Status" }] });
    const heading = mountList(list).get('[role="columnheader"][data-column="status"]');
    expect(heading.text()).toBe("Status");
    expect(heading.find("button").exists()).toBe(false);
    expect(heading.attributes("aria-sort")).toBeUndefined();
  });
});

describe("group headers", () => {
  it("show the fold control, the name, a rule, then Show only", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] } }));
    const head = wrapper.get(".vfl-group .vfl-group-head");
    expect([...head.element.children].map(node => node.classList[node.classList.length - 1])).toEqual(["vfl-fold", "vfl-group-name", "vfl-rule", "vfl-show-only"]);
    expect(head.get(".vfl-fold").attributes("aria-label")).toBe("Fold Harness");
    expect(head.get(".vfl-fold").attributes("aria-expanded")).toBe("true");
    expect(head.get(".vfl-show-only").attributes("title")).toBe("Show only Harness");
  });

  it("fold and unfold on a click anywhere on the header, once per click", async () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] } }));
    await wrapper.get(".vfl-group").trigger("click");
    expect(rowIds(wrapper)).not.toContain("core");
    expect(wrapper.get(".vfl-group").attributes("aria-expanded")).toBe("false");
    expect(wrapper.get(".vfl-fold").attributes("aria-label")).toBe("Unfold Harness");
    await wrapper.get(".vfl-fold").trigger("click");
    expect(rowIds(wrapper)).toContain("core");
  });

  it("add the group as a filter on Show only, without folding it", async () => {
    const list = partsList({ initial: { grouping: ["type", "prov"] } });
    const wrapper = mountList(list);
    await wrapper.findAll(".vfl-show-only")[0]!.trigger("click");
    expect(list.filters.value.map(filter => [filter.kind, filter.values])).toEqual([["type", ["Harness"]]]);
    expect(texts(wrapper, ".vfl-pill-label")).toEqual(["Type: Harness"]);
    expect(rowIds(wrapper)).toEqual(["core"]);
  });

  it("offer no Show only for a key that is not a filter kind", () => {
    const list = useFacetedList<Part>({
      items: parts, id: part => part.id, columns: [partColumns[0]!, partColumns[2]!], initial: { grouping: ["type"] },
      facets: [{ key: "type", label: "Type", value: part => part.type, filter: false }],
    });
    const wrapper = mountList(list);
    expect(wrapper.find(".vfl-fold").exists()).toBe(true);
    expect(wrapper.find(".vfl-show-only").exists()).toBe(false);
  });

  it("carry the group's value under each column, in the column's place", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["prov"] }, startOpen: false }));
    expect(wrapper.findAll(".vfl-group")[1]!.get('[data-column="tokens"]').text()).toBe("400");
    expect(columnsOf(wrapper, ".vfl-group")).toEqual(columnsOf(wrapper, ".vfl-headings"));
  });

  it("run their name, rule and Show only across the following columns that have no group value", () => {
    // Columns: Source, Provenance (no group value), Tokens (a total).
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] }, startOpen: false }));
    expect(columnsOf(wrapper, ".vfl-headings")).toEqual(["name", "prov", "tokens"]);
    expect(columnsOf(wrapper, ".vfl-group")).toEqual(["name", "tokens"]);
    expect(wrapper.get('.vfl-group [data-column="name"]').attributes("aria-colspan")).toBe("2");
    expect(wrapper.get('.vfl-group [data-column="name"]').find(".vfl-show-only").exists()).toBe(true);
  });

  it("run across the whole row when no column has a group value", () => {
    const list = useFacetedList<Part>({
      items: parts, id: part => part.id, facets: partFacets, initial: { grouping: ["type"] },
      columns: [partColumns[0]!, { key: "tokens", label: "Tokens", sort: part => part.tokens }],
    });
    const wrapper = mountList(list);
    expect(columnsOf(wrapper, ".vfl-group")).toEqual(["name"]);
    expect(wrapper.get('.vfl-group [data-column="name"]').attributes("aria-colspan")).toBe("2");
  });

  it("stop at a column the page draws a group value for", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] }, startOpen: false }), {}, {
      "group-cell-prov": scope => h("i", { class: "kinds" }, String(new Set(((scope.group as { items: Part[] }).items).map(part => part.prov)).size)),
    });
    expect(columnsOf(wrapper, ".vfl-group")).toEqual(["name", "prov", "tokens"]);
    expect(wrapper.get('.vfl-group [data-column="name"]').attributes("aria-colspan")).toBeUndefined();
    expect(texts(wrapper, ".kinds")).toEqual(["1", "1", "2", "1"]);
  });

  it("let the page draw a group's value itself", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] }, startOpen: false }), {}, {
      "group-cell-tokens": scope => h("b", { class: "total" }, JSON.stringify(scope.value)),
    });
    expect(wrapper.findAll(".total")[2]!.text()).toBe('{"kind":"total","value":450}');
  });

  it("indent with their depth", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type", "prov"] } }));
    expect(wrapper.findAll(".vfl-group").slice(0, 2).map(node => node.attributes("aria-level"))).toEqual(["1", "2"]);
    expect(wrapper.get(".vfl-item").attributes("aria-level")).toBe("3");
  });
});

describe("saying each thing once", () => {
  it("drops the column of a key that a group states, from the headings and from the rows", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["prov"] } }));
    expect(texts(wrapper, '[role="columnheader"]')).toEqual(["Source", "Tokens"]);
    expect(wrapper.get(".vfl-item").findAll("[data-column]").map(cell => cell.attributes("data-column"))).toEqual(["name", "tokens"]);
  });

  it("tells a cell which keys are already stated above it", () => {
    const wrapper = mountList(modelsList({ initial: { grouping: ["family", "line"] } }), {}, {
      "cell-model": scope => {
        const stated = scope.stated as ReadonlyMap<string, string>;
        const model = scope.item as Model;
        return h("span", { class: "name" }, stated.has("line") ? model.version : `${model.brand} ${model.line} ${model.version}`);
      },
    });
    expect(texts(wrapper, ".name")).toEqual(["5.2", "5.1", "5.5", "6", "6"]);
    expect(groupNames(wrapper)).toEqual(["Claude", "Fable", "Opus", "GPT", "Astra", "Luna"]);
  });
});

describe("a single-item group merged into its row", () => {
  it("sits at the group's level, without a header", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] }, mergeSingles: true }));
    expect(groupNames(wrapper)).toEqual(["Files"]);
    expect(rowIds(wrapper)).toEqual(["core", "env", "rules", "local", "notes", "search"]);
    expect(wrapper.get('[data-row="core"]').attributes("aria-level")).toBe("1");
    expect(wrapper.get('[data-row="rules"]').attributes("aria-level")).toBe("2");
  });

  it("writes under its name the value whose column the grouping hides", () => {
    // Grouped by provenance, the Provenance column is gone: a merged row would no longer say its provenance.
    const wrapper = mountList(partsList({ initial: { grouping: ["prov"] }, mergeSingles: true }));
    expect(columnsOf(wrapper, ".vfl-headings")).toEqual(["name", "tokens"]);
    expect(wrapper.get('[data-row="local"] .vfl-under [data-column="prov"]').text()).toBe("Config");
    expect(wrapper.get('[data-row="rules"]').find(".vfl-under").exists()).toBe(false);
  });

  it("tells its cells which groups were merged into it", () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] }, mergeSingles: true }), {}, {
      "cell-name": scope => {
        const row = scope.row as { merged: { label: string }[] };
        return h("span", { class: "named" }, [...row.merged.map(group => group.label), (scope.item as Part).name].join(" · "));
      },
    });
    expect(texts(wrapper, ".named").slice(0, 3)).toEqual(["Harness · Core prompt", "Environment · Environment", "rules.md"]);
  });
});

describe("rows and their detail", () => {
  const detail: SlotMap = { detail: scope => h("p", { class: "about" }, `about ${(scope.item as Part).id}`) };

  it("open the detail right under the clicked row, and close the previous one", async () => {
    const wrapper = mountList(partsList(), {}, detail);
    await wrapper.get('[data-row="env"]').trigger("click");
    expect(texts(wrapper, ".about")).toEqual(["about env"]);
    expect(wrapper.get('[data-row="env"]').element.nextElementSibling?.classList.contains("vfl-detail-row")).toBe(true);
    expect(wrapper.get('[data-row="env"]').attributes("aria-expanded")).toBe("true");
    await wrapper.get('[data-row="rules"]').trigger("click");
    expect(texts(wrapper, ".about")).toEqual(["about rules"]);
    await wrapper.get('[data-row="rules"]').trigger("click");
    expect(wrapper.find(".about").exists()).toBe(false);
  });

  it("leave ticking to its own control: a checkbox in a cell does not open the row", async () => {
    const wrapper = mountList(partsList(), {}, {
      ...detail, "cell-name": scope => [h("input", { type: "checkbox", class: "tick" }), h("span", (scope.item as Part).name)],
    });
    await wrapper.get('[data-row="env"] .tick').trigger("click");
    expect(wrapper.find(".about").exists()).toBe(false);
    await wrapper.get('[data-row="env"] span').trigger("click");
    expect(texts(wrapper, ".about")).toEqual(["about env"]);
  });

  it("do not announce a detail when the page gives none", async () => {
    const wrapper = mountList(partsList());
    expect(wrapper.get('[data-row="env"]').attributes("aria-expanded")).toBeUndefined();
    await wrapper.get('[data-row="env"]').trigger("click");
    expect(wrapper.find(".vfl-detail-row").exists()).toBe(false);
  });

  it("report the activated item to the page", async () => {
    const activate = vi.fn();
    const wrapper = mountList(partsList(), { onActivate: activate });
    await wrapper.get('[data-row="env"]').trigger("click");
    expect(activate.mock.calls.map(call => (call[0] as Part).id)).toEqual(["env"]);
  });

  it("give a row, and the detail under it, the classes the page asks for", async () => {
    const wrapper = mountList(partsList(), { rowClass: (part: Part) => part.id === "env" ? "in-use" : undefined }, detail);
    expect(wrapper.findAll(".vfl-item.in-use").map(node => node.attributes("data-row"))).toEqual(["env"]);
    await wrapper.get('[data-row="env"]').trigger("click");
    expect(wrapper.get(".vfl-detail-row").classes()).toContain("in-use");
    await wrapper.get('[data-row="rules"]').trigger("click");
    expect(wrapper.get(".vfl-detail-row").classes()).not.toContain("in-use");
    expect(wrapper.get('[data-row="rules"]').classes()).toEqual(expect.arrayContaining(["vfl-row", "vfl-item", "vfl-item--open"]));
  });

  it("let the page build the whole row", () => {
    const wrapper = mountList(partsList(), {}, { row: scope => h("div", { class: "own" }, (scope.item as Part).name.toUpperCase()) });
    expect(texts(wrapper, ".own")[0]).toBe("CORE PROMPT");
    expect(wrapper.get(".vfl-item").find(".vfl-cell").exists()).toBe(false);
  });
});

describe("bars", () => {
  const bar = (props: Record<string, unknown>): VueWrapper => mount(FacetedBar, { props: { value: null, scale: null, ...props } });
  const fill = (wrapper: VueWrapper): { left: string; width: string } => {
    const style = (wrapper.get(".vfl-bar-fill").element as HTMLElement).style;
    return { left: style.left, width: style.width };
  };

  it("fill from the scale's start to the value, in proportion", () => {
    expect(fill(bar({ value: 30, scale: { min: 0, max: 120 } }))).toEqual({ left: "0%", width: "25%" });
  });

  it("span from one value to another for a range", () => {
    expect(fill(bar({ from: 35, value: 63, scale: { min: 0, max: 70 } }))).toEqual({ left: "50%", width: "40%" });
  });

  it("draw a mark at the value instead of a span when asked", () => {
    const wrapper = bar({ value: 35, scale: { min: 0, max: 70 }, mark: true });
    expect(wrapper.classes()).toContain("vfl-bar--mark");
    expect(fill(wrapper)).toEqual({ left: "50%", width: "0%" });
  });

  it("stay inside the track for a value beyond the scale", () => {
    expect(fill(bar({ value: 500, scale: { min: 0, max: 100 } }))).toEqual({ left: "0%", width: "100%" });
  });

  it("show an empty track without a value or a scale", () => {
    expect(bar({ value: null, scale: { min: 0, max: 10 } }).find(".vfl-bar-fill").exists()).toBe(false);
    expect(bar({ value: 5, scale: null }).find(".vfl-bar-fill").exists()).toBe(false);
  });

  it("state their exact value as a hint, and are hidden from speech without one", () => {
    const hinted = bar({ value: 5, scale: { min: 0, max: 10 }, hint: "5 of 10" });
    expect([hinted.attributes("title"), hinted.attributes("aria-label"), hinted.attributes("role")]).toEqual(["5 of 10", "5 of 10", "img"]);
    expect(bar({ value: 5, scale: { min: 0, max: 10 } }).attributes("aria-hidden")).toBe("true");
  });
});

describe("empty results", () => {
  it("say that nothing matches the filters, naming the thing", () => {
    const wrapper = mountList(partsList({ initial: { filters: [{ kind: "text", values: ["nothing-like-this"] }] } }), { noun: "part" });
    expect(wrapper.get(".vfl-empty").text()).toBe("No part matches the filters.");
  });

  it("say so differently when the list has no item at all", () => {
    const list = useFacetedList<Part>({ items: [], id: part => part.id, facets: partFacets, columns: partColumns });
    expect(mountList(list).get(".vfl-empty").text()).toBe("Nothing to show.");
    expect(mountList(list, {}, { empty: () => "No system prompt parts." }).get(".vfl-empty").text()).toBe("No system prompt parts.");
  });
});

describe("keyboard", () => {
  it("moves between rows with Up and Down and opens the detail with Enter", async () => {
    const wrapper = mountList(partsList(), {}, { detail: scope => h("p", { class: "about" }, (scope.item as Part).id) });
    const rows = wrapper.findAll(".vfl-item");
    expect(rows.map(row => row.attributes("tabindex"))).toEqual(["0", "-1", "-1", "-1", "-1", "-1"]);
    (rows[0]!.element as HTMLElement).focus();
    await rows[0]!.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(rows[1]!.element);
    await rows[1]!.trigger("keydown", { key: "ArrowUp" });
    expect(document.activeElement).toBe(rows[0]!.element);
    await rows[0]!.trigger("keydown", { key: "Enter" });
    expect(texts(wrapper, ".about")).toEqual(["core"]);
  });

  it("reaches group headers too, and folds them with Left and Right", async () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] } }));
    const header = wrapper.get(".vfl-group");
    (header.element as HTMLElement).focus();
    await header.trigger("keydown", { key: "ArrowLeft" });
    expect(header.attributes("aria-expanded")).toBe("false");
    await header.trigger("keydown", { key: "ArrowRight" });
    expect(header.attributes("aria-expanded")).toBe("true");
    await header.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(wrapper.get('[data-row="core"]').element);
  });

  it("leaves keys typed in a control inside a row to that control", async () => {
    const wrapper = mountList(partsList(), {}, { "cell-name": () => h("input", { class: "field" }) });
    const field = wrapper.get('[data-row="core"] .field');
    (field.element as HTMLElement).focus();
    await field.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(field.element);
  });
});

describe("headers that are not selectable", () => {
  it("have no fold or Show only control, stay open, and are skipped by Up and Down", async () => {
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] } }), { groupHeaders: "static" });
    const header = wrapper.get(".vfl-group");
    expect(header.find("button").exists()).toBe(false);
    expect(header.attributes("tabindex")).toBeUndefined();
    await header.trigger("click");
    expect(rowIds(wrapper)).toContain("core");
    const rows = wrapper.findAll(".vfl-item");
    (rows[0]!.element as HTMLElement).focus();
    await rows[0]!.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(rows[1]!.element);
  });

  it("let an outside field drive the highlighted row, skipping headers", async () => {
    const activate = vi.fn();
    const wrapper = mountList(partsList({ initial: { grouping: ["type"] } }), { groupHeaders: "static", navigation: "external", onActivate: activate });
    const api = wrapper.api;
    expect(wrapper.get(".vfl-table").attributes("role")).toBe("listbox");
    expect(wrapper.find('[tabindex="0"]').exists()).toBe(false);
    api.moveActive(1);
    api.moveActive(1);
    await nextTick();
    const active = wrapper.get(".vfl-row--active");
    expect(active.attributes("data-row")).toBe("env");
    expect(active.attributes("role")).toBe("option");
    expect(active.attributes("aria-selected")).toBe("true");
    expect(api.activeDescendant).toBe(active.attributes("id"));
    api.moveActive(-1);
    api.moveActive(-1);
    await nextTick();
    expect(wrapper.get(".vfl-row--active").attributes("data-row")).toBe("search");
    api.activateActive();
    expect(activate.mock.calls.map(call => (call[0] as Part).id)).toEqual(["search"]);
  });
});

describe("narrow widths", () => {
  const narrowColumns = [
    partColumns[0]!,
    { ...partColumns[1]!, narrow: { below: 600, as: "under" as const } },
    { ...partColumns[2]!, narrow: { below: 500, as: "compact" as const }, compactLabel: "Tk" },
  ];

  it("keeps every column in its place when the list is wide", () => {
    const layout = layoutColumns(narrowColumns, 900);
    expect(layout.columns.map(entry => [entry.column.key, entry.compact])).toEqual([["name", false], ["prov", false], ["tokens", false]]);
    expect(layout.under).toEqual([]);
    expect(layout.template).toBe("minmax(0, 1fr) 6rem 6rem");
  });

  it("moves a secondary column under the first one, then makes another compact, as the width shrinks", () => {
    const medium = layoutColumns(narrowColumns, 550);
    expect(medium.under.map(column => column.key)).toEqual(["prov"]);
    expect(medium.template).toBe("minmax(0, 1fr) 6rem");
    const small = layoutColumns(narrowColumns, 400);
    expect(small.columns.map(entry => [entry.column.key, entry.compact])).toEqual([["name", false], ["tokens", true]]);
    expect(small.template).toBe("minmax(0, 1fr) 2rem");
  });

  it("gives a resized column its stored width in pixels, and tells which tracks flex", () => {
    const layout = layoutColumns(partColumns, 900, { tokens: 90 });
    expect(layout.template).toBe("minmax(0, 1fr) 6rem 90px");
    expect(layout.columns.map(entry => [entry.column.key, entry.flexible])).toEqual([["name", true], ["prov", false], ["tokens", false]]);
  });

  it("ignores a stored width while the column is compact", () => {
    expect(layoutColumns(narrowColumns, 400, { tokens: 90 }).template).toBe("minmax(0, 1fr) 2rem");
  });

  it("lets a column choose its track from the width", () => {
    const sized = [partColumns[0]!, { ...partColumns[2]!, width: ({ width }: { width: number }) => width >= 700 ? "9rem" : "4rem" }];
    expect(layoutColumns(sized, 800).template).toBe("minmax(0, 1fr) 9rem");
    expect(layoutColumns(sized, 500).template).toBe("minmax(0, 1fr) 4rem");
  });

  it("keeps the headings, and keeps sorting by a moved column reachable from the first heading", async () => {
    measureAs(400);
    const list = useFacetedList<Part>({ items: parts, id: part => part.id, facets: partFacets, columns: narrowColumns });
    const wrapper = mountList(list);
    await nextTick();
    expect(wrapper.findAll('[role="columnheader"]').map(node => node.attributes("data-column"))).toEqual(["name", "tokens"]);
    const first = wrapper.get('[role="columnheader"][data-column="name"]');
    expect(first.findAll("[data-sort]").map(node => node.attributes("data-sort"))).toEqual(["name", "prov"]);
    await first.get('[data-sort="prov"]').trigger("click");
    expect(list.sort.value).toEqual({ key: "prov", direction: "asc" });
    expect(wrapper.get('[data-row="core"] .vfl-under [data-column="prov"]').text()).toBe("Built-in");
  });

  it("shows a compact column's short heading and tells its cells they are compact", async () => {
    measureAs(400);
    const list = useFacetedList<Part>({ items: parts, id: part => part.id, facets: partFacets, columns: narrowColumns });
    const wrapper = mountList(list, {}, { "cell-tokens": scope => h("i", { class: "tk" }, String(scope.compact)) });
    await nextTick();
    expect(wrapper.get('[data-sort="tokens"]').text()).toBe("Tk");
    expect(texts(wrapper, ".tk")[0]).toBe("true");
  });
});

describe("filter builder and pills", () => {
  async function openBuilder(wrapper: VueWrapper): Promise<void> {
    await wrapper.get(".vfl-filter-add").trigger("click");
  }
  /** Each choice as its parts read left to right: label, then count, tick, chevron or cross. */
  const options = (): string[] => [...document.querySelectorAll(".vfl-menu-option")].map(node => [...node.children].map(part => part.textContent?.trim() ?? "").join(" "));
  async function choose(label: string): Promise<void> {
    const option = [...document.querySelectorAll<HTMLElement>(".vfl-menu-option")].find(node => node.textContent?.includes(label));
    if (!option) throw new Error(`no option ${label}`);
    option.click();
    await nextTick();
  }

  it("offers text, then every key, then each value with its count", async () => {
    const wrapper = mountList(partsList());
    await openBuilder(wrapper);
    expect(options()).toEqual(["Text contains… ›", "Type ›", "Provenance ›"]);
    await choose("Type");
    expect(options()).toEqual(["Files 3", "Environment 1", "Harness 1", "Tools 1"]);
  });

  it("adds the chosen value as a filter, shows its pill, and closes", async () => {
    const list = partsList();
    const wrapper = mountList(list);
    await openBuilder(wrapper);
    await choose("Type");
    await choose("Files");
    expect(texts(wrapper, ".vfl-pill-label")).toEqual(["Type: Files"]);
    expect(document.querySelector(".vfl-menu")).toBeNull();
    expect(rowIds(wrapper)).toEqual(["rules", "local", "notes"]);
  });

  it("narrows the offered values as the user types", async () => {
    const wrapper = mountList(partsList());
    await openBuilder(wrapper);
    await choose("Provenance");
    await wrapper.get(".vfl-filter-input").setValue("pro");
    expect(options()).toEqual(["Project 2"]);
    await wrapper.get(".vfl-filter-input").setValue("zzz");
    expect(document.querySelector(".vfl-menu")?.textContent).toContain("No match");
  });

  it("adds a text filter on Enter", async () => {
    const list = partsList();
    const wrapper = mountList(list);
    await openBuilder(wrapper);
    await choose("Text contains");
    const input = wrapper.get(".vfl-filter-input");
    await input.setValue("md");
    await input.trigger("keydown", { key: "Enter" });
    expect(texts(wrapper, ".vfl-pill-label")).toEqual(["Text: md"]);
    expect(rowIds(wrapper)).toEqual(["rules", "local", "notes"]);
  });

  it("walks the choices with the arrow keys and takes one with Enter", async () => {
    const list = partsList();
    const wrapper = mountList(list);
    await openBuilder(wrapper);
    const input = wrapper.get(".vfl-filter-input");
    await input.trigger("keydown", { key: "ArrowDown" });
    await input.trigger("keydown", { key: "Enter" });
    await input.trigger("keydown", { key: "ArrowDown" });
    expect(document.querySelector(".vfl-menu-option--active")?.textContent).toContain("Environment");
    expect(wrapper.get(".vfl-filter-input").attributes("aria-activedescendant")).toBe(document.querySelector(".vfl-menu-option--active")?.id);
    await input.trigger("keydown", { key: "Enter" });
    expect(list.filters.value.map(filter => filter.values)).toEqual([["Environment"]]);
  });

  it("keeps the list open to tick several values of a key that allows it", async () => {
    const list = modelsList();
    const wrapper = mountList(list);
    await openBuilder(wrapper);
    await choose("Tag");
    await choose("api");
    await choose("plus");
    expect(document.querySelector(".vfl-menu")).not.toBeNull();
    expect([...document.querySelectorAll('.vfl-menu-option[aria-selected="true"] .vfl-menu-label')].map(node => node.textContent)).toEqual(["api", "plus"]);
    expect(texts(wrapper, ".vfl-pill-label")).toEqual(["Tag: api, plus"]);
  });

  it("closes on Escape and says it consumed the key, once", async () => {
    const wrapper = mountList(partsList());
    const api = wrapper.api;
    await openBuilder(wrapper);
    expect(api.consumeEscape()).toBe(true);
    await nextTick();
    expect(document.querySelector(".vfl-menu")).toBeNull();
    expect(api.consumeEscape()).toBe(false);
  });

  it("removes a filter from its pill", async () => {
    const list = partsList({ initial: { filters: [{ kind: "type", values: ["Files"] }, { kind: "text", values: ["md"] }] } });
    const wrapper = mountList(list);
    await wrapper.get(".vfl-pill-remove").trigger("click");
    expect(texts(wrapper, ".vfl-pill-label")).toEqual(["Text: md"]);
  });

  it("edits a filter from its pill: the builder opens on its values and the new choice replaces it", async () => {
    const list = partsList({ initial: { filters: [{ kind: "type", values: ["Files"] }] } });
    const wrapper = mountList(list);
    await wrapper.get(".vfl-pill-edit").trigger("click");
    expect(wrapper.get(".vfl-pill").classes()).toContain("vfl-pill--editing");
    expect(options()).toEqual(["Files 3 ✓", "Environment 1", "Harness 1", "Tools 1"]);
    await choose("Tools");
    expect(texts(wrapper, ".vfl-pill-label")).toEqual(["Type: Tools"]);
    expect(wrapper.find(".vfl-pill--editing").exists()).toBe(false);
  });

  it("lists the active filters in the builder, to edit or remove them there", async () => {
    const list = partsList({ initial: { filters: [{ kind: "type", values: ["Files"] }] } });
    const wrapper = mountList(list);
    await openBuilder(wrapper);
    expect(options()).toEqual(["Text contains… ›", "Type ›", "Provenance ›", "Type: Files ✕"]);
    document.querySelector<HTMLElement>(".vfl-menu-remove")!.click();
    await nextTick();
    expect(list.filters.value).toEqual([]);
  });
});

describe("column resizing", () => {
  /** A pointer event as the browser sends it; jsdom has no PointerEvent. */
  function pointer(type: string, clientX: number): Event {
    return Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 }), { pointerId: 7 });
  }

  it("is offered only when the page asks for it, on each border between two headings", () => {
    expect(mountList(partsList()).find(".vfl-resize").exists()).toBe(false);
    const wrapper = mountList(partsList(), { resizable: true });
    const handles = wrapper.findAll(".vfl-resize");
    expect(handles.map(handle => handle.attributes("data-resize"))).toEqual(["name", "prov"]);
    expect(handles[0]!.attributes()).toMatchObject({ role: "separator", "aria-orientation": "vertical", tabindex: "0", "aria-label": "Resize Source" });
    expect(handles[0]!.attributes("title")).toBe("Resize Source. Drag, or press Left and Right; double-click resets.");
  });

  it("moves the border with a drag, without sorting, and stops when the pointer is released", async () => {
    measureAs(1000);
    const list = partsList();
    const wrapper = mountList(list, { resizable: true });
    const handle = wrapper.get('[data-resize="prov"]').element;
    handle.dispatchEvent(pointer("pointerdown", 500));
    handle.dispatchEvent(pointer("pointermove", 530));
    expect(list.widths.value).toEqual({ prov: 1030, tokens: 970 });
    handle.dispatchEvent(pointer("pointermove", 480));
    expect(list.widths.value).toEqual({ prov: 980, tokens: 1020 });
    handle.dispatchEvent(pointer("pointerup", 480));
    handle.dispatchEvent(pointer("pointermove", 600));
    expect(list.widths.value).toEqual({ prov: 980, tokens: 1020 });
    await nextTick();
    expect((wrapper.get(".vfl").element as HTMLElement).style.getPropertyValue("--vfl-columns")).toBe("minmax(0, 1fr) 980px 1020px");
    expect(list.sort.value).toBeNull();
  });

  it("lets the flexible first column take the movement of its border alone", () => {
    measureAs(1000);
    const list = partsList();
    const wrapper = mountList(list, { resizable: true });
    const handle = wrapper.get('[data-resize="name"]').element;
    handle.dispatchEvent(pointer("pointerdown", 500));
    handle.dispatchEvent(pointer("pointermove", 540));
    expect(list.widths.value).toEqual({ prov: 960 });
  });

  it("moves a focused border with Left and Right, further with Shift, and resets it on a double click or Enter", async () => {
    measureAs(1000);
    const list = partsList();
    const wrapper = mountList(list, { resizable: true });
    const handle = wrapper.get('[data-resize="prov"]');
    await handle.trigger("keydown", { key: "ArrowRight" });
    expect(list.widths.value).toEqual({ prov: 1008, tokens: 992 });
    await handle.trigger("keydown", { key: "ArrowLeft", shiftKey: true });
    expect(list.widths.value).toEqual({ prov: 968, tokens: 1032 });
    await handle.trigger("dblclick");
    expect(list.widths.value).toEqual({});
    list.setWidths({ prov: 90, tokens: 80, name: 300 });
    await handle.trigger("keydown", { key: "Enter" });
    expect(list.widths.value).toEqual({ name: 300 });
  });
});
