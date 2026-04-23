import { useState, useRef, useMemo, useEffect } from "react";
import * as XLSX from "xlsx";

// ============================================================
// HELPERS
// ============================================================
const fmt = (n) => (!n || n === 0 ? "0" : Math.round(Number(n)).toLocaleString("vi-VN"));
const fmtDec = (n, d = 2) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: d }));
const today = () => new Date();
const toISO = (d) => d.toISOString().slice(0, 10);

// Grouping keys
const dayKey = (d) => toISO(new Date(d));
const weekKey = (d) => {
  const dt = new Date(d);
  const jan1 = new Date(dt.getFullYear(), 0, 1);
  const days = Math.floor((dt - jan1) / (86400 * 1000));
  const week = Math.ceil((days + jan1.getDay() + 1) / 7);
  return `${dt.getFullYear()}-W${String(week).padStart(2, "0")}`;
};
const monthKey = (d) => {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
};
const quarterKey = (d) => {
  const dt = new Date(d);
  return `${dt.getFullYear()}-Q${Math.floor(dt.getMonth() / 3) + 1}`;
};
const yearKey = (d) => new Date(d).getFullYear().toString();

const S = {
  wrap: { background: "#0d1117", minHeight: "100vh", fontFamily: "'Segoe UI',system-ui,sans-serif", color: "#e6edf3", fontSize: 13 },
  hdr: { background: "linear-gradient(135deg,#0d1117,#1a2332)", borderBottom: "1px solid #30363d", padding: "12px 18px", display: "flex", alignItems: "center", gap: 12 },
  main: { maxWidth: 1320, margin: "0 auto", padding: "16px" },
  card: { background: "#161b22", border: "1px solid #30363d", borderRadius: 10, overflow: "hidden", marginBottom: 14 },
  btnP: { background: "linear-gradient(135deg,#f97316,#dc2626)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13 },
  btnS: { background: "transparent", border: "1px solid #30363d", color: "#8b949e", padding: "7px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12 },
  btnG: { background: "linear-gradient(135deg,#22c55e,#15803d)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13 },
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
// SAMPLE DATA GENERATOR (in case NHATKY_KL is empty)
// ============================================================
const generateSampleNhatKy = (db) => {
  if (!db || !db.bang_ct || !db.bang_ct.length) return [];
  const out = [];
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 90); // 90 ngày gần đây
  const reporters = ["Nguyễn Văn A", "Trần Thị B", "Lê Văn C", "Phạm Thị D"];
  let id = 1;
  for (let d = new Date(startDate); d <= now; d.setDate(d.getDate() + 1)) {
    // Skip weekends ~30%
    if ((d.getDay() === 0 || d.getDay() === 6) && Math.random() > 0.4) continue;
    // 1-4 reports per working day
    const n = 1 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const ct = db.bang_ct[Math.floor(Math.random() * db.bang_ct.length)];
      const planKL = ct.khoi_luong || 100;
      // daily KL = 0.5% to 3% of total
      const kl = +(planKL * (0.005 + Math.random() * 0.025)).toFixed(3);
      const unitPrice = ct.tong_thanh_tien / (planKL || 1);
      out.push({
        id: `BC-${String(id++).padStart(4, "0")}`,
        ngay: toISO(d),
        ma_ct: ct.ma_ct,
        ten_ct: ct.ten,
        don_vi: ct.don_vi,
        khoi_luong: kl,
        vi_tri: `Km${(Math.random() * 2 + 19).toFixed(2)}`,
        ca: ["Sáng", "Chiều", "Tối"][Math.floor(Math.random() * 3)],
        nguoi_bao_cao: reporters[Math.floor(Math.random() * reporters.length)],
        ghi_chu: "",
        da_duyet: Math.random() > 0.15, // 85% approved
        nguoi_duyet: "Quản lý dự án",
        thanh_tien: kl * unitPrice,
      });
    }
  }
  return out.sort((a, b) => a.ngay.localeCompare(b.ngay));
};

// ============================================================
// PARSING: read NHATKY_KL from uploaded file (xlsx/csv/json)
// ============================================================
const parseNhatKy = async (file, db) => {
  const name = file.name.toLowerCase();
  if (name.endsWith(".json")) {
    const txt = await file.text();
    const arr = JSON.parse(txt);
    return Array.isArray(arr) ? arr : (arr.nhat_ky || arr.nhatky || []);
  }
  // XLSX or CSV via SheetJS
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  // Prefer sheet named NHATKY_KL
  const target = wb.SheetNames.find(n => /nhatky|nhật\s*ký|nhat_ky/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[target];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
  // Normalize into expected shape
  const norm = rows.map((r, i) => {
    // Find keys case-insensitively
    const get = (...keys) => {
      for (const k of Object.keys(r)) {
        for (const key of keys) {
          if (k.toLowerCase().replace(/\s|_/g, "").includes(key.toLowerCase().replace(/\s|_/g, ""))) return r[k];
        }
      }
      return null;
    };
    const ma_ct = String(get("mact", "mact", "ma ct", "macongtac") || "").trim();
    let ngay = get("ngay", "date");
    if (ngay instanceof Date) ngay = toISO(ngay);
    else if (typeof ngay === "number") ngay = toISO(new Date((ngay - 25569) * 86400 * 1000));
    else if (typeof ngay === "string") { const d = new Date(ngay); if (!isNaN(d)) ngay = toISO(d); }
    const ctMatch = db?.bang_ct?.find(c => c.ma_ct === ma_ct);
    const kl = Number(get("khoiluong", "kl", "soluong")) || 0;
    const unitPrice = ctMatch ? ctMatch.tong_thanh_tien / (ctMatch.khoi_luong || 1) : 0;
    return {
      id: String(get("id") || `BC-${String(i + 1).padStart(4, "0")}`),
      ngay: ngay || toISO(new Date()),
      ma_ct,
      ten_ct: String(get("tenct", "ten cong tac", "tencongtac") || ctMatch?.ten || ""),
      don_vi: String(get("donvi", "đvt", "dvt", "unit") || ctMatch?.don_vi || ""),
      khoi_luong: kl,
      vi_tri: String(get("vitri", "vị trí", "lytrinh") || ""),
      ca: String(get("ca") || ""),
      nguoi_bao_cao: String(get("nguoibaocao", "reporter", "nguoi bao cao") || ""),
      ghi_chu: String(get("ghichu", "notes", "note") || ""),
      da_duyet: !!get("daduyet", "duyet", "approved"),
      nguoi_duyet: String(get("nguoiduyet", "approver") || ""),
      thanh_tien: Number(get("thanhtien", "thanh tien")) || (kl * unitPrice),
    };
  }).filter(r => r.ma_ct);
  return norm;
};

// ============================================================
// AGGREGATION
// ============================================================
const aggregate = (nhatky, keyFn, approvedOnly = false) => {
  const map = {};
  for (const r of nhatky) {
    if (approvedOnly && !r.da_duyet) continue;
    const k = keyFn(r.ngay);
    if (!map[k]) map[k] = { key: k, count: 0, kl: 0, thanh_tien: 0, approved_count: 0, approved_kl: 0, approved_tt: 0 };
    map[k].count++;
    map[k].kl += r.khoi_luong || 0;
    map[k].thanh_tien += r.thanh_tien || 0;
    if (r.da_duyet) {
      map[k].approved_count++;
      map[k].approved_kl += r.khoi_luong || 0;
      map[k].approved_tt += r.thanh_tien || 0;
    }
  }
  return Object.values(map).sort((a, b) => a.key.localeCompare(b.key));
};

const aggregateByCT = (nhatky, db) => {
  const map = {};
  for (const r of nhatky) {
    if (!map[r.ma_ct]) {
      const ct = db?.bang_ct?.find(c => c.ma_ct === r.ma_ct);
      map[r.ma_ct] = {
        ma_ct: r.ma_ct,
        ten: r.ten_ct || ct?.ten || "",
        don_vi: r.don_vi || ct?.don_vi || "",
        kl_du_toan: ct?.khoi_luong || 0,
        tt_du_toan: ct?.tong_thanh_tien || 0,
        kl_thuc_hien: 0,
        kl_da_duyet: 0,
        tt_thuc_hien: 0,
        tt_da_duyet: 0,
        so_lan: 0,
      };
    }
    const m = map[r.ma_ct];
    m.kl_thuc_hien += r.khoi_luong || 0;
    m.tt_thuc_hien += r.thanh_tien || 0;
    m.so_lan++;
    if (r.da_duyet) {
      m.kl_da_duyet += r.khoi_luong || 0;
      m.tt_da_duyet += r.thanh_tien || 0;
    }
  }
  return Object.values(map).sort((a, b) => b.tt_da_duyet - a.tt_da_duyet);
};

// ============================================================
// CHART (simple SVG bar chart)
// ============================================================
const BarChart = ({ data, xKey = "key", yKey = "approved_tt", color = "#22c55e", height = 220, label = "" }) => {
  if (!data || !data.length) return <div style={{ color: "#484f58", textAlign: "center", padding: 40 }}>Chưa có dữ liệu</div>;
  const max = Math.max(...data.map(d => d[yKey] || 0), 1);
  const w = 800, barW = Math.max(12, Math.min(60, (w - 80) / data.length - 4));
  const chartH = height - 40;
  return (
    <div style={{ overflowX: "auto" }}>
      <svg width={Math.max(w, data.length * (barW + 4) + 80)} height={height} style={{ display: "block" }}>
        {/* Y-axis labels */}
        {[0, 0.25, 0.5, 0.75, 1].map(f => {
          const y = 10 + chartH - chartH * f;
          return (
            <g key={f}>
              <line x1={60} x2={w - 10} y1={y} y2={y} stroke="#30363d" strokeDasharray={f === 0 ? "" : "2,2"} />
              <text x={55} y={y + 4} textAnchor="end" fill="#8b949e" fontSize={10}>{fmt(max * f)}</text>
            </g>
          );
        })}
        {/* Bars */}
        {data.map((d, i) => {
          const v = d[yKey] || 0;
          const h = (v / max) * chartH;
          const x = 60 + i * (barW + 4);
          const y = 10 + chartH - h;
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={h} fill={color} opacity={0.9} rx={2}>
                <title>{`${d[xKey]}: ${fmt(v)} đ`}</title>
              </rect>
              <text x={x + barW / 2} y={height - 6} textAnchor="middle" fill="#8b949e" fontSize={9} transform={`rotate(-35 ${x + barW / 2} ${height - 6})`}>
                {String(d[xKey]).substring(0, 10)}
              </text>
            </g>
          );
        })}
        {label && <text x={w / 2} y={height - 22} textAnchor="middle" fill="#8b949e" fontSize={11}>{label}</text>}
      </svg>
    </div>
  );
};

// ============================================================
// MAIN
// ============================================================
export default function App() {
  const [db, setDb] = useState(null);
  const [nhatky, setNhatky] = useState([]);
  const [error, setError] = useState(null);
  const [period, setPeriod] = useState("month"); // day | week | month | quarter | year
  const [tab, setTab] = useState("chart");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [onlyApproved, setOnlyApproved] = useState(true);
  const [drag, setDrag] = useState(false);
  const [source, setSource] = useState(null); // "M2 storage" | "M3 storage" | filename | "demo"
  const inputRef = useRef();
  const nkRef = useRef();

  // Auto-load db from M2 storage
  useEffect(() => {
    (async () => {
      try {
        if (typeof window !== "undefined" && window.storage) {
          const r = await window.storage.get("module2:database");
          if (r && r.value) {
            const d = JSON.parse(r.value);
            if (d && d.bang_ct) {
              setDb(d);
              setSource("M2 storage");
              // Also try to load nhatky from M3/M4 storage
              const nk = await window.storage.get("module4:nhatky").catch(() => null);
              if (nk && nk.value) {
                try { setNhatky(JSON.parse(nk.value)); } catch (e) {}
              }
            }
          }
        }
      } catch (e) { /* noop */ }
    })();
  }, []);

  const handleDbFile = async (file) => {
    if (!file) return;
    try {
      const txt = await file.text();
      const d = JSON.parse(txt);
      if (!d.bang_ct) throw new Error("Cần JSON xuất từ Module 2.");
      setDb(d);
      setSource(file.name);
      setError(null);
    } catch (e) { setError("Lỗi: " + e.message); }
  };

  const handleNhatKyFile = async (file) => {
    if (!file || !db) return;
    try {
      const arr = await parseNhatKy(file, db);
      setNhatky(arr);
      try {
        if (typeof window !== "undefined" && window.storage) {
          await window.storage.set("module4:nhatky", JSON.stringify(arr));
        }
      } catch (e) {}
      setError(null);
    } catch (e) { setError("Lỗi nhật ký: " + e.message); }
  };

  const useDemo = () => {
    if (!db) { setError("Cần import database M2 trước"); return; }
    const data = generateSampleNhatKy(db);
    setNhatky(data);
    setError(null);
  };

  const clearNhatky = () => { setNhatky([]); };

  // Filtering by date range
  const filtered = useMemo(() => {
    return nhatky.filter(r => {
      if (dateFrom && r.ngay < dateFrom) return false;
      if (dateTo && r.ngay > dateTo) return false;
      if (onlyApproved && !r.da_duyet) return false;
      return true;
    });
  }, [nhatky, dateFrom, dateTo, onlyApproved]);

  // Aggregated timeseries
  const keyFn = useMemo(() => {
    return { day: dayKey, week: weekKey, month: monthKey, quarter: quarterKey, year: yearKey }[period];
  }, [period]);

  const timeseries = useMemo(() => aggregate(filtered, keyFn, false), [filtered, keyFn]);
  const ctProgress = useMemo(() => aggregateByCT(filtered, db), [filtered, db]);

  // KPI
  const kpi = useMemo(() => {
    const totalPlan = db?.bang_ct?.reduce((s, c) => s + (c.tong_thanh_tien || 0), 0) || 0;
    const totalKL = filtered.reduce((s, r) => s + (r.khoi_luong || 0), 0);
    const totalTT = filtered.reduce((s, r) => s + (r.thanh_tien || 0), 0);
    const approvedTT = filtered.filter(r => r.da_duyet).reduce((s, r) => s + (r.thanh_tien || 0), 0);
    const ctDone = new Set(filtered.filter(r => r.da_duyet).map(r => r.ma_ct)).size;
    return { totalPlan, totalKL, totalTT, approvedTT, ctDone, progress: totalPlan > 0 ? approvedTT / totalPlan : 0 };
  }, [filtered, db]);

  const exportReport = () => {
    const wb = XLSX.utils.book_new();

    const metaRows = [
      ["Báo cáo tiến độ", ""],
      ["Công trình", db?.cong_trinh || ""],
      ["Ngày báo cáo", toISO(new Date())],
      ["Khoảng thời gian", `${dateFrom || "(đầu)"} → ${dateTo || "(nay)"}`],
      ["Kỳ báo cáo", period],
      ["Chỉ tính báo cáo đã duyệt", onlyApproved ? "Có" : "Không"],
      ["", ""],
      ["Tổng dự toán", Math.round(kpi.totalPlan)],
      ["Tổng KL thực hiện (báo cáo)", Math.round(kpi.totalTT)],
      ["Đã duyệt", Math.round(kpi.approvedTT)],
      ["% Hoàn thành", (kpi.progress * 100).toFixed(2) + "%"],
      ["Số CT đã động", kpi.ctDone],
    ];
    const wsMeta = XLSX.utils.aoa_to_sheet(metaRows);
    wsMeta["!cols"] = [{ wch: 28 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(wb, wsMeta, "Tong_Quan");

    // Timeseries
    const tsHeaders = ["Kỳ", "Số báo cáo", "Tổng KL", "Tổng thành tiền", "Báo cáo đã duyệt", "KL đã duyệt", "TT đã duyệt"];
    const tsRows = timeseries.map(t => [t.key, t.count, +t.kl.toFixed(3), Math.round(t.thanh_tien), t.approved_count, +t.approved_kl.toFixed(3), Math.round(t.approved_tt)]);
    const wsTs = XLSX.utils.aoa_to_sheet([tsHeaders, ...tsRows]);
    wsTs["!cols"] = tsHeaders.map(() => ({ wch: 18 }));
    XLSX.utils.book_append_sheet(wb, wsTs, `TheoKy_${period}`);

    // By CT
    const ctHeaders = ["Mã CT", "Tên", "ĐVT", "KL dự toán", "TT dự toán", "KL thực hiện", "KL đã duyệt", "TT đã duyệt", "% HT", "Số lần báo"];
    const ctRows = ctProgress.map(c => [c.ma_ct, c.ten, c.don_vi, +c.kl_du_toan.toFixed(2), Math.round(c.tt_du_toan), +c.kl_thuc_hien.toFixed(2), +c.kl_da_duyet.toFixed(2), Math.round(c.tt_da_duyet), c.kl_du_toan > 0 ? (c.kl_da_duyet / c.kl_du_toan * 100).toFixed(1) + "%" : "—", c.so_lan]);
    const wsCt = XLSX.utils.aoa_to_sheet([ctHeaders, ...ctRows]);
    wsCt["!cols"] = ctHeaders.map((h, i) => ({ wch: i === 1 ? 40 : 15 }));
    XLSX.utils.book_append_sheet(wb, wsCt, "TheoCongTac");

    // Raw data
    const rawHeaders = ["ID", "Ngày", "Mã CT", "Tên CT", "ĐVT", "KL", "Vị trí", "Ca", "Người báo cáo", "Ghi chú", "Đã duyệt", "Thành tiền"];
    const rawRows = filtered.map(r => [r.id, r.ngay, r.ma_ct, r.ten_ct, r.don_vi, r.khoi_luong, r.vi_tri, r.ca, r.nguoi_bao_cao, r.ghi_chu, r.da_duyet ? "✓" : "", Math.round(r.thanh_tien)]);
    const wsRaw = XLSX.utils.aoa_to_sheet([rawHeaders, ...rawRows]);
    wsRaw["!cols"] = rawHeaders.map(() => ({ wch: 15 }));
    XLSX.utils.book_append_sheet(wb, wsRaw, "Chi_Tiet");

    XLSX.writeFile(wb, `baocao_tiendo_${period}_${toISO(new Date())}.xlsx`);
  };

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <div style={S.wrap}>
      <div style={S.hdr}>
        <div style={{ width: 36, height: 36, background: "linear-gradient(135deg,#a855f7,#7e22ce)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>📈</div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>HỆ THỐNG QUẢN LÝ DỰ TOÁN XÂY DỰNG</div>
          <div style={{ fontSize: 10, color: "#8b949e", letterSpacing: 2 }}>MODULE 4 — BÁO CÁO KHỐI LƯỢNG & TIẾN ĐỘ</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {db && <Bdg t={`${db.bang_ct.length} CT`} c="#c084fc" bg="rgba(168,85,247,.12)" bc="rgba(168,85,247,.3)" />}
          {nhatky.length > 0 && <Bdg t={`${filtered.length}/${nhatky.length} báo cáo`} c="#86efac" bg="rgba(34,197,94,.12)" bc="rgba(34,197,94,.3)" />}
        </div>
      </div>

      <div style={S.main}>
        <input ref={inputRef} type="file" accept=".json" style={{ display: "none" }} onChange={e => e.target.files[0] && handleDbFile(e.target.files[0])} />
        <input ref={nkRef} type="file" accept=".xlsx,.xls,.csv,.json" style={{ display: "none" }} onChange={e => e.target.files[0] && handleNhatKyFile(e.target.files[0])} />

        {error && (
          <div style={{ background: "rgba(239,68,68,.08)", border: "1px solid rgba(239,68,68,.3)", borderRadius: 10, padding: "12px 16px", marginBottom: 14 }}>
            <div style={{ color: "#fca5a5", fontWeight: 600 }}>⚠️ {error}</div>
          </div>
        )}

        {/* LOAD DATABASE */}
        {!db && (
          <div
            style={{ border: `2px dashed ${drag ? "#a855f7" : "#30363d"}`, borderRadius: 12, padding: "50px 20px", textAlign: "center", cursor: "pointer", background: drag ? "rgba(168,85,247,.05)" : "#161b22" }}
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) handleDbFile(e.dataTransfer.files[0]); }}
            onClick={() => inputRef.current?.click()}
          >
            <div style={{ fontSize: 52, marginBottom: 14 }}>📥</div>
            <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 6 }}>Import Database từ Module 2</div>
            <div style={{ color: "#8b949e", marginBottom: 18, fontSize: 12 }}>Kéo-thả hoặc chọn file <code style={{ background: "#1c2330", padding: "1px 6px", borderRadius: 3 }}>module2_db_*.json</code></div>
            <button style={S.btnP} onClick={e => { e.stopPropagation(); inputRef.current?.click(); }}>📁 Chọn file</button>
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
              <button style={S.btnS} onClick={() => { setDb(null); setNhatky([]); }}>🔄 Đổi</button>
            </div>

            {/* LOAD NHAT KY */}
            {nhatky.length === 0 && (
              <div style={{ ...S.card, padding: 18 }}>
                <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 14 }}>📖 Tải Nhật ký khối lượng</div>
                <div style={{ color: "#8b949e", fontSize: 12, marginBottom: 14, lineHeight: 1.6 }}>
                  Nhật ký khối lượng là dữ liệu field-reporter ghi từ Module 3 (Google Sheet). Bạn có thể tải file về dưới dạng:
                  <ul style={{ margin: "4px 0", paddingLeft: 20 }}>
                    <li><b>.xlsx</b> — File → Download → Excel (sẽ có sheet NHATKY_KL)</li>
                    <li><b>.csv</b> — Download chỉ tab NHATKY_KL</li>
                    <li><b>.json</b> — Export tay hoặc qua Apps Script</li>
                  </ul>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button style={S.btnP} onClick={() => nkRef.current?.click()}>📁 Tải file NHATKY_KL</button>
                  <button style={S.btnS} onClick={useDemo}>🎲 Dùng dữ liệu demo (90 ngày)</button>
                </div>
              </div>
            )}

            {/* DATA LOADED */}
            {nhatky.length > 0 && (
              <>
                {/* FILTERS */}
                <div style={{ ...S.card, padding: 14 }}>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontSize: 10, color: "#8b949e", marginBottom: 3 }}>Từ ngày</div>
                      <input type="date" style={S.input} value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: "#8b949e", marginBottom: 3 }}>Đến ngày</div>
                      <input type="date" style={S.input} value={dateTo} onChange={e => setDateTo(e.target.value)} />
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: "#8b949e", marginBottom: 3 }}>Kỳ</div>
                      <select style={S.input} value={period} onChange={e => setPeriod(e.target.value)}>
                        <option value="day">Ngày</option>
                        <option value="week">Tuần</option>
                        <option value="month">Tháng</option>
                        <option value="quarter">Quý</option>
                        <option value="year">Năm</option>
                      </select>
                    </div>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#8b949e", cursor: "pointer", marginTop: 16 }}>
                      <input type="checkbox" checked={onlyApproved} onChange={e => setOnlyApproved(e.target.checked)} />
                      <span>Chỉ báo cáo đã duyệt</span>
                    </label>
                    <div style={{ flex: 1 }} />
                    <button style={S.btnG} onClick={exportReport}>⬇ Xuất báo cáo XLSX</button>
                    <button style={S.btnS} onClick={clearNhatky}>🗑️ Xóa nhật ký</button>
                    <button style={S.btnS} onClick={() => nkRef.current?.click()}>📁 Tải file khác</button>
                  </div>
                </div>

                {/* KPI */}
                <div style={S.sgrid}>
                  {[
                    { lbl: "Tổng Dự Toán", val: fmt(kpi.totalPlan) + " đ", color: "#fbbf24" },
                    { lbl: "Đã Thực Hiện", val: fmt(kpi.totalTT) + " đ", color: "#3b82f6", sub: `${filtered.length} báo cáo` },
                    { lbl: "Đã Duyệt", val: fmt(kpi.approvedTT) + " đ", color: "#22c55e", sub: `${filtered.filter(r => r.da_duyet).length} báo cáo` },
                    { lbl: "% Hoàn Thành", val: (kpi.progress * 100).toFixed(2) + "%", color: kpi.progress > 0.7 ? "#22c55e" : kpi.progress > 0.3 ? "#f97316" : "#ef4444" },
                    { lbl: "Số CT Đã Động", val: `${kpi.ctDone} / ${db.bang_ct.length}`, color: "#a855f7", sub: `${(kpi.ctDone / db.bang_ct.length * 100).toFixed(1)}% công tác có báo cáo` },
                  ].map(c => (
                    <div key={c.lbl} style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 10, padding: 14, borderLeft: `3px solid ${c.color}` }}>
                      <div style={{ fontSize: 10, color: "#8b949e", textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>{c.lbl}</div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: c.color }}>{c.val}</div>
                      {c.sub && <div style={{ fontSize: 10, color: "#484f58", marginTop: 2 }}>{c.sub}</div>}
                    </div>
                  ))}
                </div>

                {/* TABS */}
                <div style={S.tabs}>
                  {[
                    { id: "chart", label: "📊 Biểu đồ theo kỳ" },
                    { id: "timeseries", label: "📅 Bảng theo kỳ" },
                    { id: "ct", label: "🏗️ Tiến độ công tác" },
                    { id: "raw", label: "📋 Dữ liệu gốc" },
                  ].map(t => (
                    <button key={t.id} onClick={() => setTab(t.id)}
                      style={{ ...S.btnS, background: tab === t.id ? "#0d1117" : "transparent", color: tab === t.id ? "#a855f7" : "#8b949e", borderColor: tab === t.id ? "#a855f7" : "transparent", padding: "6px 14px", fontWeight: tab === t.id ? 700 : 400 }}>
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* CHART TAB */}
                {tab === "chart" && (
                  <>
                    <div style={S.card}>
                      <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                        <b style={{ color: "#22c55e" }}>💰 Thành tiền đã duyệt theo {period === "day" ? "ngày" : period === "week" ? "tuần" : period === "month" ? "tháng" : period === "quarter" ? "quý" : "năm"}</b>
                      </div>
                      <div style={{ padding: 14 }}>
                        <BarChart data={timeseries} xKey="key" yKey="approved_tt" color="#22c55e" height={240} />
                      </div>
                    </div>
                    <div style={S.card}>
                      <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                        <b style={{ color: "#3b82f6" }}>📊 Số lượng báo cáo theo kỳ</b>
                      </div>
                      <div style={{ padding: 14 }}>
                        <BarChart data={timeseries} xKey="key" yKey="count" color="#3b82f6" height={200} />
                      </div>
                    </div>
                  </>
                )}

                {/* TIMESERIES TABLE */}
                {tab === "timeseries" && (
                  <div style={S.card}>
                    <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                      <b>Bảng thống kê theo {period}</b>
                    </div>
                    <div style={S.scroll}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                        <thead><tr>
                          <th style={S.th()}>Kỳ</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>Số báo cáo</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>Tổng KL</th>
                          <th style={{ ...S.th("#3b82f6"), textAlign: "right" }}>Tổng TT (đ)</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>Đã duyệt (báo cáo)</th>
                          <th style={{ ...S.th("#22c55e"), textAlign: "right" }}>TT đã duyệt (đ)</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>% duyệt</th>
                        </tr></thead>
                        <tbody>
                          {timeseries.map((t, i) => (
                            <tr key={i} style={{ background: i % 2 ? "rgba(255,255,255,.015)" : "transparent" }}>
                              <td style={{ ...S.td, fontFamily: "monospace", fontWeight: 600 }}>{t.key}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{t.count}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(t.kl, 2)}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#60a5fa" }}>{fmt(t.thanh_tien)}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{t.approved_count}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#4ade80", fontWeight: 600 }}>{fmt(t.approved_tt)}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#8b949e" }}>{t.count > 0 ? (t.approved_count / t.count * 100).toFixed(0) : 0}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* CT PROGRESS */}
                {tab === "ct" && (
                  <div style={S.card}>
                    <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                      <b style={{ color: "#a855f7" }}>🏗️ Tiến độ theo từng công tác ({ctProgress.length} CT có báo cáo)</b>
                    </div>
                    <div style={S.scroll}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                        <thead><tr>
                          <th style={S.th()}>Mã CT</th>
                          <th style={S.th()}>Tên</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>KL DT</th>
                          <th style={{ ...S.th("#60a5fa"), textAlign: "right" }}>KL đã TC</th>
                          <th style={{ ...S.th("#4ade80"), textAlign: "right" }}>KL đã duyệt</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>% HT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>TT DT (đ)</th>
                          <th style={{ ...S.th("#4ade80"), textAlign: "right" }}>TT đã duyệt</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>Số lần</th>
                        </tr></thead>
                        <tbody>
                          {ctProgress.map((c, i) => {
                            const pct = c.kl_du_toan > 0 ? c.kl_da_duyet / c.kl_du_toan : 0;
                            return (
                              <tr key={i} style={{ background: i % 2 ? "rgba(255,255,255,.015)" : "transparent" }}>
                                <td style={S.td}><Bdg t={c.ma_ct} /></td>
                                <td style={{ ...S.td, maxWidth: 280, whiteSpace: "normal" }}>{c.ten}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(c.kl_du_toan, 2)} {c.don_vi}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#60a5fa" }}>{fmtDec(c.kl_thuc_hien, 2)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#4ade80" }}>{fmtDec(c.kl_da_duyet, 2)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>
                                  <div style={{ position: "relative", width: 80, height: 16, background: "#0d1117", borderRadius: 3, overflow: "hidden", display: "inline-block", border: "1px solid #30363d" }}>
                                    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, pct * 100)}%`, background: pct > 0.7 ? "#22c55e" : pct > 0.3 ? "#f97316" : "#ef4444" }} />
                                    <div style={{ position: "relative", textAlign: "center", lineHeight: "16px", fontSize: 10, color: "#fff", fontWeight: 700 }}>{(pct * 100).toFixed(0)}%</div>
                                  </div>
                                </td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#8b949e" }}>{fmt(c.tt_du_toan)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#4ade80", fontWeight: 600 }}>{fmt(c.tt_da_duyet)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{c.so_lan}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* RAW */}
                {tab === "raw" && (
                  <div style={S.card}>
                    <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                      <b>📋 Chi tiết ({filtered.length} báo cáo sau lọc)</b>
                    </div>
                    <div style={S.scroll}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                        <thead><tr>
                          <th style={S.th()}>ID</th>
                          <th style={S.th()}>Ngày</th>
                          <th style={S.th()}>Mã CT</th>
                          <th style={S.th()}>Tên CT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>KL</th>
                          <th style={S.th()}>ĐVT</th>
                          <th style={S.th()}>Vị trí</th>
                          <th style={S.th()}>Ca</th>
                          <th style={S.th()}>Người báo</th>
                          <th style={S.th()}>Duyệt?</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>TT (đ)</th>
                        </tr></thead>
                        <tbody>
                          {filtered.slice(0, 500).map((r, i) => (
                            <tr key={i} style={{ background: i % 2 ? "rgba(255,255,255,.015)" : "transparent" }}>
                              <td style={{ ...S.td, fontFamily: "monospace", color: "#8b949e" }}>{r.id}</td>
                              <td style={{ ...S.td, fontFamily: "monospace" }}>{r.ngay}</td>
                              <td style={S.td}><Bdg t={r.ma_ct} /></td>
                              <td style={{ ...S.td, maxWidth: 220, whiteSpace: "normal", overflow: "hidden", textOverflow: "ellipsis" }}>{r.ten_ct}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(r.khoi_luong, 3)}</td>
                              <td style={{ ...S.td, color: "#8b949e" }}>{r.don_vi}</td>
                              <td style={{ ...S.td, color: "#8b949e" }}>{r.vi_tri}</td>
                              <td style={{ ...S.td, color: "#8b949e" }}>{r.ca}</td>
                              <td style={{ ...S.td, color: "#8b949e" }}>{r.nguoi_bao_cao}</td>
                              <td style={S.td}>{r.da_duyet ? <Bdg t="✓" c="#86efac" bg="rgba(34,197,94,.1)" bc="rgba(34,197,94,.3)" /> : <Bdg t="⏳" c="#fbbf24" bg="rgba(251,191,36,.1)" bc="rgba(251,191,36,.3)" />}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", fontWeight: 600 }}>{fmt(r.thanh_tien)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {filtered.length > 500 && (
                        <div style={{ padding: 10, textAlign: "center", color: "#484f58", fontSize: 11 }}>
                          Hiển thị 500/{filtered.length}. Xuất XLSX để xem toàn bộ.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
