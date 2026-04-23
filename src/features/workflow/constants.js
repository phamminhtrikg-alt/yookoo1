import {
  FileSpreadsheet, Database, Send, ClipboardList, Calculator, BarChart3,
} from "lucide-react";

export const MODULES = [
  {
    id: "m1",
    slug: "estimate",
    label: "Dự toán",
    short: "Estimate",
    description: "Phân tích Excel BOQ, tách công tác và đơn giá",
    icon: FileSpreadsheet,
    storageKey: "module1:latest",
    dependsOn: [],
  },
  {
    id: "m2",
    slug: "database",
    label: "Cơ sở dữ liệu",
    short: "Database",
    description: "Chuẩn hóa BANG_CT, BANG_VL, BANG_NC, BANG_MAY",
    icon: Database,
    storageKey: "module2:database",
    dependsOn: ["module1:latest"],
    requires: "m1",
  },
  {
    id: "m3",
    slug: "planning",
    label: "Lập kế hoạch tiến độ",
    short: "Planning",
    description: "Phân bổ công tác, tiến độ tháng, nhân công/máy",
    icon: BarChart3,
    storageKey: "module3:planning",
    dependsOn: ["module2:database"],
    requires: "m2",
  },
  {
    id: "m4",
    slug: "deployment",
    label: "Triển khai",
    short: "Deploy",
    description: "Phát hành Google Sheet ra hiện trường",
    icon: Send,
    storageKey: "module4:deployed",
    dependsOn: ["module3:planning"],
    requires: "m3",
  },
  {
    id: "m5",
    slug: "tracking",
    label: "Theo dõi hiện trường",
    short: "Tracking",
    description: "Nhật ký thi công và bảng tiến độ",
    icon: ClipboardList,
    storageKey: "module5:nhatky",
    dependsOn: ["module3:planning"],
    requires: "m3",
  },
  {
    id: "m6",
    slug: "reconcile",
    label: "Đối soát tài chính",
    short: "Reconcile",
    description: "So sánh kế hoạch và thực tế, tính lãi/lỗ",
    icon: Calculator,
    storageKey: "module6:expenses",
    dependsOn: ["module3:planning", "module5:nhatky"],
    requires: "m5",
  },
];

export const progress = (status) => {
  const vals = MODULES.map((m) => (status?.[m.id] ? 1 : 0));
  return vals.reduce((a, b) => a + b, 0) / vals.length;
};
