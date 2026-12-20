import type { Metadata } from "next";
import { Dashboard } from "./Dashboard";

export const metadata: Metadata = { title: "Saathi: supervisor" };

export default function SupervisorPage() {
  return <Dashboard />;
}
