import { bus } from "./eventBus";
import { supabase, isCloudEnabled } from "@/lib/supabase/client";

const CHANNEL = "constructpm:bus";
export const SELF = `tab_${Math.random().toString(36).slice(2, 10)}`;

let bcChannel = null;
let supabaseChannel = null;

export function initBroadcast() {
  // Same-machine cross-tab via BroadcastChannel
  if (typeof BroadcastChannel !== "undefined" && !bcChannel) {
    bcChannel = new BroadcastChannel(CHANNEL);
    bcChannel.onmessage = (e) => {
      const { sender, topic, payload } = e.data || {};
      if (sender === SELF) return;
      bus.emit(topic, { ...payload, fromOtherTab: true });
      if (topic === "storage:change" && payload?.projectId && payload?.key) {
        bus.emit(`storage:change:${payload.projectId}:${payload.key}`, { ...payload, fromOtherTab: true });
      }
    };
  }

  // Cross-machine team realtime via Supabase Postgres changes
  if (isCloudEnabled && !supabaseChannel) {
    supabaseChannel = supabase
      .channel("kv_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "kv_store" },
        (payload) => {
          const row = payload.new || payload.old;
          if (!row?.key) return;
          // Reverse-derive projectId + bare key from "projects/<id>/<bare>"
          const m = row.key.match(/^projects\/([^/]+)\/(.+)$/);
          if (!m) return;
          const [, projectId, bare] = m;
          const evt = {
            projectId,
            key: bare,
            scopedKey: row.key,
            op: payload.eventType === "DELETE" ? "delete" : "set",
            source: "remote",
            at: Date.now(),
            fromOtherUser: true,
          };
          bus.emit("storage:change", evt);
          bus.emit(`storage:change:${projectId}:${bare}`, evt);
        }
      )
      .subscribe();
  }
}

export function broadcast(topic, payload) {
  if (!bcChannel) return;
  bcChannel.postMessage({ sender: SELF, topic, payload });
}
