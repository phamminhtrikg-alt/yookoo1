import { useParams } from "react-router-dom";
import { usePendingReload } from "@/lib/bus/useStorageSubscription";
import StorageReloadBanner from "@/components/layout/StorageReloadBanner";
import LegacyApp from "./legacy/module5_app";

export default function ReconciliationModule() {
  const { projectId } = useParams();
  const [reloadKey, pending, accept] = usePendingReload(
    projectId,
    ["module3:planning", "module5:nhatky"]
  );

  return (
    <>
      {pending && (
        <StorageReloadBanner
          message="Dữ liệu nguồn (M3 hoặc M5) đã được cập nhật ở tab khác."
          onReload={accept}
        />
      )}
      <LegacyApp key={reloadKey} />
    </>
  );
}
