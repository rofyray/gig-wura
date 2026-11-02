import { it, expect } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findBundleSecrets } from "./check-bundle-secrets";
it("finds a nested client credential canary without exposing its value", async () => {
  const directory = await mkdtemp(join(tmpdir(), "gigwura-bundle-"));
  try {
    await mkdir(join(directory, "chunks"));
    const file = join(directory, "chunks", "client.js");
    await writeFile(file, 'const credential="test-only-secret-canary-1234";');
    expect(
      await findBundleSecrets(directory, ["test-only-secret-canary-1234"]),
    ).toEqual([file]);
    expect(
      await findBundleSecrets(directory, ["different-secret-canary-5678"]),
    ).toEqual([]);
  } finally {
    await rm(directory, { recursive: true });
  }
});
