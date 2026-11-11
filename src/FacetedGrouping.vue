<script setup lang="ts" generic="T">
import { ICON_CLEAR } from "./icons.js";
import type { FacetedListModel } from "./list.js";

/** The grouping control: one segmented button per key, and a control removing them all. */
defineProps<{ list: FacetedListModel<T> }>();
</script>

<template>
  <span class="vfl-grouping">
    <span class="vfl-grouping-label">{{ list.labels.group }}</span>
    <span class="vfl-segmented" role="group" :aria-label="list.labels.groupingKeys">
      <button
        v-for="facet in list.groupingFacets.value"
        :key="facet.key"
        type="button"
        class="vfl-segment"
        :class="{ 'vfl-segment--suspended': list.isSuspended(facet.key) }"
        :data-group-key="facet.key"
        :aria-pressed="list.grouping.value.includes(facet.key)"
        :title="list.isSuspended(facet.key) ? list.labels.suspended(facet.label) : undefined"
        @click="list.toggleGrouping(facet.key)"
      >{{ facet.label }}<sup v-if="list.rankOf(facet.key) !== null">{{ list.rankOf(facet.key) }}</sup></button>
    </span>
    <button
      v-if="list.grouping.value.length"
      type="button"
      class="vfl-icon-button vfl-grouping-clear"
      :aria-label="list.labels.clearGrouping"
      :title="list.labels.clearGrouping"
      @click="list.clearGrouping()"
    ><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON_CLEAR" fill="currentColor" /></svg></button>
  </span>
</template>
