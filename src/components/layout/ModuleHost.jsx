import { useEffect, useMemo, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { Lock, ArrowLeft } from "lucide-react";
import { installProjectScope } from "@/lib/storage/projectScopedStorage";
import { useWorkflowStore, useWorkflowStatus } from "@/stores/workflowStore";
import { MODULES } from "@/features/workflow/constants";

export default function ModuleHost({ moduleId, children }) {
  const { projectId } = useParams();
  const refresh = useWorkflowStore((s) => s.refresh);
  const status = useWorkflowStatus(projectId);
  const restoreRef = useRef(null);

  // Install scope BEFORE children render (useMemo runs during parent render)
  useMemo(() => {
    if (typeof window === "undefined" || !window.storage) return;
    if (!projectId) return;
    restoreRef.current = installProjectScope(projectId);
  }, [projectId]);

  useEffect(() => {
    return () => {
      restoreRef.current?.();
      restoreRef.current = null;
      if (projectId) refresh(projectId);
    };
  }, [projectId, refresh]);

  const mod = MODULES.find((m) => m.id === moduleId);
  const requires = mod?.requires;

  if (requires && !status[requires]) {
    const req = MODULES.find((m) => m.id === requires);
    return (
      <div className="max-w-md mx-auto mt-24 px-6">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-6 text-center">
          <div className="w-10 h-10 rounded-full bg-zinc-800 mx-auto flex items-center justify-center mb-3">
            <Lock size={16} className="text-zinc-500" />
          </div>
          <h2 className="text-base font-semibold text-zinc-100">Cần hoàn thành bước trước</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Module này yêu cầu <span className="text-zinc-200 font-medium">{req?.label}</span> hoàn tất.
          </p>
          <Link
            to={`/projects/${projectId}/${req?.slug}`}
            className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded bg-zinc-100 text-zinc-900 font-medium hover:bg-white transition-colors"
          >
            <ArrowLeft size={14} /> Đi đến {req?.label}
          </Link>
        </div>
      </div>
    );
  }

  return <div className="module-host">{children}</div>;
}

ModuleHost.Loading = function ModuleHostLoading() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="animate-pulse text-zinc-500 text-sm">Đang tải module…</div>
    </div>
  );
};
