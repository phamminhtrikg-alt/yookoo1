import { create } from "zustand";
import { supabase, isCloudEnabled } from "@/lib/supabase/client";
import { baseStorage } from "@/lib/storage/baseStorage";
import { deleteProjectScope } from "@/lib/storage/projectScopedStorage";

const LS_KEY = "constructpm:projects";

async function loadProjects() {
  if (isCloudEnabled) {
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("[loadProjects]", error);
      return [];
    }
    return (data || []).map(rowToProject);
  }
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function rowToProject(r) {
  return {
    id: r.id,
    name: r.name,
    client: r.client || "",
    location: r.location || "",
    value: r.value || 0,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
  };
}

async function persistLocal(projects) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(projects)); } catch {}
}

export const useProjectStore = create((set, get) => ({
  projects: [],
  loading: true,

  load: async () => {
    set({ loading: true });
    const projects = await loadProjects();
    set({ projects, loading: false });
  },

  createProject: async (data) => {
    const id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const project = {
      id,
      name: data.name,
      client: data.client || "",
      location: data.location || "",
      value: data.value || 0,
      createdAt: Date.now(),
    };

    if (isCloudEnabled) {
      const { error } = await supabase.from("projects").insert({
        id,
        name: project.name,
        client: project.client,
        location: project.location,
        value: project.value,
      });
      if (error) {
        console.error("[createProject]", error);
        throw error;
      }
    }

    const next = [project, ...get().projects];
    set({ projects: next });
    if (!isCloudEnabled) persistLocal(next);
    return project;
  },

  updateProject: async (id, patch) => {
    const next = get().projects.map((p) => (p.id === id ? { ...p, ...patch } : p));
    set({ projects: next });
    if (isCloudEnabled) {
      const { error } = await supabase
        .from("projects")
        .update({
          name: patch.name,
          client: patch.client,
          location: patch.location,
          value: patch.value,
        })
        .eq("id", id);
      if (error) console.error("[updateProject]", error);
    } else {
      persistLocal(next);
    }
  },

  deleteProject: async (id) => {
    if (isCloudEnabled) {
      const { error } = await supabase.from("projects").delete().eq("id", id);
      if (error) console.error("[deleteProject]", error);
    }
    await deleteProjectScope(baseStorage, id);
    const next = get().projects.filter((p) => p.id !== id);
    set({ projects: next });
    if (!isCloudEnabled) persistLocal(next);
  },
}));

// Subscribe to remote project changes (other team members create/edit/delete)
export function initProjectSubscription() {
  if (!isCloudEnabled) return;
  supabase
    .channel("projects_changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "projects" },
      () => {
        useProjectStore.getState().load();
      }
    )
    .subscribe();
}
