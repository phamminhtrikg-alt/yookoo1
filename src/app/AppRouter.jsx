import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import AppShell from "./AppShell";
import ModuleHost from "@/components/layout/ModuleHost";
import ProjectsListPage from "@/features/projects/ProjectsListPage";
import ProjectDetailPage from "@/features/projects/ProjectDetailPage";
import { initBroadcast } from "@/lib/bus/broadcast";
import { initWorkflowSubscription } from "@/stores/workflowStore";
import { initProjectSubscription, useProjectStore } from "@/stores/projectStore";
import "@/lib/storage/baseStorage"; // installs window.storage at startup

const EstimateModule       = lazy(() => import("@/modules/estimate/EstimateModule"));
const DatabaseModule       = lazy(() => import("@/modules/database/DatabaseModule"));
const PlanningModule       = lazy(() => import("@/modules/planning/PlanningModule"));
const DeploymentModule     = lazy(() => import("@/modules/deployment/DeploymentModule"));
const TrackingModule       = lazy(() => import("@/modules/tracking/TrackingModule"));
const ReconciliationModule = lazy(() => import("@/modules/reconciliation/ReconciliationModule"));

const moduleRoute = (slug, id, Comp) => ({
  path: slug,
  element: (
    <ModuleHost moduleId={id}>
      <Suspense fallback={<ModuleHost.Loading />}>
        <Comp />
      </Suspense>
    </ModuleHost>
  ),
});

const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: "/", element: <Navigate to="/projects" replace /> },
      { path: "/projects", element: <ProjectsListPage /> },
      {
        path: "/projects/:projectId",
        children: [
          { index: true, element: <ProjectDetailPage /> },
          moduleRoute("estimate",   "m1", EstimateModule),
          moduleRoute("database",   "m2", DatabaseModule),
          moduleRoute("planning",   "m3", PlanningModule),
          moduleRoute("deployment", "m4", DeploymentModule),
          moduleRoute("tracking",   "m5", TrackingModule),
          moduleRoute("reconcile",  "m6", ReconciliationModule),
        ],
      },
    ],
  },
]);

export default function AppRouter() {
  useEffect(() => {
    initBroadcast();
    initWorkflowSubscription();
    initProjectSubscription();
    useProjectStore.getState().load();
  }, []);
  return <RouterProvider router={router} />;
}
