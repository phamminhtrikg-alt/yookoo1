import { useParams } from "react-router-dom";
import { usePendingReload } from "@/lib/bus/useStorageSubscription";
import StorageReloadBanner from "@/components/layout/StorageReloadBanner";
import LegacyApp from "./legacy/module3_app";

export default function DeploymentModule() {
  const { projectId } = useParams();
  const [reloadKey, pending, accept] = usePendingReload(projectId, ["module3:planning"]);

  return (
    <>
      {pending && (
        <StorageReloadBanner
          message="Kế hoạch tiến độ (M3) đã được cập nhật ở tab khác."
          onReload={accept}
        />
      )}
      <LegacyApp key={reloadKey} />
    </>
  );
}
