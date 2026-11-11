/** Invented sample data: the parts of the first request an assistant session sends. */

export const PART_TYPES = ["Harness", "Agent", "Environment", "Instruction files", "MCP instructions", "Skills", "Added by plugins", "Tool definitions"] as const;
export type PartType = (typeof PART_TYPES)[number];

export interface PromptPart {
  id: string;
  type: PartType;
  /** Shown when the part has no file path. */
  label: string;
  path?: string;
  provenance: string;
  addedBy: string;
  tokens: number;
  text: string;
  /** Id of the part holding the same file. */
  sameAs?: string;
}

export const TYPE_COLOURS: Record<PartType, string> = {
  "Harness": "#8c9eff",
  "Agent": "#c792ea",
  "Environment": "#7d8695",
  "Instruction files": "#4fc3f7",
  "MCP instructions": "#1e9a55",
  "Skills": "#f0b86e",
  "Added by plugins": "#e57373",
  "Tool definitions": "#80cbc4",
};

function lines(...text: string[]): string { return text.join("\n"); }

const files: PromptPart[] = [
  { id: "file:global", type: "Instruction files", label: "Global instructions", path: "~/.config/assistant/AGENTS.md", provenance: "Project", addedBy: "harness", tokens: 5210,
    text: lines("# Global instructions", "", "- Answer in the user's language.", "- Plan before changing files.", "- Verify your own work.") },
  { id: "file:project", type: "Instruction files", label: "Project instructions", path: "project/AGENTS.md", provenance: "Project", addedBy: "harness", tokens: 2840,
    text: lines("# Project", "", "Build with `npm run build`.", "Run the tests with `npm test`.") },
  { id: "file:parent", type: "Instruction files", label: "Parent instructions", path: "AGENTS.md", provenance: "Project", addedBy: "harness", tokens: 640,
    text: lines("# Workspace", "", "Projects are grouped by language.") },
  { id: "file:local", type: "Instruction files", label: "Local instructions", path: "project/AGENTS.local.md", provenance: "Config", addedBy: "harness", tokens: 1190,
    text: lines("# This machine", "", "The release binary is on the path.") },
  { id: "file:style", type: "Instruction files", label: "Style guide", path: "project/docs/style.md", provenance: "Config", addedBy: "harness", tokens: 930,
    text: lines("# Style", "", "Boxes are told apart by their background.") },
  { id: "file:style-again", type: "Instruction files", label: "Style guide", path: "project/docs/style.md", provenance: "Config", addedBy: "plugin notes", tokens: 930, sameAs: "file:style",
    text: lines("# Style", "", "Boxes are told apart by their background.") },
];

const skills: [string, string, number][] = [
  ["changelog-writer", "User", 310], ["branch-tidy", "User", 280], ["review-checklist", "User", 260], ["session-handoff", "User", 240],
  ["word-documents", "Catalog", 420], ["pdf-forms", "Catalog", 390], ["slide-decks", "Catalog", 400], ["spreadsheets", "Catalog", 430],
  ["web-research", "Catalog", 350], ["design-review", "Project", 190], ["api-docs", "Project", 150], ["config-helper", "Built-in", 120],
];

const tools: [string, string, number][] = [
  ["bash", "harness", 1650], ["read", "harness", 520], ["write", "harness", 310], ["edit", "harness", 470], ["grep", "harness", 380],
  ["glob", "harness", 240], ["task", "plugin orchestrator", 2950], ["todo", "harness", 890], ["question", "harness", 610],
  ["web-fetch", "harness", 330], ["web-search", "MCP search", 480], ["calendar-list", "MCP calendar", 260], ["calendar-add", "MCP calendar", 340],
  ["diagnostics", "plugin orchestrator", 210], ["rename", "plugin orchestrator", 180], ["screenshot", "MCP browser", 290],
];

export const PROMPT_PARTS: PromptPart[] = [
  { id: "harness", type: "Harness", label: "Core prompt", provenance: "harness", addedBy: "harness", tokens: 3120,
    text: lines("You are a coding assistant running in a terminal.", "Be concise. Use the tools you are given.") },
  { id: "agent", type: "Agent", label: "Agent: builder", provenance: "plugin orchestrator", addedBy: "plugin orchestrator", tokens: 6480,
    text: lines("You orchestrate work: plan, delegate, verify.", "Never start implementing unless asked.") },
  { id: "environment", type: "Environment", label: "Environment", provenance: "harness", addedBy: "harness", tokens: 210,
    text: lines("Working directory: project", "Platform: linux", "Is a git repository: yes") },
  ...files,
  { id: "mcp:search", type: "MCP instructions", label: "search", provenance: "MCP search", addedBy: "harness", tokens: 140,
    text: "Describe the page you want to find rather than listing keywords." },
  { id: "mcp:calendar", type: "MCP instructions", label: "calendar", provenance: "MCP calendar", addedBy: "harness", tokens: 95,
    text: "Dates are ISO 8601. Ask before creating an event." },
  { id: "skills:wrapper", type: "Skills", label: "Skills list (wrapper)", provenance: "Wrapper", addedBy: "harness", tokens: 85,
    text: lines("Skills provide specialized instructions.", "<available_skills>", "  …", "</available_skills>") },
  ...skills.map(([name, provenance, tokens]): PromptPart => ({
    id: `skill:${name}`, type: "Skills", label: name, provenance, addedBy: "harness", tokens,
    ...(provenance === "Built-in" ? {} : { path: `skills/${name}/SKILL.md` }),
    text: lines(`<skill>`, `  <name>${name}</name>`, `  <description>What the ${name} skill is for, and when to use it.</description>`, `</skill>`),
  })),
  { id: "plugin:notes", type: "Added by plugins", label: "Session notes", provenance: "plugin notes", addedBy: "plugin notes", tokens: 760,
    text: lines("Notes kept from earlier sessions:", "- The user prefers YAML for configuration.") },
  { id: "plugin:orchestrator", type: "Added by plugins", label: "Delegation rules", provenance: "plugin orchestrator", addedBy: "plugin orchestrator", tokens: 1840,
    text: lines("Delegate specialised work.", "Run independent searches in parallel.") },
  { id: "plugin:empty", type: "Added by plugins", label: "Caller text", provenance: "harness", addedBy: "harness", tokens: 0, text: "" },
  ...tools.map(([name, addedBy, tokens]): PromptPart => ({
    id: `tool:${name}`, type: "Tool definitions", label: name, provenance: addedBy, addedBy, tokens,
    text: JSON.stringify({ name, description: `The ${name} tool.`, parameters: { type: "object", properties: { input: { type: "string" } }, required: ["input"] } }, null, 2),
  })),
];
