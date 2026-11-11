import type { Column, Facet, ListDefinition } from "../src/model.js";

/** A system-prompt-like part: categorical keys, one quantity. */
export interface Part { id: string; type: string; prov: string; name: string; tokens: number | null }

export const parts: Part[] = [
  { id: "core", type: "Harness", prov: "Built-in", name: "Core prompt", tokens: 900 },
  { id: "env", type: "Environment", prov: "Built-in", name: "Environment", tokens: 100 },
  { id: "rules", type: "Files", prov: "Project", name: "rules.md", tokens: 400 },
  { id: "local", type: "Files", prov: "Config", name: "local.md", tokens: 50 },
  { id: "notes", type: "Files", prov: "Project", name: "notes.md", tokens: null },
  { id: "search", type: "Tools", prov: "Built-in", name: "search", tokens: 300 },
];

export const partFacets: Facet<Part>[] = [
  { key: "type", label: "Type", value: part => part.type },
  { key: "prov", label: "Provenance", value: part => part.prov },
];

export const partColumns: Column<Part>[] = [
  { key: "name", label: "Source", sort: part => part.name },
  { key: "prov", label: "Provenance", sort: part => part.prov, facet: "prov" },
  { key: "tokens", label: "Tokens", sort: part => part.tokens, aggregate: "total" },
];

export const partList: ListDefinition<Part> = { id: part => part.id, facets: partFacets, columns: partColumns };

/** A model-like item: a three-level identity and a score spanning a range. */
export interface Model { id: string; provider: string; brand: string; line: string; version: string; low: number | null; high: number | null; cost: number | null; tags: string[] }

export const models: Model[] = [
  { id: "fable-5.2", provider: "north", brand: "Claude", line: "Fable", version: "5.2", low: 54, high: 65, cost: 3.1, tags: ["new", "api"] },
  { id: "fable-5.1", provider: "north", brand: "Claude", line: "Fable", version: "5.1", low: null, high: null, cost: null, tags: ["api"] },
  { id: "opus-5.5", provider: "north", brand: "Claude", line: "Opus", version: "5.5", low: 35, high: 59, cost: 0.98, tags: ["api"] },
  { id: "astra-6", provider: "south", brand: "GPT", line: "Astra", version: "6", low: 43, high: 57, cost: 1.42, tags: ["plus"] },
  { id: "luna-6", provider: "south", brand: "GPT", line: "Luna", version: "6", low: 9, high: 28, cost: 0.01, tags: ["plus"] },
];

export const modelFacets: Facet<Model>[] = [
  { key: "provider", label: "Provider", value: model => model.provider },
  { key: "family", label: "Family", value: model => model.brand },
  {
    key: "line", label: "Line", value: model => `${model.brand} ${model.line}`, implies: ["family"],
    valueLabel: (value, { stated, items }) => stated.has("family") ? items[0]!.line : value,
  },
  { key: "tag", label: "Tag", value: model => model.tags, multiple: true, group: false },
];

export const modelColumns: Column<Model>[] = [
  { key: "model", label: "Model", sort: model => `${model.brand} ${model.line} ${model.version}` },
  {
    key: "score", label: "Intelligence", sort: model => model.high, first: "desc", aggregate: "range",
    extent: model => model.low === null || model.high === null ? null : [model.low, model.high],
  },
  { key: "cost", label: "Price", sort: model => model.cost, first: "asc", aggregate: "best" },
];

export const modelList: ListDefinition<Model> = { id: model => model.id, facets: modelFacets, columns: modelColumns };
