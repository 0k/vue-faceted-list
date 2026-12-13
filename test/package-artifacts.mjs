// Contract of the published package: what `npm install @0k/vue-faceted-list` gives a consumer.
// Packs the built package the way the release does, installs the tarball in a scratch
// consumer outside the repository, and type-checks that consumer against it.
// Run after `npm run build`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const scratch = mkdtempSync(join(tmpdir(), "vue-faceted-list-package-"));

function walk(directory, prefix = "") {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(join(directory, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`]);
}

try {
  // The manifest advertises an ESM-only package whose every entry lives in dist/.
  assert.equal(pkg.type, "module");
  assert.equal(pkg.main, undefined, "no CommonJS `main` entry");
  assert.equal(pkg.private, undefined, "the package is published");
  assert.deepEqual(pkg.exports, {
    ".": { types: "./dist/index.d.ts", default: "./dist/index.js" },
    "./style.css": "./dist/style.css",
  });
  assert.deepEqual(pkg.files, ["dist", "README.md", "LICENSE"]);
  assert.deepEqual(Object.keys(pkg.dependencies ?? {}), [], "no runtime dependency: Vue is the consumer's");

  // Pack a copy that holds what the release build packs: no README.org (npm would ship any README*).
  const staging = join(scratch, "staging");
  mkdirSync(staging);
  for (const name of ["package.json", "LICENSE", "dist"]) cpSync(join(root, name), join(staging, name), { recursive: true });
  execFileSync("npm", ["pack", "--ignore-scripts", "--pack-destination", scratch], { cwd: staging, stdio: "pipe" });
  const tarball = readdirSync(scratch).find(name => name.endsWith(".tgz"));
  assert.ok(tarball, "npm pack produced a tarball");

  // Install it in a consumer: the tarball unpacked under node_modules, Vue and TypeScript linked from this checkout.
  const consumer = join(scratch, "consumer");
  const installed = join(consumer, "node_modules", "@0k", "vue-faceted-list");
  mkdirSync(installed, { recursive: true });
  execFileSync("tar", ["-xzf", join(scratch, tarball), "-C", installed, "--strip-components=1"]);
  for (const entry of readdirSync(join(root, "node_modules"))) {
    if (entry === "@0k" || entry.startsWith(".")) continue;
    symlinkSync(join(root, "node_modules", entry), join(consumer, "node_modules", entry));
  }

  const shipped = walk(installed).sort();
  for (const target of ["dist/index.js", "dist/index.d.ts", "dist/style.css", "LICENSE", "package.json"]) {
    assert.ok(shipped.includes(target), `the package ships ${target}`);
  }
  for (const file of shipped) {
    assert.ok(file.startsWith("dist/") || ["LICENSE", "package.json"].includes(file), `unexpected file in the package: ${file}`);
    assert.ok(!file.endsWith(".map"), `no source map ships: ${file}`);
    assert.ok(!/\.c[jt]s$/.test(file), `the package is ESM only: ${file}`);
    assert.ok(!file.endsWith(".ts") || file.endsWith(".d.ts"), `no TypeScript source ships: ${file}`);
    assert.ok(!file.endsWith(".vue"), `no single-file component source ships: ${file}`);
    assert.ok(!/^README\.org$/i.test(file), "README.org does not ship");
  }

  // Vue stays external, the stylesheet is never imported by the entry, and no module is left unresolved.
  const entry = readFileSync(join(installed, "dist/index.js"), "utf8");
  assert.match(entry, /from\s*["']vue["']/, "vue is imported, not bundled");
  assert.doesNotMatch(entry, /\brequire\(/, "the ESM entry does not call require()");
  assert.doesNotMatch(entry, /\.css["']/, "the entry does not import the stylesheet");
  const imports = [...entry.matchAll(/from\s*["']([^"']+)["']/g)].map(match => match[1]);
  assert.deepEqual([...new Set(imports)], ["vue"], "the entry imports vue and nothing else");
  assert.equal(readFileSync(join(installed, "dist/style.css"), "utf8"), readFileSync(join(root, "src/style.css"), "utf8"));

  // The runtime exports are exactly the documented ones.
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "consumer", private: true, type: "module" }));
  writeFileSync(join(consumer, "exports.mjs"), 'import * as api from "@0k/vue-faceted-list";\nconsole.log(JSON.stringify(Object.keys(api).sort()));\n');
  const exported = JSON.parse(execFileSync(process.execPath, ["exports.mjs"], { cwd: consumer, encoding: "utf8" }));
  assert.deepEqual(exported, [
    "FacetedBar", "FacetedFilterMenu", "FacetedFilterPills", "FacetedGroupHeader", "FacetedGrouping", "FacetedHeadings", "FacetedList",
    "MIN_COLUMN_WIDTH", "TEXT_KIND", "cellText", "checkDefinition", "columnScale", "computeView", "defaultLabels", "facetValues", "filterItems",
    "filterKinds", "filterLabel", "filterStated", "groupPathOf", "groupText", "headerSpan", "layoutColumns", "nextSort", "resizeColumns",
    "sanitizeState", "searchWords",
    "useFacetedList", "useListLayout",
  ]);
  const readme = readFileSync(join(root, "README.org"), "utf8");
  for (const name of exported) assert.match(readme, new RegExp(`~${name}[~(]`), `README.org documents the export ${name}`);

  // A strict consumer type-checks against the published declarations, under both resolutions, libraries included.
  cpSync(join(root, "test/consumer.fixture.ts"), join(consumer, "consumer.mts"));
  for (const [resolution, module] of [["Bundler", "ESNext"], ["NodeNext", "NodeNext"]]) {
    writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        noEmit: true, strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, skipLibCheck: false,
        module, moduleResolution: resolution, target: "ES2020", lib: ["ES2020", "DOM", "DOM.Iterable"], types: [],
      },
      files: ["consumer.mts"],
    }));
    execFileSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", consumer], { stdio: "inherit" });
    console.log(`ok   ${resolution}: a strict consumer resolves and type-checks the published declarations`);
  }
  assert.ok(existsSync(join(installed, "dist/FacetedList.vue.d.ts")), "component declarations ship beside the entry");

  // The README's usage example is a complete component: it compiles as written against the package.
  const usage = readme.match(/#\+begin_src vue\n([\s\S]*?)#\+end_src/);
  assert.ok(usage, "README.org has a Vue usage example");
  writeFileSync(join(consumer, "Usage.vue"), usage[1]);
  writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      noEmit: true, strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, skipLibCheck: true,
      module: "ESNext", moduleResolution: "Bundler", target: "ES2020", lib: ["ES2020", "DOM", "DOM.Iterable"], types: [], jsx: "preserve",
    },
    files: ["Usage.vue"],
  }));
  execFileSync(process.execPath, [join(root, "node_modules/vue-tsc/bin/vue-tsc.js"), "-p", consumer], { stdio: "inherit" });
  console.log("ok   the README usage example compiles, template included");
  console.log(`PASS package: ${shipped.length} files, ESM only, vue external, ${exported.length} documented exports, typed under Bundler and NodeNext`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
