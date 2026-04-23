import { Link } from "react-router-dom";
import { Check, Lock, ChevronRight } from "lucide-react";
import { MODULES } from "./constants";
import { cn } from "@/lib/cn";

export default function WorkflowStepper({ projectId, status }) {
  return (
    <ol className="relative">
      <div className="absolute left-4 top-4 bottom-4 w-px bg-zinc-800/80" />
      {MODULES.map((m, i) => {
        const done = !!status[m.id];
        const prevDone = i === 0 || !!status[MODULES[i - 1].id];
        const locked = !done && !prevDone;
        const active = !done && prevDone;
        return (
          <li key={m.id} className="relative pb-2 last:pb-0">
            <Link
              to={locked ? "#" : `/projects/${projectId}/${m.slug}`}
              onClick={(e) => locked && e.preventDefault()}
              className={cn(
                "relative w-full flex items-center gap-4 p-3 rounded-lg border transition-all",
                done && "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700",
                active && "border-orange-500/30 bg-orange-500/5 hover:border-orange-500/50",
                locked && "border-zinc-900 bg-zinc-950 opacity-60 cursor-not-allowed"
              )}
            >
              <StepCircle index={i + 1} done={done} active={active} locked={locked} icon={m.icon} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-zinc-100">{m.label}</span>
                  {done && <Badge tone="emerald">Hoàn tất</Badge>}
                  {active && <Badge tone="orange">Sẵn sàng</Badge>}
                  {locked && <Badge tone="zinc">Khóa</Badge>}
                </div>
                <div className="text-xs text-zinc-500 mt-0.5">{m.description}</div>
              </div>
              {!locked && <ChevronRight size={14} className="text-zinc-600" />}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function StepCircle({ index, done, active, locked, icon: Icon }) {
  const cls = cn(
    "relative w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 z-10 bg-zinc-950",
    done && "text-emerald-400 border border-emerald-500/40",
    active && "text-orange-400 border border-orange-500/40 cpm-pulse",
    locked && "text-zinc-600 border border-zinc-800"
  );
  return (
    <div className={cls}>
      {done ? <Check size={13} /> : locked ? <Lock size={11} /> : <Icon size={13} />}
    </div>
  );
}

function Badge({ tone, children }) {
  const tones = {
    emerald: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    orange: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    zinc: "bg-zinc-800/50 text-zinc-500 border-zinc-700/50",
  };
  return (
    <span className={cn("px-1.5 py-0.5 uppercase tracking-wide rounded border font-semibold", tones[tone])} style={{ fontSize: 10 }}>
      {children}
    </span>
  );
}
