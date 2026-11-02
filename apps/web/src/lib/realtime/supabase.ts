import {
  REALTIME_SUBSCRIBE_STATES,
  type SupabaseClient,
} from "@supabase/supabase-js";
import type { Database } from "@gigwura/db/supabase.types";
import type { Resource, Row, Transport } from "./store";
import { RealtimeLoadError } from "./loadError";

export function supabaseTransport(client: SupabaseClient<Database>): Transport {
  function filter(resource: Resource, userId: string) {
    return resource.table === "messages"
      ? (["conversation_id", resource.id] as const)
      : resource.table === "milestones"
        ? (["id", resource.id] as const)
        : (["user_id", userId] as const);
  }
  return {
    observeAuth(callback) {
      let active = true;
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        if (active) callback(session?.user.id ?? null);
      });
      return () => {
        active = false;
        data.subscription.unsubscribe();
      };
    },
    connect(resource, userId, change, status) {
      const [column, id] = filter(resource, userId);
      const channel = client.channel(`gigwura:${resource.table}:${id}`, {
        config: { postgres_changes_options: { wait: true } },
      });
      // DELETE payloads are not a reliable filtered, RLS-authorized row feed.
      for (const event of ["INSERT", "UPDATE"] as const) {
        channel.on(
          "postgres_changes",
          {
            event,
            schema: "public",
            table: resource.table,
            filter: `${column}=eq.${id}`,
          },
          (payload) => {
            const row = payload.new as Row;
            if (column in row && row[column as keyof Row] === id) change(row);
          },
        );
      }
      channel.subscribe((state) =>
        status(state === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED),
      );
      return async () => {
        await client.removeChannel(channel);
      };
    },
    async load(resource, userId, signal) {
      const query =
        resource.table === "messages"
          ? client
              .from("messages")
              .select("*")
              .eq("conversation_id", resource.id)
          : resource.table === "milestones"
            ? client.from("milestones").select("*").eq("id", resource.id)
            : client.from("notifications").select("*").eq("user_id", userId);
      const { data, error, status } = await query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(resource.table === "milestones" ? 1 : 50)
        .abortSignal(signal);
      if (error) throw new RealtimeLoadError(status, error.code);
      return data;
    },
  };
}
