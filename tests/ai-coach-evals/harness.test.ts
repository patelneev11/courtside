import { expect, it } from "vitest";
import { evalCases } from "./cases";
import type { EvalCase, EvalResult, EvalSuiteSummary } from "./types";

async function runEvals(cases: readonly EvalCase[]): Promise<EvalSuiteSummary> {
  const results: EvalResult[] = [];
  for (const { id, run } of cases) {
    try {
      await run();
      results.push({ id, passed: true });
    } catch (error) {
      results.push({ id, passed: false, error: String(error) });
    }
  }
  const failed = results.filter((result) => !result.passed).length;
  return { total: results.length, passed: results.length - failed, failed, results };
}

it("passes all fixed AI Coach eval cases", async () => {
  const summary = await runEvals(evalCases);
  expect(summary.total).toBeGreaterThan(0);
  expect(summary.results.filter((result) => !result.passed)).toEqual([]);
  expect(summary.passed).toBe(summary.total);
});
