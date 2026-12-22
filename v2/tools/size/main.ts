// Measures the JavaScript that `npm run build` wrote to dist/ as it goes over
// the wire. Prints each .js file's gzipped and raw size and the total against
// the budget, and exits 1 when the total is over it or there is no bundle.
//
//   node tools/size/main.ts [--limit 250000]
import { parseArgs } from "node:util";
import { BUDGET_BYTES, checkBudget, measureBundle } from "./budget.ts";

const BUNDLE_DIR = "dist";

/** Reads --limit, or gives the budget when it is not set. */
function readLimit(): number {
  const { values } = parseArgs({ options: { limit: { type: "string" } } });
  if (values.limit === undefined) {
    return BUDGET_BYTES;
  }
  if (!/^[1-9]\d*$/.test(values.limit)) {
    throw new Error(
      `--limit must be a whole number of bytes above 0, got "${values.limit}"`,
    );
  }
  return Number(values.limit);
}

function printLine(gzip: number, raw: number, label: string): void {
  console.log(
    `${String(gzip).padStart(10)}  ${String(raw).padStart(10)}  ${label}`,
  );
}

try {
  const limit = readLimit();
  const bundle = measureBundle(BUNDLE_DIR);
  for (const file of bundle.files) {
    printLine(file.gzip, file.raw, file.path);
  }
  const used = ((100 * bundle.gzip) / limit).toFixed(1);
  printLine(
    bundle.gzip,
    bundle.raw,
    `total (gzip, raw), budget ${limit} bytes gzipped, ${used}% used`,
  );
  checkBudget(bundle.gzip, limit);
} catch (error) {
  console.error(`size: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
