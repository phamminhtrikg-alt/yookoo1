import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.warn(
    "[ConstructPM] Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_ANON_KEY. " +
    "App sẽ chạy ở chế độ local-only (dữ liệu chỉ lưu trong trình duyệt này)."
  );
}

export const supabase = url && key ? createClient(url, key) : null;
export const isCloudEnabled = !!supabase;
