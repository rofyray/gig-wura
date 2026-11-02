export type CheckoutState =
  | "idle"
  | "initializing"
  | "in_popup"
  | "confirming"
  | "funded"
  | "failed"
  | "cancelled"
  | "still_confirming"
  | "review";
export type FundingStatus = {
  paymentStatus: string;
  milestoneState: string;
  fundingApplied: boolean;
  refundStatus: string | null;
};
export type CheckoutDependencies = {
  initialize: (
    milestoneId: string,
  ) => Promise<{ accessCode: string; reference: string }>;
  cancel: (reference: string) => Promise<void>;
  status: (reference: string) => Promise<FundingStatus | null>;
  subscribe: (milestoneId: string, onChange: () => void) => () => void;
  popup: (
    accessCode: string,
    callbacks: {
      onSuccess: () => void;
      onCancel: () => void;
      onError: () => void;
    },
  ) => Promise<void>;
  changed: (state: CheckoutState) => void;
};
/** Browser callbacks are hints. Only the authenticated server status can mark funding complete. */
export class CheckoutController {
  private generation = 0;
  private state: CheckoutState = "idle";
  private interval: ReturnType<typeof setInterval> | undefined;
  private slow: ReturnType<typeof setTimeout> | undefined;
  private unsubscribe: (() => void) | undefined;
  private polling = false;
  private reference: string | undefined;
  constructor(private readonly dependencies: CheckoutDependencies) {}
  private transition(state: CheckoutState) {
    this.state = state;
    this.dependencies.changed(state);
  }
  private clear() {
    if (this.interval) clearInterval(this.interval);
    if (this.slow) clearTimeout(this.slow);
    this.unsubscribe?.();
    this.interval = undefined;
    this.slow = undefined;
    this.unsubscribe = undefined;
  }
  dispose() {
    this.generation++;
    this.clear();
  }
  async start(milestoneId: string) {
    if (
      [
        "initializing",
        "in_popup",
        "confirming",
        "still_confirming",
        "funded",
        "review",
      ].includes(this.state)
    )
      return;
    this.clear();
    const generation = ++this.generation;
    this.transition("initializing");
    try {
      const initialized = await this.dependencies.initialize(milestoneId);
      if (generation !== this.generation) return;
      this.reference = initialized.reference;
      const poll = async () => {
        if (this.polling || generation !== this.generation) return;
        this.polling = true;
        try {
          const result = await this.dependencies.status(initialized.reference);
          if (generation !== this.generation) return;
          if (
            result?.fundingApplied === true &&
            result.paymentStatus === "success" &&
            [
              "funded",
              "submitted",
              "revision_requested",
              "approved",
              "released",
            ].includes(result.milestoneState)
          ) {
            this.clear();
            this.transition("funded");
          } else if (
            result?.paymentStatus === "success" &&
            !result.fundingApplied
          ) {
            this.clear();
            this.transition("review");
          } else if (
            result &&
            ["failed", "abandoned", "reversed"].includes(
              result.paymentStatus,
            ) &&
            this.state !== "cancelled"
          ) {
            this.clear();
            this.transition("failed");
          }
        } catch {
          /* Retry the authenticated status request; never infer a financial result. */
        } finally {
          this.polling = false;
        }
      };
      this.unsubscribe = this.dependencies.subscribe(milestoneId, () => {
        void poll();
      });
      this.interval = setInterval(() => {
        void poll();
      }, 3000);
      this.slow = setTimeout(() => {
        if (
          generation === this.generation &&
          !["funded", "failed", "cancelled"].includes(this.state)
        )
          this.transition("still_confirming");
      }, 180000);
      await poll();
      if (
        ["funded", "failed", "review"].includes(this.state) ||
        generation !== this.generation
      )
        return;
      this.transition("in_popup");
      await this.dependencies.popup(initialized.accessCode, {
        onSuccess: () => {
          if (generation !== this.generation || this.state === "funded") return;
          this.transition("confirming");
          void poll();
        },
        onCancel: () => {
          if (generation !== this.generation || this.state === "funded") return;
          void this.cancel(generation);
        },
        onError: () => {
          if (generation !== this.generation || this.state === "funded") return;
          this.transition("confirming");
          void poll();
        },
      });
    } catch {
      if (generation === this.generation) {
        this.clear();
        this.transition("failed");
      }
    }
  }
  private async cancel(generation: number) {
    try {
      if (this.reference) {
        await this.dependencies.cancel(this.reference);
        const status = await this.dependencies.status(this.reference);
        if (generation !== this.generation) return;
        if (
          status?.fundingApplied === true &&
          status.paymentStatus === "success" &&
          [
            "funded",
            "submitted",
            "revision_requested",
            "approved",
            "released",
          ].includes(status.milestoneState)
        ) {
          this.clear();
          this.transition("funded");
          return;
        }
        if (status?.paymentStatus === "success") {
          this.clear();
          this.transition("review");
          return;
        }
        if (
          !status ||
          ["pending", "initialized"].includes(status.paymentStatus)
        ) {
          this.transition("confirming");
          return;
        }
      }
      if (generation !== this.generation || this.state === "funded") return;
      this.clear();
      this.transition("cancelled");
    } catch {
      if (generation === this.generation) this.transition("confirming");
    }
  }
}
