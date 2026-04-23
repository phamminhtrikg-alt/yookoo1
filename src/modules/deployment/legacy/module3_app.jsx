import { useState, useRef, useMemo, useEffect } from "react";
import * as XLSX from "xlsx";

// ============================================================
// HELPERS
// ============================================================
const fmt = (n) => (!n || n === 0 ? "0" : Math.round(Number(n)).toLocaleString("vi-VN"));
const fmtDec = (n, d = 2) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: d }));
const todayStr = () => new Date().toISOString().slice(0, 10);
const genId = () => Math.random().toString(36).substring(2, 10);

const S = {
  wrap: { background: "#0d1117", minHeight: "100vh", fontFamily: "'Segoe UI',system-ui,sans-serif", color: "#e6edf3", fontSize: 13 },
  hdr: { background: "linear-gradient(135deg,#0d1117,#1a2332)", borderBottom: "1px solid #30363d", padding: "12px 18px", display: "flex", alignItems: "center", gap: 12 },
  main: { maxWidth: 1320, margin: "0 auto", padding: "16px" },
  card: { background: "#161b22", border: "1px solid #30363d", borderRadius: 10, overflow: "hidden", marginBottom: 14 },
  btnP: { background: "linear-gradient(135deg,#f97316,#dc2626)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 7 },
  btnS: { background: "transparent", border: "1px solid #30363d", color: "#8b949e", padding: "7px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12 },
  btnG: { background: "linear-gradient(135deg,#22c55e,#15803d)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 7 },
  btnB: { background: "linear-gradient(135deg,#3b82f6,#1e40af)", color: "#fff", border: "none", padding: "9px 20px", borderRadius: 7, fontWeight: 700, cursor: "pointer", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 7 },
  th: (color) => ({ background: "#1c2330", padding: "9px 12px", textAlign: "left", color: color || "#8b949e", fontWeight: 600, borderBottom: "1px solid #30363d", whiteSpace: "nowrap", fontSize: 11, position: "sticky", top: 0 }),
  td: { padding: "8px 12px", borderBottom: "1px solid rgba(48,54,61,.4)", color: "#e6edf3", fontSize: 12 },
  scroll: { overflowX: "auto", maxHeight: 540, overflowY: "auto" },
  tabs: { display: "flex", gap: 4, background: "#161b22", padding: 5, borderRadius: 10, border: "1px solid #30363d", marginBottom: 14, flexWrap: "wrap" },
  sgrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10, marginBottom: 16 },
  err: { background: "rgba(239,68,68,.08)", border: "1px solid rgba(239,68,68,.3)", borderRadius: 10, padding: "12px 16px", display: "flex", gap: 10, marginBottom: 14 },
  ok: { background: "rgba(34,197,94,.08)", border: "1px solid rgba(34,197,94,.3)", borderRadius: 10, padding: "12px 16px", display: "flex", gap: 10, marginBottom: 14 },
  warn: { background: "rgba(251,191,36,.08)", border: "1px solid rgba(251,191,36,.3)", borderRadius: 10, padding: "12px 16px", display: "flex", gap: 10, marginBottom: 14 },
  xbar: { padding: "10px 14px", background: "#1c2330", borderTop: "1px solid #30363d", display: "flex", gap: 8, flexWrap: "wrap" },
  input: { background: "#0d1117", border: "1px solid #30363d", color: "#e6edf3", padding: "8px 12px", borderRadius: 6, fontSize: 13, outline: "none", width: "100%" },
  label: { display: "block", fontSize: 11, color: "#8b949e", marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 },
};

const Bdg = ({ t, c = "#c084fc", bg = "rgba(168,85,247,.12)", bc = "rgba(168,85,247,.3)" }) => (
  <span style={{ background: bg, border: `1px solid ${bc}`, color: c, fontFamily: "monospace", fontSize: 10, padding: "2px 6px", borderRadius: 3, whiteSpace: "nowrap", display: "inline-block" }}>{t}</span>
);

// ============================================================
// GOOGLE APPS SCRIPT GENERATOR
// ============================================================
// Generates a ready-to-paste Apps Script code that creates a sheet
// with field-reporter permissions built-in.
const generateAppsScript = (db, config) => {
  const { sheetTitle, reporterEmails, adminEmails } = config;
  const { bang_ct, bang_vl, bang_nc, bang_may, ct_vl, ct_nc, ct_may } = db;

  // Build data arrays in JS-literal format
  const asRows = (arr, headers, pick) => {
    const header = JSON.stringify(headers);
    const data = arr.map(pick);
    return `${header},\n${JSON.stringify(data)}`;
  };

  const ctRows = asRows(bang_ct,
    ["STT", "Mã CT", "Số hiệu ĐM", "Tên công tác", "ĐVT", "Khối lượng DT", "Đơn giá", "Thành tiền DT"],
    (c, i) => [i + 1, c.ma_ct, c.so_hieu_dm, c.ten, c.don_vi, c.khoi_luong,
      (c.tong_thanh_tien / (c.khoi_luong || 1)), Math.round(c.tong_thanh_tien)]);

  const vlRows = asRows(bang_vl,
    ["STT", "Mã VL", "Tên", "ĐVT", "Đơn giá"],
    (v) => [v.stt, v.ma_vl, v.ten, v.don_vi, Math.round(v.don_gia)]);

  const ncRows = asRows(bang_nc,
    ["STT", "Mã NC", "Tên", "ĐVT", "Đơn giá"],
    (v) => [v.stt, v.ma_nc, v.ten, v.don_vi, Math.round(v.don_gia)]);

  const mayRows = asRows(bang_may,
    ["STT", "Mã MAY", "Tên", "ĐVT", "Đơn giá"],
    (v) => [v.stt, v.ma_may, v.ten, v.don_vi, Math.round(v.don_gia)]);

  const ctVlRows = asRows(ct_vl,
    ["Mã CT", "Mã VL", "Tên VL", "ĐVT", "Hao phí", "Đơn giá"],
    (j) => [j.ma_ct, j.ma_vl, j.ten_vl, j.don_vi, j.hao_phi, Math.round(j.don_gia)]);

  const ctNcRows = asRows(ct_nc,
    ["Mã CT", "Mã NC", "Loại NC", "ĐVT", "Số công", "Đơn giá"],
    (j) => [j.ma_ct, j.ma_nc, j.ten_nc, j.don_vi, j.so_cong, Math.round(j.don_gia)]);

  const ctMayRows = asRows(ct_may,
    ["Mã CT", "Mã MAY", "Tên máy", "ĐVT", "Số ca", "Đơn giá"],
    (j) => [j.ma_ct, j.ma_may, j.ten_may, j.don_vi, j.so_ca, Math.round(j.don_gia)]);

  return `/**
 * Tự động tạo Google Sheet quản lý dự toán: ${sheetTitle}
 * Cách dùng:
 *   1. Mở https://script.google.com/
 *   2. Tạo project mới → Dán toàn bộ code này vào
 *   3. Lưu (Ctrl+S) → Chạy hàm setup()
 *   4. Cấp quyền khi Google hỏi
 *   5. Link sheet sẽ được in ra trong Logs (View > Logs)
 */

function setup() {
  const ss = SpreadsheetApp.create(${JSON.stringify(sheetTitle)});
  const fileId = ss.getId();
  const file = DriveApp.getFileById(fileId);

  // Tạo các sheet
  createMasterSheets_(ss);
  createJunctionSheets_(ss);
  createFieldSheets_(ss);
  createDashboardSheet_(ss);
  protectSheets_(ss);
  setPermissions_(file);

  // Xóa Sheet1 mặc định
  const defaultSheet = ss.getSheetByName("Sheet1");
  if (defaultSheet) ss.deleteSheet(defaultSheet);
  ss.setActiveSheet(ss.getSheetByName("DASHBOARD"));

  Logger.log("✓ Đã tạo: " + ss.getUrl());
  Logger.log("Chia sẻ với field-reporter: ${(reporterEmails || []).join(", ") || "(chưa cấu hình)"}");
  Logger.log("Admin: ${(adminEmails || []).join(", ") || "(chưa cấu hình)"}");
}

// ============ MASTER TABLES (read-only cho reporter) ============
function createMasterSheets_(ss) {
  // BANG_CT
  const ctData = [${ctRows}].flat ? [${ctRows}] : [];
  const ct = ss.insertSheet("BANG_CT");
  ct.getRange(1, 1, ctData.length, ctData[0].length).setValues(ctData);
  ct.getRange(1, 1, 1, ctData[0].length).setFontWeight("bold").setBackground("#1e40af").setFontColor("#fff");
  ct.setFrozenRows(1);
  ct.autoResizeColumns(1, ctData[0].length);

  // BANG_VL
  const vlData = [${vlRows}];
  const vl = ss.insertSheet("BANG_VL");
  vl.getRange(1, 1, vlData.length, vlData[0].length).setValues(vlData);
  vl.getRange(1, 1, 1, vlData[0].length).setFontWeight("bold").setBackground("#3b82f6").setFontColor("#fff");
  vl.setFrozenRows(1);
  vl.autoResizeColumns(1, vlData[0].length);

  // BANG_NC
  const ncData = [${ncRows}];
  const nc = ss.insertSheet("BANG_NC");
  nc.getRange(1, 1, ncData.length, ncData[0].length).setValues(ncData);
  nc.getRange(1, 1, 1, ncData[0].length).setFontWeight("bold").setBackground("#22c55e").setFontColor("#fff");
  nc.setFrozenRows(1);
  nc.autoResizeColumns(1, ncData[0].length);

  // BANG_MAY
  const mayData = [${mayRows}];
  const may = ss.insertSheet("BANG_MAY");
  may.getRange(1, 1, mayData.length, mayData[0].length).setValues(mayData);
  may.getRange(1, 1, 1, mayData[0].length).setFontWeight("bold").setBackground("#f97316").setFontColor("#fff");
  may.setFrozenRows(1);
  may.autoResizeColumns(1, mayData[0].length);
}

// ============ JUNCTION TABLES ============
function createJunctionSheets_(ss) {
  const ctVl = [${ctVlRows}];
  const s1 = ss.insertSheet("CT_VL");
  s1.getRange(1, 1, ctVl.length, ctVl[0].length).setValues(ctVl);
  s1.getRange(1, 1, 1, ctVl[0].length).setFontWeight("bold").setBackground("#1c2330").setFontColor("#fff");
  s1.setFrozenRows(1);

  const ctNc = [${ctNcRows}];
  const s2 = ss.insertSheet("CT_NC");
  s2.getRange(1, 1, ctNc.length, ctNc[0].length).setValues(ctNc);
  s2.getRange(1, 1, 1, ctNc[0].length).setFontWeight("bold").setBackground("#1c2330").setFontColor("#fff");
  s2.setFrozenRows(1);

  const ctMay = [${ctMayRows}];
  const s3 = ss.insertSheet("CT_MAY");
  s3.getRange(1, 1, ctMay.length, ctMay[0].length).setValues(ctMay);
  s3.getRange(1, 1, 1, ctMay[0].length).setFontWeight("bold").setBackground("#1c2330").setFontColor("#fff");
  s3.setFrozenRows(1);
}

// ============ FIELD REPORTING SHEETS (reporter có quyền ghi) ============
function createFieldSheets_(ss) {
  // NHATKY_KL: Nhật ký khối lượng thi công (field-reporter nhập)
  const log = ss.insertSheet("NHATKY_KL");
  const logHeaders = [[
    "ID", "Ngày", "Mã CT", "Tên công tác (auto)", "ĐVT (auto)",
    "KL thực hiện", "Vị trí / Lý trình", "Ca làm (sáng/chiều/tối)",
    "Người báo cáo", "Ghi chú", "Ảnh (URL)", "Đã duyệt?", "Người duyệt", "Thành tiền (auto)"
  ]];
  log.getRange(1, 1, 1, logHeaders[0].length).setValues(logHeaders);
  log.getRange(1, 1, 1, logHeaders[0].length).setFontWeight("bold").setBackground("#a855f7").setFontColor("#fff");
  log.setFrozenRows(1);

  // Công thức auto-fill cho các hàng 2..1000 (tên CT, ĐVT, thành tiền)
  const lastCol = logHeaders[0].length;
  for (let r = 2; r <= 1000; r++) {
    log.getRange(r, 4).setFormula(\`=IFERROR(VLOOKUP(C\${r},BANG_CT!B:D,3,FALSE),"")\`);
    log.getRange(r, 5).setFormula(\`=IFERROR(VLOOKUP(C\${r},BANG_CT!B:E,4,FALSE),"")\`);
    log.getRange(r, lastCol).setFormula(\`=IFERROR(F\${r}*VLOOKUP(C\${r},BANG_CT!B:G,6,FALSE),0)\`);
  }
  log.autoResizeColumns(1, lastCol);

  // Data validation: Mã CT phải từ BANG_CT
  const ctRange = ss.getSheetByName("BANG_CT").getRange("B2:B");
  const rule = SpreadsheetApp.newDataValidation().requireValueInRange(ctRange).setAllowInvalid(false).build();
  log.getRange("C2:C1000").setDataValidation(rule);

  // Ca làm dropdown
  const caRule = SpreadsheetApp.newDataValidation().requireValueInList(["Sáng", "Chiều", "Tối"], true).build();
  log.getRange("H2:H1000").setDataValidation(caRule);

  // Đã duyệt checkbox
  const checkRule = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  log.getRange("L2:L1000").setDataValidation(checkRule);
}

// ============ DASHBOARD ============
function createDashboardSheet_(ss) {
  const d = ss.insertSheet("DASHBOARD");
  d.getRange("A1").setValue("📊 ${sheetTitle}").setFontSize(18).setFontWeight("bold");
  d.getRange("A3:B3").merge().setValue("TỔNG QUAN DỰ TOÁN").setBackground("#1e40af").setFontColor("#fff").setFontWeight("bold");

  const info = [
    ["Tổng số công tác", \`=COUNTA(BANG_CT!B2:B)\`],
    ["Tổng số vật liệu", \`=COUNTA(BANG_VL!B2:B)\`],
    ["Tổng số nhân công", \`=COUNTA(BANG_NC!B2:B)\`],
    ["Tổng số xe máy", \`=COUNTA(BANG_MAY!B2:B)\`],
    ["", ""],
    ["TỔNG DỰ TOÁN (đ)", \`=SUM(BANG_CT!H2:H)\`],
    ["Đã thi công (đ)", \`=SUMIF(NHATKY_KL!L:L,TRUE,NHATKY_KL!N:N)\`],
    ["% Hoàn thành", \`=IFERROR(B9/B8,0)\`],
    ["", ""],
    ["Số báo cáo khối lượng", \`=COUNTA(NHATKY_KL!A2:A)\`],
    ["Báo cáo đã duyệt", \`=COUNTIF(NHATKY_KL!L:L,TRUE)\`],
    ["Báo cáo chờ duyệt", \`=B11-B12\`],
  ];
  d.getRange(4, 1, info.length, 2).setValues(info);
  d.getRange("B8:B9").setNumberFormat("#,##0");
  d.getRange("B10").setNumberFormat("0.00%");
  d.getRange("A4:A15").setFontWeight("bold");
  d.setColumnWidth(1, 220);
  d.setColumnWidth(2, 200);

  // Bảng tiến độ theo công tác
  d.getRange("A18:F18").merge().setValue("TIẾN ĐỘ THEO CÔNG TÁC").setBackground("#15803d").setFontColor("#fff").setFontWeight("bold");
  d.getRange(19, 1, 1, 6).setValues([["Mã CT", "Tên", "KL dự toán", "KL đã TC", "% HT", "Thành tiền đã duyệt"]]).setFontWeight("bold").setBackground("#1c2330").setFontColor("#fff");

  // QUERY để gộp
  d.getRange("A20").setFormula(\`=QUERY({BANG_CT!B2:F,ARRAYFORMULA(SUMIFS(NHATKY_KL!F:F,NHATKY_KL!C:C,BANG_CT!B2:B,NHATKY_KL!L:L,TRUE))},"select Col1,Col3,Col5,Col6 where Col1 is not null",0)\`);
  d.getRange("E20").setFormula(\`=ARRAYFORMULA(IF(A20:A="","",IFERROR(D20:D/C20:C,0)))\`);
  d.getRange("F20").setFormula(\`=ARRAYFORMULA(IF(A20:A="","",SUMIFS(NHATKY_KL!N:N,NHATKY_KL!C:C,A20:A,NHATKY_KL!L:L,TRUE)))\`);
  d.getRange("E20:E200").setNumberFormat("0.00%");
  d.getRange("F20:F200").setNumberFormat("#,##0");
}

// ============ PROTECT MASTER SHEETS ============
function protectSheets_(ss) {
  const protectedSheets = ["BANG_CT", "BANG_VL", "BANG_NC", "BANG_MAY", "CT_VL", "CT_NC", "CT_MAY"];
  const me = Session.getActiveUser().getEmail();
  for (const name of protectedSheets) {
    const sh = ss.getSheetByName(name);
    if (!sh) continue;
    const prot = sh.protect().setDescription("Read-only (chỉ admin được sửa)");
    // Remove all editors except owner
    const eds = prot.getEditors().map(e => e.getEmail()).filter(e => e !== me);
    if (eds.length) prot.removeEditors(eds);
    if (prot.canDomainEdit()) prot.setDomainEdit(false);
  }
}

// ============ PERMISSIONS ============
function setPermissions_(file) {
  const reporters = ${JSON.stringify(reporterEmails || [])};
  const admins = ${JSON.stringify(adminEmails || [])};

  // Admin: edit
  for (const email of admins) {
    try { file.addEditor(email); } catch (e) { Logger.log("Không thêm được admin " + email + ": " + e); }
  }
  // Reporter: edit (nhưng master sheets đã bị protect nên reporter chỉ ghi được NHATKY_KL)
  for (const email of reporters) {
    try { file.addEditor(email); } catch (e) { Logger.log("Không thêm được reporter " + email + ": " + e); }
  }
}
`;
};

// ============================================================
// MAIN
// ============================================================
export default function App() {
  const [db, setDb] = useState(null);
  const [error, setError] = useState(null);
  const [loadedFrom, setLoadedFrom] = useState(null);
  const [tab, setTab] = useState("config");
  const [drag, setDrag] = useState(false);
  const inputRef = useRef();

  // Config
  const [sheetTitle, setSheetTitle] = useState("");
  const [reporterEmails, setReporterEmails] = useState([]);
  const [adminEmails, setAdminEmails] = useState([]);
  const [newReporter, setNewReporter] = useState("");
  const [newAdmin, setNewAdmin] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);

  // Auto-load from storage
  useEffect(() => {
    (async () => {
      try {
        if (typeof window !== "undefined" && window.storage) {
          const r = await window.storage.get("module2:database");
          if (r && r.value) {
            const d = JSON.parse(r.value);
            if (d && d.bang_ct) {
              setDb(d);
              setLoadedFrom("M2 storage");
              setSheetTitle(`Dự toán ${d.cong_trinh || "công trình"} — ${todayStr()}`);
            }
          }
        }
      } catch (e) { /* noop */ }
    })();
  }, []);

  const handleFile = async (file) => {
    if (!file) return;
    try {
      const txt = await file.text();
      const d = JSON.parse(txt);
      if (!d.bang_ct || !d.bang_vl) throw new Error("File JSON không đúng định dạng M2. Cần file JSON xuất từ Module 2.");
      setDb(d);
      setLoadedFrom(file.name);
      setSheetTitle(`Dự toán ${d.cong_trinh || "công trình"} — ${todayStr()}`);
      setError(null);
    } catch (e) {
      setError("Lỗi: " + e.message);
    }
  };

  const addReporter = () => {
    const e = newReporter.trim();
    if (e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !reporterEmails.includes(e)) {
      setReporterEmails([...reporterEmails, e]);
      setNewReporter("");
    }
  };
  const addAdmin = () => {
    const e = newAdmin.trim();
    if (e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !adminEmails.includes(e)) {
      setAdminEmails([...adminEmails, e]);
      setNewAdmin("");
    }
  };

  const script = useMemo(() => {
    if (!db) return "";
    return generateAppsScript(db, { sheetTitle, reporterEmails, adminEmails });
  }, [db, sheetTitle, reporterEmails, adminEmails]);

  const copyScript = async () => {
    try {
      await navigator.clipboard.writeText(script);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch (e) { setError("Không copy được: " + e.message); }
  };

  const downloadScript = () => {
    const blob = new Blob([script], { type: "text/javascript" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `setup_${(sheetTitle || "sheet").replace(/[^a-zA-Z0-9]/g, "_").substring(0, 40)}.gs`;
    a.click();
  };

  const downloadXLSX = () => {
    if (!db) return;
    const wb = XLSX.utils.book_new();
    const sheets = [
      { name: "DASHBOARD", headers: ["Trường", "Giá trị"], rows: [
        ["Công trình", db.cong_trinh],
        ["Tạo lúc", new Date().toLocaleString("vi-VN")],
        ["Số công tác", db.bang_ct.length],
        ["Số vật liệu", db.bang_vl.length],
        ["Số nhân công", db.bang_nc.length],
        ["Số xe máy", db.bang_may.length],
      ]},
      { name: "BANG_CT", headers: ["STT", "Mã CT", "Số hiệu ĐM", "Tên công tác", "ĐVT", "KL", "Đơn giá", "Tổng"],
        rows: db.bang_ct.map((c, i) => [i + 1, c.ma_ct, c.so_hieu_dm, c.ten, c.don_vi, c.khoi_luong,
          Math.round(c.tong_thanh_tien / (c.khoi_luong || 1)), Math.round(c.tong_thanh_tien)]) },
      { name: "BANG_VL", headers: ["STT", "Mã VL", "Tên", "ĐVT", "Đơn giá"],
        rows: db.bang_vl.map(v => [v.stt, v.ma_vl, v.ten, v.don_vi, Math.round(v.don_gia)]) },
      { name: "BANG_NC", headers: ["STT", "Mã NC", "Tên", "ĐVT", "Đơn giá"],
        rows: db.bang_nc.map(v => [v.stt, v.ma_nc, v.ten, v.don_vi, Math.round(v.don_gia)]) },
      { name: "BANG_MAY", headers: ["STT", "Mã MAY", "Tên", "ĐVT", "Đơn giá"],
        rows: db.bang_may.map(v => [v.stt, v.ma_may, v.ten, v.don_vi, Math.round(v.don_gia)]) },
      { name: "CT_VL", headers: ["Mã CT", "Mã VL", "Tên VL", "ĐVT", "Hao phí", "Đơn giá"],
        rows: db.ct_vl.map(j => [j.ma_ct, j.ma_vl, j.ten_vl, j.don_vi, j.hao_phi, Math.round(j.don_gia)]) },
      { name: "CT_NC", headers: ["Mã CT", "Mã NC", "Loại", "ĐVT", "Số công", "Đơn giá"],
        rows: db.ct_nc.map(j => [j.ma_ct, j.ma_nc, j.ten_nc, j.don_vi, j.so_cong, Math.round(j.don_gia)]) },
      { name: "CT_MAY", headers: ["Mã CT", "Mã MAY", "Tên", "ĐVT", "Số ca", "Đơn giá"],
        rows: db.ct_may.map(j => [j.ma_ct, j.ma_may, j.ten_may, j.don_vi, j.so_ca, Math.round(j.don_gia)]) },
      { name: "NHATKY_KL_TEMPLATE", headers: [
        "ID", "Ngày", "Mã CT", "Tên CT", "ĐVT", "KL thực hiện", "Vị trí", "Ca", "Người báo cáo", "Ghi chú", "Ảnh (URL)", "Đã duyệt", "Người duyệt", "Thành tiền"
      ], rows: [] },
    ];
    for (const sh of sheets) {
      const ws = XLSX.utils.aoa_to_sheet([sh.headers, ...sh.rows]);
      ws["!cols"] = sh.headers.map(h => ({ wch: Math.min(Math.max(String(h).length + 2, 10), 40) }));
      XLSX.utils.book_append_sheet(wb, ws, sh.name.substring(0, 30));
    }
    XLSX.writeFile(wb, `gsheet_import_${todayStr()}.xlsx`);
  };

  const totalValue = useMemo(() => db ? db.bang_ct.reduce((s, c) => s + (c.tong_thanh_tien || 0), 0) : 0, [db]);

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <div style={S.wrap}>
      <div style={S.hdr}>
        <div style={{ width: 36, height: 36, background: "linear-gradient(135deg,#22c55e,#15803d)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>📤</div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>HỆ THỐNG QUẢN LÝ DỰ TOÁN XÂY DỰNG</div>
          <div style={{ fontSize: 10, color: "#8b949e", letterSpacing: 2 }}>MODULE 3 — ĐẨY LÊN GOOGLE SHEETS (PHÂN QUYỀN FIELD-REPORTER)</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {db && <div style={{ background: "rgba(34,197,94,.12)", border: "1px solid rgba(34,197,94,.3)", color: "#22c55e", fontSize: 11, padding: "3px 9px", borderRadius: 4 }}>● {db.bang_ct.length} CT · {fmt(totalValue)} đ</div>}
        </div>
      </div>

      <div style={S.main}>
        <input ref={inputRef} type="file" accept=".json" style={{ display: "none" }} onChange={e => e.target.files[0] && handleFile(e.target.files[0])} />

        {error && (
          <div style={S.err}>
            <span style={{ fontSize: 18 }}>⚠️</span>
            <div>
              <div style={{ color: "#fca5a5", fontWeight: 600 }}>Lỗi</div>
              <div style={{ color: "#8b949e", fontSize: 11, fontFamily: "monospace" }}>{error}</div>
            </div>
          </div>
        )}

        {!db && (
          <>
            <div
              style={{ border: `2px dashed ${drag ? "#22c55e" : "#30363d"}`, borderRadius: 12, padding: "50px 20px", textAlign: "center", cursor: "pointer", background: drag ? "rgba(34,197,94,.05)" : "#161b22", transition: ".2s", marginBottom: 14 }}
              onDragOver={e => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); }}
              onClick={() => inputRef.current?.click()}
            >
              <div style={{ fontSize: 52, marginBottom: 14 }}>📥</div>
              <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 6 }}>Import JSON từ Module 2</div>
              <div style={{ color: "#8b949e", marginBottom: 18, fontSize: 12 }}>Kéo-thả hoặc click chọn file <code style={{ background: "#1c2330", padding: "1px 6px", borderRadius: 3 }}>module2_db_*.json</code></div>
              <button style={S.btnP} onClick={e => { e.stopPropagation(); inputRef.current?.click(); }}>📁 Chọn file JSON</button>
            </div>
            <div style={{ ...S.card, padding: "14px 18px", fontSize: 12, color: "#8b949e", lineHeight: 1.7 }}>
              <div style={{ fontWeight: 700, color: "#e6edf3", marginBottom: 6 }}>💡 Module 3 làm gì?</div>
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                <li>Tạo Google Sheet từ database Module 2, với đầy đủ <b>bảng master</b>, <b>junction</b>, và <b>NHATKY_KL</b> cho nhân viên hiện trường ghi khối lượng hàng ngày</li>
                <li>Phân quyền tự động: <b style={{ color: "#f97316" }}>Admin</b> sửa mọi thứ, <b style={{ color: "#22c55e" }}>Reporter</b> chỉ ghi được NHATKY_KL (BANG_* protect)</li>
                <li>Sheet DASHBOARD có công thức tự tính <b>% hoàn thành</b>, <b>số báo cáo chờ duyệt</b>, <b>tiến độ theo công tác</b></li>
                <li>Xuất sẵn code Google Apps Script — paste vào script.google.com, chạy 1 lệnh là có sheet hoàn chỉnh</li>
              </ul>
            </div>
          </>
        )}

        {db && (
          <>
            <div style={{ ...S.card, padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <span style={{ fontSize: 22 }}>🏗️</span>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 10, color: "#8b949e", textTransform: "uppercase", letterSpacing: 1, marginBottom: 2 }}>Công trình</div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{db.cong_trinh || "(chưa có tên)"}</div>
              </div>
              <Bdg t={`Nguồn: ${loadedFrom}`} c="#60a5fa" bg="rgba(59,130,246,.1)" bc="rgba(59,130,246,.3)" />
              <button style={S.btnS} onClick={() => { setDb(null); setLoadedFrom(null); }}>🔄 Đổi file</button>
            </div>

            <div style={S.sgrid}>
              {[
                { lbl: "Công tác", val: db.bang_ct.length, color: "#a855f7" },
                { lbl: "Vật liệu", val: db.bang_vl.length, color: "#3b82f6" },
                { lbl: "Nhân công", val: db.bang_nc.length, color: "#22c55e" },
                { lbl: "Xe máy", val: db.bang_may.length, color: "#f97316" },
                { lbl: "Tổng dự toán", val: `${fmt(totalValue)} đ`, color: "#fbbf24" },
              ].map(c => (
                <div key={c.lbl} style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 10, padding: 14, borderLeft: `3px solid ${c.color}` }}>
                  <div style={{ fontSize: 10, color: "#8b949e", textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>{c.lbl}</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: c.color }}>{typeof c.val === "number" ? c.val.toLocaleString("vi-VN") : c.val}</div>
                </div>
              ))}
            </div>

            <div style={S.tabs}>
              {[
                { id: "config", label: "⚙️ Cấu hình" },
                { id: "script", label: "📜 Apps Script" },
                { id: "xlsx", label: "📊 Excel Import" },
                { id: "guide", label: "📖 Hướng dẫn" },
              ].map(t => (
                <button key={t.id} onClick={() => setTab(t.id)}
                  style={{ ...S.btnS, background: tab === t.id ? "#0d1117" : "transparent", color: tab === t.id ? "#22c55e" : "#8b949e", borderColor: tab === t.id ? "#22c55e" : "transparent", padding: "6px 14px", fontWeight: tab === t.id ? 700 : 400 }}>
                  {t.label}
                </button>
              ))}
            </div>

            {tab === "config" && (
              <>
                <div style={S.card}>
                  <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                    <b>📋 Tên & Mô tả Sheet</b>
                  </div>
                  <div style={{ padding: 16 }}>
                    <label style={S.label}>Tên Google Sheet</label>
                    <input style={S.input} value={sheetTitle} onChange={e => setSheetTitle(e.target.value)} placeholder="VD: Dự toán đường Trà Giác..." />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(400px,1fr))", gap: 14 }}>
                  {/* ADMIN EMAILS */}
                  <div style={S.card}>
                    <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d", display: "flex", alignItems: "center", gap: 8 }}>
                      <b style={{ color: "#f97316" }}>👨‍💼 Admin ({adminEmails.length})</b>
                      <span style={{ fontSize: 10, color: "#8b949e" }}>có quyền sửa mọi thứ</span>
                    </div>
                    <div style={{ padding: 16 }}>
                      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                        <input style={S.input} value={newAdmin} onChange={e => setNewAdmin(e.target.value)} placeholder="admin@company.com" onKeyDown={e => e.key === "Enter" && addAdmin()} />
                        <button style={S.btnP} onClick={addAdmin}>+</button>
                      </div>
                      {adminEmails.length === 0 && <div style={{ color: "#484f58", fontSize: 11, fontStyle: "italic" }}>Chưa có admin nào</div>}
                      {adminEmails.map(e => (
                        <div key={e} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", background: "#0d1117", border: "1px solid #30363d", borderRadius: 6, marginBottom: 4 }}>
                          <span style={{ flex: 1, fontSize: 12, fontFamily: "monospace" }}>{e}</span>
                          <button style={{ ...S.btnS, padding: "2px 8px" }} onClick={() => setAdminEmails(adminEmails.filter(x => x !== e))}>✕</button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* REPORTER EMAILS */}
                  <div style={S.card}>
                    <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d", display: "flex", alignItems: "center", gap: 8 }}>
                      <b style={{ color: "#22c55e" }}>👷 Field Reporter ({reporterEmails.length})</b>
                      <span style={{ fontSize: 10, color: "#8b949e" }}>chỉ ghi được NHATKY_KL</span>
                    </div>
                    <div style={{ padding: 16 }}>
                      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                        <input style={S.input} value={newReporter} onChange={e => setNewReporter(e.target.value)} placeholder="reporter@company.com" onKeyDown={e => e.key === "Enter" && addReporter()} />
                        <button style={S.btnG} onClick={addReporter}>+</button>
                      </div>
                      {reporterEmails.length === 0 && <div style={{ color: "#484f58", fontSize: 11, fontStyle: "italic" }}>Chưa có reporter nào</div>}
                      {reporterEmails.map(e => (
                        <div key={e} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", background: "#0d1117", border: "1px solid #30363d", borderRadius: 6, marginBottom: 4 }}>
                          <span style={{ flex: 1, fontSize: 12, fontFamily: "monospace" }}>{e}</span>
                          <button style={{ ...S.btnS, padding: "2px 8px" }} onClick={() => setReporterEmails(reporterEmails.filter(x => x !== e))}>✕</button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div style={{ ...S.card, padding: 16, background: "linear-gradient(90deg,rgba(34,197,94,.08),transparent)", marginTop: 14 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>🚀 Sẵn sàng tạo Google Sheet</div>
                  <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 10 }}>
                    Sheet sẽ có 8 tab: <b>DASHBOARD</b>, BANG_CT, BANG_VL, BANG_NC, BANG_MAY, CT_VL, CT_NC, CT_MAY, và <b>NHATKY_KL</b> (cho field-reporter).
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button style={S.btnG} onClick={() => setTab("script")}>📜 Xem Apps Script →</button>
                    <button style={S.btnB} onClick={() => setTab("xlsx")}>📊 Hoặc tải XLSX để upload →</button>
                  </div>
                </div>
              </>
            )}

            {tab === "script" && (
              <>
                <div style={S.ok}>
                  <span style={{ fontSize: 18 }}>✅</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: "#86efac", fontWeight: 600, marginBottom: 2 }}>Script đã tạo — {script.split("\n").length} dòng</div>
                    <div style={{ fontSize: 11, color: "#8b949e" }}>Copy và paste vào <a href="https://script.google.com" target="_blank" rel="noreferrer" style={{ color: "#60a5fa" }}>script.google.com</a> → Chạy hàm <code style={{ background: "#1c2330", padding: "1px 5px", borderRadius: 3 }}>setup()</code></div>
                  </div>
                  <button style={copiedScript ? S.btnG : S.btnP} onClick={copyScript}>
                    {copiedScript ? "✓ Đã copy!" : "📋 Copy toàn bộ"}
                  </button>
                  <button style={S.btnS} onClick={downloadScript}>⬇ Tải .gs</button>
                </div>

                <div style={S.card}>
                  <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d", display: "flex", alignItems: "center", gap: 8 }}>
                    <b>📜 Google Apps Script</b>
                    <span style={{ fontSize: 10, color: "#8b949e" }}>~{Math.round(script.length / 1024)} KB · {script.split("\n").length} dòng</span>
                  </div>
                  <pre style={{ margin: 0, padding: 14, background: "#0d1117", color: "#c9d1d9", fontSize: 11, lineHeight: 1.5, maxHeight: 500, overflow: "auto", fontFamily: "'Consolas',monospace" }}>
                    <code>{script.substring(0, 5000)}{script.length > 5000 ? `\n\n... (còn ${script.length - 5000} ký tự, hãy copy toàn bộ bằng nút 📋 ở trên) ...` : ""}</code>
                  </pre>
                </div>
              </>
            )}

            {tab === "xlsx" && (
              <div style={S.card}>
                <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                  <b>📊 Excel để upload lên Google Sheets</b>
                </div>
                <div style={{ padding: 16 }}>
                  <div style={{ color: "#8b949e", fontSize: 12, marginBottom: 12, lineHeight: 1.7 }}>
                    Nếu bạn không muốn dùng Apps Script, hãy tải file XLSX và upload trực tiếp lên Google Drive:
                    <ol style={{ margin: "8px 0 0 0", paddingLeft: 20 }}>
                      <li>Tải file <code>gsheet_import_*.xlsx</code> bên dưới</li>
                      <li>Vào <a href="https://drive.google.com" target="_blank" rel="noreferrer" style={{ color: "#60a5fa" }}>drive.google.com</a> → Upload</li>
                      <li>Click chuột phải file → "Open with Google Sheets"</li>
                      <li>File → Save as Google Sheets</li>
                      <li>Share → Thêm reporter với quyền <b>Editor</b></li>
                      <li>Để phân quyền field-reporter, vào từng sheet BANG_* → <b>Data → Protect sheets and ranges</b></li>
                    </ol>
                  </div>
                  <button style={S.btnG} onClick={downloadXLSX}>⬇ Tải gsheet_import_{todayStr()}.xlsx</button>
                </div>
              </div>
            )}

            {tab === "guide" && (
              <div style={S.card}>
                <div style={{ padding: "10px 14px", background: "#1c2330", borderBottom: "1px solid #30363d" }}>
                  <b>📖 Hướng dẫn triển khai chi tiết</b>
                </div>
                <div style={{ padding: 16, color: "#c9d1d9", fontSize: 12, lineHeight: 1.8 }}>
                  <h4 style={{ color: "#22c55e", marginTop: 0 }}>Phương án 1: Dùng Apps Script (khuyến nghị)</h4>
                  <ol style={{ paddingLeft: 20 }}>
                    <li>Điền "Cấu hình" (tên sheet, admin/reporter emails)</li>
                    <li>Mở tab "Apps Script" → Nhấn "📋 Copy toàn bộ"</li>
                    <li>Mở <a href="https://script.google.com" target="_blank" rel="noreferrer" style={{ color: "#60a5fa" }}>script.google.com</a> → "New Project"</li>
                    <li>Xóa code mặc định, paste code vừa copy</li>
                    <li>Ctrl+S để lưu → Đổi tên project nếu muốn</li>
                    <li>Chọn hàm <code style={{ background: "#1c2330", padding: "1px 5px" }}>setup</code> từ dropdown → Nhấn "Run"</li>
                    <li>Google sẽ xin quyền: <b>Review permissions → Advanced → Go to (project)</b> → Allow</li>
                    <li>Sau khi chạy xong, vào "Executions" (đồng hồ) → Xem log → Click link sheet đã tạo</li>
                  </ol>

                  <h4 style={{ color: "#3b82f6" }}>Phương án 2: Upload XLSX</h4>
                  <p>Đơn giản hơn nhưng phải phân quyền thủ công. Xem tab "Excel Import".</p>

                  <h4 style={{ color: "#f97316" }}>Cách field-reporter ghi báo cáo hàng ngày</h4>
                  <ol style={{ paddingLeft: 20 }}>
                    <li>Reporter nhận email từ Google ("Bạn đã được chia sẻ sheet...")</li>
                    <li>Mở sheet → Tab <b>NHATKY_KL</b></li>
                    <li>Điền 1 dòng mỗi ngày/ca: Ngày, chọn Mã CT từ dropdown, nhập KL thực hiện, vị trí, ca, ghi chú</li>
                    <li>Tên CT, ĐVT, Thành tiền sẽ tự động điền qua VLOOKUP</li>
                    <li>Admin vào duyệt bằng cách tick checkbox "Đã duyệt"</li>
                    <li>Sheet <b>DASHBOARD</b> tự cập nhật % hoàn thành theo khối lượng đã duyệt</li>
                  </ol>

                  <h4 style={{ color: "#a855f7" }}>Kết nối với Module 4 (Báo cáo)</h4>
                  <p>Module 4 sẽ pull dữ liệu từ <b>NHATKY_KL</b> qua Apps Script Web App hoặc qua đọc XLSX export. Sau khi setup xong sheet, hãy báo URL sheet cho Module 4.</p>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
