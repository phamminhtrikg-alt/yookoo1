import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MapPin, Building2 } from "lucide-react";
import { useProjectStore } from "@/stores/projectStore";
import { useWorkflowStatus } from "@/stores/workflowStore";
import { MODULES, progress } from "@/features/workflow/constants";
import { fmtVnd } from "@/lib/format";
import { cn } from "@/lib/cn";
import ProjectCreateDialog from "./ProjectCreateDialog";

export default function ProjectsListPage() {
  const projects = useProjectStore((s) => s.projects);
  const loading = useProjectStore((s) => s.loading);
  const [createOpen, setCreateOpen] = useState(false);

  const totalValue = projects.reduce((s, p) => s + (p.value || 0), 0);

  return (
    <div className="max-w-6xl mx-auto px-8 py-10">
      <div className="flex items-end justify-between mb-8 gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2 font-semibold">Workspace</div>
          <h1 className="text-2xl font-semibold tracking-tight">Dự án</h1>
          <p className="mt-1 text-sm text-zinc-400">
            <span className="cpm-tnum">{projects.length}</span> dự án
            {totalValue > 0 && <> · Tổng giá trị <span className="cpm-mono text-zinc-200">{fmtVnd(totalValue)}</span></>}
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded bg-zinc-100 text-zinc-900 font-medium hover:bg-white transition-colors"
        >
          <Plus size={14} /> Dự án mới
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-sm text-zinc-500">Đang tải…</div>
      ) : projects.length === 0 ? (
        <EmptyState onCreate={() => setCreateOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {projects.map((p) => <ProjectCard key={p.id} project={p} />)}
        </div>
      )}

      {createOpen && <ProjectCreateDialog onClose={() => setCreateOpen(false)} />}
    </div>
  );
}

function ProjectCard({ project }) {
  const status = useWorkflowStatus(project.id);
  const pct = progress(status);
  const tone = pct === 1 ? "emerald" : pct > 0 ? "orange" : "zinc";
  const toneCls = {
    emerald: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    orange: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    zinc: "bg-zinc-800/50 text-zinc-500 border-zinc-700/50",
  }[tone];
  const toneLabel = pct === 1 ? "Hoàn tất" : pct > 0 ? "Đang chạy" : "Chưa bắt đầu";

  return (
    <Link
      to={`/projects/${project.id}`}
      className="group block rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 hover:border-zinc-700 hover:bg-zinc-900/60 transition-all"
    >
      <div className="flex items-start justify-between mb-3 gap-2">
        <h3 className="font-medium text-zinc-100 group-hover:text-white leading-snug">{project.name}</h3>
        <span className={cn("px-1.5 py-0.5 uppercase tracking-wide rounded border font-semibold whitespace-nowrap", toneCls)} style={{ fontSize: 10 }}>
          {toneLabel}
        </span>
      </div>
      {project.location && (
        <div className="flex items-center gap-1 text-xs text-zinc-500">
          <MapPin size={11} /> {project.location}
        </div>
      )}
      {project.client && (
        <div className="mt-1 text-xs text-zinc-500 truncate">CĐT: {project.client}</div>
      )}
      <div className="mt-4 flex items-center gap-1">
        {MODULES.map((m, i) => {
          const done = status[m.id];
          const prevDone = i === 0 || status[MODULES[i - 1].id];
          const active = !done && prevDone;
          return (
            <span
              key={m.id}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors",
                done ? "bg-emerald-500/60" : active ? "bg-orange-500/60" : "bg-zinc-800"
              )}
            />
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="text-zinc-500">{Math.round(pct * 100)}% quy trình</span>
        {project.value > 0 && <span className="cpm-mono text-zinc-400">{fmtVnd(project.value)}</span>}
      </div>
    </Link>
  );
}

function EmptyState({ onCreate }) {
  return (
    <div className="rounded-lg border border-dashed border-zinc-800 p-16 text-center">
      <Building2 size={28} className="mx-auto text-zinc-600 mb-3" />
      <h3 className="text-base font-medium text-zinc-200">Chưa có dự án nào</h3>
      <p className="mt-2 text-sm text-zinc-500">Tạo dự án đầu tiên để bắt đầu phân tích dự toán.</p>
      <button onClick={onCreate} className="mt-5 inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded bg-zinc-100 text-zinc-900 font-medium hover:bg-white transition-colors">
        <Plus size={14} /> Tạo dự án
      </button>
    </div>
  );
}
