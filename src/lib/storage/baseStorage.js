// Implements window.storage interface used by all 5 legacy modules:
//   get(key) -> { key, value } | null
//   set(key, value) -> { key, value }
//   delete(key) -> { key, deleted: true }
//   list(prefix) -> { keys: string[], prefix }
//
// Two backends, runtime-selected:
//   - Supabase (shared across team): uses table `kv_store(key text PK, value text, updated_at)`
//   - localStorage (fallback when no Supabase env vars): same API, this-browser-only
//
// All values are stored as strings (JSON.stringify done by callers — this matches
// the legacy modules' existing behavior).

import { supabase, isCloudEnabled } from "@/lib/supabase/client";

const LS_PREFIX = "constructpm:kv:";

function lsGet(key) {
  const v = localStorage.getItem(LS_PREFIX + key);
  if (v === null) return null;
  return { key, value: v };
}
function lsSet(key, value) {
  localStorage.setItem(LS_PREFIX + key, value);
  return { key, value };
}
function lsDelete(key) {
  localStorage.removeItem(LS_PREFIX + key);
  return { key, deleted: true };
}
function lsList(prefix = "") {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(LS_PREFIX)) {
      const bare = k.slice(LS_PREFIX.length);
      if (!prefix || bare.startsWith(prefix)) out.push(bare);
    }
  }
  return { keys: out, prefix };
}

async function cloudGet(key) {
  const { data, error } = await supabase
    .from("kv_store")
    .select("key, value")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { key: data.key, value: data.value };
}
async function cloudSet(key, value) {
  const { error } = await supabase
    .from("kv_store")
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw error;
  return { key, value };
}
async function cloudDelete(key) {
  const { error } = await supabase.from("kv_store").delete().eq("key", key);
  if (error) throw error;
  return { key, deleted: true };
}
async function cloudList(prefix = "") {
  const q = supabase.from("kv_store").select("key");
  const { data, error } = prefix ? await q.like("key", `${prefix}%`) : await q;
  if (error) throw error;
  return { keys: (data || []).map((r) => r.key), prefix };
}

export const baseStorage = isCloudEnabled
  ? {
      get: cloudGet,
      set: cloudSet,
      delete: cloudDelete,
      list: cloudList,
      __backend: "supabase",
    }
  : {
      get: async (k) => lsGet(k),
      set: async (k, v) => lsSet(k, v),
      delete: async (k) => lsDelete(k),
      list: async (p) => lsList(p),
      __backend: "localStorage",
    };

// Install on window so legacy modules can find it
if (typeof window !== "undefined") {
  window.storage = baseStorage;
}
