import type { Database } from "@gigwura/db/supabase.types";
import { RealtimeLoadError } from "./loadError";

export type Table = "messages" | "notifications" | "milestones";
export type Row<T extends Table = Table> =
  Database["public"]["Tables"][T]["Row"];
export type Resource =
  { table: "messages" | "milestones"; id: string } | { table: "notifications" };
export type Status =
  "idle" | "loading" | "ready" | "reconnecting" | "signed_out" | "error";
export type Snapshot<T extends Table = Table> = {
  data: readonly Row<T>[];
  status: Status;
  error: "unavailable" | null;
};
export interface Transport {
  observeAuth(callback: (userId: string | null) => void): () => void;
  connect(
    resource: Resource,
    userId: string,
    change: (row: Row) => void,
    status: (connected: boolean) => void,
  ): () => Promise<void>;
  load(resource: Resource, userId: string, signal: AbortSignal): Promise<Row[]>;
}
export const idleSnapshot: Snapshot = { data: [], status: "idle", error: null };
const loadingSnapshot: Snapshot = { data: [], status: "loading", error: null };
const unavailableSnapshot: Snapshot = {
  data: [],
  status: "error",
  error: "unavailable",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const retryDelays = [1000, 3000, 10000] as const;

function keyOf(resource: Resource) {
  return resource.table === "notifications"
    ? resource.table
    : `${resource.table}:${resource.id.toLowerCase()}`;
}
function compare(a: Row, b: Row) {
  return (
    Date.parse(a.created_at) - Date.parse(b.created_at) ||
    (a.created_at.match(/\.(\d+)/)?.[1] ?? "")
      .padEnd(6, "0")
      .localeCompare(
        (b.created_at.match(/\.(\d+)/)?.[1] ?? "").padEnd(6, "0"),
      ) ||
    a.id.localeCompare(b.id)
  );
}
function merge(
  resource: Resource,
  rows: readonly Row[],
  changes: readonly Row[],
) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const row of changes) byId.set(row.id, row);
  const latest = [...byId.values()]
    .sort(compare)
    .slice(resource.table === "milestones" ? -1 : -50);
  return resource.table === "notifications" ? latest.reverse() : latest;
}
type Entry = {
  resource: Resource;
  listeners: Set<() => void>;
  snapshot: Snapshot;
  generation: number;
  disconnect: (() => Promise<void>) | undefined;
  request: AbortController | undefined;
  pending: Row[];
  connected: boolean;
  retries: number;
  retryTimer: ReturnType<typeof setTimeout> | undefined;
};

/** Retains only mounted resources and at most 50 rows per resource. */
export class RealtimeStore {
  private entries = new Map<string, Entry>();
  private closing = new Map<string, Promise<void>>();
  private userId: string | null | undefined;
  private stopAuth: (() => void) | undefined;
  constructor(private transport: Transport) {}

  view<T extends Table>(resource: Resource | null) {
    const valid =
      resource &&
      (resource.table === "notifications" || uuid.test(resource.id));
    const key = valid ? keyOf(resource) : null;
    const normalized =
      valid && resource.table !== "notifications"
        ? { ...resource, id: resource.id.toLowerCase() }
        : resource;
    return {
      getSnapshot: (): Snapshot<T> =>
        (key
          ? (this.entries.get(key)?.snapshot ?? loadingSnapshot)
          : resource
            ? unavailableSnapshot
            : idleSnapshot) as Snapshot<T>,
      getServerSnapshot: (): Snapshot<T> => idleSnapshot as Snapshot<T>,
      retry: () => {
        const entry = key ? this.entries.get(key) : undefined;
        if (!entry?.connected || entry.request || !this.userId) return;
        entry.retries = 0;
        void this.load(entry, this.userId, entry.generation);
      },
      subscribe: (listener: () => void) => {
        if (!key || !normalized) return () => {};
        let entry = this.entries.get(key);
        if (!entry) {
          entry = {
            resource: normalized,
            listeners: new Set(),
            snapshot: loadingSnapshot,
            generation: 0,
            disconnect: undefined,
            request: undefined,
            pending: [],
            connected: false,
            retries: 0,
            retryTimer: undefined,
          };
          this.entries.set(key, entry);
        }
        const notify = () => listener();
        entry.listeners.add(notify);
        if (!this.stopAuth)
          this.stopAuth = this.transport.observeAuth((id) => this.setUser(id));
        if (entry.listeners.size === 1 && this.userId !== undefined)
          this.restart(key, entry);
        let active = true;
        return () => {
          if (!active) return;
          active = false;
          entry.listeners.delete(notify);
          if (entry.listeners.size) return;
          this.stop(key, entry);
          this.entries.delete(key);
          if (!this.entries.size) {
            this.stopAuth?.();
            this.stopAuth = undefined;
            this.userId = undefined;
          }
        };
      },
    };
  }

  private publish(entry: Entry, snapshot: Snapshot) {
    entry.snapshot = snapshot;
    for (const listener of entry.listeners) listener();
  }
  private setUser(id: string | null) {
    if (this.userId === id) return;
    this.userId = id;
    for (const [key, entry] of this.entries) this.restart(key, entry);
  }
  private stop(key: string, entry: Entry) {
    entry.generation++;
    entry.connected = false;
    this.cancelRetry(entry);
    entry.request?.abort();
    entry.request = undefined;
    entry.pending = [];
    if (entry.disconnect) {
      const closing = entry.disconnect().catch(() => {});
      this.closing.set(key, closing);
      void closing.then(() => {
        if (this.closing.get(key) === closing) this.closing.delete(key);
      });
      entry.disconnect = undefined;
    }
  }
  private restart(key: string, entry: Entry) {
    this.stop(key, entry);
    const userId = this.userId,
      generation = entry.generation;
    this.publish(entry, {
      data: [],
      status: userId ? "loading" : "signed_out",
      error: null,
    });
    if (!userId) return;
    // Wait for old channels to leave, including StrictMode's unmount/remount.
    void (this.closing.get(key) ?? Promise.resolve())
      .then(() => {
        if (entry.generation !== generation || !entry.listeners.size) return;
        entry.disconnect = this.transport.connect(
          entry.resource,
          userId,
          (row) => {
            if (entry.generation !== generation) return;
            if (entry.request)
              entry.pending = merge(entry.resource, entry.pending, [row]);
            this.publish(entry, {
              ...entry.snapshot,
              data: merge(entry.resource, entry.snapshot.data, [row]),
            });
          },
          (connected) => {
            if (entry.generation !== generation) return;
            const wasConnected = entry.connected;
            entry.connected = connected;
            if (connected && !wasConnected) {
              entry.retries = 0;
              void this.load(entry, userId, generation);
            } else if (!connected) {
              this.cancelRetry(entry);
              entry.request?.abort();
              entry.request = undefined;
              this.publish(entry, {
                ...entry.snapshot,
                status: "reconnecting",
              });
            }
          },
        );
      })
      .catch(() => {
        if (entry.generation === generation)
          this.publish(entry, unavailableSnapshot);
      });
  }
  private cancelRetry(entry: Entry) {
    if (entry.retryTimer !== undefined) clearTimeout(entry.retryTimer);
    entry.retryTimer = undefined;
  }
  private async load(entry: Entry, userId: string, generation: number) {
    this.cancelRetry(entry);
    entry.request?.abort();
    const request = new AbortController();
    entry.request = request;
    entry.pending = [];
    try {
      // SUBSCRIBED precedes SELECT. Events received during SELECT win over its snapshot.
      const rows = await this.transport.load(
        entry.resource,
        userId,
        request.signal,
      );
      if (request.signal.aborted || entry.generation !== generation) return;
      this.publish(entry, {
        data: merge(entry.resource, rows, entry.pending),
        status: "ready",
        error: null,
      });
    } catch (error) {
      if (request.signal.aborted || entry.generation !== generation) return;
      this.publish(entry, {
        ...entry.snapshot,
        status: "error",
        error: "unavailable",
      });
      const delay = retryDelays[entry.retries];
      if (
        error instanceof RealtimeLoadError &&
        error.retryable &&
        delay !== undefined &&
        entry.connected &&
        entry.generation === generation &&
        entry.listeners.size
      ) {
        entry.retries++;
        entry.retryTimer = setTimeout(() => {
          entry.retryTimer = undefined;
          if (
            entry.connected &&
            entry.generation === generation &&
            entry.listeners.size
          )
            void this.load(entry, userId, generation);
        }, delay);
      }
    } finally {
      if (entry.request === request) {
        entry.request = undefined;
        entry.pending = [];
      }
    }
  }
}
