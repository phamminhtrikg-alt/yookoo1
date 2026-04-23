import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, X } from "lucide-react";
import { useProjectStore } from "@/stores/projectStore";
import { cn } from "@/lib/cn";

export default function ProjectCreateDialog({ onClose }) {
  const navigate = useNavigate();
  const createProject = useProjectStore((s) => s.createProject);
  const [name, setName] = useState("");
  const [client, setClient] = useState("");
  const [location, setLocation] = useState("");
  const [value, setValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const project = await createProject({
        name: name.trim(),
        client: client.trim(),
        location: location.trim(),
        value: Number(value.replace(/[^\d]/g, "")) || 0,
      });
      onClose();
      navigate(`/projects/${project.id}`);
    } catch (e) {
      setError(e.message || "Không tạo được dự án");
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 cpm-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border border-zinc-800 bg-zinc-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-100">Tạo dự án mới</h2>
          <button onClick={onClose} className="p-1 text-zinc-500 hover:text-zinc-200 rounded transition-colors">
            <X size={14} />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <Field label="Tên dự án">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Trung tâm Thương mại Cần Thơ"
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-orange-500/50 focus:outline-none transition-colors"
            />
          </Field>
          <Field label="Chủ đầu tư">
            <input
              value={client}
              onChange={(e) => setClient(e.target.value)}
              placeholder="VD: Tập đoàn Phương Trang"
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-orange-500/50 focus:outline-none transition-colors"
            />
          </Field>
          <Field label="Địa điểm">
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="VD: Ninh Kiều, Cần Thơ"
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-orange-500/50 focus:outline-none transition-colors"
            />
          </Field>
          <Field label="Giá trị hợp đồng (VNĐ)">
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="VD: 184500000000"
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-orange-500/50 focus:outline-none transition-colors cpm-mono"
            />
          </Field>
          {error && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded px-2 py-1.5">
              {error}
            </div>
          )}
        </div>
        <div className="px-5 py-3 border-t border-zinc-800 flex items-center justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-sm text-zinc-400 hover:text-zinc-200 rounded transition-colors">
            Hủy
          </button>
          <button
            onClick={submit}
            disabled={!name.trim() || submitting}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded font-medium transition-colors",
              name.trim() && !submitting
                ? "bg-zinc-100 text-zinc-900 hover:bg-white"
                : "bg-zinc-800 text-zinc-600 cursor-not-allowed"
            )}
          >
            <Plus size={14} /> {submitting ? "Đang tạo…" : "Tạo dự án"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block uppercase tracking-wider text-zinc-500 font-semibold mb-1.5" style={{ fontSize: 11 }}>
        {label}
      </label>
      {children}
    </div>
  );
}
