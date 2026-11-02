import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import {
  createSmileCaptureConfig,
  readSmileJob,
  type SmileConfig,
} from "./smileContract";
const script = readFileSync(
  new URL("./fixtures/smile-v12-contract.txt", import.meta.url),
  "utf8",
);
const verificationId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const jobId = `job_${"a".repeat(26)}`;
function fixture() {
  const frames: unknown[] = [];
  const listeners: ((event: { data: unknown }) => void)[] = [];
  const posted: unknown[] = [];
  const frame = {
    style: { cssText: "" },
    setAttribute: vi.fn(),
    remove: vi.fn(),
    contentWindow: { postMessage: (value: unknown) => posted.push(value) },
  };
  const window: {
    location: { search: string };
    addEventListener: (
      type: string,
      callback: (event: { data: unknown }) => void,
    ) => void;
    SmileIdentity?: (config: SmileConfig) => void;
  } = {
    location: { search: "" },
    addEventListener: (_type, callback) => listeners.push(callback),
  };
  runInNewContext(script, {
    URLSearchParams,
    window,
    document: {
      currentScript: {
        src: "https://cdn.usesmileid.com/inline/v12/js/script.min.js",
      },
      createElement: () => frame,
      body: { prepend: (value: unknown) => frames.push(value) },
      querySelector: () => frame,
    },
  });
  const submitted = vi.fn(),
    close = vi.fn(),
    error = vi.fn();
  let current = true;
  const config = createSmileCaptureConfig({
    token: "test-token",
    environment: "sandbox",
    partnerId: "123",
    origin: "https://gigwura.example",
    verificationId,
    userId,
    isCurrent: () => current,
    submitted,
    close,
    error,
  });
  return {
    config,
    frames,
    posted,
    submitted,
    close,
    error,
    start: (value = config) => window.SmileIdentity!(value),
    dispatch: (data: unknown) =>
      listeners.forEach((listener) => listener({ data })),
    stale: () => {
      current = false;
    },
  };
}
describe("Smile v12 capture contract against extracted SDK", () => {
  it("passes mandatory partner fields and creates the real wrapper iframe", () => {
    const f = fixture();
    f.start();
    expect(f.error).not.toHaveBeenCalled();
    expect(f.frames).toHaveLength(1);
    f.dispatch("SmileIdentity::ChildPageReady");
    const configuration = JSON.parse(f.posted[0] as string) as SmileConfig;
    expect(configuration.partner_details).toMatchObject({
      partner_id: "123",
      logo_url: "https://gigwura.example/icon-192.png",
    });
  });
  it.each(["logo_url", "partner_id"] as const)(
    "the SDK rejects a missing %s before capture",
    (key) => {
      const f = fixture();
      const incomplete = {
        ...f.config,
        partner_details: { ...f.config.partner_details },
      };
      delete (
        incomplete.partner_details as Partial<SmileConfig["partner_details"]>
      )[key];
      f.start(incomplete);
      expect(f.frames).toHaveLength(0);
      expect(f.error).toHaveBeenCalled();
      expect(f.close).toHaveBeenCalledOnce();
      expect(f.submitted).not.toHaveBeenCalled();
    },
  );
  it("onSuccess has no arguments; only onResult.value submits the pending job once", () => {
    const f = fixture(),
      notification = vi.fn();
    f.config.onSuccess = notification;
    f.start();
    f.dispatch("SmileIdentity::Success");
    expect(notification.mock.calls).toEqual([[]]);
    expect(f.submitted).not.toHaveBeenCalled();
    const result = {
      message: "SmileIdentity::Result",
      product: "biometric_kyc",
      payload: {
        job_id: jobId,
        partner_params: { job_ref: verificationId },
        user_id: userId,
      },
    };
    f.dispatch(result);
    f.dispatch(result);
    f.dispatch("SmileIdentity::Close");
    expect(f.submitted).toHaveBeenCalledExactlyOnceWith(jobId);
    expect(f.close).not.toHaveBeenCalled();
  });
  it.each([
    { product: "smartselfie", payload: { job_id: jobId } },
    { product: "biometric_kyc", payload: { job_id: "foreign-format" } },
    {
      product: "biometric_kyc",
      payload: { job_id: jobId, user_id: "foreign" },
    },
    {
      product: "biometric_kyc",
      payload: { job_id: jobId, job_ref: "foreign" },
    },
    {
      product: "biometric_kyc",
      payload: { job_id: jobId, partner_params: { job_ref: "foreign" } },
    },
    {
      product: "biometric_kyc",
      payload: { job_id: jobId, partner_params: { user_id: "foreign" } },
    },
    { product: "biometric_kyc", payload: undefined },
  ])("does not submit foreign or malformed result %j", (result) => {
    const f = fixture();
    f.start();
    f.dispatch({ message: "SmileIdentity::Result", ...result });
    expect(f.submitted).not.toHaveBeenCalled();
  });
  it("supports job_id-only payloads without inventing required provider fields", () =>
    expect(
      readSmileJob(
        {
          status: "success",
          product: "biometric_kyc",
          value: { job_id: jobId },
        },
        { verificationId, userId },
      ),
    ).toBe(jobId));
  it("abandonment fires once for v12's onClose plus cancelled envelope", () => {
    const f = fixture();
    f.start();
    f.dispatch("SmileIdentity::Close");
    expect(f.close).toHaveBeenCalledOnce();
    expect(f.submitted).not.toHaveBeenCalled();
  });
  it("ignores events from an old SDK capture instance", () => {
    const f = fixture();
    f.start();
    f.stale();
    f.dispatch({
      message: "SmileIdentity::Result",
      product: "biometric_kyc",
      payload: { job_id: jobId },
    });
    f.dispatch("SmileIdentity::Close");
    expect(f.submitted).not.toHaveBeenCalled();
    expect(f.close).not.toHaveBeenCalled();
  });
});
