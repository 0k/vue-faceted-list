<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { FacetedBar, FacetedList, TEXT_KIND, useFacetedList, type Column, type Facet } from "@0k/vue-faceted-list";
import { MODELS, type Model } from "../data/models";
import { INTELLIGENCE_SCALE, bestOf, extent, formatRange, modelKey } from "./models";

/** What the list exposes to a field that drives it. */
interface Driven {
  moveActive: (delta: number) => void;
  highlightFirst: () => void;
  activateActive: () => void;
  activeDescendant: string | null;
}

const facets: Facet<Model>[] = [
  // One header states both the provider and the family: rows then show the line and the version only.
  { key: "source", label: "Provider and family", value: model => `${model.provider} · ${model.brand}` },
];
const columns: Column<Model>[] = [
  { key: "model", label: "Model", sort: modelKey },
  { key: "intelligence", label: "Intelligence", sort: model => bestOf(model, "intelligence"), first: "desc", width: "8rem", align: "end" },
];
const list = useFacetedList<Model>({
  items: MODELS,
  id: modelKey,
  facets,
  columns,
  searchText: model => `${model.provider} ${model.name} ${model.id}`,
  initial: { grouping: ["source"], sort: { key: "model", direction: "asc" } },
});

const selected = ref("openai/gpt-6-astra");
const query = ref("");
const widget = ref<Driven | null>(null);

// The field is the filter: what is typed becomes the list's single text filter.
watch(query, text => {
  list.setFilter(TEXT_KIND, [text], list.filters.value.find(filter => filter.kind === TEXT_KIND)?.id);
  void nextTick(() => widget.value?.highlightFirst());
});

function onKey(event: KeyboardEvent): void {
  if (event.key === "ArrowDown") widget.value?.moveActive(1);
  else if (event.key === "ArrowUp") widget.value?.moveActive(-1);
  else if (event.key === "Enter") widget.value?.activateActive();
  else return;
  event.preventDefault();
}
</script>

<template>
  <section class="example" aria-label="Model picker">
    <p class="example-about">
      The same list as a picker: the field keeps the focus and drives the highlighted row; headers are plain text, and Up and Down skip them.
      Chosen: <strong data-chosen>{{ selected }}</strong>.
    </p>
    <div class="picker">
      <FacetedList
        id="picker-options"
        ref="widget"
        class="picker-list"
        :list="list"
        label="Models"
        noun="model"
        :toolbar="false"
        :headings="false"
        group-headers="static"
        navigation="external"
        @activate="selected = modelKey($event)"
      >
        <template #cell-model="{ item }">
          <span class="check" aria-hidden="true">{{ selected === modelKey(item) ? "✓" : "" }}</span>
          <span class="vfl-text name" :title="`${item.provider} / ${item.name}`">{{ item.line }} {{ item.version }}</span>
          <span v-if="item.fresh" class="badge">NEW</span>
        </template>
        <template #cell-intelligence="{ item }">
          <template v-if="extent(item, 'intelligence')">
            <FacetedBar :from="extent(item, 'intelligence')![0]" :value="extent(item, 'intelligence')![1]" :scale="INTELLIGENCE_SCALE" />
            <span class="range">{{ formatRange(extent(item, "intelligence")![0], extent(item, "intelligence")![1], "intelligence") }}</span>
          </template>
          <span v-else class="unknown" title="No benchmark data for this model.">?</span>
        </template>
      </FacetedList>
      <input
        v-model="query"
        class="picker-field"
        type="text"
        role="combobox"
        aria-label="Filter models"
        aria-expanded="true"
        aria-controls="picker-options"
        aria-autocomplete="list"
        :aria-activedescendant="widget?.activeDescendant ?? undefined"
        placeholder="filter model…"
        data-picker-field
        @keydown="onKey"
      />
    </div>
  </section>
</template>
