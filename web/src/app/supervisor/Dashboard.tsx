"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { WhenVisible } from "@/components/WhenVisible";
import type { DistrictStat } from "@/components/DistrictMap";
import { DISTRICTS } from "@/lib/districts";
import { useTier } from "@/lib/tier";

const DistrictMap = dynamic(() => import("@/components/DistrictMap").then((m) => m.DistrictMap), { ssr: false });

type Stats = {
  days: number;
  districts: DistrictStat[];
  totals: { refer: number; answer: number; refuse: number };
  topics: { file: string; title: string; page: number; count: number; snippet: string }[];
};

const RANGES = [7, 30, 90];

export function Dashboard() {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const tier = useTier();

  useEffect(() => {
    let live = true;
    fetch(`/api/stats?days=${days}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((s) => {
        if (!live) return;
        setFailed(false);
        setStats(s);
      })
      .catch(() => live && setFailed(true));
    return () => void (live = false);
  }, [days]);

  const byName = new Map(stats?.districts.map((d) => [d.district, d]));
  const pick = selected ? byName.get(selected) : null;
  const total = stats?.totals ?? { refer: 0, answer: 0, refuse: 0 };
  const empty = stats && stats.districts.length === 0;

  return (
    <main className="mx-auto grid min-h-[100dvh] w-full max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[1fr_360px] lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 lg:col-span-2">
        <div>
          <Link href="/" className="text-sm font-semibold text-accent underline-offset-4 hover:underline">
            Saathi
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Referrals by district</h1>
          <p className="text-muted">Punjab. From questions asked in Saathi; no question text or names are kept.</p>
        </div>
        <div role="radiogroup" aria-label="Time range" className="flex rounded-full border border-line bg-surface p-1">
          {RANGES.map((d) => (
            <button key={d} role="radio" aria-checked={days === d} onClick={() => setDays(d)} className={`rounded-full px-3 py-1.5 text-sm ${days === d ? "bg-accent text-on-accent" : "text-muted"}`}>
              {d} days
            </button>
          ))}
        </div>
      </header>

      <section aria-label="Map" className="relative min-h-[420px] overflow-hidden rounded-2xl border border-line bg-surface lg:min-h-[560px]">
        {failed && <p className="p-6 text-danger">Could not load usage. Reload to try again.</p>}
        {!stats && !failed && <div className="absolute inset-0 animate-pulse bg-line/40" />}
        {stats && tier !== "low" && (
          <WhenVisible className="absolute inset-0">
            <DistrictMap stats={stats.districts} selected={selected} onSelect={setSelected} />
          </WhenVisible>
        )}
        {stats && tier === "low" && (
          // Light tier: the same tile map, flat, in CSS.
          <div className="grid grid-cols-7 gap-1.5 p-6">
            {DISTRICTS.map((d) => {
              const refer = byName.get(d.name)?.refer ?? 0;
              return (
                <button key={d.name} onClick={() => setSelected(d.name)} style={{ gridColumn: d.col + 1, gridRow: d.row + 1, opacity: 0.35 + Math.min(refer, 10) / 15 }} className="aspect-square rounded-md bg-accent text-[10px] text-on-accent" title={d.name}>
                  {refer || ""}
                </button>
              );
            })}
          </div>
        )}
        {empty && (
          <p className="pointer-events-none absolute inset-x-0 bottom-0 m-4 rounded-xl bg-bg/90 p-4 text-sm">
            {total.refer + total.answer + total.refuse > 0
              ? `None of the last ${days} days' questions had a district set. Tiles rise as workers pick their district in Saathi.`
              : `No questions in the last ${days} days. Tiles rise as workers in each district use Saathi.`}
          </p>
        )}
      </section>

      <aside className="flex flex-col gap-6">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">{pick ? selected : selected ?? "All districts"}</h2>
          <dl className="mt-4 grid grid-cols-3 gap-3">
            {(["refer", "answer", "refuse"] as const).map((k) => (
              <div key={k}>
                <dt className="text-xs text-muted">{k === "refer" ? "Referred" : k === "answer" ? "Answered" : "Not covered"}</dt>
                <dd className={`text-2xl font-semibold tabular-nums ${k === "refer" ? "text-danger" : ""}`}>{(selected ? pick?.[k] ?? 0 : total[k])}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Most cited guideline pages</h2>
          {stats?.topics.length ? (
            <ol className="mt-3 flex flex-col gap-3">
              {stats.topics.map((tp) => (
                <li key={`${tp.file}-${tp.page}`} className="text-sm">
                  <p className="font-medium">
                    {tp.title}, page {tp.page} <span className="text-muted">({tp.count})</span>
                  </p>
                  <p className="line-clamp-2 text-muted">{tp.snippet}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-sm text-muted">Pages appear here once answers cite them.</p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Districts</h2>
          <ul className="mt-2 max-h-72 overflow-auto">
            {DISTRICTS.map((d) => d.name).sort((a, b) => (byName.get(b)?.refer ?? 0) - (byName.get(a)?.refer ?? 0) || a.localeCompare(b)).map((name) => (
              <li key={name}>
                <button onClick={() => setSelected(name === selected ? null : name)} aria-pressed={name === selected} className={`flex w-full justify-between rounded-lg px-2 py-1.5 text-left text-sm ${name === selected ? "bg-accent-soft" : ""}`}>
                  <span>{name}</span>
                  <span className="tabular-nums text-muted">{byName.get(name)?.refer ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </main>
  );
}
