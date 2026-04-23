import { create } from "zustand";
import { useEffect } from "react";
import { probeWorkflow } from "@/lib/storage/projectScopedStorage";
import { bus } from "@/lib/bus/eventBus";
import { baseStorage } from "@/lib/storage/baseStorage";

const debounceTimers = new Map();

export const useWorkflowStore = create((set, get) => ({
  status: {},

  refresh: async (projectId) => {
    if (!projectId) return;
    const storage = window.storage?.__original || window.storage || baseStorage;
    const next = await probeWorkflow(storage, projectId);
    set({ status: { ...get().status, [projectId]: next } });
  },

  scheduleRefresh: (projectId, delay = 200) => {
    clearTimeout(debounceTimers.get(projectId));
    debounceTimers.set(
      projectId,
      setTimeout(() => get().refresh(projectId), delay)
    );
  },
}));

export function initWorkflowSubscription() {
  bus.on("storage:change", ({ projectId }) => {
    if (!projectId) return;
    useWorkflowStore.getState().scheduleRefresh(projectId);
  });
}

export function useWorkflowStatus(projectId) {
  const status = useWorkflowStore((s) => s.status[projectId]) || {};
  const refresh = useWorkflowStore((s) => s.refresh);
  useEffect(() => { if (projectId) refresh(projectId); }, [projectId, refresh]);
  return status;
}
