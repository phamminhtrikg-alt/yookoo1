import { useState } from "react";
import { RefreshCw, X } from "lucide-react";

export default function StorageReloadBanner({ message, onReload }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <div className="sticky top-0 z-10 mx-6 mt-4 flex items-center gap-3 rounded-md border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-sm cpm-fade-in">
      <RefreshCw size={14} className="text-orange-400 flex-shrink-0" />
      <span className="text-zinc-100 flex-1">{message}</span>
      <button
        onClick={onReload}
        className="px-2 py-1 text-xs font-medium rounded bg-orange-500 text-white hover:bg-orange-400 transition-colors"
      >
        Tải lại dữ liệu
      </button>
      <button
        onClick={() => setDismissed(true)}
        className="p-1 text-zinc-500 hover:text-zinc-200 transition-colors"
        aria-label="Đóng"
      >
        <X size={14} />
      </button>
    </div>
  );
}
