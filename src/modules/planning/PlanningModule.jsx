import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  Save, X, Plus, Trash2, ChevronDown, ChevronRight, Calendar, Users, Truck, Box,
  Edit2, AlertCircle, Sparkles, Settings,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fmt } from "@/lib/format";

// Generate month labels dynamically: T1, T2, ... Tn (no limit)
const monthLabel = (n) => `T${n}`;

export default function PlanningDashboard() {
  const { projectId } = useParams();
  const [loading, setLoading] = useState(true);
  const [database, setDatabase] = useState(null);
  const [totalMonths, setTotalMonths] = useState(10);
  const [tasks, setTasks] = useState([]);
  const [editingTask, setEditingTask] = useState(null);
  const [saving, setSaving] = useState(false);

  // Load M2 data with normalization
  const loadFromStorage = useCallback(async () => {
    if (!window.storage) return null;
    let foundData = null;

    const knownKeys = ["module2:database", "module2:latest", "m2:database"];
    for (const key of knownKeys) {
      try {
        const raw = await window.storage.get(key);
        if (raw?.value) {
          const parsed = JSON.parse(raw.value);
          if (parsed?.bang_ct || parsed?.cong_tac_list) {
            foundData = parsed;
            break;
          }
        }
      } catch (e) {}
    }

    if (!foundData) {
      try {
        const allKeys = await window.storage.list("");
        for (const key of allKeys?.keys || []) {
          try {
            const raw = await window.storage.get(key);
            if (raw?.value) {
              const parsed = JSON.parse(raw.value);
              if (parsed?.bang_ct || parsed?.cong_tac_list) {
                foundData = parsed;
                break;
              }
            }
          } catch (e) {}
        }
      } catch (e) {}
    }

    return foundData;
  }, []);

  // Initial load
  useEffect(() => {
    (async () => {
      try {
        const data = await loadFromStorage();
        if (data) setDatabase(data);

        // Try load saved schedule
        const schedRaw = await window.storage.get("module3:planning");
        if (schedRaw?.value) {
          const sched = JSON.parse(schedRaw.value);
          setTotalMonths(sched.totalMonths || 10);
          if (sched.tasks?.length) setTasks(sched.tasks);
        }
      } catch (e) {
        console.error("[load]", e);
      } finally {
        setLoading(false);
      }
    })();
  }, [loadFromStorage]);

  // Auto-generate tasks when database loads
  useEffect(() => {
    if (database && tasks.length === 0) {
      const ctList = getWorkItemsList(database);
      if (ctList.length > 0) {
        const generated = generateTasksFromCT(ctList, totalMonths, database);
        setTasks(generated);
      }
    }
  }, [database]);

  const connectM2 = useCallback(async () => {
    setSaving(true);
    try {
      const data = await loadFromStorage();
      if (data) {
        setDatabase(data);
        const ctList = getWorkItemsList(data);
        if (ctList.length > 0) {
          const generated = generateTasksFromCT(ctList, totalMonths, data);
          setTasks(generated);
          alert(`✅ Đã kết nối M2!\n📊 ${ctList.length} công tác đã được tải.`);
        } else {
          alert("⚠️ Tìm thấy M2 nhưng không có công tác.");
        }
      } else {
        alert("❌ Không tìm thấy M2. Vào M2 → tab Export → bấm '💾 Lưu Storage'");
      }
    } catch (e) {
      alert("❌ Lỗi: " + e.message);
    } finally {
      setSaving(false);
    }
  }, [totalMonths, loadFromStorage]);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const totalQty = tasks.reduce((s, t) => s + (t.khoi_luong || 0), 0);
      const payload = {
        totalMonths,
        totalQty,
        tasks,
        generatedAt: new Date().toISOString(),
      };
      await window.storage.set("module3:planning", JSON.stringify(payload));
      setTimeout(() => setSaving(false), 600);
    } catch (e) {
      console.error("[save]", e);
      setSaving(false);
    }
  }, [tasks, totalMonths]);

  const addTask = useCallback(() => {
    const newId = `task-custom-${Date.now()}`;
    const newTask = {
      id: newId,
      ma_ct: `CT-${String(tasks.length + 1).padStart(3, "0")}`,
      ten_ct: "Công tác mới",
      khoi_luong: 0,
      don_vi: "",
      start_month: 1,
      end_month: 1,
      progress: 0,
      nhon_cong: [],
      may_xe: [],
      vat_lieu: [],
      isCustom: true,
    };
    setTasks([...tasks, newTask]);
    setEditingTask(newTask);
  }, [tasks]);

  const deleteTask = useCallback((id) => {
    if (!confirm("Xóa công tác này?")) return;
    setTasks(tasks.filter((t) => t.id !== id));
  }, [tasks]);

  const updateTask = useCallback((updated) => {
    setTasks(tasks.map((t) => (t.id === updated.id ? updated : t)));
    setEditingTask(null);
  }, [tasks]);

  // Auto-distribute tasks across all available months
  const autoDistribute = useCallback(() => {
    if (tasks.length === 0) return;
    const totalQty = tasks.reduce((s, t) => s + (t.khoi_luong || 0), 0);
    if (totalQty === 0) {
      // Distribute equally
      const perTask = Math.max(1, Math.floor(totalMonths / tasks.length));
      const updated = tasks.map((t, i) => ({
        ...t,
        start_month: Math.min(totalMonths, i * perTask + 1),
        end_month: Math.min(totalMonths, (i + 1) * perTask),
      }));
      setTasks(updated);
      return;
    }

    let acc = 0;
    const updated = tasks.map((t) => {
      const ratio = (t.khoi_luong || 0) / totalQty;
      const duration = Math.max(1, Math.round(ratio * totalMonths));
      const start = Math.max(1, Math.ceil((acc / totalQty) * totalMonths) + 1);
      const end = Math.min(totalMonths, start + duration - 1);
      acc += t.khoi_luong || 0;
      return { ...t, start_month: start, end_month: end };
    });
    setTasks(updated);
  }, [tasks, totalMonths]);

  // Aggregate resources by month and type
  const resourceSummary = useMemo(() => {
    const nc = {}; // { month: { nc_id: {ten, total} } }
    const may = {};
    const vl = {};

    tasks.forEach((t) => {
      (t.nhon_cong || []).forEach((r) => {
        if (!nc[r.month]) nc[r.month] = {};
        const key = r.ma_nc || r.ten || "khac";
        if (!nc[r.month][key]) nc[r.month][key] = { ten: r.ten || key, total: 0 };
        nc[r.month][key].total += Number(r.so_luong || 0);
      });
      (t.may_xe || []).forEach((r) => {
        if (!may[r.month]) may[r.month] = {};
        const key = r.ma_may || r.ten || "khac";
        if (!may[r.month][key]) may[r.month][key] = { ten: r.ten || key, total: 0 };
        may[r.month][key].total += Number(r.so_luong || 0);
      });
      (t.vat_lieu || []).forEach((r) => {
        if (!vl[r.month]) vl[r.month] = {};
        const key = r.ma_vl || r.ten || "khac";
        if (!vl[r.month][key]) vl[r.month][key] = { ten: r.ten || key, total: 0 };
        vl[r.month][key].total += Number(r.so_luong || 0);
      });
    });

    return { nc, may, vl };
  }, [tasks]);

  if (loading) return <LoadingState />;

  const hasData = tasks.length > 0;
  const totalQty = tasks.reduce((s, t) => s + (t.khoi_luong || 0), 0);
  const overallProgress = hasData ? tasks.reduce((s, t) => s + (t.progress || 0), 0) / tasks.length : 0;
  const activeCount = tasks.filter((t) => t.progress > 0 && t.progress < 100).length;
  const doneCount = tasks.filter((t) => t.progress >= 100).length;

  return (
    <div className="w-full min-h-screen bg-zinc-950 text-zinc-100 pb-12">
      <Header
        totalQty={totalQty}
        donVi={tasks[0]?.don_vi}
        totalMonths={totalMonths}
        setTotalMonths={setTotalMonths}
        progress={overallProgress / 100}
        onSave={save}
        onConnectM2={connectM2}
        onAutoDistribute={autoDistribute}
        onAddTask={addTask}
        saving={saving}
        hasData={hasData}
      />

      <div className="px-6 py-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <StatCard icon="📊" label="Tiến độ chung" value={`${Math.round(overallProgress)}%`} sub={`${doneCount} hoàn tất`} />
          <StatCard icon="🔧" label="Đang thực hiện" value={`${activeCount}/${tasks.length}`} sub={`${tasks.length} công tác`} />
          <StatCard icon="📅" label="Thời gian" value={`${totalMonths} tháng`} sub={tasks.length ? `T1–T${totalMonths}` : "—"} />
          <StatCard icon="📈" label="Khối lượng" value={fmt(totalQty)} sub={tasks[0]?.don_vi || "—"} />
        </div>

        {!hasData && !database && (
          <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4 mb-6 text-sm text-yellow-200">
            ⚠️ Chưa có dữ liệu. Bấm <span className="font-semibold">"🔗 Kết nối M2"</span> để tải hoặc <span className="font-semibold">"+ Thêm công tác"</span> để tạo thủ công.
          </div>
        )}

        {/* Gantt Chart */}
        <GanttChart
          tasks={tasks}
          totalMonths={totalMonths}
          onTaskClick={(t) => setEditingTask(t)}
          onDeleteTask={deleteTask}
        />

        {/* Resource Allocation by Type */}
        {hasData && (
          <ResourceAllocationView
            summary={resourceSummary}
            totalMonths={totalMonths}
            tasks={tasks}
          />
        )}
      </div>

      {/* Edit Modal */}
      {editingTask && (
        <TaskEditModal
          task={editingTask}
          totalMonths={totalMonths}
          database={database}
          onSave={updateTask}
          onClose={() => setEditingTask(null)}
        />
      )}
    </div>
  );
}

// ─── Header ──────────────────────────────────────────────────────────────
function Header({ totalQty, donVi, totalMonths, setTotalMonths, progress, onSave, onConnectM2, onAutoDistribute, onAddTask, saving, hasData }) {
  return (
    <div className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/95 backdrop-blur">
      <div className="px-6 py-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">
              Dashboard Tiến độ
            </h1>
            <p className="mt-0.5 text-xs text-zinc-500">
              {totalQty > 0 ? `${fmt(totalQty)} ${donVi || ""}` : "Chưa có dữ liệu"} • {totalMonths} tháng
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={onConnectM2}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-blue-600/90 text-white hover:bg-blue-500 transition-all"
            >
              🔗 {hasData ? "Tải lại M2" : "Kết nối M2"}
            </button>

            <button
              onClick={onAddTask}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-800 text-zinc-200 hover:bg-zinc-700 transition-all border border-zinc-700"
            >
              <Plus size={13} /> Thêm CT
            </button>

            {hasData && (
              <button
                onClick={onAutoDistribute}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-purple-600/90 text-white hover:bg-purple-500 transition-all"
              >
                <Sparkles size={13} /> Tự lấp tiến độ
              </button>
            )}

            <div className="flex items-center gap-2 px-3 py-1.5 bg-zinc-900 border border-orange-500/30 rounded-lg">
              <label className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Tháng</label>
              <input
                type="number"
                value={totalMonths}
                onChange={(e) => setTotalMonths(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-14 px-1 text-base font-bold bg-transparent text-orange-400 focus:outline-none text-center"
                min="1"
              />
            </div>

            <button
              onClick={onSave}
              disabled={saving}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-all",
                saving
                  ? "bg-zinc-800 text-zinc-600"
                  : "bg-gradient-to-r from-orange-500 to-red-600 text-white hover:shadow-lg hover:shadow-orange-500/30"
              )}
            >
              <Save size={14} />
              {saving ? "Đang lưu…" : "Lưu"}
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Tiến độ tổng thể</span>
            <span className="text-xs font-bold text-orange-400">{Math.round(progress * 100)}%</span>
          </div>
          <div className="w-full h-1 rounded-full bg-zinc-800/60 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-500 via-red-500 to-pink-500 transition-all duration-500"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Gantt Chart ─────────────────────────────────────────────────────────
function GanttChart({ tasks, totalMonths, onTaskClick, onDeleteTask }) {
  const colors = [
    "from-orange-500 to-orange-600",
    "from-amber-500 to-amber-600",
    "from-yellow-500 to-yellow-600",
    "from-lime-500 to-lime-600",
    "from-green-500 to-green-600",
    "from-emerald-500 to-emerald-600",
    "from-cyan-500 to-cyan-600",
    "from-blue-500 to-blue-600",
    "from-indigo-500 to-indigo-600",
    "from-purple-500 to-purple-600",
    "from-pink-500 to-pink-600",
    "from-rose-500 to-rose-600",
  ];

  // Min cell width for horizontal scrolling on many months
  const cellWidth = totalMonths > 24 ? 50 : totalMonths > 12 ? 60 : 80;

  if (tasks.length === 0) {
    return (
      <section className="mb-6">
        <SectionHeader icon={Calendar} color="orange" title="Timeline công tác (Gantt)" />
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-12 text-center">
          <p className="text-sm text-zinc-500">Chưa có công tác nào. Bấm "🔗 Kết nối M2" hoặc "+ Thêm CT" ở header.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="mb-8">
      <SectionHeader icon={Calendar} color="orange" title={`Timeline công tác · ${tasks.length} CT`} />

      <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-hidden">
        <div className="overflow-x-auto">
          <div style={{ minWidth: `${320 + totalMonths * cellWidth + 50}px` }}>
            {/* Headers */}
            <div className="flex sticky top-[88px] z-10 bg-zinc-900 border-b border-zinc-800">
              <div className="w-80 px-4 py-3 text-[10px] uppercase tracking-wider font-semibold text-zinc-400 border-r border-zinc-800 bg-zinc-950/60 flex-shrink-0">
                Công tác
              </div>
              {Array.from({ length: totalMonths }).map((_, i) => (
                <div
                  key={i}
                  className="px-1.5 py-2.5 text-center text-[10px] font-bold text-orange-400 border-r border-zinc-800/40 flex-shrink-0"
                  style={{ width: `${cellWidth}px` }}
                >
                  {monthLabel(i + 1)}
                </div>
              ))}
              <div className="w-12 flex-shrink-0" />
            </div>

            {/* Task rows */}
            {tasks.map((task, idx) => {
              const colorGradient = colors[idx % colors.length];
              const isOutOfRange = task.start_month > totalMonths || task.end_month > totalMonths;

              return (
                <div
                  key={task.id}
                  className={cn(
                    "flex border-b border-zinc-800/40 hover:bg-zinc-900/60 transition-all duration-200 group",
                    isOutOfRange && "bg-red-500/5"
                  )}
                >
                  {/* Task info — ten lon, ma nho */}
                  <div
                    className="w-80 px-4 py-3 border-r border-zinc-800/60 bg-zinc-950/40 flex-shrink-0 cursor-pointer"
                    onClick={() => onTaskClick(task)}
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-mono font-semibold flex-shrink-0">
                        {task.ma_ct}
                      </span>
                      {task.isCustom && (
                        <span className="text-[9px] px-1 py-0.5 rounded bg-purple-500/20 text-purple-400 font-semibold uppercase">
                          Tùy chỉnh
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-medium text-zinc-100 mt-0.5 leading-tight">
                      {task.ten_ct || <span className="italic text-zinc-600">Không có tên</span>}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[10px]">
                      <span className="text-zinc-500">
                        <span className="font-mono">{fmt(task.khoi_luong)}</span> {task.don_vi}
                      </span>
                      <span className="text-zinc-700">·</span>
                      <span className={cn(
                        "font-semibold",
                        task.progress >= 100 ? "text-emerald-400" : task.progress > 0 ? "text-orange-400" : "text-zinc-600"
                      )}>
                        {task.progress}%
                      </span>
                      {isOutOfRange && (
                        <>
                          <span className="text-zinc-700">·</span>
                          <span className="text-red-400 font-semibold">⚠ Ngoài timeline</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Gantt cells */}
                  <div className="flex flex-1 items-center cursor-pointer" onClick={() => onTaskClick(task)}>
                    {Array.from({ length: totalMonths }).map((_, monthIdx) => {
                      const monthNum = monthIdx + 1;
                      const isActive = monthNum >= task.start_month && monthNum <= task.end_month;
                      const isStart = monthNum === task.start_month;
                      const isEnd = monthNum === task.end_month;

                      return (
                        <div
                          key={monthIdx}
                          className="px-1 py-3 flex-shrink-0 flex items-center justify-center border-r border-zinc-800/30"
                          style={{ width: `${cellWidth}px` }}
                        >
                          {isActive && (
                            <div
                              className={cn(
                                "h-6 bg-gradient-to-r transition-all group-hover:h-8 group-hover:shadow-lg group-hover:shadow-orange-500/40",
                                colorGradient,
                                isStart && isEnd && "rounded-md",
                                isStart && !isEnd && "rounded-l-md",
                                !isStart && isEnd && "rounded-r-md"
                              )}
                              style={{ width: "100%" }}
                            >
                              {task.progress > 0 && task.progress < 100 && isStart && (
                                <div
                                  className="h-full bg-white/30 rounded-l-md"
                                  style={{ width: `${task.progress}%` }}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Delete button */}
                  <div className="w-12 flex items-center justify-center flex-shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTask(task.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Resource Allocation ─────────────────────────────────────────────────
function ResourceAllocationView({ summary, totalMonths, tasks }) {
  return (
    <section>
      <SectionHeader icon={Users} color="green" title="Phân bổ tài nguyên theo tháng" />

      <div className="space-y-4">
        <ResourceTable
          title="Nhân công"
          icon={Users}
          color="blue"
          data={summary.nc}
          totalMonths={totalMonths}
          unit="người"
          tasks={tasks}
          taskField="nhon_cong"
        />
        <ResourceTable
          title="Máy móc & Xe"
          icon={Truck}
          color="amber"
          data={summary.may}
          totalMonths={totalMonths}
          unit="chiếc"
          tasks={tasks}
          taskField="may_xe"
        />
        <ResourceTable
          title="Vật liệu"
          icon={Box}
          color="orange"
          data={summary.vl}
          totalMonths={totalMonths}
          unit=""
          tasks={tasks}
          taskField="vat_lieu"
        />
      </div>
    </section>
  );
}

function ResourceTable({ title, icon: Icon, color, data, totalMonths, unit, tasks, taskField }) {
  const [expanded, setExpanded] = useState(true);
  const cellWidth = totalMonths > 24 ? 50 : totalMonths > 12 ? 60 : 80;

  // Build aggregated rows by resource name
  const allResources = new Map(); // ma -> ten
  Object.values(data).forEach((monthData) => {
    Object.entries(monthData).forEach(([ma, info]) => {
      if (!allResources.has(ma)) allResources.set(ma, info.ten);
    });
  });

  const colorMap = {
    blue: "text-blue-400 bg-blue-500/10 border-blue-500/30",
    amber: "text-amber-400 bg-amber-500/10 border-amber-500/30",
    orange: "text-orange-400 bg-orange-500/10 border-orange-500/30",
  };

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-4 py-3 hover:bg-zinc-900/60 transition-colors"
      >
        <Icon size={14} className={cn("flex-shrink-0", colorMap[color].split(" ")[0])} />
        <span className="text-sm font-semibold text-zinc-200">{title}</span>
        <span className="text-xs text-zinc-500">· {allResources.size} loại</span>
        <ChevronRight size={14} className={cn("ml-auto text-zinc-500 transition-transform", expanded && "rotate-90")} />
      </button>

      {expanded && (
        <div className="overflow-x-auto border-t border-zinc-800">
          <div style={{ minWidth: `${280 + totalMonths * cellWidth}px` }}>
            <table className="w-full text-xs">
              <thead className="bg-zinc-900/60">
                <tr>
                  <th className="w-72 px-4 py-2 text-left font-semibold text-zinc-500 uppercase tracking-wider text-[10px] border-r border-zinc-800">
                    Tên / Loại
                  </th>
                  {Array.from({ length: totalMonths }).map((_, i) => (
                    <th
                      key={i}
                      className="px-1 py-2 text-center font-bold text-zinc-500 border-r border-zinc-800/40"
                      style={{ width: `${cellWidth}px` }}
                    >
                      {monthLabel(i + 1)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allResources.size === 0 ? (
                  <tr>
                    <td colSpan={totalMonths + 1} className="px-4 py-6 text-center text-sm text-zinc-500">
                      Chưa có phân bổ. Bấm vào công tác để thêm {title.toLowerCase()}.
                    </td>
                  </tr>
                ) : (
                  Array.from(allResources.entries()).map(([ma, ten]) => (
                    <tr key={ma} className="border-t border-zinc-800/40 hover:bg-zinc-900/30 transition-colors">
                      <td className="w-72 px-4 py-2 border-r border-zinc-800/40">
                        <div className="font-medium text-zinc-200 truncate">{ten}</div>
                        <div className="text-[10px] text-zinc-600 font-mono">{ma}</div>
                      </td>
                      {Array.from({ length: totalMonths }).map((_, i) => {
                        const monthNum = i + 1;
                        const monthData = data[monthNum];
                        const cellValue = monthData?.[ma]?.total || 0;
                        return (
                          <td
                            key={i}
                            className="px-1 py-2 text-center border-r border-zinc-800/40"
                            style={{ width: `${cellWidth}px` }}
                          >
                            {cellValue > 0 ? (
                              <span className={cn("inline-block px-1.5 py-0.5 rounded font-semibold text-[10px] border", colorMap[color])}>
                                {fmt(cellValue)}
                              </span>
                            ) : (
                              <span className="text-zinc-700">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}

                {/* Totals row */}
                {allResources.size > 0 && (
                  <tr className="border-t border-zinc-700 bg-zinc-900/60">
                    <td className="w-72 px-4 py-2 border-r border-zinc-800/40 text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                      Tổng cộng
                    </td>
                    {Array.from({ length: totalMonths }).map((_, i) => {
                      const monthNum = i + 1;
                      const monthData = data[monthNum] || {};
                      const total = Object.values(monthData).reduce((s, r) => s + r.total, 0);
                      return (
                        <td
                          key={i}
                          className="px-1 py-2 text-center border-r border-zinc-800/40 font-bold text-zinc-300"
                          style={{ width: `${cellWidth}px` }}
                        >
                          {total > 0 ? fmt(total) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Edit Task Modal ─────────────────────────────────────────────────────
function TaskEditModal({ task, totalMonths, database, onSave, onClose }) {
  const [maCT, setMaCT] = useState(task.ma_ct || "");
  const [tenCT, setTenCT] = useState(task.ten_ct || "");
  const [khoiLuong, setKhoiLuong] = useState(task.khoi_luong || 0);
  const [donVi, setDonVi] = useState(task.don_vi || "");
  const [start, setStart] = useState(task.start_month || 1);
  const [end, setEnd] = useState(task.end_month || 1);
  const [progress, setProgress] = useState(task.progress || 0);
  const [nhonCong, setNhonCong] = useState(task.nhon_cong || []);
  const [mayXe, setMayXe] = useState(task.may_xe || []);
  const [vatLieu, setVatLieu] = useState(task.vat_lieu || []);
  const [tab, setTab] = useState("info");

  const handleSave = () => {
    onSave({
      ...task,
      ma_ct: maCT.trim() || task.ma_ct,
      ten_ct: tenCT.trim(),
      khoi_luong: Number(khoiLuong) || 0,
      don_vi: donVi.trim(),
      start_month: Math.max(1, Math.min(start, totalMonths)),
      end_month: Math.min(totalMonths, Math.max(end, start)),
      progress: Math.min(100, Math.max(0, Number(progress) || 0)),
      nhon_cong: nhonCong,
      may_xe: mayXe,
      vat_lieu: vatLieu,
    });
  };

  // Available months for this task
  const availableMonths = Array.from({ length: end - start + 1 }, (_, i) => start + i);

  return (
    <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[90vh] rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-mono">{task.ma_ct}</div>
            <h2 className="text-lg font-bold text-zinc-100">{tenCT || "Công tác"}</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-zinc-800 transition-colors">
            <X size={18} className="text-zinc-500" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-800 px-6">
          <TabButton active={tab === "info"} onClick={() => setTab("info")}>📋 Thông tin</TabButton>
          <TabButton active={tab === "nhon_cong"} onClick={() => setTab("nhon_cong")}>👥 Nhân công · {nhonCong.length}</TabButton>
          <TabButton active={tab === "may_xe"} onClick={() => setTab("may_xe")}>🚗 Máy/Xe · {mayXe.length}</TabButton>
          <TabButton active={tab === "vat_lieu"} onClick={() => setTab("vat_lieu")}>📦 Vật liệu · {vatLieu.length}</TabButton>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === "info" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Mã công tác">
                  <input value={maCT} onChange={(e) => setMaCT(e.target.value)} className="cpm-input cpm-mono" />
                </Field>
                <Field label="Đơn vị">
                  <input value={donVi} onChange={(e) => setDonVi(e.target.value)} className="cpm-input" />
                </Field>
              </div>
              <Field label="Tên công tác">
                <input value={tenCT} onChange={(e) => setTenCT(e.target.value)} className="cpm-input" />
              </Field>
              <Field label="Khối lượng">
                <input type="number" value={khoiLuong} onChange={(e) => setKhoiLuong(e.target.value)} className="cpm-input cpm-mono" />
              </Field>
              <div className="grid grid-cols-3 gap-4">
                <Field label="Bắt đầu (tháng)">
                  <input type="number" value={start} onChange={(e) => setStart(parseInt(e.target.value) || 1)} min="1" max={totalMonths} className="cpm-input cpm-mono text-orange-400 font-bold" />
                </Field>
                <Field label="Kết thúc (tháng)">
                  <input type="number" value={end} onChange={(e) => setEnd(parseInt(e.target.value) || 1)} min="1" max={totalMonths} className="cpm-input cpm-mono text-orange-400 font-bold" />
                </Field>
                <Field label="Tiến độ %">
                  <input type="number" value={progress} onChange={(e) => setProgress(parseInt(e.target.value) || 0)} min="0" max="100" className="cpm-input cpm-mono text-green-400 font-bold" />
                </Field>
              </div>
              <div className="text-xs text-zinc-500 bg-zinc-800/40 px-3 py-2 rounded">
                Thời lượng: <span className="font-bold text-zinc-300">{end - start + 1} tháng</span> ({monthLabel(start)} → {monthLabel(end)})
              </div>
            </div>
          )}

          {tab === "nhon_cong" && (
            <ResourceEditor
              title="Nhân công"
              items={nhonCong}
              setItems={setNhonCong}
              availableMonths={availableMonths}
              codePrefix="NC"
              codeField="ma_nc"
              suggestions={database?.bang_nc?.map((nc) => ({ ma: nc.ma_nc, ten: nc.ten })) || []}
              unit="người"
            />
          )}

          {tab === "may_xe" && (
            <ResourceEditor
              title="Máy/Xe"
              items={mayXe}
              setItems={setMayXe}
              availableMonths={availableMonths}
              codePrefix="M"
              codeField="ma_may"
              suggestions={database?.bang_may?.map((m) => ({ ma: m.ma_may, ten: m.ten })) || []}
              unit="chiếc"
            />
          )}

          {tab === "vat_lieu" && (
            <ResourceEditor
              title="Vật liệu"
              items={vatLieu}
              setItems={setVatLieu}
              availableMonths={availableMonths}
              codePrefix="VL"
              codeField="ma_vl"
              suggestions={database?.bang_vl?.map((v) => ({ ma: v.ma_vl, ten: v.ten })) || []}
              unit=""
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-zinc-800">
          <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400">
            Hủy
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-gradient-to-r from-orange-500 to-red-600 text-white font-semibold hover:shadow-lg hover:shadow-orange-500/30 transition-all"
          >
            <Save size={14} /> Lưu thay đổi
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Resource Editor (within modal) ──────────────────────────────────────
function ResourceEditor({ title, items, setItems, availableMonths, codeField, suggestions, unit }) {
  const addItem = (suggestion) => {
    const newItem = {
      month: availableMonths[0] || 1,
      [codeField]: suggestion?.ma || "",
      ten: suggestion?.ten || "",
      so_luong: 1,
    };
    setItems([...items, newItem]);
  };

  const updateItem = (i, key, value) => {
    setItems(items.map((it, idx) => (idx === i ? { ...it, [key]: value } : it)));
  };

  const removeItem = (i) => {
    setItems(items.filter((_, idx) => idx !== i));
  };

  return (
    <div className="space-y-3">
      {/* Quick-add from M2 suggestions */}
      {suggestions.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold mb-2">Thêm nhanh từ M2</div>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 bg-zinc-950/60 rounded border border-zinc-800">
            {suggestions.slice(0, 30).map((s) => (
              <button
                key={s.ma}
                onClick={() => addItem(s)}
                className="px-2 py-1 text-[11px] rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white transition-colors"
              >
                + {s.ten}
              </button>
            ))}
            {suggestions.length > 30 && (
              <span className="px-2 py-1 text-[11px] text-zinc-600">+{suggestions.length - 30} khác…</span>
            )}
          </div>
        </div>
      )}

      <button
        onClick={() => addItem(null)}
        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-dashed border-zinc-700 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300 transition-colors text-xs"
      >
        <Plus size={12} /> Thêm thủ công
      </button>

      {/* Item list */}
      {items.length === 0 ? (
        <div className="text-center py-8 text-sm text-zinc-500">Chưa có {title.toLowerCase()} nào</div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-12 gap-2 px-2 text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
            <div className="col-span-2">Tháng</div>
            <div className="col-span-2">Mã</div>
            <div className="col-span-5">Tên</div>
            <div className="col-span-2 text-right">Số lượng</div>
            <div className="col-span-1" />
          </div>
          {items.map((it, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-center bg-zinc-950/60 border border-zinc-800 rounded p-2">
              <input
                type="number"
                value={it.month}
                onChange={(e) => updateItem(i, "month", parseInt(e.target.value) || 1)}
                min={availableMonths[0]}
                max={availableMonths[availableMonths.length - 1]}
                className="col-span-2 px-2 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded text-orange-400 font-mono font-bold focus:border-orange-500/50 focus:outline-none"
              />
              <input
                value={it[codeField] || ""}
                onChange={(e) => updateItem(i, codeField, e.target.value)}
                placeholder="—"
                className="col-span-2 px-2 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded text-zinc-300 font-mono focus:border-orange-500/50 focus:outline-none"
              />
              <input
                value={it.ten || ""}
                onChange={(e) => updateItem(i, "ten", e.target.value)}
                placeholder="Tên"
                className="col-span-5 px-2 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded text-zinc-200 focus:border-orange-500/50 focus:outline-none"
              />
              <input
                type="number"
                value={it.so_luong || 0}
                onChange={(e) => updateItem(i, "so_luong", Number(e.target.value) || 0)}
                className="col-span-2 px-2 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded text-zinc-200 font-mono text-right focus:border-orange-500/50 focus:outline-none"
              />
              <button
                onClick={() => removeItem(i)}
                className="col-span-1 p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-colors mx-auto"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────
function getWorkItemsList(database) {
  if (!database) return [];
  // M2 uses bang_ct format
  if (Array.isArray(database.bang_ct)) {
    return database.bang_ct.map((c) => ({
      ma_ct: c.ma_ct || c.so_hieu_dm,
      ten_ct: c.ten || c.ten_ct,
      don_vi: c.don_vi || "",
      khoi_luong: c.khoi_luong || 0,
    }));
  }
  if (Array.isArray(database.cong_tac_list)) return database.cong_tac_list;
  if (Array.isArray(database.ct_list)) return database.ct_list;
  return [];
}

function generateTasksFromCT(ctList, totalMonths, database) {
  if (!ctList.length) return [];

  const totalQty = ctList.reduce((s, c) => s + (c.khoi_luong || 0), 0);
  let acc = 0;

  return ctList.map((c, idx) => {
    const qty = c.khoi_luong || 0;
    let durationMonths, startMonth, endMonth;

    if (totalQty > 0 && qty > 0) {
      const ratio = qty / totalQty;
      durationMonths = Math.max(1, Math.round(ratio * totalMonths));
      startMonth = Math.max(1, Math.ceil((acc / totalQty) * totalMonths) + 1);
      endMonth = Math.min(totalMonths, startMonth + durationMonths - 1);
    } else {
      // Distribute equally
      const perTask = Math.max(1, Math.floor(totalMonths / ctList.length));
      startMonth = Math.min(totalMonths, idx * perTask + 1);
      endMonth = Math.min(totalMonths, startMonth + perTask - 1);
    }

    acc += qty;

    // Auto-allocate resources from M2 ct_nc, ct_may, ct_vl
    const nhon_cong = autoAllocate(database?.ct_nc, c.ma_ct, "ma_nc", "ten_nc", "so_cong", database?.bang_nc, "ma_nc", startMonth, endMonth);
    const may_xe = autoAllocate(database?.ct_may, c.ma_ct, "ma_may", "ten_may", "so_ca", database?.bang_may, "ma_may", startMonth, endMonth);
    const vat_lieu = autoAllocate(database?.ct_vl, c.ma_ct, "ma_vl", "ten_vl", "hao_phi", database?.bang_vl, "ma_vl", startMonth, endMonth);

    return {
      id: `task-${idx}`,
      ma_ct: c.ma_ct,
      ten_ct: c.ten_ct,
      khoi_luong: qty,
      don_vi: c.don_vi,
      start_month: startMonth,
      end_month: endMonth,
      progress: 0,
      nhon_cong,
      may_xe,
      vat_lieu,
    };
  });
}

function autoAllocate(junctionList, ma_ct, codeField, nameField, qtyField, masterList, masterCodeField, startMonth, endMonth) {
  if (!Array.isArray(junctionList)) return [];
  const matches = junctionList.filter((j) => j.ma_ct === ma_ct);
  if (!matches.length) return [];

  const numMonths = endMonth - startMonth + 1;
  const result = [];

  matches.forEach((m) => {
    const totalQty = m[qtyField] || 0;
    if (totalQty === 0) return;
    const perMonth = totalQty / numMonths;
    const masterEntry = masterList?.find((mm) => mm[masterCodeField] === m[codeField]);

    for (let mo = startMonth; mo <= endMonth; mo++) {
      result.push({
        month: mo,
        [codeField]: m[codeField] || "",
        ten: masterEntry?.ten || m[nameField] || "",
        so_luong: Math.round(perMonth * 100) / 100,
      });
    }
  });

  return result;
}

// ─── Small components ────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-gradient-to-br from-zinc-900/80 to-zinc-950 px-3 py-2.5">
      <div className="flex items-baseline gap-2">
        <span className="text-lg">{icon}</span>
        <span className="text-base font-bold text-zinc-100">{value}</span>
      </div>
      <div className="text-[10px] uppercase tracking-wider text-zinc-500 mt-1 font-semibold">{label}</div>
      {sub && <div className="text-[10px] text-zinc-600 mt-0.5">{sub}</div>}
    </div>
  );
}

function SectionHeader({ icon: Icon, color, title }) {
  const colorMap = { orange: "text-orange-400", green: "text-green-400" };
  return (
    <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
      <Icon size={16} className={colorMap[color]} />
      <span className="text-zinc-200">{title}</span>
    </h2>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "px-3 py-2.5 text-xs font-semibold transition-colors border-b-2",
        active ? "text-orange-400 border-orange-500" : "text-zinc-500 border-transparent hover:text-zinc-300"
      )}
    >
      {children}
    </button>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-[10px] uppercase tracking-wider text-zinc-500 font-semibold mb-1.5">{label}</label>
      {children}
    </div>
  );
}

function LoadingState() {
  return <div className="flex items-center justify-center py-32 text-zinc-500">Đang tải dashboard…</div>;
}
