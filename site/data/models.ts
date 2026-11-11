/** Invented sample data: fictional models, with made-up scores at each reasoning level. */

export interface ModelLevel {
  level: string;
  /** Benchmark score; absent when the level was not measured. */
  intelligence?: number;
  /** Cost of one benchmark task, in dollars. */
  cost?: number;
  /** Seconds before the first answer token. */
  wait?: number;
}

export interface Model {
  provider: string;
  id: string;
  brand: string;
  line: string;
  version: string;
  name: string;
  status: "untested" | "works" | "fails";
  /** How the provider is reached. */
  access: "api" | "plus";
  enabled: boolean;
  fresh: boolean;
  levels: ModelLevel[];
}

export const MODELS: Model[] = [
  {
    provider: "anthropic", id: "claude-fable-5-2", brand: "Claude", line: "Fable", version: "5.2", name: "Claude Fable 5.2",
    status: "works", access: "api", enabled: true, fresh: true,
    levels: [
      { level: "low", intelligence: 54, cost: 3.1, wait: 8.73 },
      { level: "medium", intelligence: 56, cost: 3.8, wait: 13.45 },
      { level: "high", intelligence: 62, cost: 9.08, wait: 30.79 },
      { level: "xhigh", intelligence: 62, cost: 14.83, wait: 73.44 },
      { level: "max", intelligence: 65, cost: 26.54, wait: 235.06 },
    ],
  },
  {
    provider: "anthropic", id: "claude-fable-5-1", brand: "Claude", line: "Fable", version: "5.1", name: "Claude Fable 5.1",
    status: "untested", access: "api", enabled: false, fresh: false,
    levels: [
      { level: "low" },
      { level: "medium" },
      { level: "high" },
      { level: "xhigh" },
      { level: "max" },
    ],
  },
  {
    provider: "anthropic", id: "claude-opus-5-5", brand: "Claude", line: "Opus", version: "5.5", name: "Claude Opus 5.5",
    status: "works", access: "api", enabled: true, fresh: false,
    levels: [
      { level: "low", intelligence: 35, cost: 0.98, wait: 4.99 },
      { level: "medium", intelligence: 48, cost: 2.45, wait: 13.71 },
      { level: "high", intelligence: 52, cost: 3.46, wait: 24.49 },
      { level: "xhigh", intelligence: 57, cost: 6.05, wait: 78.56 },
      { level: "max", intelligence: 59, cost: 10.04, wait: 369.72 },
    ],
  },
  {
    provider: "anthropic", id: "claude-sonnet-5-5", brand: "Claude", line: "Sonnet", version: "5.5", name: "Claude Sonnet 5.5",
    status: "works", access: "api", enabled: true, fresh: false,
    levels: [
      { level: "low", intelligence: 26, cost: 0.51, wait: 2.52 },
      { level: "medium", intelligence: 31, cost: 0.78, wait: 4.48 },
      { level: "high", intelligence: 42, cost: 1.64, wait: 9.59 },
      { level: "xhigh", intelligence: 50, cost: 4.09, wait: 26.38 },
      { level: "max", intelligence: 55, cost: 10.02, wait: 260.6 },
    ],
  },
  {
    provider: "anthropic", id: "claude-haiku-5-5", brand: "Claude", line: "Haiku", version: "5.5", name: "Claude Haiku 5.5",
    status: "works", access: "api", enabled: true, fresh: false,
    levels: [
      { level: "low", intelligence: 19, cost: 0.04, wait: 6.05 },
      { level: "medium", intelligence: 25, cost: 0.09, wait: 9.51 },
      { level: "high", intelligence: 30, cost: 0.16, wait: 18.96 },
      { level: "xhigh", intelligence: 35, cost: 0.25, wait: 49.57 },
      { level: "max", intelligence: 36, cost: 0.41, wait: 181.16 },
    ],
  },
  {
    provider: "github-copilot", id: "claude-sonnet-4.6", brand: "Claude", line: "Sonnet", version: "4.6", name: "Claude Sonnet 4.6",
    status: "works", access: "api", enabled: false, fresh: false,
    levels: [
      { level: "low" },
      { level: "medium" },
      { level: "high" },
      { level: "max" },
    ],
  },
  {
    provider: "openai", id: "gpt-6-astra", brand: "GPT", line: "Astra", version: "6", name: "GPT-6 Astra",
    status: "works", access: "plus", enabled: true, fresh: false,
    levels: [
      { level: "low", intelligence: 43, cost: 1.42, wait: 3.29 },
      { level: "medium", intelligence: 52, cost: 2.73, wait: 5.69 },
      { level: "high", intelligence: 55, cost: 3.24, wait: 61.1 },
      { level: "xhigh", intelligence: 55, cost: 3.66, wait: 107.7 },
      { level: "max", intelligence: 57, cost: 6.24, wait: 239.21 },
    ],
  },
  {
    provider: "openai", id: "gpt-6-luna", brand: "GPT", line: "Luna", version: "6", name: "GPT-6 Luna",
    status: "works", access: "plus", enabled: true, fresh: false,
    levels: [
      { level: "none", intelligence: 9, cost: 0.07, wait: 1.41 },
      { level: "low", intelligence: 10, cost: 0.01, wait: 2.63 },
      { level: "medium", intelligence: 18, cost: 0.04, wait: 5.18 },
      { level: "high", intelligence: 21, cost: 0.07, wait: 10.46 },
      { level: "xhigh", intelligence: 23, cost: 0.1, wait: 18.22 },
      { level: "max", intelligence: 28, cost: 0.15, wait: 73.43 },
    ],
  },
  {
    provider: "openai", id: "gpt-6.1-sol", brand: "GPT", line: "Sol", version: "6.1", name: "GPT-6.1 Sol",
    status: "works", access: "plus", enabled: true, fresh: false,
    levels: [
      { level: "low", intelligence: 35, cost: 0.16, wait: 2.52 },
      { level: "medium", intelligence: 46, cost: 0.36, wait: 4.1 },
      { level: "high", intelligence: 50, cost: 0.59, wait: 32.53 },
      { level: "xhigh", intelligence: 52, cost: 0.76, wait: 62.08 },
      { level: "max", intelligence: 55, cost: 1.27, wait: 150.99 },
    ],
  },
  {
    provider: "openai", id: "gpt-6.1-terra", brand: "GPT", line: "Terra", version: "6.1", name: "GPT-6.1 Terra",
    status: "works", access: "plus", enabled: true, fresh: false,
    levels: [
      { level: "none", intelligence: 31, cost: 0.23, wait: 1.79 },
      { level: "low", intelligence: 29, cost: 0.07, wait: 2.36 },
      { level: "medium", intelligence: 38, cost: 0.17, wait: 3.69 },
      { level: "high", intelligence: 42, cost: 0.26, wait: 9.65 },
      { level: "xhigh", intelligence: 45, cost: 0.4, wait: 26.84 },
      { level: "max", intelligence: 51, cost: 0.96, wait: 147.01 },
    ],
  },
];
