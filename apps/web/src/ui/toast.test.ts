import { afterEach, describe, expect, it, vi } from "vitest";
import { createToastQueue } from "./toast";
afterEach(() => vi.useRealTimers());
describe("toast queue policy", () => {
  it("shows at most three and promotes queued messages when one is dismissed", () => {
    const queue = createToastQueue();
    const keys = ["first", "second", "third", "fourth"].map((title) =>
      queue.add({ title }),
    );
    expect(queue.visibleToasts.map((toast) => toast.content.title)).toEqual([
      "fourth",
      "third",
      "second",
    ]);
    queue.close(keys[3]!);
    expect(queue.visibleToasts.map((toast) => toast.content.title)).toEqual([
      "third",
      "second",
      "first",
    ]);
    queue.clear();
    expect(queue.visibleToasts).toEqual([]);
  });
  it("keeps outcomes until explicit dismissal by default", () => {
    vi.useFakeTimers();
    const queue = createToastQueue();
    const onClose = vi.fn();
    const key = queue.add({ title: "Saved" }, { onClose });
    queue.resumeAll();
    vi.advanceTimersByTime(60000);
    expect(queue.visibleToasts).toHaveLength(1);
    queue.close(key);
    expect(onClose).toHaveBeenCalledOnce();
    expect(queue.visibleToasts).toEqual([]);
  });
});
