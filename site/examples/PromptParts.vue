<script setup lang="ts">
import { computed, ref } from "vue";
import { FacetedBar, FacetedList, useFacetedList, type Column, type Facet, type GroupRow } from "@0k/vue-faceted-list";
import { PROMPT_PARTS, TYPE_COLOURS, type PromptPart } from "../data/parts";
import { linkState } from "../urlState";

const number = (value: number): string => value.toLocaleString("en-US");
const sourceName = (part: PromptPart): string => part.path ?? part.label;

const facets: Facet<PromptPart>[] = [
  { key: "type", label: "Type", value: part => part.type },
  { key: "prov", label: "Provenance", value: part => part.provenance },
  { key: "added", label: "Added by", value: part => part.addedBy },
];
const columns: Column<PromptPart>[] = [
  { key: "source", label: "Source", sort: sourceName },
  // Each bound to its key: the column disappears while the list is grouped or filtered by that key.
  { key: "prov", label: "Provenance", sort: part => part.provenance, facet: "prov", width: "8.5rem", narrow: { below: 640, as: "under" } },
  { key: "added", label: "Added by", sort: part => part.addedBy, facet: "added", width: "9.5rem", narrow: { below: 800, as: "under" } },
  { key: "tokens", label: "Tokens", sort: part => part.tokens, aggregate: "total", align: "end", width: "4.5rem", format: value => `~${number(value)}` },
  { key: "size", label: "Size", sort: part => part.tokens, aggregate: "total", width: ({ width }) => width < 520 ? "3.5rem" : "minmax(5rem, 22%)" },
];

const list = useFacetedList<PromptPart>({
  items: PROMPT_PARTS,
  id: part => part.id,
  facets,
  columns,
  searchText: part => [part.label, part.path ?? "", part.provenance, part.type, part.addedBy, part.text].join("\n"),
  initial: { grouping: ["type", "prov"], sort: { key: "tokens", direction: "desc" } },
  startOpen: false,
});
linkState(list);

const total = computed(() => PROMPT_PARTS.reduce((sum, part) => sum + part.tokens, 0));
const widget = ref<{ scrollToItem: (id: string) => void } | null>(null);

/** A segment of the distribution bar: show that part in the list, whatever the filters and folds. */
function show(part: PromptPart): void {
  list.reveal(part.id, { clearFilters: true });
  widget.value?.scrollToItem(part.id);
}
function pathParts(path: string): [string, string] {
  const slash = path.lastIndexOf("/");
  return [path.slice(0, slash + 1), path.slice(slash + 1)];
}
/** A group of one type keeps that type's colour; a mixed group is grey. */
function groupColour(group: GroupRow<PromptPart>): string {
  const types = new Set(group.items.map(part => part.type));
  return types.size === 1 ? TYPE_COLOURS[group.items[0]!.type] : "#7d8695";
}
function share(tokens: number, max: number | undefined): string {
  return max ? `${number(tokens)} tokens, ${Math.round(tokens / max * 100)}% of the largest row shown` : `${number(tokens)} tokens`;
}
</script>

<template>
  <section class="example" aria-label="Prompt parts">
    <p class="example-about">
      What a new assistant session sends first, {{ number(total) }} tokens in {{ PROMPT_PARTS.length }} parts.
      Click a segment to find its part in the list.
    </p>
    <div class="distribution" role="group" aria-label="Token distribution">
      <button
        v-for="part in PROMPT_PARTS.filter(candidate => candidate.tokens > 0)"
        :key="part.id"
        type="button"
        class="distribution-segment"
        :style="{ flexGrow: part.tokens, background: TYPE_COLOURS[part.type] }"
        :title="`${sourceName(part)}: ${number(part.tokens)} tokens`"
        :aria-label="`${sourceName(part)}: ${number(part.tokens)} tokens`"
        :data-segment="part.id"
        @click="show(part)"
      ></button>
    </div>
    <FacetedList ref="widget" :list="list" label="Prompt parts" noun="part">
      <template #cell-source="{ item }">
        <i class="swatch" :style="{ background: TYPE_COLOURS[item.type] }" aria-hidden="true"></i>
        <small v-if="item.sameAs" class="note" title="The same file is listed twice and sent twice">sent twice</small>
        <span v-if="item.path" class="path" :title="item.path"><span class="path-dir">{{ pathParts(item.path)[0] }}</span><span class="path-base">{{ pathParts(item.path)[1] }}</span></span>
        <span v-else class="vfl-text">{{ item.label }}</span>
      </template>
      <template #cell-size="{ item, scale }">
        <FacetedBar :value="item.tokens" :scale="scale" :hint="share(item.tokens, scale?.max)" :style="{ '--vfl-bar-fill': TYPE_COLOURS[item.type] }" />
      </template>
      <template #group-cell-size="{ group, value, scale }">
        <FacetedBar
          v-if="value?.kind === 'total'"
          :value="value.value"
          :scale="scale"
          :hint="share(value.value ?? 0, scale?.max)"
          :style="{ '--vfl-bar-fill': groupColour(group) }"
        />
      </template>
      <template #detail="{ item }">
        <p v-if="item.sameAs" class="warning">Same file as an earlier part: it is sent twice.</p>
        <pre v-if="item.text" class="part-text">{{ item.text }}</pre>
        <p v-else class="hint">Empty: this part is sent without text.</p>
      </template>
    </FacetedList>
  </section>
</template>
