# ConstructPM

Web app SaaS quản lý dự án xây dựng — tích hợp 5 module: Dự toán → Cơ sở dữ liệu → Triển khai → Theo dõi hiện trường → Đối soát tài chính.

- ⚡️ Realtime đồng bộ team qua Supabase
- 🔐 Dữ liệu của bạn lưu trong Supabase miễn phí của riêng bạn
- 🚀 Deploy lên Vercel miễn phí, 1 click
- 🌙 Dark mode, UI tối giản kiểu Linear/Stripe
- 📱 Chạy trên mọi thiết bị

---

## Deploy trong 5 phút

### Bước 1 — Tạo Supabase project miễn phí (2 phút)

1. Vào https://supabase.com → đăng ký (dùng GitHub là nhanh nhất)
2. **New Project** → đặt tên `constructpm` → chọn region gần nhất (Singapore cho VN) → đặt mật khẩu DB → **Create new project** (chờ ~1 phút)
3. Khi xong, vào **SQL Editor** (icon bên trái) → **New query** → mở file `supabase-schema.sql` trong project này, copy toàn bộ → paste vào → bấm **Run**
4. Vào **Project Settings** (icon bánh răng) → **API** → copy 2 giá trị:
   - **Project URL** (ví dụ: `https://abcxyz.supabase.co`)
   - **Project API keys** → **anon** **public** (chuỗi dài bắt đầu bằng `eyJ...`)

Giữ 2 giá trị này, sẽ paste vào Vercel ở bước sau.

### Bước 2 — Deploy lên Vercel (3 phút)

#### Cách A — Click 1 nút (dễ nhất)

1. Push folder này lên GitHub:
   ```bash
   cd constructpm
   git init
   git add .
   git commit -m "init"
   gh repo create constructpm --public --source=. --push
   ```
   (Nếu chưa có `gh` CLI: tạo repo thủ công trên github.com → push code lên)

2. Vào https://vercel.com → đăng ký (dùng GitHub) → **Add New… → Project** → chọn repo `constructpm`

3. Trong màn hình **Configure Project**, mở **Environment Variables** và thêm 2 biến:
   - `VITE_SUPABASE_URL` = (Project URL từ Bước 1)
   - `VITE_SUPABASE_ANON_KEY` = (anon key từ Bước 1)

4. Bấm **Deploy** → chờ 1 phút → app live tại `https://constructpm-xyz.vercel.app`

#### Cách B — Vercel CLI

```bash
npm i -g vercel
cd constructpm
vercel
# trả lời các câu hỏi
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY
vercel --prod
```

### Bước 3 — Chia link cho team

Copy URL Vercel cấp (`https://constructpm-xyz.vercel.app`) và gửi cho team. Mọi người dùng cùng URL = cùng workspace = thấy cùng dữ liệu realtime.

> 💡 Muốn domain riêng (`pm.cong-ty-cua-ban.com`)? Vercel → Project → Settings → Domains → Add Domain.

---

## Chạy local (dev)

```bash
npm install
cp .env.example .env
# mở .env, paste VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm run dev
```

App chạy tại http://localhost:5173

---

## Cấu trúc project

```
constructpm/
├── supabase-schema.sql         ← SQL paste vào Supabase
├── vercel.json                 ← config deploy
├── .env.example                ← mẫu env
│
└── src/
    ├── app/                    ← AppShell, AppRouter
    ├── components/layout/      ← Sidebar, Topbar, ModuleHost, banner, palette
    ├── features/
    │   ├── projects/           ← danh sách + chi tiết + tạo dự án
    │   └── workflow/           ← stepper M1→M5
    ├── stores/                 ← projectStore, workflowStore, uiStore (Zustand)
    ├── lib/
    │   ├── supabase/           ← client
    │   ├── storage/            ← baseStorage (cloud) + projectScopedStorage (proxy)
    │   └── bus/                ← eventBus + cross-tab + cross-team realtime
    └── modules/                ← 5 module nghiệp vụ
        ├── estimate/           ← M1 — phân tích Excel BOQ
        ├── database/           ← M2 — chuẩn hóa BANG_CT/VL/NC/MAY
        ├── deployment/         ← M3 — phát hành Google Sheet
        ├── tracking/           ← M4 — nhật ký + tiến độ
        └── reconciliation/     ← M5 — đối soát kế hoạch vs thực tế
```

Mỗi module có cấu trúc:
```
<module>/
├── XxxModule.jsx         ← wrapper (kết nối với platform)
└── legacy/
    └── moduleN_app.jsx   ← code nghiệp vụ gốc (không sửa)
```

---

## Cách hoạt động

### Dữ liệu

Tất cả dữ liệu module ghi vào Supabase qua bảng `kv_store`. Mỗi key được tự động prefix theo project: `projects/<projectId>/module2:database`. Module không cần biết — `ModuleHost` cài 1 proxy lên `window.storage` trước khi module mount.

### Realtime team

Khi 1 thành viên team save dữ liệu, Supabase Postgres Changes phát event đến tất cả tab đang mở của tất cả thành viên khác. Module đang xem dependency sẽ hiện banner cam **"Tải lại dữ liệu"** — bấm để refresh, hoặc đóng banner để giữ trạng thái đang làm việc.

### Workflow gating

Sidebar và stepper hiển thị 3 trạng thái:
- 🟢 **Hoàn tất** — đã có data trong Supabase
- 🟠 **Sẵn sàng** — module trước đã xong, có thể bắt đầu
- ⚫ **Khóa** — chưa được phép vì chưa hoàn thành module trước

---

## Bảo mật

Schema mặc định mở quyền cho **bất kỳ ai có URL + anon key** đều đọc/ghi được — phù hợp cho team nội bộ tin cậy. Nếu cần đăng nhập riêng từng người:

1. Bật **Authentication** trong Supabase
2. Sửa policies trong `supabase-schema.sql` từ `using (true)` thành `using (auth.uid() is not null)`
3. Thêm Sign In page (Supabase Auth UI có sẵn)

---

## Hỗ trợ

- App lỗi không load được? Kiểm tra Console (F12) → thường là sai env var
- Dữ liệu không sync giữa các tab? Kiểm tra Supabase Dashboard → **Database → Replication** → đảm bảo `projects` và `kv_store` có dấu tick xanh
- Team chưa thấy dữ liệu mới? Mỗi thành viên cần dùng **chung 1 URL Vercel** — nếu mỗi người deploy riêng sẽ là workspace riêng

---

Built with React + Vite + Tailwind + Zustand + Supabase + lucide-react.
