export const fmt = (n) => (!n && n !== 0 ? "—" : Number(n).toLocaleString("vi-VN"));
export const fmtVnd = (n) => (!n && n !== 0 ? "—" : Number(n).toLocaleString("vi-VN") + "₫");
export const fmtDate = (ts) => {
  if (!ts) return "—";
  const d = new Date(ts);
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
};
export const fmtRelative = (ts) => {
  if (!ts) return "—";
  const diff = (Date.now() - ts) / 1000;
  if (diff < 60) return "vừa xong";
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} ngày trước`;
  return fmtDate(ts);
};
