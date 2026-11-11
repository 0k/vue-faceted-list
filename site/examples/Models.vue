<script setup lang="ts">
import { computed, reactive } from "vue";
import { FacetedBar, FacetedList, useFacetedList, type Column, type Facet, type GroupRow, type Stated } from "@0k/vue-faceted-list";
import { MODELS, type Model } from "../data/models";
import { linkState } from "../urlState";
import { INTELLIGENCE_SCALE, METRICS, bestOf, extent, format, formatRange, medalOf, modelKey, ordinal, rankings, type Metric } from "./models";

const facets: Facet<Model>[] = [
  { key: "provider", label: "Provider", value: model => model.provider },
  { key: "family", label: "Family", value: model => model.brand },
  {
    // A line belongs to one family: grouping or filtering by line also states the family,
    // and a line group under its family group is named without it ("Fable", not "Claude Fable").
    key: "line", label: "Line", value: model => `${model.brand} ${model.line}`, implies: ["family"],
    valueLabel: (value, { stated, items }) => stated.has("family") && items[0] ? items[0].line : value,
  },
  { key: "status", label: "Status", value: model => model.status, multiple: true, values: ["untested", "works", "fails"], group: false },
];

const metricColumn = (key: Metric, label: string, compactLabel: string, hint: string): Column<Model> => ({
  key, label, compactLabel, hint,
  sort: model => bestOf(model, key),
  first: METRICS[key].best === "max" ? "desc" : "asc",
  aggregate: "range",
  extent: model => extent(model, key),
  align: "end",
  narrow: { below: 560, as: "compact" },
  width: ({ width, compact }) => compact ? "1.6rem" : key === "intelligence" ? (width >= 720 ? "9.5rem" : "4.6rem") : key === "wait" ? "6.6rem" : "6.2rem",
});
const columns: Column<Model>[] = [
  { key: "model", label: "Model", sort: modelKey },
  metricColumn("intelligence", "Intelligence", "IQ", "Benchmark score across reasoning levels, on a scale of 0 to 70"),
  metricColumn("cost", "Price", "$", "Cost of one benchmark task, across reasoning levels"),
  metricColumn("wait", "Speed", "s", "Wait before the first answer token, across reasoning levels"),
  { key: "status", label: "Status", width: ({ width }) => width < 560 ? "4rem" : "6rem", align: "end" },
];

const list = useFacetedList<Model>({
  items: MODELS,
  id: modelKey,
  facets,
  columns,
  searchText: model => `${model.provider} ${model.name} ${model.id}`,
  initial: { grouping: ["provider"], filters: [{ kind: "status", values: ["untested", "works"] }], sort: { key: "model", direction: "asc" } },
  // A provider, family or line with a single model is one row, not a header over one row.
  mergeSingles: true,
});
linkState(list);

const enabled = reactive(new Set(MODELS.filter(model => model.enabled).map(modelKey)));
function setEnabled(model: Model, on: boolean): void {
  if (on) enabled.add(modelKey(model));
  else enabled.delete(modelKey(model));
}
const scoredCount = MODELS.filter(model => bestOf(model, "intelligence") !== null).length;
const ranks = computed(() => ({
  intelligence: rankings(MODELS, "intelligence"), cost: rankings(MODELS, "cost"), wait: rankings(MODELS, "wait"),
}));

/** A row names only what its group headers and the filters do not already say. */
function rowName(model: Model, stated: Stated): string {
  if (stated.has("line")) return model.version;
  if (stated.has("family")) return `${model.line} ${model.version}`;
  return model.name;
}
function modelHint(model: Model, metric: Metric): string {
  const span = extent(model, metric);
  if (!span) return "No benchmark data for this model.";
  const rank = ranks.value[metric].get(modelKey(model));
  const medal = medalOf(rank);
  const place = medal && rank ? ` ${medal[0]!.toUpperCase()}${medal.slice(1)}: the ${ordinal(rank)}${METRICS[metric].superlative} of your ${scoredCount} scored models.` : "";
  return `${METRICS[metric].label} ${formatRange(span[0], span[1], metric)} across reasoning levels.${place}`;
}
/** The best rank a group's members reach for a criterion. */
function groupRank(group: GroupRow<Model>, metric: Metric): number | undefined {
  const reached = group.items.map(model => ranks.value[metric].get(modelKey(model))).filter((rank): rank is number => rank !== undefined);
  return reached.length ? Math.min(...reached) : undefined;
}
function groupHint(group: GroupRow<Model>, metric: Metric, min: number | null, max: number | null): string {
  const scored = group.items.filter(model => extent(model, metric) !== null).length;
  if (!scored) return `${group.label}: no scored model.`;
  const rank = groupRank(group, metric);
  const medal = medalOf(rank);
  const place = medal && rank ? ` ${medal[0]!.toUpperCase()}${medal.slice(1)}: holds the ${ordinal(rank)}${METRICS[metric].superlative} of your ${scoredCount} scored models.` : "";
  return `${group.label}: ${METRICS[metric].label.toLowerCase()} ${formatRange(min, max, metric)} across ${scored} scored model${scored > 1 ? "s" : ""}.${place}`;
}
const isMetric = (key: string): key is Metric => key in METRICS;
</script>

<template>
  <section class="example" aria-label="Models">
    <p class="example-about">
      {{ enabled.size }} of {{ MODELS.length }} models enabled. Invented sample data.
      Try Group: Family, then Line: a row shows only what its headers do not say, and a line of one model is a single row.
    </p>
    <FacetedList :list="list" label="Models" noun="model">
      <template #group-meta="{ group }">
        <span class="count" :title="`${group.items.filter(model => enabled.has(modelKey(model))).length} of ${group.items.length} models enabled`">
          {{ group.items.filter(model => enabled.has(modelKey(model))).length }}/{{ group.items.length }}
        </span>
      </template>

      <template #cell-model="{ item, stated, width }">
        <input
          type="checkbox"
          class="vfl-check"
          :checked="enabled.has(modelKey(item))"
          :aria-label="`Enable ${item.name}`"
          @change="setEnabled(item, ($event.target as HTMLInputElement).checked)"
        />
        <!-- A narrow list keeps the name: the provider stays in the name's hint. -->
        <span v-if="!stated.has('provider') && width >= 560" class="provider">{{ item.provider }}</span>
        <span class="vfl-text name" :title="`${item.provider} / ${item.name}`">{{ rowName(item, stated) }}</span>
        <span v-if="item.fresh" class="badge" title="Added to the catalog this week">NEW</span>
      </template>

      <template #cell="{ item, column, compact, width }">
        <template v-if="isMetric(column.key)">
          <template v-if="extent(item, column.key)">
            <FacetedBar
              v-if="column.key === 'intelligence' && width >= 720"
              :from="extent(item, column.key)![0]"
              :value="extent(item, column.key)![1]"
              :scale="INTELLIGENCE_SCALE"
              :hint="modelHint(item, column.key)"
            />
            <span v-if="!compact" class="range" :title="modelHint(item, column.key)">{{ formatRange(extent(item, column.key)![0], extent(item, column.key)![1], column.key) }}</span>
            <i class="medal" :class="`medal--${medalOf(ranks[column.key].get(modelKey(item))) ?? 'none'}`" role="img" :title="modelHint(item, column.key)" :aria-label="modelHint(item, column.key)"></i>
          </template>
          <span v-else class="unknown" :title="modelHint(item, column.key)">?</span>
        </template>
        <span v-else class="gate" :class="`gate--${item.status}`" :title="`Reached through ${item.access === 'api' ? 'an API key' : 'a subscription'}; ${item.status}`">
          <template v-if="item.status !== 'untested' && width >= 560"><span class="gate-type">{{ item.access }}</span></template>{{ item.status }}
        </span>
      </template>

      <template #group-cell="{ group, column, value, compact, width }">
        <template v-if="isMetric(column.key) && value?.kind === 'range'">
          <template v-if="value.min !== null && value.max !== null">
            <FacetedBar
              v-if="column.key === 'intelligence' && width >= 720"
              :from="value.min"
              :value="value.max"
              :scale="INTELLIGENCE_SCALE"
              :hint="groupHint(group, column.key, value.min, value.max)"
            />
            <span v-if="!compact" class="range" :title="groupHint(group, column.key, value.min, value.max)">{{ formatRange(value.min, value.max, column.key) }}</span>
            <i
              class="medal"
              :class="`medal--${medalOf(groupRank(group, column.key)) ?? 'none'}`"
              role="img"
              :title="groupHint(group, column.key, value.min, value.max)"
              :aria-label="groupHint(group, column.key, value.min, value.max)"
            ></i>
          </template>
          <span v-else class="unknown" :title="groupHint(group, column.key, null, null)">?</span>
        </template>
      </template>

      <template #detail="{ item }">
        <table v-if="extent(item, 'intelligence')" class="levels">
          <thead><tr><th>Reasoning</th><th>Intelligence</th><th>Cost per task</th><th>First answer</th></tr></thead>
          <tbody>
            <tr v-for="level in item.levels" :key="level.level">
              <th>{{ level.level }}</th>
              <td>{{ level.intelligence === undefined ? "?" : format(level.intelligence, "intelligence") }}</td>
              <td>{{ level.cost === undefined ? "?" : format(level.cost, "cost") }}</td>
              <td>{{ level.wait === undefined ? "?" : format(level.wait, "wait") }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="hint">No benchmark data yet for {{ item.levels.length }} reasoning levels.</p>
      </template>
    </FacetedList>
  </section>
</template>
