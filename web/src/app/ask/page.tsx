import type { Metadata } from "next";
import { AskApp } from "./AskApp";

export const metadata: Metadata = { title: "Saathi: ask" };

export default function AskPage() {
  return <AskApp />;
}
