import { expect, it, vi } from "vitest";
import {
  REALTIME_SUBSCRIBE_STATES,
  type SupabaseClient,
} from "@supabase/supabase-js";
import type { Database } from "@gigwura/db/supabase.types";
import { supabaseTransport } from "./supabase";

it("waits for replication readiness, filters INSERT/UPDATE and removes only its channel", async () => {
  let state!: (state: REALTIME_SUBSCRIBE_STATES) => void;
  const channel = {
    on: vi.fn(),
    subscribe: vi.fn((callback: typeof state) => {
      state = callback;
    }),
  };
  const client = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(() => Promise.resolve("ok")),
  };
  const status = vi.fn();
  const stop = supabaseTransport(
    client as unknown as SupabaseClient<Database>,
  ).connect({ table: "messages", id: "conversation" }, "user", vi.fn(), status);
  expect(client.channel).toHaveBeenCalledWith("gigwura:messages:conversation", {
    config: { postgres_changes_options: { wait: true } },
  });
  expect(channel.on).toHaveBeenCalledTimes(3);
  expect(channel.on).toHaveBeenNthCalledWith(
    1,
    "postgres_changes",
    {
      event: "INSERT",
      schema: "public",
      table: "messages",
      filter: "conversation_id=eq.conversation",
    },
    expect.any(Function),
  );
  expect(channel.on).toHaveBeenNthCalledWith(
    2,
    "postgres_changes",
    {
      event: "UPDATE",
      schema: "public",
      table: "messages",
      filter: "conversation_id=eq.conversation",
    },
    expect.any(Function),
  );
  const system = channel.on.mock.calls.find(
    ([event]) => event === "system",
  )?.[2] as (payload: unknown) => void;
  system({ extension: "postgres_changes", status: "ok" });
  expect(status).not.toHaveBeenCalled();
  state(REALTIME_SUBSCRIBE_STATES.SUBSCRIBED);
  expect(status).toHaveBeenLastCalledWith(true);
  state(REALTIME_SUBSCRIBE_STATES.CLOSED);
  status.mockClear();
  state(REALTIME_SUBSCRIBE_STATES.SUBSCRIBED);
  expect(status).not.toHaveBeenCalled();
  system({ extension: "system", status: "ok" });
  expect(status).not.toHaveBeenCalled();
  system({ extension: "postgres_changes", status: "ok" });
  expect(status).toHaveBeenLastCalledWith(true);
  system({ extension: "postgres_changes", status: "error" });
  expect(status).toHaveBeenLastCalledWith(false);
  system({ extension: "postgres_changes", status: "ok" });
  expect(status).toHaveBeenLastCalledWith(true);
  state(REALTIME_SUBSCRIBE_STATES.CHANNEL_ERROR);
  expect(status).toHaveBeenLastCalledWith(false);
  state(REALTIME_SUBSCRIBE_STATES.SUBSCRIBED);
  expect(status).toHaveBeenLastCalledWith(false);
  system({ extension: "postgres_changes", status: "ok" });
  expect(status).toHaveBeenLastCalledWith(true);
  await stop();
  expect(client.removeChannel).toHaveBeenCalledExactlyOnceWith(channel);
});
