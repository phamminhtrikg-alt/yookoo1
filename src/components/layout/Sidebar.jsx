import { NavLink, useParams, useNavigate } from "react-router-dom";
import { useState } from "react";
import {
  ChevronLeft, Plus, Settings, HelpCircle, Building2, Cloud, CloudOff,
} from "lucide-react";
import { useProjectStore } from "@/stores/projectStore";
import { useWorkflowStatus } from "@/stores/workflowStore";
import { useUIStore } from "@/stores/uiStore";
import { MODULES, progress } from "@/features/workflow/constants";
import { isCloudEnabled } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import ProjectCreateDialog from "@/features/projects/ProjectCreateDialog";

export default function Sidebar() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggle = useUIStore((s) => s.toggleSidebar);
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <>
      <aside
        className={cn(
          "flex flex-col border-r border-zinc-800/80 bg-zinc-950 transition-all duration-200 flex-shrink-0",
          collapsed ? "w-14" : "w-64"
        )}
      >
        <div className="h-14 flex items-center px-3 border-b border-zinc-800/80">
          <button
            onClick={() => navigate("/projects")}
            className="flex items-center gap-2 group min-w-0"
          >
            <div className="w-7 h-7 rounded bg-gradient-to-br from-orange-500 to-red-600 flex-shrink-0 flex items-center justify-center">
              <Building2 size={14} className="text-white" strokeWidth={2.5} />
            </div>
            {!collapsed && (
              <span className="font-semibold text-sm tracking-tight text-zinc-100 group-hover:text-white truncate">
                Construct<span className="text-zinc-500">PM</span>
              </span>
            )}
          </button>
          <button
            onClick={toggle}
            className="ml-auto p-1 rounded hover:bg-zinc-800/60 text-zinc-500 hover:text-zinc-300 transition-colors flex-shrink-0"
            aria-label="Toggle sidebar"
          >
            <ChevronLeft size={14} className={cn("transition-transform duration-200", collapsed && "rotate-180")} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          <SectionLabel collapsed={collapsed}>Dự án</SectionLabel>
          <nav className="px-2 space-y-0.5">
            {projects.length === 0 && !collapsed && (
              <div className="px-2 py-3 text-xs text-zinc-600">Chưa có dự án nào</div>
            )}
            {projects.map((p) => (
              <ProjectNode
                key={p.id}
                project={p}
                active={p.id === projectId}
                collapsed={collapsed}
              />
            ))}
            {!collapsed && (
              <button
                onClick={() => setCreateOpen(true)}
                className="mt-1 w-full flex items-center gap-2 px-2 py-1.5 text-xs text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/40 rounded transition-colors"
              >
                <Plus size={12} /> Dự án mới
              </button>
            )}
          </nav>
        </div>

        <div className="border-t border-zinc-800/80 py-2 px-2 space-y-0.5">
          <SidebarLink icon={Settings} label="Cài đặt" collapsed={collapsed} />
          <SidebarLink icon={HelpCircle} label="Trợ giúp" collapsed={collapsed} />
          {!collapsed && (
            <div className="mt-2 pt-2 border-t border-zinc-800/80 px-2 py-1.5 flex items-center gap-2 text-xs text-zinc-500">
              {isCloudEnabled ? <Cloud size={12} className="text-emerald-500" /> : <CloudOff size={12} className="text-zinc-600" />}
              <span>{isCloudEnabled ? "Đồng bộ team" : "Chỉ máy này"}</span>
            </div>
          )}
        </div>
      </aside>
      {createOpen && <ProjectCreateDialog onClose={() => setCreateOpen(false)} />}
    </>
  );
}

function ProjectNode({ project, active, collapsed }) {
  const status = useWorkflowStatus(project.id);
  const pct = progress(status);
  return (
    <div>
      <NavLink
        to={`/projects/${project.id}`}
        className={({ isActive }) =>
          cn(
            "flex items-center gap-2 px-2 py-1.5 rounded text-sm transition-colors",
            isActive || active
              ? "bg-zinc-800/70 text-zinc-50"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40"
          )
        }
        title={collapsed ? project.name : undefined}
      >
        <span
          className={cn(
            "w-1.5 h-1.5 rounded-full flex-shrink-0",
            pct === 1 ? "bg-emerald-500" : pct > 0 ? "bg-orange-500" : "bg-zinc-600"
          )}
        />
        {!collapsed && <span className="truncate">{project.name}</span>}
      </NavLink>
      {!collapsed && active && (
        <ul className="mt-0.5 ml-4 border-l border-zinc-800/80 pl-2 space-y-0.5">
          {MODULES.map((m, i) => {
            const done = status[m.id];
            const prevDone = i === 0 || status[MODULES[i - 1].id];
            const locked = !prevDone && !done;
            return (
              <li key={m.id}>
                <NavLink
                  to={`/projects/${project.id}/${m.slug}`}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2 px-2 py-1 rounded text-xs transition-colors",
                      locked && "opacity-40 pointer-events-none",
                      isActive ? "bg-zinc-800/60 text-zinc-50" : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/30"
                    )
                  }
                >
                  <StatusDot done={done} locked={locked} active={!done && !locked} />
                  <span className="truncate">{m.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function StatusDot({ done, locked, active }) {
  if (done) return (
    <span className="w-3 h-3 rounded-full bg-emerald-500/20 border border-emerald-500/60 flex items-center justify-center flex-shrink-0">
      <span className="w-1 h-1 bg-emerald-400 rounded-full" />
    </span>
  );
  if (locked) return <span className="w-3 h-3 rounded-full border border-zinc-700 flex-shrink-0" />;
  return (
    <span className="w-3 h-3 rounded-full border border-orange-500/60 flex items-center justify-center flex-shrink-0">
      {active && <span className="w-1 h-1 bg-orange-400 rounded-full" />}
    </span>
  );
}

function SectionLabel({ children, collapsed }) {
  if (collapsed) return <div className="h-2" />;
  return <div className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wider text-zinc-600 font-semibold">{children}</div>;
}

function SidebarLink({ icon: Icon, label, collapsed }) {
  return (
    <button
      className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40 transition-colors text-left"
      title={collapsed ? label : undefined}
    >
      <Icon size={14} className="flex-shrink-0" />
      {!collapsed && <span>{label}</span>}
    </button>
  );
}
