import { useState, useRef, useMemo, useEffect } from "react";
import * as XLSX from "xlsx";

const fmt = (n) => (!n || n === 0 ? "—" : Math.round(Number(n)).toLocaleString("vi-VN"));
const fmtDec = (n, d = 4) => (n === null || n === undefined || n === "" ? "—" : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: d }));
const DM_REGEX = /^[A-Z]{2}\.\d{3,5}[a-z]{0,3}$/;
const STEPS = ["Import dữ liệu", "Phân tích đơn giá", "Bảng Master", "Junction & Schema", "Export Database"];

const TABS_M = [
  { id: "ct", label: "🏗️ BANG_CT", color: "#a855f7" },
  { id: "vl", label: "📦 BANG_VL", color: "#3b82f6" },
  { id: "nc", label: "👷 BANG_NC", color: "#22c55e" },
  { id: "may", label: "🚜 BANG_MAY", color: "#f97316" },
];
const TABS_J = [
  { id: "jvl", label: "CT ↔ VL", color: "#3b82f6" },
  { id: "jnc", label: "CT ↔ NC", color: "#22c55e" },
  { id: "jmay", label: "CT ↔ MAY", color: "#f97316" },
];

const S = {
  wrap: { background: "#0d1117", minHeight: "100vh", fontFamily: "'Segoe UI',system-ui,sans-serif", color: "#e6edf3", fontSize: 13 },
  hdr: { background: "linear-gradient(135deg,#0d1117,#1a2332)", borderBottom: "1px solid #30363d", padding: "12px 18px", display: "flex", alignItems: "center", gap: 12 },
  main: { maxWidth: 1320, margin: "0 auto", padding: "16px" },
  stepsRow: { display: "flex", background: "#161b22", border: "1px solid #30363d", borderRadius: 10, overflow: "hidden", marginBottom: 16 },
  card: { background: "#161b22", border: "1px solid #30363d", borderRadius: 10, overflow: "hidden", marginBottom: 14 },
  btnP: { background: "linear-gradient(135deg,#f97316,#dc2626)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 7 },
  btnS: { background: "transparent", border: "1px solid #30363d", color: "#8b949e", padding: "7px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12 },
  btnG: { background: "linear-gradient(135deg,#22c55e,#15803d)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 7 },
  btnB: { background: "linear-gradient(135deg,#3b82f6,#1e40af)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 7 },
  th: (color) => ({ background: "#1c2330", padding: "9px 12px", textAlign: "left", color: color || "#8b949e", fontWeight: 600, borderBottom: "1px solid #30363d", whiteSpace: "nowrap", fontSize: 11, position: "sticky", top: 0, zIndex: 1 }),
  td: { padding: "8px 12px", borderBottom: "1px solid rgba(48,54,61,.4)", color: "#e6edf3", fontSize: 12 },
  scroll: { overflowX: "auto", maxHeight: 540, overflowY: "auto" },
  tabs: { display: "flex", gap: 4, background: "#161b22", padding: 5, borderRadius: 10, border: "1px solid #30363d", marginBottom: 14, flexWrap: "wrap" },
  sgrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 10, marginBottom: 16 },
  err: { background: "rgba(239,68,68,.08)", border: "1px solid rgba(239,68,68,.3)", borderRadius: 10, padding: "12px 16px", display: "flex", gap: 10, marginBottom: 14 },
  ok: { background: "rgba(34,197,94,.08)", border: "1px solid rgba(34,197,94,.3)", borderRadius: 10, padding: "12px 16px", display: "flex", gap: 10, marginBottom: 14 },
  warn: { background: "rgba(251,191,36,.08)", border: "1px solid rgba(251,191,36,.3)", borderRadius: 10, padding: "12px 16px", display: "flex", gap: 10, marginBottom: 14 },
  input: { background: "#0d1117", border: "1px solid #30363d", color: "#e6edf3", padding: "6px 10px", borderRadius: 6, fontSize: 12, outline: "none" },
  editInput: { background: "#0d1117", border: "1px solid #f97316", color: "#fbbf24", padding: "3px 8px", borderRadius: 4, fontSize: 12, outline: "none", width: 110, textAlign: "right", fontFamily: "monospace" },
};

const Bdg = ({ t, c = "#c084fc", bg = "rgba(168,85,247,.12)", bc = "rgba(168,85,247,.3)" }) => (
  <span style={{ background: bg, border: `1px solid ${bc}`, color: c, fontFamily: "monospace", fontSize: 10, padding: "2px 6px", borderRadius: 3, whiteSpace: "nowrap", display: "inline-block" }}>{t}</span>
);

// Excel parsing (same logic as M1)
const parseExcelFile = async (file) => {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const sheets = {};
  for (const name of wb.SheetNames) sheets[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null, raw: true });
  return { sheetNames: wb.SheetNames, sheets };
};

const extractFromExcel = (parsed) => {
  const info = {};
  for (const name of parsed.sheetNames) {
    const rows = parsed.sheets[name];
    let dmCount = 0, compCount = 0, numCols = new Set();
    for (const row of rows) {
      if (!row) continue;
      for (let j = 0; j < row.length; j++) {
        const v = row[j];
        if (v === null || v === undefined || v === "") continue;
        if (typeof v === "string" && DM_REGEX.test(v.trim())) dmCount++;
        if (typeof v === "string" && /^\s*\+\s/.test(v)) compCount++;
        if (typeof v === "number") numCols.add(j);
      }
    }
    info[name] = { rows: rows.length, dmCount, compCount, numCols: [...numCols], isDetailEstimate: dmCount > 20 && numCols.size >= 3 };
  }
  const analysisSheetName = parsed.sheetNames.find(n => (info[n].compCount || 0) > 20 && info[n].isDetailEstimate);
  const estimateSheetName = parsed.sheetNames.find(n => info[n].isDetailEstimate && n !== analysisSheetName) || analysisSheetName;
  const priceSheetName = parsed.sheetNames.find(n => {
    if (n === estimateSheetName) return false;
    const r = parsed.sheets[n];
    if (!r || r.length < 20) return false;
    if (analysisSheetName && r.length !== parsed.sheets[analysisSheetName].length) return false;
    let hits = 0;
    for (const row of r) { if (!row) continue; if (typeof row[5] === "number" && row[5] > 1000 && typeof row[6] === "number") hits++; }
    return hits > 50;
  });

  const workItems = [];
  const currentSection = { v: null };
  if (analysisSheetName) {
    const rows = parsed.sheets[analysisSheetName];
    const priceRows = priceSheetName ? parsed.sheets[priceSheetName] : null;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      let codeIdx = -1, code = null;
      for (let j = 0; j < row.length; j++) {
        if (typeof row[j] === "string" && DM_REGEX.test(row[j].trim())) { codeIdx = j; code = row[j].trim(); break; }
      }
      if (code) {
        const nameIdx = codeIdx + 1;
        const name = (row[nameIdx] && String(row[nameIdx]).trim()) || "";
        const unit = row[nameIdx + 1] || "";
        let qty = 0;
        for (let j = nameIdx + 2; j < row.length; j++) {
          if (typeof row[j] === "number" && row[j] > 0) { qty = row[j]; break; }
        }
        workItems.push({ so_hieu: code, ten: name, don_vi: unit, khoi_luong: qty, vat_lieu: [], nhan_cong: [], may_thi_cong: [] });
        currentSection.v = null; continue;
      }
      const firstText = row.find(v => typeof v === "string" && v.trim());
      if (firstText && typeof firstText === "string") {
        const t = firstText.trim();
        if (/^A\s*\+/.test(t) || /^A-/.test(t)) currentSection.v = "VL";
        else if (/^B\s*\+/.test(t) || /^B-/.test(t)) currentSection.v = "NC";
        else if (/^C\s*\+/.test(t) || /^C-/.test(t)) currentSection.v = "MAY";
        else if (/^\+/.test(t) && currentSection.v && workItems.length) {
          const compName = t.replace(/^\+\s*/, "").trim();
          const compUnit = row.find((v, i) => typeof v === "string" && v.trim() && i > row.indexOf(firstText));
          const positiveNums = row.filter(v => typeof v === "number" && v > 0);
          const dm = positiveNums.length ? Math.min(...positiveNums) : 0;
          const hp = positiveNums.length ? Math.max(...positiveNums) : 0;
          let donGia = 0;
          if (priceRows && priceRows[r]) {
            const pr = priceRows[r];
            if (typeof pr[5] === "number" && pr[5] > 0) donGia = pr[5];
            else {
              const pn = pr.filter(v => typeof v === "number" && v > 100).sort((a, b) => a - b);
              if (pn.length >= 2) donGia = pn[Math.max(0, pn.length - 2)];
              else if (pn.length === 1) donGia = pn[0];
            }
          }
          const entry = { ten: compName, don_vi: compUnit || "", dinh_muc: dm, hao_phi: hp, don_gia: donGia, thanh_tien: hp * donGia };
          const wi = workItems[workItems.length - 1];
          if (currentSection.v === "VL") wi.vat_lieu.push(entry);
          else if (currentSection.v === "NC") wi.nhan_cong.push(entry);
          else if (currentSection.v === "MAY") wi.may_thi_cong.push(entry);
        }
      }
    }
  }

  const seen = new Set(), unique = [];
  for (const wi of workItems) { if (seen.has(wi.so_hieu)) continue; seen.add(wi.so_hieu); unique.push(wi); }
  unique.forEach((wi, i) => { wi.ma_ct = `CT-${String(i + 1).padStart(3, "0")}`; });

  const matMap = {}, labMap = {}, mayMap = {};
  for (const wi of unique) {
    for (const vl of wi.vat_lieu) {
      if (!vl.ten) continue;
      if (!matMap[vl.ten]) matMap[vl.ten] = { ten: vl.ten, don_vi: vl.don_vi, khoi_luong: 0, don_gia: vl.don_gia };
      matMap[vl.ten].khoi_luong += vl.hao_phi || 0;
      if (vl.don_gia && !matMap[vl.ten].don_gia) matMap[vl.ten].don_gia = vl.don_gia;
    }
    for (const nc of wi.nhan_cong) {
      if (!nc.ten) continue;
      if (!labMap[nc.ten]) labMap[nc.ten] = { ten: nc.ten, don_vi: nc.don_vi, khoi_luong: 0, don_gia: nc.don_gia };
      labMap[nc.ten].khoi_luong += nc.hao_phi || 0;
      if (nc.don_gia && !labMap[nc.ten].don_gia) labMap[nc.ten].don_gia = nc.don_gia;
    }
    for (const my of wi.may_thi_cong) {
      if (!my.ten) continue;
      if (!mayMap[my.ten]) mayMap[my.ten] = { ten: my.ten, don_vi: my.don_vi, khoi_luong: 0, don_gia: my.don_gia };
      mayMap[my.ten].khoi_luong += my.hao_phi || 0;
      if (my.don_gia && !mayMap[my.ten].don_gia) mayMap[my.ten].don_gia = my.don_gia;
    }
  }
  for (const m of Object.values(matMap)) m.thanh_tien = m.khoi_luong * (m.don_gia || 0);
  for (const m of Object.values(labMap)) m.thanh_tien = m.khoi_luong * (m.don_gia || 0);
  for (const m of Object.values(mayMap)) m.thanh_tien = m.khoi_luong * (m.don_gia || 0);

  const materials = Object.values(matMap).sort((a, b) => b.thanh_tien - a.thanh_tien).map((m, i) => ({ ...m, ma_vl: `VL-${String(i + 1).padStart(3, "0")}`, stt: i + 1 }));
  const labor = Object.values(labMap).sort((a, b) => b.thanh_tien - a.thanh_tien).map((m, i) => ({ ...m, ma_nc: `NC-${String(i + 1).padStart(3, "0")}`, stt: i + 1 }));
  const machines = Object.values(mayMap).sort((a, b) => b.thanh_tien - a.thanh_tien).map((m, i) => ({ ...m, ma_may: `MAY-${String(i + 1).padStart(3, "0")}`, stt: i + 1 }));

  let cong_trinh = "";
  for (const name of parsed.sheetNames) {
    const rows = parsed.sheets[name];
    for (let i = 0; i < Math.min(8, rows.length); i++) {
      const row = rows[i] || [];
      for (const v of row) {
        if (typeof v !== "string") continue;
        if (/c[ôo«]ng\s*tr[ìi×]nh/i.test(v)) {
          const cleaned = v.replace(/^.*?c[ôo«]ng\s*tr[ìi×]nh\s*:?\s*/i, "").trim();
          if (cleaned && cleaned.length > 3) { cong_trinh = cleaned; break; }
        }
      }
      if (cong_trinh) break;
    }
    if (cong_trinh) break;
  }

  return {
    cong_trinh, analysisSheet: analysisSheetName, estimateSheet: estimateSheetName, priceSheet: priceSheetName,
    cong_tac_list: unique.map(wi => {
      const tt_vl = wi.vat_lieu.reduce((s, x) => s + (x.thanh_tien || 0), 0);
      const tt_nc = wi.nhan_cong.reduce((s, x) => s + (x.thanh_tien || 0), 0);
      const tt_may = wi.may_thi_cong.reduce((s, x) => s + (x.thanh_tien || 0), 0);
      return {
        ma: wi.ma_ct, so_hieu: wi.so_hieu, ten: wi.ten, don_vi: wi.don_vi, khoi_luong: wi.khoi_luong,
        vat_lieu_thanh_tien: tt_vl, nhan_cong_thanh_tien: tt_nc, xe_may_thanh_tien: tt_may,
        tong_thanh_tien: tt_vl + tt_nc + tt_may,
        chi_tiet_vl: wi.vat_lieu, chi_tiet_nc: wi.nhan_cong, chi_tiet_may: wi.may_thi_cong,
      };
    }),
    tong_hop_vat_lieu: materials, tong_hop_nhan_cong: labor, tong_hop_xe_may: machines,
  };
};

const buildDatabase = (m1) => {
  const bang_ct = m1.cong_tac_list.map((c, i) => ({
    stt: i + 1, ma_ct: c.ma, so_hieu_dm: c.so_hieu, ten: c.ten, don_vi: c.don_vi,
    khoi_luong: c.khoi_luong || 0,
    vl_thanh_tien: c.vat_lieu_thanh_tien || 0, nc_thanh_tien: c.nhan_cong_thanh_tien || 0,
    may_thanh_tien: c.xe_may_thanh_tien || 0, tong_thanh_tien: c.tong_thanh_tien || 0,
  }));
  const bang_vl = m1.tong_hop_vat_lieu.map(v => ({ stt: v.stt, ma_vl: v.ma_vl, ten: v.ten, don_vi: v.don_vi, tong_khoi_luong: v.khoi_luong, don_gia: v.don_gia, tong_thanh_tien: v.thanh_tien }));
  const bang_nc = m1.tong_hop_nhan_cong.map(v => ({ stt: v.stt, ma_nc: v.ma_nc, ten: v.ten, don_vi: v.don_vi, tong_so_cong: v.khoi_luong, don_gia: v.don_gia, tong_thanh_tien: v.thanh_tien }));
  const bang_may = m1.tong_hop_xe_may.map(v => ({ stt: v.stt, ma_may: v.ma_may, ten: v.ten, don_vi: v.don_vi, tong_so_ca: v.khoi_luong, don_gia: v.don_gia, tong_thanh_tien: v.thanh_tien }));

  const vlByName = Object.fromEntries(bang_vl.map(v => [v.ten, v]));
  const ncByName = Object.fromEntries(bang_nc.map(v => [v.ten, v]));
  const mayByName = Object.fromEntries(bang_may.map(v => [v.ten, v]));

  const ct_vl = [], ct_nc = [], ct_may = [];
  for (const ct of m1.cong_tac_list) {
    for (const vl of (ct.chi_tiet_vl || [])) {
      if (!vl.ten) continue;
      const m = vlByName[vl.ten];
      ct_vl.push({ ma_ct: ct.ma, ma_vl: m?.ma_vl || "?", ten_vl: vl.ten, don_vi: vl.don_vi, dinh_muc: vl.dinh_muc || 0, hao_phi: vl.hao_phi || 0, don_gia: vl.don_gia || m?.don_gia || 0, thanh_tien: (vl.hao_phi || 0) * (vl.don_gia || m?.don_gia || 0) });
    }
    for (const nc of (ct.chi_tiet_nc || [])) {
      if (!nc.ten) continue;
      const m = ncByName[nc.ten];
      ct_nc.push({ ma_ct: ct.ma, ma_nc: m?.ma_nc || "?", ten_nc: nc.ten, don_vi: nc.don_vi, dinh_muc: nc.dinh_muc || 0, so_cong: nc.hao_phi || 0, don_gia: nc.don_gia || m?.don_gia || 0, thanh_tien: (nc.hao_phi || 0) * (nc.don_gia || m?.don_gia || 0) });
    }
    for (const my of (ct.chi_tiet_may || [])) {
      if (!my.ten) continue;
      const m = mayByName[my.ten];
      ct_may.push({ ma_ct: ct.ma, ma_may: m?.ma_may || "?", ten_may: my.ten, don_vi: my.don_vi, dinh_muc: my.dinh_muc || 0, so_ca: my.hao_phi || 0, don_gia: my.don_gia || m?.don_gia || 0, thanh_tien: (my.hao_phi || 0) * (my.don_gia || m?.don_gia || 0) });
    }
  }
  return {
    cong_trinh: m1.cong_trinh || "",
    metadata: { created_at: new Date().toISOString(), source_analysis_sheet: m1.analysisSheet, source_estimate_sheet: m1.estimateSheet, source_price_sheet: m1.priceSheet },
    bang_ct, bang_vl, bang_nc, bang_may, ct_vl, ct_nc, ct_may,
  };
};

const validateDatabase = (db) => {
  const issues = [];
  const noVL = db.bang_vl.filter(v => !v.don_gia || v.don_gia <= 0);
  const noNC = db.bang_nc.filter(v => !v.don_gia || v.don_gia <= 0);
  const noMAY = db.bang_may.filter(v => !v.don_gia || v.don_gia <= 0);
  if (noVL.length) issues.push({ type: "warn", msg: `${noVL.length} vật liệu thiếu đơn giá`, items: noVL.map(v => v.ten).slice(0, 5) });
  if (noNC.length) issues.push({ type: "warn", msg: `${noNC.length} loại nhân công thiếu đơn giá`, items: noNC.map(v => v.ten).slice(0, 5) });
  if (noMAY.length) issues.push({ type: "warn", msg: `${noMAY.length} loại xe máy thiếu đơn giá`, items: noMAY.map(v => v.ten).slice(0, 5) });
  const ctNoBreakdown = db.bang_ct.filter(c => !db.ct_vl.some(j => j.ma_ct === c.ma_ct) && !db.ct_nc.some(j => j.ma_ct === c.ma_ct) && !db.ct_may.some(j => j.ma_ct === c.ma_ct));
  if (ctNoBreakdown.length) issues.push({ type: "warn", msg: `${ctNoBreakdown.length} công tác không có phân tích VL/NC/Máy`, items: ctNoBreakdown.map(c => c.ma_ct).slice(0, 5) });
  return issues;
};

const downloadXLSX = (filename, sheets) => {
  const wb = XLSX.utils.book_new();
  for (const { name, headers, rows } of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws["!cols"] = headers.map(h => ({ wch: Math.min(Math.max(String(h).length + 2, 10), 50) }));
    XLSX.utils.book_append_sheet(wb, ws, name.substring(0, 30));
  }
  XLSX.writeFile(wb, filename);
};
const downloadJSON = (filename, obj) => {
  const json = JSON.stringify(obj, null, 2);
  const b64 = btoa(unescape(encodeURIComponent(json)));
  const a = document.createElement("a");
  a.href = `data:application/json;base64,${b64}`;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};

export default function App() {
  const [step, setStep] = useState(0);
  const [db, setDb] = useState(null);
  const [issues, setIssues] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadMsg, setLoadMsg] = useState("");
  const [tabM, setTabM] = useState("ct");
  const [tabJ, setTabJ] = useState("jvl");
  const [search, setSearch] = useState("");
  const [expandedCT, setExpandedCT] = useState(new Set());
  const [editMode, setEditMode] = useState(false);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef();

  useEffect(() => {
    (async () => {
      try {
        if (typeof window !== "undefined" && window.storage) {
          const r = await window.storage.get("module1:latest");
          if (r && r.value) {
            const m1 = JSON.parse(r.value);
            if (m1 && m1.cong_tac_list) {
              const newDb = buildDatabase(m1);
              setDb(newDb); setIssues(validateDatabase(newDb)); setStep(1);
            }
          }
        }
      } catch (e) {}
    })();
  }, []);

  const loadM1Data = async (m1) => {
    if (!m1 || !m1.cong_tac_list || !Array.isArray(m1.cong_tac_list)) throw new Error("Dữ liệu không đúng định dạng.");
    const newDb = buildDatabase(m1);
    setDb(newDb); setIssues(validateDatabase(newDb));
    try { if (typeof window !== "undefined" && window.storage) await window.storage.set("module2:database", JSON.stringify(newDb)); } catch (e) {}
    setStep(1);
  };

  const handleFile = async (file) => {
    if (!file) return;
    setError(null); setLoading(true);
    try {
      if (/\.json$/i.test(file.name)) {
        setLoadMsg("Đọc file JSON...");
        const m1 = JSON.parse(await file.text());
        await loadM1Data(m1);
      } else if (/\.(xlsx|xls|xlsm)$/i.test(file.name)) {
        setLoadMsg("Đọc và phân tích file Excel...");
        const parsed = await parseExcelFile(file);
        await new Promise(r => setTimeout(r, 200));
        setLoadMsg("Trích xuất dữ liệu...");
        const m1 = extractFromExcel(parsed);
        if (!m1.cong_tac_list.length) throw new Error("Không tìm thấy công tác trong file Excel.");
        await loadM1Data(m1);
      } else throw new Error("Chỉ hỗ trợ .json, .xlsx, .xls, .xlsm");
    } catch (e) { setError(e.message); }
    setLoading(false); setLoadMsg("");
  };

  const reset = () => { setDb(null); setIssues([]); setError(null); setStep(0); setSearch(""); setExpandedCT(new Set()); setEditMode(false); if (inputRef.current) inputRef.current.value = ""; };

  const updateDonGia = (kind, code, newVal) => {
    if (!db) return;
    const val = Number(newVal) || 0;
    const newDb = { ...db };
    if (kind === "vl") {
      newDb.bang_vl = db.bang_vl.map(v => v.ma_vl === code ? { ...v, don_gia: val, tong_thanh_tien: v.tong_khoi_luong * val } : v);
      newDb.ct_vl = db.ct_vl.map(j => j.ma_vl === code ? { ...j, don_gia: val, thanh_tien: j.hao_phi * val } : j);
    } else if (kind === "nc") {
      newDb.bang_nc = db.bang_nc.map(v => v.ma_nc === code ? { ...v, don_gia: val, tong_thanh_tien: v.tong_so_cong * val } : v);
      newDb.ct_nc = db.ct_nc.map(j => j.ma_nc === code ? { ...j, don_gia: val, thanh_tien: j.so_cong * val } : j);
    } else if (kind === "may") {
      newDb.bang_may = db.bang_may.map(v => v.ma_may === code ? { ...v, don_gia: val, tong_thanh_tien: v.tong_so_ca * val } : v);
      newDb.ct_may = db.ct_may.map(j => j.ma_may === code ? { ...j, don_gia: val, thanh_tien: j.so_ca * val } : j);
    }
    newDb.bang_ct = db.bang_ct.map(c => {
      const vl = newDb.ct_vl.filter(j => j.ma_ct === c.ma_ct).reduce((s, j) => s + j.thanh_tien, 0);
      const nc = newDb.ct_nc.filter(j => j.ma_ct === c.ma_ct).reduce((s, j) => s + j.thanh_tien, 0);
      const my = newDb.ct_may.filter(j => j.ma_ct === c.ma_ct).reduce((s, j) => s + j.thanh_tien, 0);
      return { ...c, vl_thanh_tien: vl, nc_thanh_tien: nc, may_thanh_tien: my, tong_thanh_tien: vl + nc + my };
    });
    setDb(newDb); setIssues(validateDatabase(newDb));
    try { if (typeof window !== "undefined" && window.storage) window.storage.set("module2:database", JSON.stringify(newDb)); } catch (e) {}
  };

  const toggleCT = (ma) => { const s = new Set(expandedCT); if (s.has(ma)) s.delete(ma); else s.add(ma); setExpandedCT(s); };

  const totals = useMemo(() => {
    if (!db) return null;
    return {
      totalVL: db.ct_vl.reduce((s, j) => s + j.thanh_tien, 0),
      totalNC: db.ct_nc.reduce((s, j) => s + j.thanh_tien, 0),
      totalMAY: db.ct_may.reduce((s, j) => s + j.thanh_tien, 0),
      get grandTotal() { return this.totalVL + this.totalNC + this.totalMAY; }
    };
  }, [db]);

  const filtered = useMemo(() => {
    if (!db) return null;
    const q = search.trim().toLowerCase();
    if (!q) return db;
    const m = (s) => String(s || "").toLowerCase().includes(q);
    return {
      ...db,
      bang_ct: db.bang_ct.filter(c => m(c.ma_ct) || m(c.so_hieu_dm) || m(c.ten)),
      bang_vl: db.bang_vl.filter(v => m(v.ma_vl) || m(v.ten)),
      bang_nc: db.bang_nc.filter(v => m(v.ma_nc) || m(v.ten)),
      bang_may: db.bang_may.filter(v => m(v.ma_may) || m(v.ten)),
      ct_vl: db.ct_vl.filter(j => m(j.ma_ct) || m(j.ma_vl) || m(j.ten_vl)),
      ct_nc: db.ct_nc.filter(j => m(j.ma_ct) || m(j.ma_nc) || m(j.ten_nc)),
      ct_may: db.ct_may.filter(j => m(j.ma_ct) || m(j.ma_may) || m(j.ten_may)),
    };
  }, [db, search]);

  const exportDatabase = () => {
    if (!db || !totals) return;
    const gt = totals.totalVL + totals.totalNC + totals.totalMAY;
    const sheets = [
      { name: "00_Metadata", headers: ["Trường", "Giá trị"], rows: [
        ["Công trình", db.cong_trinh], ["Tạo lúc", db.metadata.created_at],
        ["Số công tác", db.bang_ct.length], ["Số vật liệu", db.bang_vl.length],
        ["Số nhân công", db.bang_nc.length], ["Số xe máy", db.bang_may.length],
        ["Junction CT-VL", db.ct_vl.length], ["Junction CT-NC", db.ct_nc.length], ["Junction CT-MAY", db.ct_may.length],
        ["Tổng VL", Math.round(totals.totalVL)], ["Tổng NC", Math.round(totals.totalNC)],
        ["Tổng Máy", Math.round(totals.totalMAY)], ["TỔNG DỰ TOÁN", Math.round(gt)],
      ] },
      { name: "01_BANG_CT", headers: ["STT", "Mã CT", "Số hiệu ĐM", "Tên", "ĐVT", "KL", "VL", "NC", "Máy", "Tổng"],
        rows: db.bang_ct.map(c => [c.stt, c.ma_ct, c.so_hieu_dm, c.ten, c.don_vi, c.khoi_luong, Math.round(c.vl_thanh_tien), Math.round(c.nc_thanh_tien), Math.round(c.may_thanh_tien), Math.round(c.tong_thanh_tien)]) },
      { name: "02_BANG_VL", headers: ["STT", "Mã VL", "Tên", "ĐVT", "KL", "Đơn giá", "Thành tiền"],
        rows: db.bang_vl.map(v => [v.stt, v.ma_vl, v.ten, v.don_vi, v.tong_khoi_luong, Math.round(v.don_gia), Math.round(v.tong_thanh_tien)]) },
      { name: "03_BANG_NC", headers: ["STT", "Mã NC", "Tên", "ĐVT", "Công", "Đơn giá", "Thành tiền"],
        rows: db.bang_nc.map(v => [v.stt, v.ma_nc, v.ten, v.don_vi, v.tong_so_cong, Math.round(v.don_gia), Math.round(v.tong_thanh_tien)]) },
      { name: "04_BANG_MAY", headers: ["STT", "Mã MAY", "Tên", "ĐVT", "Ca", "Đơn giá", "Thành tiền"],
        rows: db.bang_may.map(v => [v.stt, v.ma_may, v.ten, v.don_vi, v.tong_so_ca, Math.round(v.don_gia), Math.round(v.tong_thanh_tien)]) },
      { name: "05_CT_VL", headers: ["Mã CT", "Mã VL", "Tên", "ĐVT", "Định mức", "Hao phí", "Đơn giá", "Thành tiền"],
        rows: db.ct_vl.map(j => [j.ma_ct, j.ma_vl, j.ten_vl, j.don_vi, j.dinh_muc, j.hao_phi, Math.round(j.don_gia), Math.round(j.thanh_tien)]) },
      { name: "06_CT_NC", headers: ["Mã CT", "Mã NC", "Tên", "ĐVT", "Định mức", "Số công", "Đơn giá", "Thành tiền"],
        rows: db.ct_nc.map(j => [j.ma_ct, j.ma_nc, j.ten_nc, j.don_vi, j.dinh_muc, j.so_cong, Math.round(j.don_gia), Math.round(j.thanh_tien)]) },
      { name: "07_CT_MAY", headers: ["Mã CT", "Mã MAY", "Tên", "ĐVT", "Định mức", "Số ca", "Đơn giá", "Thành tiền"],
        rows: db.ct_may.map(j => [j.ma_ct, j.ma_may, j.ten_may, j.don_vi, j.dinh_muc, j.so_ca, Math.round(j.don_gia), Math.round(j.thanh_tien)]) },
    ];
    downloadXLSX(`module2_db_${new Date().toISOString().slice(0, 10)}.xlsx`, sheets);
  };

  const saveForM3 = async () => {
    if (!db) return;
    try {
      if (typeof window !== "undefined" && window.storage) {
        await window.storage.set("module2:database", JSON.stringify(db));
        alert("✓ Đã lưu database vào storage.\nModule 3 sẽ tự động đọc được.");
      } else alert("Storage không khả dụng. Hãy Export JSON.");
    } catch (e) { alert("Lỗi: " + e.message); }
  };

  return (
    <div style={S.wrap}>
      <div style={S.hdr}>
        <div style={{ width: 36, height: 36, background: "linear-gradient(135deg,#3b82f6,#1e40af)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>📊</div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>HỆ THỐNG QUẢN LÝ DỰ TOÁN XÂY DỰNG</div>
          <div style={{ fontSize: 10, color: "#8b949e", letterSpacing: 2 }}>MODULE 2 — PHÂN TÍCH ĐƠN GIÁ & MÃ HÓA DATABASE</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {db && <div style={{ background: "rgba(34,197,94,.12)", border: "1px solid rgba(34,197,94,.3)", color: "#22c55e", fontSize: 11, padding: "3px 9px", borderRadius: 4 }}>● {db.bang_ct.length} CT</div>}
        </div>
      </div>

      <div style={S.main}>
        <div style={S.stepsRow}>
          {STEPS.map((lbl, i) => {
            const done = step > i, active = step === i;
            return (
              <div key={i} onClick={() => { if (db && i > 0) setStep(i); }}
                   style={{ flex: 1, padding: "10px 12px", display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: done ? "#22c55e" : active ? "#3b82f6" : "#484f58", background: done ? "rgba(34,197,94,.04)" : active ? "rgba(59,130,246,.06)" : "transparent", borderRight: i < STEPS.length - 1 ? "1px solid #30363d" : "none", cursor: db && i > 0 ? "pointer" : "default" }}>
                <div style={{ width: 21, height: 21, borderRadius: "50%", border: `1.5px solid ${done ? "#22c55e" : active ? "#3b82f6" : "#484f58"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, background: done ? "#22c55e" : active ? "#3b82f6" : "transparent", color: (done || active) ? "#fff" : "#484f58" }}>
                  {done ? "✓" : i + 1}
                </div>
                <span style={{ fontWeight: 500, fontSize: 11 }}>{lbl}</span>
              </div>
            );
          })}
        </div>

        <input ref={inputRef} type="file" accept=".json,.xlsx,.xls,.xlsm" style={{ display: "none" }} onChange={e => e.target.files[0] && handleFile(e.target.files[0])} />

        {error && <div style={S.err}><span style={{ fontSize: 18 }}>⚠️</span><div><div style={{ color: "#fca5a5", fontWeight: 600 }}>Lỗi</div><div style={{ color: "#8b949e", fontSize: 11 }}>{error}</div></div></div>}

        {!db && !loading && (
          <>
            <div
              style={{ border: `2px dashed ${drag ? "#3b82f6" : "#30363d"}`, borderRadius: 12, padding: "40px 20px", textAlign: "center", cursor: "pointer", background: drag ? "rgba(59,130,246,.05)" : "#161b22", marginBottom: 14 }}
              onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); }}
              onClick={() => inputRef.current?.click()}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>📥</div>
              <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 4 }}>Import dữ liệu</div>
              <div style={{ color: "#8b949e", marginBottom: 16, fontSize: 12 }}>Kéo-thả hoặc click để chọn <b style={{ color: "#60a5fa" }}>JSON từ M1</b> hoặc <b style={{ color: "#f97316" }}>Excel dự toán</b></div>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginBottom: 10 }}>
                <span style={{ background: "rgba(59,130,246,.1)", border: "1px solid rgba(59,130,246,.3)", color: "#60a5fa", padding: "3px 9px", borderRadius: 4, fontSize: 11 }}>.json (từ M1)</span>
                <span style={{ background: "rgba(249,115,22,.1)", border: "1px solid rgba(249,115,22,.3)", color: "#f97316", padding: "3px 9px", borderRadius: 4, fontSize: 11 }}>.xlsx / .xls / .xlsm</span>
              </div>
              <button style={S.btnP} onClick={e => { e.stopPropagation(); inputRef.current?.click(); }}>📁 Chọn file</button>
            </div>
            <div style={{ ...S.card, padding: "14px 18px", fontSize: 12, color: "#8b949e", lineHeight: 1.7 }}>
              <div style={{ fontWeight: 700, color: "#e6edf3", marginBottom: 6 }}>💡 Hai cách sử dụng</div>
              <ol style={{ margin: 0, paddingLeft: 20 }}>
                <li><b style={{ color: "#60a5fa" }}>Từ Module 1:</b> Chạy M1 → tải JSON → upload vào M2 (nhanh nếu bạn đã xử lý qua M1)</li>
                <li><b style={{ color: "#f97316" }}>Trực tiếp từ Excel:</b> Upload .xlsx dự toán gốc, M2 tự parse (một bước duy nhất)</li>
              </ol>
            </div>
          </>
        )}

        {loading && (
          <div style={{ ...S.card, padding: "40px 20px", textAlign: "center" }}>
            <div style={{ width: 44, height: 44, border: "3px solid #30363d", borderTopColor: "#3b82f6", borderRadius: "50%", animation: "spin .8s linear infinite", margin: "0 auto 16px" }} />
            <div style={{ fontSize: 17, fontWeight: 800 }}>Đang xử lý...</div>
            <div style={{ color: "#3b82f6", fontSize: 13 }}>{loadMsg}</div>
          </div>
        )}

        {db && filtered && totals && (
          <>
            {db.cong_trinh && (
              <div style={{ ...S.card, padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                <span style={{ fontSize: 22 }}>🏗️</span>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ fontSize: 10, color: "#8b949e", textTransform: "uppercase", letterSpacing: 1 }}>Công trình</div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{db.cong_trinh}</div>
                </div>
                <button style={S.btnS} onClick={reset}>🔄 Đổi file</button>
              </div>
            )}

            {issues.length > 0 && (
              <div style={issues.some(i => i.type === "warn") ? S.warn : S.ok}>
                <span style={{ fontSize: 18 }}>{issues.some(i => i.type === "warn") ? "⚠️" : "ℹ️"}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ color: issues.some(i => i.type === "warn") ? "#fbbf24" : "#86efac", fontWeight: 600, marginBottom: 4 }}>
                    Validation: {issues.filter(i => i.type === "warn").length} cảnh báo
                  </div>
                  {issues.map((iss, i) => (
                    <div key={i} style={{ fontSize: 11, color: "#8b949e" }}>{iss.type === "warn" ? "⚠️" : "•"} {iss.msg}</div>
                  ))}
                </div>
              </div>
            )}

            <div style={S.sgrid}>
              {[
                { lbl: "Tổng Dự Toán", val: totals.totalVL + totals.totalNC + totals.totalMAY, color: "#f97316", icon: "💰", sub: `${db.bang_ct.length} công tác` },
                { lbl: "Vật Liệu", val: totals.totalVL, color: "#3b82f6", icon: "📦", sub: `${db.bang_vl.length} loại · ${db.ct_vl.length} junction` },
                { lbl: "Nhân Công", val: totals.totalNC, color: "#22c55e", icon: "👷", sub: `${db.bang_nc.length} loại · ${db.ct_nc.length} junction` },
                { lbl: "Xe Máy", val: totals.totalMAY, color: "#fb923c", icon: "🚜", sub: `${db.bang_may.length} loại · ${db.ct_may.length} junction` },
              ].map(c => (
                <div key={c.lbl} style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 10, padding: 14, borderLeft: `3px solid ${c.color}`, position: "relative", overflow: "hidden" }}>
                  <div style={{ fontSize: 10, color: "#8b949e", textTransform: "uppercase", letterSpacing: 1 }}>{c.lbl}</div>
                  <div style={{ fontSize: c.val > 1e10 ? 14 : c.val > 1e8 ? 16 : 18, fontWeight: 800, color: c.color }}>{fmt(c.val)} đ</div>
                  <div style={{ fontSize: 10, color: "#484f58", marginTop: 2 }}>{c.sub}</div>
                  <div style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", fontSize: 26, opacity: .1 }}>{c.icon}</div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap", alignItems: "center" }}>
              <div style={S.tabs}>
                {[{ id: 1, label: "🔬 Phân tích" }, { id: 2, label: "📚 Master" }, { id: 3, label: "🔗 Junction" }, { id: 4, label: "💾 Export" }].map(s => (
                  <button key={s.id} onClick={() => setStep(s.id)}
                    style={{ ...S.btnS, background: step === s.id ? "#0d1117" : "transparent", color: step === s.id ? "#3b82f6" : "#8b949e", borderColor: step === s.id ? "#3b82f6" : "transparent", padding: "6px 14px", fontWeight: step === s.id ? 700 : 400 }}>{s.label}</button>
                ))}
              </div>
              <input type="search" placeholder="🔍 Tìm..." value={search} onChange={e => setSearch(e.target.value)} style={{ ...S.input, flex: 1, minWidth: 180, maxWidth: 280 }} />
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}>
                <input type="checkbox" checked={editMode} onChange={e => setEditMode(e.target.checked)} />
                <span style={{ color: editMode ? "#f97316" : "#8b949e" }}>✏️ Sửa</span>
              </label>
            </div>

            {step === 1 && (
              <>
                <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                  <button style={S.btnS} onClick={() => setExpandedCT(new Set(filtered.bang_ct.map(c => c.ma_ct)))}>➕ Mở tất cả</button>
                  <button style={S.btnS} onClick={() => setExpandedCT(new Set())}>➖ Thu tất cả</button>
                  <div style={{ marginLeft: "auto", fontSize: 11, color: "#8b949e", display: "flex", alignItems: "center" }}>{expandedCT.size} / {filtered.bang_ct.length} mở</div>
                </div>
                {filtered.bang_ct.map(ct => {
                  const expanded = expandedCT.has(ct.ma_ct);
                  const vlRows = db.ct_vl.filter(j => j.ma_ct === ct.ma_ct);
                  const ncRows = db.ct_nc.filter(j => j.ma_ct === ct.ma_ct);
                  const myRows = db.ct_may.filter(j => j.ma_ct === ct.ma_ct);
                  return (
                    <div key={ct.ma_ct} style={{ ...S.card, marginBottom: 8 }}>
                      <div onClick={() => toggleCT(ct.ma_ct)} style={{ padding: "10px 14px", background: "#1c2330", borderBottom: expanded ? "1px solid #30363d" : "none", display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                        <span style={{ color: "#8b949e", fontSize: 10, width: 14 }}>{expanded ? "▼" : "▶"}</span>
                        <Bdg t={ct.ma_ct} />
                        <Bdg t={ct.so_hieu_dm} c="#fbbf24" bg="rgba(251,191,36,.1)" bc="rgba(251,191,36,.3)" />
                        <div style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{ct.ten}</div>
                        <div style={{ fontSize: 10, color: "#8b949e" }}>KL: <b style={{ color: "#e6edf3" }}>{fmtDec(ct.khoi_luong, 2)} {ct.don_vi}</b></div>
                        <div style={{ fontFamily: "monospace", color: "#f97316", fontWeight: 700, minWidth: 130, textAlign: "right" }}>{fmt(ct.tong_thanh_tien)} đ</div>
                      </div>
                      {expanded && (
                        <div style={{ padding: 14, background: "#0d1117" }}>
                          <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 10 }}>
                            Đơn giá 1 <b>{ct.don_vi}</b>:
                            {" "}<span style={{ color: "#60a5fa" }}>{fmt(ct.vl_thanh_tien / (ct.khoi_luong || 1))}đ</span>
                            {" + "}<span style={{ color: "#4ade80" }}>{fmt(ct.nc_thanh_tien / (ct.khoi_luong || 1))}đ</span>
                            {" + "}<span style={{ color: "#fb923c" }}>{fmt(ct.may_thanh_tien / (ct.khoi_luong || 1))}đ</span>
                            {" = "}<b style={{ color: "#f97316" }}>{fmt(ct.tong_thanh_tien / (ct.khoi_luong || 1))}đ</b>
                          </div>
                          {[
                            { rows: vlRows, label: "A+ Vật liệu", color: "#60a5fa", codeKey: "ma_vl", nameKey: "ten_vl", qKey: "hao_phi", qLbl: "Hao phí", total: ct.vl_thanh_tien, kind: "vl" },
                            { rows: ncRows, label: "B+ Nhân công", color: "#4ade80", codeKey: "ma_nc", nameKey: "ten_nc", qKey: "so_cong", qLbl: "Số công", total: ct.nc_thanh_tien, kind: "nc" },
                            { rows: myRows, label: "C+ Máy thi công", color: "#fb923c", codeKey: "ma_may", nameKey: "ten_may", qKey: "so_ca", qLbl: "Số ca", total: ct.may_thanh_tien, kind: "may" },
                          ].map((sec, si) => sec.rows.length > 0 && (
                            <div key={si} style={{ marginBottom: 10 }}>
                              <div style={{ color: sec.color, fontWeight: 700, fontSize: 12, marginBottom: 4 }}>{sec.label} ({fmt(sec.total)} đ)</div>
                              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                                <thead><tr>
                                  <th style={S.th()}>Mã</th><th style={S.th()}>Tên</th><th style={S.th()}>ĐVT</th>
                                  <th style={{ ...S.th(), textAlign: "right" }}>Định mức</th>
                                  <th style={{ ...S.th(), textAlign: "right" }}>{sec.qLbl}</th>
                                  <th style={{ ...S.th(), textAlign: "right" }}>Đơn giá</th>
                                  <th style={{ ...S.th(sec.color), textAlign: "right" }}>Thành tiền</th>
                                </tr></thead>
                                <tbody>
                                  {sec.rows.map((j, i) => (
                                    <tr key={i}>
                                      <td style={S.td}><Bdg t={j[sec.codeKey]} c={sec.color} bg={`${sec.color}20`} bc={`${sec.color}50`} /></td>
                                      <td style={{ ...S.td, maxWidth: 280, whiteSpace: "normal" }}>{j[sec.nameKey]}</td>
                                      <td style={{ ...S.td, color: "#8b949e" }}>{j.don_vi}</td>
                                      <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(j.dinh_muc, 6)}</td>
                                      <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(j[sec.qKey], 3)}</td>
                                      <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>
                                        {editMode ? <input style={S.editInput} defaultValue={Math.round(j.don_gia)} onBlur={e => updateDonGia(sec.kind, j[sec.codeKey], e.target.value)} /> : fmt(j.don_gia)}
                                      </td>
                                      <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: sec.color, fontWeight: 600 }}>{fmt(j.thanh_tien)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ))}
                          {vlRows.length === 0 && ncRows.length === 0 && myRows.length === 0 && (
                            <div style={{ padding: 20, textAlign: "center", color: "#8b949e", fontSize: 12 }}>Chưa có phân tích chi tiết</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {step === 2 && (
              <>
                <div style={S.tabs}>
                  {TABS_M.map(t => (
                    <button key={t.id} onClick={() => setTabM(t.id)}
                      style={{ ...S.btnS, background: tabM === t.id ? "#0d1117" : "transparent", color: tabM === t.id ? t.color : "#8b949e", borderColor: tabM === t.id ? t.color : "transparent", padding: "6px 14px", fontWeight: tabM === t.id ? 700 : 400 }}>{t.label}</button>
                  ))}
                </div>
                <div style={S.card}>
                  <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                    <b>{TABS_M.find(t => t.id === tabM)?.label}</b>
                  </div>
                  <div style={S.scroll}>
                    {tabM === "ct" && (
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                        <thead><tr>
                          <th style={S.th()}>STT</th><th style={S.th()}>Mã CT</th><th style={S.th()}>Số hiệu ĐM</th>
                          <th style={S.th()}>Tên</th><th style={S.th()}>ĐVT</th>
                          <th style={{ ...S.th(), textAlign: "right" }}>KL</th>
                          <th style={{ ...S.th("#60a5fa"), textAlign: "right" }}>VL</th>
                          <th style={{ ...S.th("#4ade80"), textAlign: "right" }}>NC</th>
                          <th style={{ ...S.th("#fb923c"), textAlign: "right" }}>Máy</th>
                          <th style={{ ...S.th("#f97316"), textAlign: "right" }}>Tổng</th>
                        </tr></thead>
                        <tbody>
                          {filtered.bang_ct.map((c, i) => (
                            <tr key={i} style={{ background: i % 2 ? "rgba(255,255,255,.015)" : "transparent" }}>
                              <td style={S.td}>{c.stt}</td>
                              <td style={S.td}><Bdg t={c.ma_ct} /></td>
                              <td style={{ ...S.td, fontFamily: "monospace", color: "#c084fc" }}>{c.so_hieu_dm}</td>
                              <td style={{ ...S.td, maxWidth: 260, whiteSpace: "normal" }}>{c.ten}</td>
                              <td style={{ ...S.td, textAlign: "center", color: "#8b949e" }}>{c.don_vi}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(c.khoi_luong, 2)}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#60a5fa" }}>{fmt(c.vl_thanh_tien)}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#4ade80" }}>{fmt(c.nc_thanh_tien)}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#fb923c" }}>{fmt(c.may_thanh_tien)}</td>
                              <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#f97316", fontWeight: 700 }}>{fmt(c.tong_thanh_tien)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    {["vl", "nc", "may"].includes(tabM) && (() => {
                      const list = tabM === "vl" ? filtered.bang_vl : tabM === "nc" ? filtered.bang_nc : filtered.bang_may;
                      const color = tabM === "vl" ? "#60a5fa" : tabM === "nc" ? "#4ade80" : "#fb923c";
                      const codeKey = tabM === "vl" ? "ma_vl" : tabM === "nc" ? "ma_nc" : "ma_may";
                      const klKey = tabM === "vl" ? "tong_khoi_luong" : tabM === "nc" ? "tong_so_cong" : "tong_so_ca";
                      const klLbl = tabM === "vl" ? "KL" : tabM === "nc" ? "Số công" : "Số ca";
                      const totalKey = tabM === "vl" ? "totalVL" : tabM === "nc" ? "totalNC" : "totalMAY";
                      return (
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                          <thead><tr>
                            <th style={S.th()}>STT</th><th style={S.th()}>Mã</th><th style={S.th()}>Tên</th><th style={S.th()}>ĐVT</th>
                            <th style={{ ...S.th(color), textAlign: "right" }}>{klLbl}</th>
                            <th style={{ ...S.th(), textAlign: "right" }}>Đơn giá</th>
                            <th style={{ ...S.th(color), textAlign: "right" }}>Thành tiền</th>
                            <th style={{ ...S.th(), textAlign: "right" }}>%</th>
                          </tr></thead>
                          <tbody>
                            {list.map((v, i) => (
                              <tr key={i} style={{ background: i % 2 ? "rgba(255,255,255,.015)" : "transparent" }}>
                                <td style={S.td}>{v.stt}</td>
                                <td style={S.td}><Bdg t={v[codeKey]} c={color} bg={`${color}20`} bc={`${color}50`} /></td>
                                <td style={{ ...S.td, maxWidth: 320, whiteSpace: "normal" }}>{v.ten}</td>
                                <td style={{ ...S.td, textAlign: "center", color: "#8b949e" }}>{v.don_vi}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color }}>{fmtDec(v[klKey], 2)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>
                                  {editMode ? <input style={S.editInput} defaultValue={Math.round(v.don_gia)} onBlur={e => updateDonGia(tabM, v[codeKey], e.target.value)} /> : fmt(v.don_gia)}
                                </td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color, fontWeight: 600 }}>{fmt(v.tong_thanh_tien)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color: "#8b949e" }}>{totals[totalKey] > 0 ? ((v.tong_thanh_tien / totals[totalKey]) * 100).toFixed(1) : "0"}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    })()}
                  </div>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div style={{ ...S.card, padding: "14px 18px" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#3b82f6", marginBottom: 8 }}>📐 Schema (3NF normalized)</div>
                  <div style={{ fontSize: 11, color: "#8b949e", lineHeight: 1.8, fontFamily: "monospace" }}>
                    <div><b style={{ color: "#c084fc" }}>BANG_CT</b>({db.bang_ct.length}) ─ 1:N ─ <b style={{ color: "#60a5fa" }}>CT_VL</b>({db.ct_vl.length}) ─ N:1 ─ <b style={{ color: "#60a5fa" }}>BANG_VL</b>({db.bang_vl.length})</div>
                    <div>├─ 1:N ─ <b style={{ color: "#4ade80" }}>CT_NC</b>({db.ct_nc.length}) ─ N:1 ─ <b style={{ color: "#4ade80" }}>BANG_NC</b>({db.bang_nc.length})</div>
                    <div>└─ 1:N ─ <b style={{ color: "#fb923c" }}>CT_MAY</b>({db.ct_may.length}) ─ N:1 ─ <b style={{ color: "#fb923c" }}>BANG_MAY</b>({db.bang_may.length})</div>
                  </div>
                </div>
                <div style={S.tabs}>
                  {TABS_J.map(t => (
                    <button key={t.id} onClick={() => setTabJ(t.id)}
                      style={{ ...S.btnS, background: tabJ === t.id ? "#0d1117" : "transparent", color: tabJ === t.id ? t.color : "#8b949e", borderColor: tabJ === t.id ? t.color : "transparent", padding: "6px 14px", fontWeight: tabJ === t.id ? 700 : 400 }}>{t.label}</button>
                  ))}
                </div>
                <div style={S.card}>
                  <div style={S.scroll}>
                    {(() => {
                      const list = tabJ === "jvl" ? filtered.ct_vl : tabJ === "jnc" ? filtered.ct_nc : filtered.ct_may;
                      const color = tabJ === "jvl" ? "#60a5fa" : tabJ === "jnc" ? "#4ade80" : "#fb923c";
                      const [codeKey, nameKey, klKey, klLbl] = tabJ === "jvl" ? ["ma_vl", "ten_vl", "hao_phi", "Hao phí"] : tabJ === "jnc" ? ["ma_nc", "ten_nc", "so_cong", "Số công"] : ["ma_may", "ten_may", "so_ca", "Số ca"];
                      return (
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                          <thead><tr>
                            <th style={S.th()}>Mã CT</th><th style={S.th(color)}>Mã</th><th style={S.th()}>Tên</th><th style={S.th()}>ĐVT</th>
                            <th style={{ ...S.th(), textAlign: "right" }}>Định mức</th>
                            <th style={{ ...S.th(color), textAlign: "right" }}>{klLbl}</th>
                            <th style={{ ...S.th(), textAlign: "right" }}>Đơn giá</th>
                            <th style={{ ...S.th(color), textAlign: "right" }}>Thành tiền</th>
                          </tr></thead>
                          <tbody>
                            {list.map((j, i) => (
                              <tr key={i} style={{ background: i % 2 ? "rgba(255,255,255,.015)" : "transparent" }}>
                                <td style={S.td}><Bdg t={j.ma_ct} /></td>
                                <td style={S.td}><Bdg t={j[codeKey]} c={color} bg={`${color}20`} bc={`${color}50`} /></td>
                                <td style={{ ...S.td, maxWidth: 260, whiteSpace: "normal" }}>{j[nameKey]}</td>
                                <td style={{ ...S.td, color: "#8b949e" }}>{j.don_vi}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmtDec(j.dinh_muc, 6)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color }}>{fmtDec(j[klKey], 3)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace" }}>{fmt(j.don_gia)}</td>
                                <td style={{ ...S.td, textAlign: "right", fontFamily: "monospace", color, fontWeight: 600 }}>{fmt(j.thanh_tien)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    })()}
                  </div>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <div style={{ ...S.card, padding: "18px 20px" }}>
                  <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>💾 Xuất Database</div>
                  <div style={{ color: "#8b949e", fontSize: 12, marginBottom: 14 }}>
                    Database chuẩn hóa <b style={{ color: "#e6edf3" }}>8 bảng</b>, sẵn sàng cho Module 3/4/5.
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 10 }}>
                    <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 6 }}>📊 Excel</div>
                      <button style={{ ...S.btnG, width: "100%", justifyContent: "center" }} onClick={exportDatabase}>⬇ XLSX (8 sheet)</button>
                    </div>
                    <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 6 }}>🗂️ JSON</div>
                      <button style={{ ...S.btnB, width: "100%", justifyContent: "center" }} onClick={() => downloadJSON(`module2_db_${new Date().toISOString().slice(0, 10)}.json`, db)}>⬇ JSON</button>
                    </div>
                    <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 6 }}>🔗 Sang M3</div>
                      <button style={{ ...S.btnP, width: "100%", justifyContent: "center" }} onClick={saveForM3}>💾 Lưu Storage</button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
