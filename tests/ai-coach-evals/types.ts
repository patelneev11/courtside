export interface EvalCase {
  id: string;
  run: () => void | Promise<void>;
}

export type EvalResult = { id: string } & (
  | { passed: true }
  | { passed: false; error: string }
);

export interface EvalSuiteSummary {
  total: number;
  passed: number;
  failed: number;
  results: EvalResult[];
}
