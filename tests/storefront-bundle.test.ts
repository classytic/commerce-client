import { fileURLToPath } from "node:url";
import { build, type Metafile } from "esbuild";
import { beforeAll, expect, it } from "vitest";

const entries = ["storefront/client", "merchant/client", "shopper/login"];
let graph: Metafile;

// Share resolution across all three entries. Inspect even imports removed by tree shaking.
beforeAll(async () => {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL("../", import.meta.url)),
    entryPoints: entries.map((entry) => `src/${entry}.ts`),
    outbase: "src",
    outdir: "bundles",
    bundle: true,
    write: false,
    platform: "browser",
    format: "esm",
    treeShaking: true,
    minify: true,
    metafile: true,
  });
  graph = result.metafile;
}, 20_000);

it("excludes React, Next, server kernels and the ERP SDK from every browser entry", () => {
  const inputs = Object.keys(graph.inputs).map((path) => path.replace(/\\/g, "/"));
  expect(
    inputs.filter((path) =>
      /node_modules\/(?:react(?:-dom)?|next|@tanstack|@spinekit|@classytic\/(?:commerce-sdk|catalog|order|revenue|mongokit))\//.test(
        path,
      ),
    ),
  ).toEqual([]);
  expect(
    inputs.filter((path) =>
      /\/(?:catalog|sales)\/api\/|core\/api-handler/.test(path),
    ),
  ).toEqual([]);
});

it.each(entries)("emits a standalone browser bundle for %s", (entry) => {
  const output = graph.outputs[`bundles/${entry}.js`];
  expect(output?.entryPoint).toBe(`src/${entry}.ts`);
  expect(Object.keys(output.inputs).length).toBeGreaterThan(3);
  expect(output.bytes).toBeGreaterThan(0);
});
