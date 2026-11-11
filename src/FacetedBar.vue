<script setup lang="ts">
import { computed } from "vue";
import type { Scale } from "./model.js";

/** A bar on a column's shared scale: a filled span from `from` to `value`, or a mark at `value`. */
const props = withDefaults(defineProps<{
  /** End of the filled span, or the place of the mark. */
  value: number | null;
  /** Start of the filled span.  Default: the scale's minimum. */
  from?: number | null;
  /** The scale shared by every bar of the column. */
  scale: Scale | null;
  /** Draw a mark at `value` instead of a filled span. */
  mark?: boolean;
  /** Hover hint and spoken text: the exact value and what it means. */
  hint?: string;
}>(), { from: null, mark: false });

const span = computed(() => {
  const scale = props.scale;
  if (!scale || props.value === null) return null;
  const extent = scale.max - scale.min;
  const place = (value: number): number => extent > 0 ? Math.min(100, Math.max(0, (value - scale.min) / extent * 100)) : 100;
  const end = place(props.value);
  const start = props.mark ? end : place(props.from ?? scale.min);
  return { left: `${Math.min(start, end)}%`, width: `${Math.abs(end - start)}%` };
});
</script>

<template>
  <span
    class="vfl-bar"
    :class="{ 'vfl-bar--mark': mark, 'vfl-bar--empty': !span }"
    :role="hint ? 'img' : undefined"
    :title="hint"
    :aria-label="hint"
    :aria-hidden="hint ? undefined : 'true'"
  >
    <span v-if="span" class="vfl-bar-fill" :style="span"></span>
  </span>
</template>
