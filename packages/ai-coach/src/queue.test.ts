import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CLIP_ANALYSIS_TIMEOUT_MS, InMemoryJobQueue, JobTimeoutError } from "./index";

describe("in-memory job queue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs up to the configured concurrency and drains queued work", async () => {
    const queue = new InMemoryJobQueue({ concurrency: 2 });
    const done = () => new Promise<string>((resolve) => setTimeout(() => resolve("done"), 10));
    const first = queue.enqueue("clip_analysis", null, done);
    const second = queue.enqueue("clip_analysis", null, done);
    const third = queue.enqueue("clip_analysis", "payload", (payload) => payload);
    expect(queue.getJob("missing")).toBeUndefined();
    expect(queue.getJob(first)?.status).toBe("running");
    expect(queue.getJob(second)?.status).toBe("running");
    expect(queue.getJob(third)?.status).toBe("queued");
    await vi.advanceTimersByTimeAsync(10);
    expect(queue.getJob(first)).toMatchObject({ status: "completed", result: "done" });
    expect(queue.getJob(third)).toMatchObject({ status: "completed", result: "payload" });
  });

  it("captures handler failures and rejects invalid configuration", async () => {
    expect(() => new InMemoryJobQueue({ concurrency: 0 })).toThrow(RangeError);
    const queue = new InMemoryJobQueue();
    const error = new Error("handler failed");
    expect(() => queue.enqueue("clip_analysis", null, () => null, { timeoutMs: 0 })).toThrow(RangeError);
    const id = queue.enqueue("clip_analysis", null, () => { throw error; });
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.getJob(id)).toMatchObject({ status: "failed", error });
  });

  it("aborts at the clip deadline, drains the next job and ignores late results", async () => {
    const queue = new InMemoryJobQueue();
    const signalSpy = vi.fn<(signal: AbortSignal) => void>();
    let finish: (result: string) => void = () => {};
    const blocked = new Promise<string>((resolve) => { finish = resolve; });
    const first = queue.enqueue("clip_analysis", null, (_, signal) => {
      signalSpy(signal);
      return blocked;
    }, { timeoutMs: DEFAULT_CLIP_ANALYSIS_TIMEOUT_MS + 1 });
    const next = queue.enqueue("clip_analysis", null, () => "next");
    await vi.advanceTimersByTimeAsync(DEFAULT_CLIP_ANALYSIS_TIMEOUT_MS - 1);
    expect(queue.getJob(first)?.status).toBe("running");
    await vi.advanceTimersByTimeAsync(1);
    expect(signalSpy.mock.calls[0][0].aborted).toBe(true);
    expect(queue.getJob(first)).toMatchObject({ status: "timed_out", error: expect.any(JobTimeoutError) });
    expect(queue.getJob(next)?.status).toBe("completed");
    finish("too late");
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.getJob(first)?.result).toBeUndefined();
  });
});
