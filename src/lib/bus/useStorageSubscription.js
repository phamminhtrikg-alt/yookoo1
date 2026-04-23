import { useEffect, useState, useCallback, useRef } from "react";
import { bus } from "./eventBus";

export function useStorageSubscription(projectId, keys, handler, opts = {}) {
  const handlerRef = useRef(handler);
  useEffect(() => { handlerRef.current = handler; }, [handler]);

  const keyStr = Array.isArray(keys) ? keys.join("|") : keys;
  useEffect(() => {
    if (!projectId || !keys) return;
    const list = Array.isArray(keys) ? keys : [keys];
    const unsubs = list.map((key) =>
      bus.on(`storage:change:${projectId}:${key}`, (payload) => {
        if (opts.ignoreSelf && !payload.fromOtherTab && !payload.fromOtherUser) return;
        handlerRef.current(payload);
      })
    );
    return () => unsubs.forEach((u) => u());
  }, [projectId, keyStr, opts.ignoreSelf]);
}

export function useProjectStorageSubscription(projectId, handler) {
  const handlerRef = useRef(handler);
  useEffect(() => { handlerRef.current = handler; }, [handler]);

  useEffect(() => {
    if (!projectId) return;
    return bus.on("storage:change", (payload) => {
      if (payload.projectId === projectId) handlerRef.current(payload);
    });
  }, [projectId]);
}

export function usePendingReload(projectId, keys) {
  const [n, setN] = useState(0);
  const [pending, setPending] = useState(false);
  useStorageSubscription(projectId, keys, () => setPending(true), { ignoreSelf: true });
  const accept = useCallback(() => { setN((x) => x + 1); setPending(false); }, []);
  return [n, pending, accept];
}
