import { useState, useRef, useMemo, useEffect } from "react";
import * as XLSX from "xlsx";

// ============================================================
// HELPERS
// ============================================================
const fmt = (n) => (!n || n === 0 ? "0" : Math.round(Number(n)).toLocaleString("vi-VN"));
const fmtDec = (n, d = 2) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: d }));
const signFmt = (n) => n >= 0 ? `+${fmt(n)}` : fmt(n);
const toISO = (d) => new Date(d).toISOString().slice(0, 10);

const S = {
  wrap: { background: "#0d1117", minHeight: "100vh", fontFamily: "'Segoe UI',system-ui,sans-serif", color: "#e6edf3", fontSize: 13 },
  hdr: { background: "linear-gradient(135deg,#0d1117,#1a2332)", borderBottom: "1px solid #30363d", padding: "12px 18px", display: "flex", alignItems: "center", gap: 12 },
  main: { maxWidth: 1320, margin: "0 auto", padding: "16px" },
  card: { background: "#161b22", border: "1px solid #30363d", borderRadius: 10, overflow: "hidden", marginBottom: 14 },
  btnP: { background: "linear-gradient(135deg,#f97316,#dc2626)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13 },
  btnS: { background: "transparent", border: "1px solid #30363d", color: "#8b949e", padding: "7px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12 },
  btnG: { background: "linear-gradient(135deg,#22c55e,#15803d)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13 },
  btnR: { background: "linear-gradient(135deg,#ef4444,#b91c1c)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13 },
  th: (color) => ({ background: "#1c2330", padding: "9px 12px", textAlign: "left", color: color || "#8b949e", fontWeight: 600, borderBottom: "1px solid #30363d", whiteSpace: "nowrap", fontSize: 11, position: "sticky", top: 0 }),
  td: { padding: "8px 12px", borderBottom: "1px solid rgba(48,54,61,.4)", color: "#e6edf3", fontSize: 12 },
  scroll: { overflowX: "auto", maxHeight: 540, overflowY: "auto" },
  tabs: { display: "flex", gap: 4, background: "#161b22", padding: 5, borderRadius: 10, border: "1px solid #30363d", marginBottom: 14, flexWrap: "wrap" },
  sgrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10, marginBottom: 16 },
  input: { background: "#0d1117", border: "1px solid #30363d", color: "#e6edf3", padding: "8px 12px", borderRadius: 6, fontSize: 13, outline: "none" },
};

const Bdg = ({ t, c = "#c084fc", bg = "rgba(168,85,247,.12)", bc = "rgba(168,85,247,.3)" }) => (
  <span style={{ background: bg, border: `1px solid ${bc}`, color: c, fontFamily: "monospace", fontSize: 10, padding: "2px 6px", borderRadius: 3, whiteSpace: "nowrap", display: "inline-block" }}>{t}</span>
);

// ============================================================
// RECONCILIATION CORE
// ============================================================
// For each CT:
//   - plan_kl, plan_tt (from M2 db.bang_ct)
//   - actual_kl (sum of approved NHATKY_KL.khoi_luong)
//   - actual_tt (sum of approved NHATKY_KL.thanh_tien) — but since unit price is fixed, this equals actual_kl × unit_price
//   - variance_kl = actual_kl - plan_kl  (negative = thiếu, positive = vượt)
//   - variance_tt = actual_tt - plan_tt
//   - status: "Đạt" (±5%) | "Vượt KL" (>+5%) | "Thiếu KL" (<-5%) | "Chưa TC"
const reconcile = (db, nhatky, expenses) => {
  if (!db) return null;
  // Build expense lookup by ma_ct
  const expMap = {};
  for (const e of (expenses || [])) {
    if (!expMap[e.ma_ct]) expMap[e.ma_ct] = { chi_vl: 0, chi_nc: 0, chi_may: 0, chi_khac: 0 };
    expMap[e.ma_ct].chi_vl += Number(e.chi_vl) || 0;
    expMap[e.ma_ct].chi_nc += Number(e.chi_nc) || 0;
    expMap[e.ma_ct].chi_may += Number(e.chi_may) || 0;
    expMap[e.ma_ct].chi_khac += Number(e.chi_khac) || 0;
  }

  // Build actual KL lookup by ma_ct from approved nhatky
  const actualMap = {};
  for (const r of (nhatky || [])) {
    if (!r.da_duyet) continue;
    if (!actualMap[r.ma_ct]) actualMap[r.ma_ct] = { kl: 0, tt: 0, lan: 0 };
    actualMap[r.ma_ct].kl += Number(r.khoi_luong) || 0;
    actualMap[r.ma_ct].tt += Number(r.thanh_tien) || 0;
    actualMap[r.ma_ct].lan++;
  }

  const rows = db.bang_ct.map(ct => {
    const plan_kl = ct.khoi_luong || 0;
    const plan_tt = ct.tong_thanh_tien || 0;
    const unit_price = plan_kl > 0 ? plan_tt / plan_kl : 0;
    const act = actualMap[ct.ma_ct] || { kl: 0, tt: 0, lan: 0 };
    const exp = expMap[ct.ma_ct] || { chi_vl: 0, chi_nc: 0, chi_may: 0, chi_khac: 0 };
    const total_chi = exp.chi_vl + exp.chi_nc + exp.chi_may + exp.chi_khac;
    const var_kl = act.kl - plan_kl;
    const var_tt = act.tt - plan_tt;
    const var_kl_pct = plan_kl > 0 ? var_kl / plan_kl : 0;
    // Profit/loss = revenue (act.tt = what gets paid at dự toán rate) - actual expenses
    const lai_lo = act.tt - total_chi;
    let status;
    if (act.kl === 0) status = "Chưa TC";
    else if (Math.abs(var_kl_pct) <= 0.05) status = "Đạt";
    else if (var_kl_pct > 0.05) status = "Vượt KL";
    else status = "Thiếu KL";
    return {
      ma_ct: ct.ma_ct, so_hieu_dm: ct.so_hieu_dm, ten: ct.ten, don_vi: ct.don_vi,
      plan_kl, plan_tt, unit_price,
      actual_kl: act.kl, actual_tt: act.tt, lan: act.lan,
      chi_vl: exp.chi_vl, chi_nc: exp.chi_nc, chi_may: exp.chi_may, chi_khac: exp.chi_khac,
      total_chi, lai_lo,
      var_kl, var_tt, var_kl_pct, status,
    };
  });

  // Totals
  const totals = rows.reduce((t, r) => {
    t.plan_tt += r.plan_tt;
    t.actual_tt += r.actual_tt;
    t.total_chi += r.total_chi;
    t.lai_lo += r.lai_lo;
    t.var_tt += r.var_tt;
    return t;
  }, { plan_tt: 0, actual_tt: 0, total_chi: 0, lai_lo: 0, var_tt: 0 });

  const statusCounts = rows.reduce((c, r) => { c[r.status] = (c[r.status] || 0) + 1; return c; }, {});

  return { rows, totals, statusCounts };
};

// Aggregate expenses by category across the project
const expenseCategorySummary = (recon) => {
  if (!recon) return null;
  return recon.rows.reduce((acc, r) => {
    acc.plan_vl += r.plan_tt * 0.48; // rough breakdown if expenses granular not provided
    acc.chi_vl += r.chi_vl;
    acc.chi_nc += r.chi_nc;
    acc.chi_may += r.chi_may;
    acc.chi_khac += r.chi_khac;
    return acc;
  }, { plan_vl: 0, chi_vl: 0, chi_nc: 0, chi_may: 0, chi_khac: 0 });
};

// ============================================================
// PARSE NHATKY (same as M4)
// ============================================================
const parseNhatKy = async (file, db) => {
  const name = file.name.toLowerCase();
  if (name.endsWith(".json")) {
    const txt = await file.text();
    const arr = JSON.parse(txt);
    return Array.isArray(arr) ? arr : (arr.nhat_ky || arr.nhatky || []);
  }
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const target = wb.SheetNames.find(n => /nhatky|nhật\s*ký|nhat_ky/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[target];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
  return rows.map((r, i) => {
    const get = (...keys) => {
      for (const k of Object.keys(r)) {
        for (const key of keys) {
          if (k.toLowerCase().replace(/\s|_/g, "").includes(key.toLowerCase().replace(/\s|_/g, ""))) return r[k];
        }
      }
      return null;
    };
    const ma_ct = String(get("mact") || "").trim();
    let ngay = get("ngay", "date");
    if (ngay instanceof Date) ngay = toISO(ngay);
    else if (typeof ngay === "number") ngay = toISO(new Date((ngay - 25569) * 86400 * 1000));
    const ctMatch = db?.bang_ct?.find(c => c.ma_ct === ma_ct);
    const kl = Number(get("khoiluong", "kl")) || 0;
    const unitPrice = ctMatch ? ctMatch.tong_thanh_tien / (ctMatch.khoi_luong || 1) : 0;
    return {
      id: String(get("id") || `BC-${String(i + 1).padStart(4, "0")}`),
      ngay: ngay || toISO(new Date()),
      ma_ct,
      khoi_luong: kl,
      da_duyet: !!get("daduyet", "duyet", "approved"),
      thanh_tien: Number(get("thanhtien")) || (kl * unitPrice),
    };
  }).filter(r => r.ma_ct);
};

// ============================================================
// PARSE EXPENSES
// Expected columns (case-insensitive): Ma CT, Chi VL, Chi NC, Chi May, Chi khac, Ghi chu, Ngay
// ============================================================
const parseExpenses = async (file) => {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const target = wb.SheetNames.find(n => /chi\s*phi|chi_phi|expense/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[target];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
  return rows.map((r) => {
    const get = (...keys) => {
      for (const k of Object.keys(r)) {
        for (const key of keys) {
          if (k.toLowerCase().replace(/\s|_/g, "").includes(key.toLowerCase().replace(/\s|_/g, ""))) return r[k];
        }
      }
      return null;
    };
    return {
      ma_ct: String(get("mact") || "").trim(),
      chi_vl: Number(get("chivl", "vl")) || 0,
      chi_nc: Number(get("chinc", "nc")) || 0,
      chi_may: Number(get("chimay", "may")) || 0,
      chi_khac: Number(get("chikhac", "khac")) || 0,
      ghi_chu: String(get("ghichu") || ""),
    };
  }).filter(r => r.ma_ct);
};

// ============================================================
// DEMO DATA
// ============================================================
const generateDemoExpenses = (db) => {
  if (!db) return [];
  // 70-110% of dự toán per CT, with roughly similar VL/NC/Máy ratio
  return db.bang_ct.filter(c => Math.random() > 0.15).map(c => {
    const factor = 0.75 + Math.random() * 0.45; // 75%-120%
    const plan_vl = c.vl_thanh_tien || (c.tong_thanh_tien * 0.48);
    const plan_nc = c.nc_thanh_tien || (c.tong_thanh_tien * 0.30);
    const plan_may = c.may_thanh_tien || (c.tong_thanh_tien * 0.22);
    return {
      ma_ct: c.ma_ct,
      chi_vl: Math.round(plan_vl * factor),
      chi_nc: Math.round(plan_nc * (0.9 + Math.random() * 0.3)),
      chi_may: Math.round(plan_may * (0.85 + Math.random() * 0.35)),
      chi_khac: Math.round(c.tong_thanh_tien * 0.02 * Math.random()),
      ghi_chu: "",
    };
  });
};

const generateDemoNhatKy = (db) => {
  if (!db) return [];
  const out = [];
  const now = new Date();
  let id = 1;
  for (const ct of db.bang_ct) {
    if (Math.random() > 0.85) continue; // 15% chưa TC
    const target = (ct.khoi_luong || 0) * (0.85 + Math.random() * 0.3); // 85-115%
    let done = 0;
    const start = new Date(now); start.setDate(now.getDate() - 60);
    while (done < target) {
      const chunk = Math.min(target - done, target * (0.02 + Math.random() * 0.1));
      const d = new Date(start); d.setDate(start.getDate() + Math.floor(Math.random() * 60));
      const unit_price = ct.tong_thanh_tien / (ct.khoi_luong || 1);
      out.push({
        id: `BC-${String(id++).padStart(4, "0")}`, ngay: toISO(d), ma_ct: ct.ma_ct,
        khoi_luong: +chunk.toFixed(3), da_duyet: true, thanh_tien: chunk * unit_price,
      });
      done += chunk;
    }
  }
  return out.sort((a, b) => a.ngay.localeCompare(b.ngay));
};

// ============================================================
// MAIN
// ============================================================
export default function App() {
  const [db, setDb] = useState(null);
  const [nhatky, setNhatky] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [error, setError] = useState(null);
  const [source, setSource] = useState(null);
  const [tab, setTab] = useState("summary");
  const [statusFilter, setStatusFilter] = useState("all");
  const [drag, setDrag] = useState(false);
  const [search, setSearch] = useState("");
  const dbRef = useRef();
  const nkRef = useRef();
  const expRef = useRef();

  // Auto-load
  useEffect(() => {
    (async () => {
      try {
        if (typeof window !== "undefined" && window.storage) {
          const r = await window.storage.get("module2:database");
          if (r && r.value) {
            const d = JSON.parse(r.value);
            if (d && d.bang_ct) {
              setDb(d); setSource("M2 storage");
              const nk = await window.storage.get("module4:nhatky").catch(() => null);
              if (nk && nk.value) { try { setNhatky(JSON.parse(nk.value)); } catch {} }
              const ex = await window.storage.get("module5:expenses").catch(() => null);
              if (ex && ex.value) { try { setExpenses(JSON.parse(ex.value)); } catch {} }
            }
          }
        }
      } catch (e) {}
    })();
  }, []);

  const handleDbFile = async (file) => {
    try {
      const d = JSON.parse(await file.text());
      if (!d.bang_ct) throw new Error("Cần JSON xuất từ Module 2.");
      setDb(d); setSource(file.name); setError(null);
    } catch (e) { setError("Lỗi DB: " + e.message); }
  };
  const handleNhatKyFile = async (file) => {
    if (!db) return setError("Cần database M2 trước");
    try {
      const arr = await parseNhatKy(file, db);
      setNhatky(arr);
      if (typeof window !== "undefined" && window.storage) await window.storage.set("module4:nhatky", JSON.stringify(arr));
      setError(null);
    } catch (e) { setError("Lỗi nhật ký: " + e.message); }
  };
  const handleExpenseFile = async (file) => {
    try {
      const arr = await parseExpenses(file);
      setExpenses(arr);
      if (typeof window !== "undefined" && window.storage) await window.storage.set("module5:expenses", JSON.stringify(arr));
      setError(null);
    } catch (e) { setError("Lỗi chi phí: " + e.message); }
  };

  const useDemo = () => {
    if (!db) return setError("Cần database M2 trước");
    setNhatky(generateDemoNhatKy(db));
    setExpenses(generateDemoExpenses(db));
  };

  const downloadExpenseTemplate = () => {
    if (!db) return;
    const rows = db.bang_ct.map(c => [c.ma_ct, c.ten, 0, 0, 0, 0, ""]);
    const ws = XLSX.utils.aoa_to_sheet([["Mã CT", "Tên công tác", "Chi VL", "Chi NC", "Chi Máy", "Chi khác", "Ghi chú"], ...rows]);
    ws["!cols"] = [{ wch: 12 }, { wch: 40 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 30 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ChiPhi_Template");
    XLSX.writeFile(wb, "template_chi_phi.xlsx");
  };

  // === RECON ===
  const recon = useMemo(() => reconcile(db, nhatky, expenses), [db, nhatky, expenses]);

  const filtered = useMemo(() => {
    if (!recon) return null;
    const q = search.trim().toLowerCase();
    return {
      ...recon,
      rows: recon.rows.filter(r =>
        (statusFilter === "all" || r.status === statusFilter) &&
        (!q || r.ma_ct.toLowerCase().includes(q) || r.ten.toLowerCase().includes(q) || r.so_hieu_dm.toLowerCase().includes(q))
      )
    };
  }, [recon, statusFilter, search]);

  const updateExpenseInline = (ma_ct, field, value) => {
    const v = Number(value) || 0;
    const existing = expenses.find(e => e.ma_ct === ma_ct);
    let newExp;
    if (existing) {
      newExp = expenses.map(e => e.ma_ct === ma_ct ? { ...e, [field]: v } : e);
    } else {
      newExp = [...expenses, { ma_ct, chi_vl: 0, chi_nc: 0, chi_may: 0, chi_khac: 0, [field]: v }];
    }
    setExpenses(newExp);
    try {
      if (typeof window !== "undefined" && window.storage) window.storage.set("module5:expenses", JSON.stringify(newExp));
    } catch {}
  };

  // === EXPORT ===
  const exportReport = () => {
    if (!recon) return;
    const wb = XLSX.utils.book_new();

    // 1. Tổng quan
    const metaRows = [
      ["BÁO CÁO QUYẾT TOÁN", ""],
      ["Công trình", db?.cong_trinh || ""],
      ["Ngày báo cáo", toISO(new Date())],
      ["", ""],
      ["Tổng dự toán (đ)", Math.round(recon.totals.plan_tt)],
      ["Tổng KL đã thực hiện (đ)", Math.round(recon.totals.actual_tt)],
      ["Tổng chi phí thực tế (đ)", Math.round(recon.totals.total_chi)],
      ["Lãi/Lỗ (đ)", Math.round(recon.totals.lai_lo)],
      ["% Lãi trên dự toán", recon.totals.plan_tt > 0 ? (recon.totals.lai_lo / recon.totals.plan_tt * 100).toFixed(2) + "%" : "—"],
      ["Chênh lệch TT (đ)", Math.round(recon.totals.var_tt)],
      ["", ""],
      ["PHÂN LOẠI CÔNG TÁC", ""],
      ...Object.entries(recon.statusCounts).map(([k, v]) => [k, v]),
    ];
    const wsMeta = XLSX.utils.aoa_to_sheet(metaRows);
    wsMeta["!cols"] = [{ wch: 30 }, { wch: 25 }];
    XLSX.utils.book_append_sheet(wb, wsMeta, "TongQuan");

    // 2. Chi tiết quyết toán
    const ctH = ["Mã CT", "Số hiệu ĐM", "Tên", "ĐVT", "KL DT", "KL TT", "Chênh KL", "% KL", "TT DT (đ)", "TT TT (đ)", "Chi VL", "Chi NC", "Chi Máy", "Chi khác", "Tổng chi", "Lãi/Lỗ", "Trạng thái"];
    const ctR = recon.rows.map(r => [
      r.ma_ct, r.so_hieu_dm, r.ten, r.don_vi,
      +r.plan_kl.toFixed(3), +r.actual_kl.toFixed(3), +r.var_kl.toFixed(3), (r.var_kl_pct * 100).toFixed(1) + "%",
      Math.round(r.plan_tt), Math.round(r.actual_tt),
      Math.round(r.chi_vl), Math.round(r.chi_nc), Math.round(r.chi_may), Math.round(r.chi_khac),
      Math.round(r.total_chi), Math.round(r.lai_lo), r.status
    ]);
    const wsCt = XLSX.utils.aoa_to_sheet([ctH, ...ctR]);
    wsCt["!cols"] = ctH.map((h, i) => ({ wch: i === 2 ? 40 : 14 }));
    XLSX.utils.book_append_sheet(wb, wsCt, "QuyetToan");

    // 3. Sai khác lớn
    const anomalies = recon.rows.filter(r => Math.abs(r.var_kl_pct) > 0.05 || Math.abs(r.lai_lo) > r.plan_tt * 0.1);
    const anoH = ["Mã CT", "Tên", "Loại sai khác", "Dự toán", "Thực tế", "Chênh", "% Chênh"];
    const anoR = anomalies.map(r => {
      const type = Math.abs(r.var_kl_pct) > 0.05 ? `KL ${r.var_kl_pct > 0 ? "vượt" : "thiếu"}` :
                   r.lai_lo < -r.plan_tt * 0.1 ? "Lỗ >10%" : "Lãi >10%";
      return [r.ma_ct, r.ten, type, Math.round(r.plan_tt), Math.round(r.actual_tt), Math.round(r.var_tt), (r.var_kl_pct * 100).toFixed(1) + "%"];
    });
    const wsAno = XLSX.utils.aoa_to_sheet([anoH, ...anoR]);
    wsAno["!cols"] = anoH.map((h, i) => ({ wch: i === 1 ? 40 : 15 }));
    XLSX.utils.book_append_sheet(wb, wsAno, "SaiKhac");

    XLSX.writeFile(wb, `quyet_toan_${toISO(new Date())}.xlsx`);
  };

  // KPI
  const kpi = useMemo(() => {
    if (!recon) return null;
    const t = recon.totals;
    const progress = t.plan_tt > 0 ? t.actual_tt / t.plan_tt : 0;
    const cost_ratio = t.actual_tt > 0 ? t.total_chi / t.actual_tt : 0;
    const profit_pct = t.actual_tt > 0 ? t.lai_lo / t.actual_tt : 0;
    return { progress, cost_ratio, profit_pct, ...t };
  }, [recon]);

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <div style={S.wrap}>
      <div style={S.hdr}>
        <div style={{ width: 36, height: 36, background: "linear-gradient(135deg,#fbbf24,#d97706)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>💰</div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>HỆ THỐNG QUẢN LÝ DỰ TOÁN XÂY DỰNG</div>
          <div style={{ fontSize: 10, color: "#8b949e", letterSpacing: 2 }}>MODULE 5 — QUYẾT TOÁN & ĐỐI CHIẾU NGÂN SÁCH</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {db && <Bdg t={`${db.bang_ct.length} CT`} c="#c084fc" bg="rgba(168,85,247,.12)" bc="rgba(168,85,247,.3)" />}
          {nhatky.length > 0 && <Bdg t={`${nhatky.filter(r=>r.da_duyet).length} BC duyệt`} c="#86efac" bg="rgba(34,197,94,.12)" bc="rgba(34,197,94,.3)" />}
          {expenses.length > 0 && <Bdg t={`${expenses.length} chi phí`} c="#fbbf24" bg="rgba(251,191,36,.12)" bc="rgba(251,191,36,.3)" />}
        </div>
      </div>

      <div style={S.main}>
        <input ref={dbRef} type="file" accept=".json" style={{ display: "none" }} onChange={e => e.target.files[0] && handleDbFile(e.target.files[0])} />
        <input ref={nkRef} type="file" accept=".xlsx,.xls,.csv,.json" style={{ display: "none" }} onChange={e => e.target.files[0] && handleNhatKyFile(e.target.files[0])} />
        <input ref={expRef} type="file" accept=".xlsx,.xls,.csv,.json" style={{ display: "none" }} onChange={e => e.target.files[0] && handleExpenseFile(e.target.files[0])} />

        {error && (
          <div style={{ background: "rgba(239,68,68,.08)", border: "1px solid rgba(239,68,68,.3)", borderRadius: 10, padding: "12px 16px", marginBottom: 14 }}>
            <div style={{ color: "#fca5a5", fontWeight: 600 }}>⚠️ {error}</div>
          </div>
        )}

        {!db && (
          <div
            style={{ border: `2px dashed ${drag ? "#fbbf24" : "#30363d"}`, borderRadius: 12, padding: "50px 20px", textAlign: "center", cursor: "pointer", background: drag ? "rgba(251,191,36,.05)" : "#161b22" }}
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) handleDbFile(e.dataTransfer.files[0]); }}
            onClick={() => dbRef.current?.click()}
          >
            <div style={{ fontSize: 52, marginBottom: 14 }}>📥</div>
            <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 6 }}>Import Database từ Module 2</div>
            <div style={{ color: "#8b949e", marginBottom: 18, fontSize: 12 }}>Kéo-thả hoặc chọn file <code style={{ background: "#1c2330", padding: "1px 6px", borderRadius: 3 }}>module2_db_*.json</code></div>
            <button style={S.btnP} onClick={e => { e.stopPropagation(); dbRef.current?.click(); }}>📁 Chọn file</button>
          </div>
        )}

        {db && (
          <>
            {/* HEADER */}
            <div style={{ ...S.card, padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <span style={{ fontSize: 22 }}>🏗️</span>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 10, color: "#8b949e", textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>Công trình</div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{db.cong_trinh}</div>
              </div>
              <Bdg t={`Nguồn: ${source}`} c="#60a5fa" bg="rgba(59,130,246,.1)" bc="rgba(59,130,246,.3)" />
              <button style={S.btnS} onClick={() => { setDb(null); setNhatky([]); setExpenses([]); }}>🔄 Đổi</button>
            </div>

            {/* DATA LOADERS */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 10, marginBottom: 14 }}>
              <div style={{ ...S.card, padding: 14, borderLeft: "3px solid #22c55e" }}>
                <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 6 }}>📝 NHẬT KÝ KHỐI LƯỢNG</div>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>{nhatky.length > 0 ? `${nhatky.filter(r=>r.da_duyet).length} báo cáo đã duyệt` : "Chưa có"}</div>
                <button style={{ ...S.btnS, width: "100%" }} onClick={() => nkRef.current?.click()}>📁 Tải NHATKY_KL từ M3</button>
              </div>
              <div style={{ ...S.card, padding: 14, borderLeft: "3px solid #fbbf24" }}>
                <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 6 }}>💸 CHI PHÍ THỰC TẾ</div>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>{expenses.length > 0 ? `${expenses.length} dòng chi phí` : "Chưa có"}</div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button style={{ ...S.btnS, flex: 1 }} onClick={() => expRef.current?.click()}>📁 Tải</button>
                  <button style={{ ...S.btnS, flex: 1 }} onClick={downloadExpenseTemplate}>⬇ Mẫu</button>
                </div>
              </div>
              <div style={{ ...S.card, padding: 14, borderLeft: "3px solid #a855f7" }}>
                <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 6 }}>🎲 DEMO</div>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>Tạo dữ liệu mẫu để xem nhanh</div>
                <button style={{ ...S.btnS, width: "100%" }} onClick={useDemo}>🎲 Dùng demo (NK + CP)</button>
              </div>
            </div>

            {recon && kpi && (
              <>
                {/* KPI */}
                <div style={S.sgrid}>
                  {[
                    { lbl: "Tổng Dự Toán", val: fmt(kpi.plan_tt) + " đ", color: "#60a5fa" },
                    { lbl: "Đã Thực Hiện", val: fmt(kpi.actual_tt) + " đ", color: "#3b82f6", sub: `${(kpi.progress * 100).toFixed(1)}% dự toán` },
                    { lbl: "Tổng Chi Phí", val: fmt(kpi.total_chi) + " đ", color: "#f97316", sub: kpi.actual_tt > 0 ? `${(kpi.cost_ratio * 100).toFixed(1)}% doanh thu` : "" },
                    { lbl: kpi.lai_lo >= 0 ? "Lãi Dự Kiến" : "Lỗ Dự Kiến", val: signFmt(kpi.lai_lo) + " đ", color: kpi.lai_lo >= 0 ? "#22c55e" : "#ef4444", sub: `${(kpi.profit_pct * 100).toFixed(1)}%` },
                    { lbl: "Chênh TT", val: signFmt(kpi.var_tt) + " đ", color: kpi.var_tt >= 0 ? "#22c55e" : "#ef4444" },
                  ].map(c => (
                    <div key={c.lbl} style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 10, padding: 14, borderLeft: `3px solid ${c.color}` }}>
                      <div style={{ fontSize: 10, color: "#8b949e", textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>{c.lbl}</div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: c.color }}>{c.val}</div>
                      {c.sub && <div style={{ fontSize: 10, color: "#484f58", marginTop: 2 }}>{c.sub}</div>}
                    </div>
                  ))}
                </div>

                {/* TABS */}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
                  <div style={S.tabs}>
                    {[
                      { id: "summary", label: "📊 Tổng quan" },
                      { id: "detail", label: "📋 Chi tiết quyết toán" },
                      { id: "anomaly", label: "⚠️ Bất thường" },
                      { id: "category", label: "🧩 Theo loại chi phí" },
                    ].map(t => (
                      <button key={t.id} onClick={() => setTab(t.id)}
                        style={{ ...S.btnS, background: tab === t.id ? "#0d1117" : "transparent", color: tab === t.id ? "#fbbf24" : "#8b949e", borderColor: tab === t.id ? "#fbbf24" : "transparent", padding: "6px 14px", fontWeight: tab === t.id ? 700 : 400 }}>
                        {t.label}
                      </button>
                    ))}
                  </div>
                  {tab === "detail" && (
                    <>
                      <input style={S.input} placeholder="🔍 Tìm..." value={search} onChange={e => setSearch(e.target.value)} />
                      <select style={S.input} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                        <option value="all">Tất cả trạng thái</option>
                        <option value="Đạt">Đạt</option>
                        <option value="Vượt KL">Vượt KL</option>
                        <option value="Thiếu KL">Thiếu KL</option>
                        <option value="Chưa TC">Chưa TC</option>
                      </select>
                    </>
                  )}
                  <div style={{ flex: 1 }} />
                  <button style={S.btnG} onClick={exportReport}>⬇ Xuất báo cáo XLSX</button>
                </div>

                {/* SUMMARY TAB */}
                {tab === "summary" && (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 14, marginBottom: 14 }}>
                      {/* Status pie */}
                      <div style={S.card}>
                        <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                          <b>📈 Phân loại công tác ({recon.rows.length})</b>
                        </div>
                        <div style={{ padding: 14 }}>
                          {Object.entries(recon.statusCounts).map(([status, cnt]) => {
                            const pct = cnt / recon.rows.length;
                            const color = status === "Đạt" ? "#22c55e" : status === "Vượt KL" ? "#3b82f6" : status === "Thiếu KL" ? "#f97316" : "#8b949e";
                            return (
                              <div key={status} style={{ marginBottom: 8 }}>
                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                                  <span style={{ color }}>{status}</span>
                                  <span style={{ fontFamily: "monospace", color: "#8b949e" }}>{cnt} ({(pct * 100).toFixed(0)}%)</span>
                                </div>
                                <div style={{ height: 8, background: "#0d1117", borderRadius: 4, overflow: "hidden", border: "1px solid #30363d" }}>
                                  <div style={{ height: "100%", width: `${pct * 100}%`, background: color }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Profit breakdown */}
                      <div style={S.card}>
                        <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                          <b>💰 Cân đối tài chính</b>
                        </div>
                        <div style={{ padding: 14, fontSize: 12, lineHeight: 1.9 }}>
                          <div style={{ display: "flex", justifyContent: "space-between" }}><span>Dự toán:</span><b style={{ fontFamily: "monospace", color: "#60a5fa" }}>{fmt(kpi.plan_tt)} đ</b></div>
                          <div style={{ display: "flex", justifyContent: "space-between" }}><span>Đã thực hiện:</span><b style={{ fontFamily: "monospace", color: "#3b82f6" }}>{fmt(kpi.actual_tt)} đ</b></div>
                          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 6, borderTop: "1px solid #30363d" }}><span>Tổng chi phí:</span><b style={{ fontFamily: "monospace", color: "#f97316" }}>-{fmt(kpi.total_chi)} đ</b></div>
                          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 6, borderTop: "1px solid #30363d", fontSize: 14, fontWeight: 700 }}>
                            <span>Lãi/Lỗ:</span>
                            <b style={{ fontFamily: "monospace", color: kpi.lai_lo >= 0 ? "#22c55e" : "#ef4444" }}>{signFmt(kpi.lai_lo)} đ</b>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", color: "#8b949e", fontSize: 11 }}>
                            <span>Tỷ lệ lãi / doanh thu:</span>
                            <span style={{ fontFamily: "monospace", color: kpi.profit_pct >= 0 ? "#4ade80" : "#fca5a5" }}>{(kpi.profit_pct * 100).toFixed(2)}%</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Top performers & worst */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(420px,1fr))", gap: 14 }}>
                      <div style={S.card}>
                        <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                          <b style={{ color: "#22c55e" }}>🏆 Top 5 CT Lãi cao nhất</b>
                        </div>
                        <div style={{ padding: 10 }}>
                          {recon.rows.filter(r => r.actual_kl > 0).sort((a, b) => b.lai_lo - a.lai_lo).slice(0, 5).map(r => (
                            <div key={r.ma_ct} style={{ display: "flex", gap: 10, padding: "6px 0", borderBottom: "1px solid rgba(48,54,61,.4)", fontSize: 12 }}>
                              <Bdg t={r.ma_ct} />
                              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.ten}</span>
                              <b style={{ fontFamily: "monospace", color: "#22c55e" }}>{signFmt(r.lai_lo)}</b>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div style={S.card}>
                        <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                          <b style={{ color: "#ef4444" }}>🔻 Top 5 CT Lỗ nhiều nhất</b>
                        </div>
                        <div style={{ padding: 10 }}>
                          {recon.rows.filter(r => r.actual_kl > 0).sort((a, b) => a.lai_lo - b.lai_lo).slice(0, 5).map(r => (
                            <div key={r.ma_ct} style={{ display: "flex", gap: 10, padding: "6px 0", borderBottom: "1px solid rgba(48,54,61,.4)", fontSize: 12 }}>
                              <Bdg t={r.ma_ct} />
                              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.ten}</span>
                              <b style={{ fontFamily: "monospace", color: "#ef4444" }}>{signFmt(r.lai_lo)}</b>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* DETAIL TAB */}
                {tab === "detail" && filtered && (
                  <div style={S.card}>
                    <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                      <b>📋 Chi tiết quyết toán từng công tác ({filtered.rows.length}/{recon.rows.length})</b>
                      {expenses.length === 0 && <span style={{ marginLeft: 10, fontSize: 11, color: "#fbbf24" }}>💡 Tip: Có thể gõ trực tiếp vào ô Chi phí</span>}
                    </div>
                    <div style={S.scroll}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                        <thead><tr>
                          <th style={S.th()}>Mã CT</th>
                          <th style={S.th()}>Tên</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>KL DT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>KL TT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>% KL</th>
                          <th style={{ ...S.th("#60a5fa"), textAlign: "right" }}>TT DT</th>
                          <th style={{ ...S.th("#3b82f6"), textAlign: "right" }}>TT TT</th>
                          <th style={{ ...S.th("#f97316"), textAlign: "right" }}>Chi VL</th>
                          <th style={{ ...S.th("#22c55e"), textAlign: "right" }}>Chi NC</th>
                          <th style={{ ...S.th("#fb923c"), textAlign: "right" }}>Chi Máy</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>Chi khác</th>
                          <th style={{ ...S.th("#fbbf24"), textAlign: "right" }}>Lãi/Lỗ</th>
                          <th style={S.th()}>TT</th>
                        </tr></thead>
                        <tbody>
                          {filtered.rows.map(r => {
                            const statusColor = r.status === "Đạt" ? "#22c55e" : r.status === "Vượt KL" ? "#3b82f6" : r.status === "Thiếu KL" ? "#f97316" : "#8b949e";
                            return (
                              <tr key={r.ma_ct}>
                                <td style={S.td}><Bdg t={r.ma_ct} /></td>
                                <td style={{ ...S.td, maxWidth: 260, whiteSpace: "normal" }}>{r.ten}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(r.plan_kl, 2)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#60a5fa" }}>{fmtDec(r.actual_kl, 2)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: Math.abs(r.var_kl_pct) > 0.05 ? (r.var_kl_pct > 0 ? "#3b82f6" : "#f97316") : "#22c55e" }}>{r.plan_kl > 0 ? (r.var_kl_pct * 100).toFixed(1) + "%" : "—"}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#60a5fa" }}>{fmt(r.plan_tt)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#3b82f6" }}>{fmt(r.actual_tt)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", padding: 3 }}>
                                  <input type="number" defaultValue={Math.round(r.chi_vl) || ""} onBlur={e => updateExpenseInline(r.ma_ct, "chi_vl", e.target.value)}
                                    style={{ width: 90, background: "#0d1117", border: "1px solid #30363d", color: "#f97316", padding: "3px 6px", borderRadius: 3, fontFamily: "monospace", fontSize: 11, textAlign: "right" }} />
                                </td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", padding: 3 }}>
                                  <input type="number" defaultValue={Math.round(r.chi_nc) || ""} onBlur={e => updateExpenseInline(r.ma_ct, "chi_nc", e.target.value)}
                                    style={{ width: 90, background: "#0d1117", border: "1px solid #30363d", color: "#22c55e", padding: "3px 6px", borderRadius: 3, fontFamily: "monospace", fontSize: 11, textAlign: "right" }} />
                                </td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", padding: 3 }}>
                                  <input type="number" defaultValue={Math.round(r.chi_may) || ""} onBlur={e => updateExpenseInline(r.ma_ct, "chi_may", e.target.value)}
                                    style={{ width: 90, background: "#0d1117", border: "1px solid #30363d", color: "#fb923c", padding: "3px 6px", borderRadius: 3, fontFamily: "monospace", fontSize: 11, textAlign: "right" }} />
                                </td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", padding: 3 }}>
                                  <input type="number" defaultValue={Math.round(r.chi_khac) || ""} onBlur={e => updateExpenseInline(r.ma_ct, "chi_khac", e.target.value)}
                                    style={{ width: 90, background: "#0d1117", border: "1px solid #30363d", color: "#8b949e", padding: "3px 6px", borderRadius: 3, fontFamily: "monospace", fontSize: 11, textAlign: "right" }} />
                                </td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: r.lai_lo >= 0 ? "#22c55e" : "#ef4444", fontWeight: 700 }}>{signFmt(r.lai_lo)}</td>
                                <td style={S.td}><Bdg t={r.status} c={statusColor} bg={`${statusColor}20`} bc={`${statusColor}50`} /></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ANOMALY TAB */}
                {tab === "anomaly" && (
                  <div style={S.card}>
                    <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                      <b style={{ color: "#ef4444" }}>⚠️ Công tác có sai khác lớn</b>
                    </div>
                    <div style={S.scroll}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                        <thead><tr>
                          <th style={S.th()}>Mã CT</th>
                          <th style={S.th()}>Tên</th>
                          <th style={S.th()}>Loại sai khác</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>KL DT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>KL TT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>% KL</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>TT DT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>TT TT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>Lãi/Lỗ</th>
                        </tr></thead>
                        <tbody>
                          {recon.rows.filter(r => Math.abs(r.var_kl_pct) > 0.05 || Math.abs(r.lai_lo) > r.plan_tt * 0.1)
                            .sort((a, b) => Math.abs(b.var_tt) - Math.abs(a.var_tt))
                            .map(r => {
                              const types = [];
                              if (r.var_kl_pct > 0.05) types.push({ t: "KL vượt", c: "#3b82f6" });
                              if (r.var_kl_pct < -0.05) types.push({ t: "KL thiếu", c: "#f97316" });
                              if (r.lai_lo < -r.plan_tt * 0.1) types.push({ t: "Lỗ >10%", c: "#ef4444" });
                              if (r.lai_lo > r.plan_tt * 0.1) types.push({ t: "Lãi >10%", c: "#22c55e" });
                              return (
                                <tr key={r.ma_ct}>
                                  <td style={S.td}><Bdg t={r.ma_ct} /></td>
                                  <td style={{ ...S.td, maxWidth: 260, whiteSpace: "normal" }}>{r.ten}</td>
                                  <td style={S.td}>
                                    {types.map(t => <Bdg key={t.t} t={t.t} c={t.c} bg={`${t.c}20`} bc={`${t.c}50`} />)}
                                  </td>
                                  <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(r.plan_kl, 2)}</td>
                                  <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(r.actual_kl, 2)}</td>
                                  <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: r.var_kl_pct > 0 ? "#3b82f6" : "#f97316" }}>{r.plan_kl > 0 ? signFmt(r.var_kl_pct * 100) + "%" : "—"}</td>
                                  <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#8b949e" }}>{fmt(r.plan_tt)}</td>
                                  <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#60a5fa" }}>{fmt(r.actual_tt)}</td>
                                  <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: r.lai_lo >= 0 ? "#22c55e" : "#ef4444", fontWeight: 700 }}>{signFmt(r.lai_lo)}</td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* CATEGORY TAB */}
                {tab === "category" && (() => {
                  const sumVL = recon.rows.reduce((s, r) => s + r.chi_vl, 0);
                  const sumNC = recon.rows.reduce((s, r) => s + r.chi_nc, 0);
                  const sumMAY = recon.rows.reduce((s, r) => s + r.chi_may, 0);
                  const sumKhac = recon.rows.reduce((s, r) => s + r.chi_khac, 0);
                  const total = sumVL + sumNC + sumMAY + sumKhac;
                  const cats = [
                    { lbl: "Vật liệu", val: sumVL, color: "#3b82f6" },
                    { lbl: "Nhân công", val: sumNC, color: "#22c55e" },
                    { lbl: "Xe máy", val: sumMAY, color: "#f97316" },
                    { lbl: "Khác", val: sumKhac, color: "#8b949e" },
                  ];
                  return (
                    <>
                      <div style={{ ...S.card, padding: 18 }}>
                        <b style={{ fontSize: 14, marginBottom: 14, display: "block" }}>💸 Cơ cấu chi phí thực tế</b>
                        {cats.map(c => (
                          <div key={c.lbl} style={{ marginBottom: 10 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4, fontSize: 12 }}>
                              <b style={{ color: c.color }}>{c.lbl}</b>
                              <span style={{ fontFamily: "monospace", color: "#8b949e" }}>{fmt(c.val)} đ ({total > 0 ? (c.val / total * 100).toFixed(1) : 0}%)</span>
                            </div>
                            <div style={{ height: 12, background: "#0d1117", borderRadius: 6, overflow: "hidden", border: "1px solid #30363d" }}>
                              <div style={{ height: "100%", width: `${total > 0 ? (c.val / total) * 100 : 0}%`, background: c.color }} />
                            </div>
                          </div>
                        ))}
                        <div style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid #30363d", display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                          <b>TỔNG CHI PHÍ</b>
                          <b style={{ fontFamily: "monospace", color: "#f97316" }}>{fmt(total)} đ</b>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
