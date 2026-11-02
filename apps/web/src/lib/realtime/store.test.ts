import { expect, it, vi } from "vitest";
import {
  RealtimeStore,
  type Transport,
  type Row,
  type Resource,
} from "./store";
const id = "550e8400-e29b-41d4-a716-446655440000";
const otherId = "550e8400-e29b-41d4-a716-446655440001";
function message(n: number, body = String(n)): Row<"messages"> {
  return {
    id: String(n).padStart(4, "0"),
    created_at: `2026-11-02T12:00:00.${String(n).padStart(6, "0")}+00:00`,
    conversation_id: id,
    sender_id: id,
    body,
    attachments: [],
    masked: false,
    system: null,
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}
function setup() {
  let auth!: (id: string | null) => void;
  const connections: {
    resource: Resource;
    userId: string;
    change: (row: Row) => void;
    status: (value: boolean) => void;
    disconnect: ReturnType<typeof vi.fn>;
  }[] = [];
  const load = vi.fn<Transport["load"]>().mockResolvedValue([]),
    stopAuth = vi.fn();
  const transport: Transport = {
    observeAuth: vi.fn<Transport["observeAuth"]>((callback) => {
      auth = callback;
      return stopAuth;
    }),
    load,
    connect: vi.fn<Transport["connect"]>((resource, userId, change, status) => {
      const disconnect = vi.fn(() => Promise.resolve());
      connections.push({ resource, userId, change, status, disconnect });
      return disconnect;
    }),
  };
  const store = new RealtimeStore(transport);
  return {
    store,
    transport,
    connections,
    load,
    stopAuth,
    auth: (id: string | null) => auth(id),
  };
}
it("shares one channel and one SELECT across consumers, with reference-counted cleanup", async () => {
  const s = setup(),
    view = s.store.view<"messages">({ table: "messages", id });
  const a = view.subscribe(vi.fn()),
    b = view.subscribe(vi.fn());
  s.auth(id);
  await flush();
  expect(s.connections).toHaveLength(1);
  expect(s.load).not.toHaveBeenCalled();
  s.connections[0]!.status(true);
  await flush();
  expect(s.load).toHaveBeenCalledTimes(1);
  a();
  expect(s.connections[0]!.disconnect).not.toHaveBeenCalled();
  b();
  expect(s.connections[0]!.disconnect).toHaveBeenCalledTimes(1);
  expect(s.stopAuth).toHaveBeenCalledTimes(1);
  expect(view.getSnapshot().data).toEqual([]);
});
it("closes the subscribe/SELECT race, deduplicates and retains only the latest 50", async () => {
  const s = setup(),
    query = deferred<Row[]>(),
    view = s.store.view<"messages">({ table: "messages", id });
  s.load.mockReturnValueOnce(query.promise);
  const stop = view.subscribe(vi.fn());
  s.auth(id);
  await flush();
  const connection = s.connections[0]!;
  connection.status(true);
  connection.change(message(50, "updated while SELECT was pending"));
  connection.change(message(51));
  query.resolve(Array.from({ length: 51 }, (_, i) => message(i)));
  await flush();
  expect(view.getSnapshot().status).toBe("ready");
  expect(view.getSnapshot().data).toHaveLength(50);
  expect(view.getSnapshot().data[0]!.id).toBe("0002");
  expect(view.getSnapshot().data.at(-2)!.body).toBe(
    "updated while SELECT was pending",
  );
  connection.change(message(51));
  expect(view.getSnapshot().data).toHaveLength(50);
  expect(s.load).toHaveBeenCalledTimes(1);
  stop();
});
it("refetches on reconnect to recover events missed offline", async () => {
  const s = setup(),
    view = s.store.view<"messages">({ table: "messages", id });
  s.load
    .mockResolvedValueOnce([message(1)])
    .mockResolvedValueOnce([message(1), message(2)]);
  const stop = view.subscribe(vi.fn());
  s.auth(id);
  await flush();
  const connection = s.connections[0]!;
  connection.status(true);
  await flush();
  connection.status(false);
  expect(view.getSnapshot().status).toBe("reconnecting");
  connection.status(true);
  await flush();
  expect(view.getSnapshot().data.map((row) => row.id)).toEqual([
    "0001",
    "0002",
  ]);
  expect(s.load).toHaveBeenCalledTimes(2);
  stop();
});
it("immediately clears private rows on user change and ignores old requests and events", async () => {
  const s = setup(),
    query = deferred<Row[]>(),
    view = s.store.view<"messages">({ table: "messages", id });
  s.load.mockReturnValueOnce(query.promise);
  const stop = view.subscribe(vi.fn());
  s.auth(id);
  await flush();
  const old = s.connections[0]!;
  old.status(true);
  old.change(message(1));
  s.auth(otherId);
  expect(view.getSnapshot().data).toEqual([]);
  expect(s.load.mock.calls[0]![2].aborted).toBe(true);
  query.resolve([message(1)]);
  old.change(message(2));
  await flush();
  expect(view.getSnapshot().data).toEqual([]);
  expect(s.connections[1]!.userId).toBe(otherId);
  s.connections[1]!.status(true);
  await flush();
  s.connections[1]!.change(message(3));
  s.auth(null);
  expect(view.getSnapshot()).toEqual({
    data: [],
    status: "signed_out",
    error: null,
  });
  s.connections[1]!.change(message(4));
  expect(view.getSnapshot().data).toEqual([]);
  stop();
});
it("waits for teardown before a StrictMode remount and canonicalizes IDs", async () => {
  const s = setup(),
    closed = deferred<void>(),
    view = s.store.view<"messages">({
      table: "messages",
      id: id.toUpperCase(),
    });
  const stop = view.subscribe(vi.fn());
  s.auth(id);
  await flush();
  expect(s.connections[0]!.resource).toEqual({ table: "messages", id });
  s.connections[0]!.disconnect.mockReturnValueOnce(closed.promise);
  stop();
  const stopAgain = s.store.view({ table: "messages", id }).subscribe(vi.fn());
  s.auth(id);
  await flush();
  expect(s.connections).toHaveLength(1);
  closed.resolve();
  await flush();
  expect(s.connections).toHaveLength(2);
  stopAgain();
});
it("an ID change exposes an empty snapshot and unsubscribes the old conversation", async () => {
  const s = setup(),
    first = s.store.view({ table: "messages", id });
  const stopFirst = first.subscribe(vi.fn());
  s.auth(id);
  await flush();
  s.connections[0]!.change(message(1));
  const second = s.store.view({ table: "messages", id: otherId });
  expect(second.getSnapshot().data).toEqual([]);
  stopFirst();
  const stopSecond = second.subscribe(vi.fn());
  s.auth(id);
  await flush();
  expect(s.connections[0]!.disconnect).toHaveBeenCalledTimes(1);
  s.connections[0]!.change(message(2));
  expect(second.getSnapshot().data).toEqual([]);
  stopSecond();
});
it("updates notification read state and milestone funding state without another SELECT", async () => {
  const s = setup(),
    notifications = s.store.view<"notifications">({ table: "notifications" }),
    milestone = s.store.view<"milestones">({ table: "milestones", id });
  const a = notifications.subscribe(vi.fn()),
    b = milestone.subscribe(vi.fn());
  s.auth(id);
  await flush();
  s.connections.forEach((c) => c.status(true));
  await flush();
  const notice: Row<"notifications"> = {
    id,
    user_id: id,
    created_at: "2026-11-02T12:00:00Z",
    read_at: null,
    type: "milestone_funded",
    title_key: "x",
    body_key: "x",
    href: null,
    params: {},
  };
  s.connections[0]!.change(notice);
  s.connections[0]!.change({ ...notice, read_at: "2026-11-02T13:00:00Z" });
  expect(notifications.getSnapshot().data[0]!.read_at).not.toBeNull();
  const row = {
    id,
    created_at: notice.created_at,
    state: "funded",
  } as Row<"milestones">;
  s.connections[1]!.change(row);
  expect(milestone.getSnapshot().data[0]!.state).toBe("funded");
  expect(s.load).toHaveBeenCalledTimes(2);
  a();
  b();
});
it("does not subscribe without a valid ID, during SSR, or when signed out", async () => {
  const s = setup();
  expect(s.store.view(null).getSnapshot().status).toBe("idle");
  const invalid = s.store.view({ table: "messages", id: "not-a-uuid" });
  invalid.subscribe(vi.fn());
  expect(invalid.getSnapshot().status).toBe("error");
  const view = s.store.view({ table: "messages", id });
  expect(view.getServerSnapshot().data).toEqual([]);
  const stop = view.subscribe(vi.fn());
  s.auth(null);
  await flush();
  expect(s.connections).toHaveLength(0);
  stop();
});
it("reports load errors without leaking server messages and recovers on reconnect", async () => {
  const s = setup(),
    view = s.store.view({ table: "messages", id });
  s.load.mockRejectedValueOnce(new Error("private server detail"));
  const stop = view.subscribe(vi.fn());
  s.auth(id);
  await flush();
  s.connections[0]!.status(true);
  await flush();
  expect(view.getSnapshot()).toEqual({
    data: [],
    status: "error",
    error: "unavailable",
  });
  s.connections[0]!.status(true);
  await flush();
  expect(view.getSnapshot().status).toBe("ready");
  stop();
});
