<script setup lang="ts" generic="T">
import { ICON_ADD_FILTER, ICON_FOLDER_CLOSED, ICON_FOLDER_OPEN } from "./icons.js";
import type { FacetedListModel } from "./list.js";
import type { GroupRow } from "./model.js";

/**
 * The leading part of a group header: fold control, name, rule, then "Show only"
 * (unless the group's key is not a filter kind).
 * The default slot draws the name; `meta` adds something between the name and the rule.
 */
withDefaults(defineProps<{
  list: FacetedListModel<T>;
  group: GroupRow<T>;
  /** `false`: a plain, always-open header without the fold and "Show only" controls. */
  interactive?: boolean;
}>(), { interactive: true });
</script>

<template>
  <span class="vfl-group-head">
    <button
      v-if="interactive"
      type="button"
      class="vfl-icon-button vfl-fold"
      :aria-label="group.open ? list.labels.fold(group.label) : list.labels.unfold(group.label)"
      :aria-expanded="group.open"
      @click="list.toggleGroup(group.id)"
    ><svg viewBox="0 0 24 24" aria-hidden="true">
      <path :d="group.open ? ICON_FOLDER_OPEN : ICON_FOLDER_CLOSED" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
    </svg></button>
    <span class="vfl-group-name" :title="group.label === group.value ? undefined : group.value"><slot>{{ group.label }}</slot></span>
    <span v-if="$slots.meta" class="vfl-group-meta"><slot name="meta"></slot></span>
    <span class="vfl-rule" aria-hidden="true"></span>
    <button
      v-if="interactive && group.facet.filter !== false"
      type="button"
      class="vfl-icon-button vfl-show-only"
      :aria-label="list.labels.showOnly(group.label)"
      :title="list.labels.showOnly(group.label)"
      @click="list.showOnly(group)"
    ><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON_ADD_FILTER" fill="currentColor" /></svg></button>
  </span>
</template>
