import LegacyApp from "./legacy/module1_app";

// Module 1 is the SOURCE of M1 data; it doesn't depend on other modules,
// so no banner subscription is needed.
export default function EstimateModule() {
  return <LegacyApp />;
}
