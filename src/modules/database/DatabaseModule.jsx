import { useParams } from "react-router-dom";
import { usePendingReload } from "@/lib/bus/useStorageSubscription";
import StorageReloadBanner from "@/components/layout/StorageReloadBanner";
import LegacyApp from "./legacy/module2_app";

export default function DatabaseModule() {
  const { projectId } = useParams();
  const [reloadKey, pending, accept] = usePendingReload(projectId, ["module1:latest"]);

  return (
    <>
      {pending && (
        <StorageReloadBanner
          message="Dữ toán (M1) đã được cập nhật ở tab khác."
          onReload={accept}
        />
      )}
      <LegacyApp key={reloadKey} />
    </>
  );
}
