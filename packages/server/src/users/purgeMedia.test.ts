import { expect, it, vi } from "vitest";
import { removeOwnedMedia } from "./purgeMedia";
it("drains only selected owned folders and handles nested media", async () => {
  const files = new Set([
    "service-a/photo.webp",
    "service-a/nested/thumb.webp",
    "other-service/private.webp",
  ]);
  const remove = vi.fn((_bucket: string, paths: string[]) => {
    for (const path of paths) files.delete(path);
    return Promise.resolve();
  });
  const list = vi.fn((_bucket: string, prefix: string) => {
    const immediate = new Map<string, { name: string; id: string | null }>();
    for (const file of files) {
      if (!file.startsWith(prefix + "/")) continue;
      const tail = file.slice(prefix.length + 1),
        name = tail.split("/")[0]!;
      immediate.set(name, { name, id: tail.includes("/") ? null : file });
    }
    return Promise.resolve([...immediate.values()]);
  });
  await removeOwnedMedia([{ bucket: "service-media", prefix: "service-a" }], {
    list,
    remove,
  });
  expect([...files]).toEqual(["other-service/private.webp"]);
  expect(remove).toHaveBeenCalledTimes(2);
});
it("refuses storage listing names that can escape an owned prefix", async () => {
  const remove = vi.fn(() => Promise.resolve());
  await expect(
    removeOwnedMedia([{ bucket: "avatars", prefix: "owner" }], {
      list: () => Promise.resolve([{ name: "../other", id: "object" }]),
      remove,
    }),
  ).rejects.toThrow("Invalid owned media");
  expect(remove).not.toHaveBeenCalled();
});
