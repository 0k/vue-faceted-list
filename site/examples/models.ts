import type { Model, ModelLevel } from "../data/models";

/** The three measured criteria of a model, and which end of each is the best. */
export type Metric = "intelligence" | "cost" | "wait";

export const METRICS: Record<Metric, { label: string; superlative: string; best: "max" | "min" }> = {
  intelligence: { label: "Intelligence", superlative: "smartest", best: "max" },
  cost: { label: "Cost per task", superlative: "cheapest", best: "min" },
  wait: { label: "Wait for the first answer", superlative: "fastest", best: "min" },
};

/** Every bar of the Intelligence column is drawn on this one scale. */
export const INTELLIGENCE_SCALE = { min: 0, max: 70 };

export const modelKey = (model: Model): string => `${model.provider}/${model.id}`;

function values(model: Model, metric: Metric): number[] {
  return model.levels.map((level: ModelLevel) => level[metric]).filter((value): value is number => value !== undefined);
}

/** The span of a criterion across a model's reasoning levels; `null` when none was measured. */
export function extent(model: Model, metric: Metric): readonly [number, number] | null {
  const measured = values(model, metric);
  return measured.length ? [Math.min(...measured), Math.max(...measured)] : null;
}

/** A model's best value for a criterion: its top score, its lowest cost, its shortest wait. */
export function bestOf(model: Model, metric: Metric): number | null {
  const span = extent(model, metric);
  return span ? span[METRICS[metric].best === "max" ? 1 : 0] : null;
}

function amount(value: number): string {
  return String(value < 10 ? Number(value.toFixed(2)) : Math.round(value));
}

export function format(value: number, metric: Metric): string {
  if (metric === "intelligence") return String(Math.round(value));
  if (metric === "cost") return `$${amount(value)}`;
  if (value < 60) return `${Number(value.toFixed(1))}s`;
  return `${Math.floor(value / 60)}m${String(Math.round(value % 60)).padStart(2, "0")}`;
}

export function formatRange(min: number | null, max: number | null, metric: Metric): string {
  if (min === null || max === null) return "?";
  if (min === max) return format(min, metric);
  // One currency sign for the whole range: "$0.98–10".
  return metric === "cost" ? `$${amount(min)}–${amount(max)}` : `${format(min, metric)}–${format(max, metric)}`;
}

const MEDALS = ["gold", "silver", "bronze"] as const;
export type Medal = (typeof MEDALS)[number];

/** Rank of each scored model for a criterion, from 1 (the best). */
export function rankings(models: readonly Model[], metric: Metric): Map<string, number> {
  const scored = models.filter(model => bestOf(model, metric) !== null);
  const sign = METRICS[metric].best === "max" ? -1 : 1;
  const ordered = [...scored].sort((a, b) => sign * (bestOf(a, metric)! - bestOf(b, metric)!));
  return new Map(ordered.map((model, index) => [modelKey(model), index + 1]));
}

export function medalOf(rank: number | undefined): Medal | null {
  return rank !== undefined && rank <= MEDALS.length ? MEDALS[rank - 1]! : null;
}

export function ordinal(rank: number): string {
  return ["", "", "second ", "third "][rank] ?? `${rank}th `;
}
