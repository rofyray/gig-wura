import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import process from "node:process";

// Source-only deployment archives have no Git metadata. Hooks belong to local
// checkouts; CI runs the same lint/copy checks explicitly.
if (!process.env.CI && !process.env.VERCEL && existsSync(".git")) {
  execFileSync("lefthook", ["install"], { stdio: "inherit" });
}
