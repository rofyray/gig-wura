import { expect, it } from "vitest";
import { mergeMessages, type MessageRow } from "./history";
const message = (index: number): MessageRow => ({
  id: String(index).padStart(3, "0"),
  senderId: "other",
  body: `Received ${index}`,
  masked: false,
  attachments: [],
  system: null,
  createdAt: new Date(index * 1000),
});
it("retains received rows beyond rolling realtime windows and merges paginated history without duplicates", () => {
  let received: MessageRow[] = [];
  for (let index = 1; index <= 65; index++) {
    const window = Array.from({ length: Math.min(index, 50) }, (_, i) =>
      message(Math.max(1, index - 49) + i),
    );
    received = mergeMessages(received, window);
  }
  const rows = mergeMessages([message(0)], received, [message(65)]);
  expect(rows).toHaveLength(66);
  expect(rows.map((row) => row.body)).toEqual(
    Array.from({ length: 66 }, (_, i) => `Received ${i}`),
  );
  expect(
    mergeMessages(rows, [
      { ...message(1), body: "Updated delivery message" },
    ])[1]!.body,
  ).toBe("Updated delivery message");
});
