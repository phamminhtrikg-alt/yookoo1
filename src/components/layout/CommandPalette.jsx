import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Building2 } from "lucide-react";
import { useProjectStore } from "@/stores/projectStore";
import { useUIStore } from "@/stores/uiStore";
import { MODULES } from "@/features/workflow/constants";
import { cn } from "@/lib/cn";

export default function CommandPalette() {
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const close = useUIStore((s) => s.closePalette);
  const [q, setQ] = useState("");

  const items = useMemo(() => {
    const out = [];
    projects.forEach((p) => {
      out.push({
        kind: "project",
        id: p.id,
        label: p.name,
        sub: p.location || "Dự án",
        action: () => navigate(`/projects/${p.id}`),
      });
      MODULES.forEach((m) => {
        out.push({
          kind: "module",
          id: `${p.id}/${m.id}`,
          label: m.label,
          sub: p.name,
          action: () => navigate(`/projects/${p.id}/${m.slug}`),
          icon: m.icon,
        });
      });
    });
    return out.filter(
      (i) =>
        !q ||
        i.label.toLowerCase().includes(q.toLowerCase()) ||
        i.sub.toLowerCase().includes(q.toLowerCase())
    );
  }, [projects, q, navigate]);

  return (
    <div
      className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm z-50 flex items-start justify-center pt-[15vh] p-4 cpm-fade-in"
      onClick={close}
    >
      <div
        className="w-full max-w-lg rounded-lg border border-zinc-800 bg-zinc-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 border-b border-zinc-800">
          <Search size={14} className="text-zinc-500 flex-shrink-0" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm dự án hoặc module…"
            className="flex-1 bg-transparent py-3 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none"
          />
          <kbd className="cpm-mono text-zinc-500" style={{ fontSize: 10 }}>ESC</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto py-1">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-500">Không có kết quả</div>
          ) : (
            items.slice(0, 12).map((i) => {
              const Icon = i.icon;
              return (
                <button
                  key={`${i.kind}-${i.id}`}
                  onClick={() => { i.action(); close(); }}
                  className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-zinc-800/60 transition-colors"
                >
                  <div className="w-7 h-7 rounded bg-zinc-800 flex items-center justify-center flex-shrink-0">
                    {Icon ? <Icon size={13} className="text-zinc-400" /> : <Building2 size={13} className="text-zinc-400" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-zinc-200 truncate">{i.label}</div>
                    <div className="text-xs text-zinc-500 truncate">{i.sub}</div>
                  </div>
                  <span className={cn("cpm-mono uppercase tracking-wider text-zinc-600")} style={{ fontSize: 10 }}>
                    {i.kind}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
