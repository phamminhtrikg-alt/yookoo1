import { useEffect } from "react";
import { Link, useMatches, useParams } from "react-router-dom";
import { Search, Bell, Command, ChevronRight } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";
import { useProjectStore } from "@/stores/projectStore";
import { MODULES } from "@/features/workflow/constants";

export default function Topbar() {
  const openPalette = useUIStore((s) => s.openPalette);
  const closePalette = useUIStore((s) => s.closePalette);
  const paletteOpen = useUIStore((s) => s.paletteOpen);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        paletteOpen ? closePalette() : openPalette();
      }
      if (e.key === "Escape") closePalette();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, openPalette, closePalette]);

  return (
    <header className="h-14 border-b border-zinc-800/80 flex items-center px-4 gap-4 bg-zinc-950/90 backdrop-blur sticky top-0 z-20 flex-shrink-0">
      <Breadcrumbs />
      <div className="ml-auto flex items-center gap-2">
        <button
          onClick={openPalette}
          className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 rounded hover:border-zinc-700 hover:text-zinc-200 transition-colors"
        >
          <Search size={12} /> <span className="hidden md:inline">Tìm kiếm dự án, module…</span>
          <kbd className="ml-4 flex items-center gap-0.5 cpm-mono text-zinc-500" style={{ fontSize: 10 }}>
            <Command size={10} />K
          </kbd>
        </button>
        <button className="p-1.5 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors">
          <Bell size={14} />
        </button>
      </div>
    </header>
  );
}

function Breadcrumbs() {
  const matches = useMatches();
  const params = useParams();
  const projects = useProjectStore((s) => s.projects);
  const project = params.projectId ? projects.find((p) => p.id === params.projectId) : null;
  const last = matches[matches.length - 1];
  const moduleSlug = last?.pathname.split("/")[3];
  const mod = moduleSlug ? MODULES.find((m) => m.slug === moduleSlug) : null;

  const crumbs = [
    { label: "Dự án", to: "/projects" },
    project && { label: project.name, to: `/projects/${project.id}` },
    mod && { label: mod.label, to: null },
  ].filter(Boolean);

  return (
    <nav className="flex items-center gap-1.5 text-sm min-w-0">
      {crumbs.map((c, i) => (
        <span key={i} className="flex items-center gap-1.5 min-w-0">
          {i > 0 && <ChevronRight size={12} className="text-zinc-600 flex-shrink-0" />}
          {c.to ? (
            <Link to={c.to} className="text-zinc-400 hover:text-zinc-200 transition-colors truncate">{c.label}</Link>
          ) : (
            <span className="text-zinc-100 font-medium truncate">{c.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
