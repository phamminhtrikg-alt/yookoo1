import { bus } from "@/lib/bus/eventBus";
import { broadcast, SELF } from "@/lib/bus/broadcast";

export function installProjectScope(projectId) {
  if (typeof window === "undefined" || !window.storage) return () => {};

  const original = window.storage.__original || window.storage;
  const prefix = `projects/${projectId}/`;
  const wrap = (key) => prefix + key;

  const fire = (op, key) => {
    const payload = { projectId, key, scopedKey: wrap(key), op, source: SELF, at: Date.now() };
    bus.emit("storage:change", payload);
    bus.emit(`storage:change:${projectId}:${key}`, payload);
    broadcast("storage:change", payload);
  };

  window.storage = {
    get: (k, ...rest) => original.get(wrap(k), ...rest),
    set: async (k, v, ...rest) => {
      const r = await original.set(wrap(k), v, ...rest);
      fire("set", k);
      return r;
    },
    delete: async (k, ...rest) => {
      const r = await original.delete(wrap(k), ...rest);
      fire("delete", k);
      return r;
    },
    list: (p, ...rest) => original.list(p ? wrap(p) : prefix, ...rest),
    __original: original,
    __prefix: prefix,
    __projectId: projectId,
    __backend: original.__backend,
  };

  return () => {
    window.storage = original;
  };
}

export async function probeWorkflow(storage, projectId) {
  const prefix = `projects/${projectId}/`;
  const has = async (k) => {
    try {
      const v = await storage.get(prefix + k);
      return !!v?.value;
    } catch {
      return false;
    }
  };
  return {
    m1: await has("module1:latest"),
    m2: await has("module2:database"),
    m3: await has("module3:deployed"),
    m4: await has("module4:nhatky"),
    m5: await has("module5:expenses"),
  };
}

export async function deleteProjectScope(storage, projectId) {
  const prefix = `projects/${projectId}/`;
  try {
    const result = await storage.list(prefix);
    for (const k of result.keys || []) {
      await storage.delete(k);
    }
  } catch (e) {
    console.error("[deleteProjectScope]", e);
  }
}
