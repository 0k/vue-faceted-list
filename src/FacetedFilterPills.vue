<script setup lang="ts" generic="T">
import type { FacetedListModel } from "./list.js";
import { TEXT_KIND } from "./model.js";

/** The active filters as pills: a click edits one in the filter builder, its cross removes it. */
defineProps<{ list: FacetedListModel<T> }>();
</script>

<template>
  <div v-if="list.pills.value.length" class="vfl-pills" role="group" :aria-label="list.labels.filters">
    <span
      v-for="pill in list.pills.value"
      :key="pill.id"
      class="vfl-pill"
      :class="{ 'vfl-pill--text': pill.kind === TEXT_KIND, 'vfl-pill--editing': list.editingFilter.value === pill.id }"
      :data-filter-kind="pill.kind"
      :title="pill.label"
    >
      <button type="button" class="vfl-pill-edit" :aria-label="list.labels.editFilter(pill.label)" @mousedown.prevent @click="list.editingFilter.value = pill.id">
        <span class="vfl-pill-label">{{ pill.label }}</span>
      </button>
      <button
        type="button"
        class="vfl-pill-remove"
        :aria-label="list.labels.removeFilter(pill.label)"
        :title="list.labels.removeFilter(pill.label)"
        @mousedown.prevent
        @click="list.removeFilter(pill.id)"
      >&#x2715;</button>
    </span>
  </div>
</template>
