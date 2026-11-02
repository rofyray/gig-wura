import { afterEach, expect, it, vi } from "vitest";
import {
  CheckoutController,
  type CheckoutDependencies,
  type CheckoutState,
} from "./checkout-controller";
afterEach(() => vi.useRealTimers());
function fixture() {
  const states: CheckoutState[] = [];
  const dependencies: CheckoutDependencies = {
    initialize: vi.fn(() =>
      Promise.resolve({ reference: "ref", accessCode: "code" }),
    ),
    cancel: vi.fn(() => Promise.resolve()),
    status: vi.fn(() =>
      Promise.resolve({
        paymentStatus: "pending",
        milestoneState: "funding_pending",
        fundingApplied: false,
        refundStatus: null,
      }),
    ),
    subscribe: vi.fn(() => () => undefined),
    popup: vi.fn(() => Promise.resolve()),
    changed: (state) => states.push(state),
  };
  return {
    states,
    dependencies,
    controller: new CheckoutController(dependencies),
  };
}
it("recognizes a webhook-completed payment before opening the popup", async () => {
  const f = fixture();
  f.dependencies.status = vi.fn(() =>
    Promise.resolve({
      paymentStatus: "success",
      milestoneState: "funded",
      fundingApplied: true,
      refundStatus: null,
    }),
  );
  await f.controller.start("milestone");
  expect(f.states.at(-1)).toBe("funded");
  expect(f.dependencies.popup).not.toHaveBeenCalled();
  f.controller.dispose();
});
it("provider success is only confirming until server evidence arrives; after three minutes it stays pending", async () => {
  vi.useFakeTimers();
  const f = fixture();
  f.dependencies.popup = vi.fn<CheckoutDependencies["popup"]>(
    (_code, callbacks) => {
      callbacks.onSuccess();
      return Promise.resolve();
    },
  );
  await f.controller.start("milestone");
  expect(f.states.at(-1)).toBe("confirming");
  await vi.advanceTimersByTimeAsync(180000);
  expect(f.states.at(-1)).toBe("still_confirming");
  await f.controller.start("milestone");
  expect(f.dependencies.initialize).toHaveBeenCalledTimes(1);
  f.controller.dispose();
});
it("cancellation is recorded before retry initializes a new attempt", async () => {
  const f = fixture();
  f.dependencies.cancel = vi.fn(() => {
    f.dependencies.status = vi.fn(() =>
      Promise.resolve({
        paymentStatus: "abandoned",
        milestoneState: "awaiting_funding",
        fundingApplied: false,
        refundStatus: null,
      }),
    );
    return Promise.resolve();
  });
  f.dependencies.popup = vi.fn<CheckoutDependencies["popup"]>(
    (_code, callbacks) => {
      callbacks.onCancel();
      return Promise.resolve();
    },
  );
  await f.controller.start("milestone");
  await Promise.resolve();
  expect(f.states.at(-1)).toBe("cancelled");
  await f.controller.start("milestone");
  expect(f.dependencies.initialize).toHaveBeenCalledTimes(2);
  expect(f.dependencies.cancel).toHaveBeenCalled();
  f.controller.dispose();
});
it("a concurrent webhook wins over popup cancellation", async () => {
  const f = fixture();
  f.dependencies.cancel = vi.fn(() => {
    f.dependencies.status = vi.fn(() =>
      Promise.resolve({
        paymentStatus: "success",
        milestoneState: "funded",
        fundingApplied: true,
        refundStatus: null,
      }),
    );
    return Promise.resolve();
  });
  f.dependencies.popup = vi.fn<CheckoutDependencies["popup"]>(
    (_code, callbacks) => {
      callbacks.onCancel();
      return Promise.resolve();
    },
  );
  await f.controller.start("milestone");
  await vi.waitFor(() => expect(f.states.at(-1)).toBe("funded"));
  f.controller.dispose();
});
