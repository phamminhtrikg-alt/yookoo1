import { useParams, Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, MapPin, MoreHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { useProjectStore } from "@/stores/projectStore";
import { useWorkflowStatus } from "@/stores/workflowStore";
import { MODULES, progress } from "@/features/workflow/constants";
import { fmtVnd, fmtRelative } from "@/lib/format";
import WorkflowStepper from "@/features/workflow/WorkflowStepper";

export default function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const project = projects.find((p) => p.id === projectId);
  const status = useWorkflowStatus(projectId);
  const [menuOpen, setMenuOpen] = useState(false);

  if (!project && useProjectStore.getState().loading) {
    return <div className="text-center py-20 text-sm text-zinc-500">Đang tải…</div>;
  }
  if (!project) return <Navigate to="/projects" replace />;

  const nextIdx = MODULES.findIndex((m, i) => !status[m.id] && (i === 0 || status[MODULES[i - 1].id]));
  const next = nextIdx >= 0 ? MODULES[nextIdx] : null;
  const pct = progress(status);

  const onDelete = async () => {
    if (!confirm(`Xóa dự án "${project.name}"? Toàn bộ dữ liệu sẽ mất vĩnh viễn.`)) return;
    await deleteProject(project.id);
    navigate("/projects");
  };

  return (
    <div className="max-w-5xl mx-auto px-8 py-10">
      <header className="mb-8">
        <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2">
          <Link to="/projects" className="uppercase tracking-wider hover:text-zinc-300 transition-colors font-semibold">
            ← Quay lại
          </Link>
        </div>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
            <div className="mt-2 flex items-center gap-4 text-sm text-zinc-400 flex-wrap">
              {project.client && <span>CĐT: <span className="text-zinc-200">{project.client}</span></span>}
              {project.location && <span className="flex items-center gap-1"><MapPin size={12} /> {project.location}</span>}
              {project.value > 0 && <span className="cpm-mono text-zinc-200">{fmtVnd(project.value)}</span>}
            </div>
          </div>
          <div className="relative">
            <button
              onClick={() => setMenuOpen((x) => !x)}
              className="p-2 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 rounded transition-colors"
            >
              <MoreHorizontal size={16} />
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 mt-1 w-48 rounded border border-zinc-800 bg-zinc-900 shadow-xl z-20 py-1">
                  <button
                    onClick={onDelete}
                    className="w-full px-3 py-2 text-left text-sm text-red-400 hover:bg-zinc-800 transition-colors flex items-center gap-2"
                  >
                    <Trash2 size={13} /> Xóa dự án
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <Stat label="Tiến độ" value={`${Math.round(pct * 100)}%`} sub={`${MODULES.filter((m) => status[m.id]).length}/${MODULES.length} bước`} />
          <Stat label="Bước hiện tại" value={next?.short || "—"} sub={next?.label || "Tất cả hoàn tất"} />
          <Stat label="Tạo lúc" value={fmtRelative(project.createdAt)} sub="" />
        </div>
      </header>

      {next && (
        <Link
          to={`/projects/${project.id}/${next.slug}`}
          className="relative mb-8 w-full flex items-center justify-between p-4 rounded-lg border border-orange-500/20 hover:border-orange-500/40 transition-colors group overflow-hidden"
        >
          <div className="absolute inset-0 cpm-shimmer pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-r from-orange-500/10 via-orange-500/5 to-transparent pointer-events-none" />
          <div className="relative flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-orange-500/15 border border-orange-500/30 flex items-center justify-center cpm-pulse">
              <next.icon size={16} className="text-orange-400" />
            </div>
            <div>
              <div className="uppercase tracking-wider text-orange-400 font-semibold" style={{ fontSize: 10 }}>Bước tiếp theo</div>
              <div className="mt-0.5 font-medium text-zinc-100">{next.label}</div>
              <div className="text-xs text-zinc-400">{next.description}</div>
            </div>
          </div>
          <ArrowRight size={18} className="relative text-orange-400 group-hover:translate-x-1 transition-transform" />
        </Link>
      )}

      <section>
        <h2 className="uppercase tracking-wider text-zinc-500 font-semibold mb-3" style={{ fontSize: 11 }}>Quy trình</h2>
        <WorkflowStepper projectId={project.id} status={status} />
      </section>
    </div>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3">
      <div className="uppercase tracking-wider text-zinc-500 font-semibold" style={{ fontSize: 10 }}>{label}</div>
      <div className="mt-1 text-lg font-semibold text-zinc-100 cpm-tnum">{value}</div>
      {sub && <div className="text-xs text-zinc-500 truncate">{sub}</div>}
    </div>
  );
}
