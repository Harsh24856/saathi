"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { LensDemo } from "@/components/LensDemo";
import { SmoothScroll } from "@/components/SmoothScroll";
import { WhenVisible } from "@/components/WhenVisible";
import { BRAND, WARM_GRADIENT } from "@/lib/palette";
import { useTier } from "@/lib/tier";

gsap.registerPlugin(ScrollTrigger);

const HeroGradient = dynamic(() => import("@/components/Hero3D").then((m) => m.HeroGradient), { ssr: false });
const LogoMark = dynamic(() => import("@/components/Hero3D").then((m) => m.LogoMark), { ssr: false });
const WavesBackground = dynamic(() => import("@/components/WavesBackground").then((m) => m.WavesBackground), { ssr: false });

const flatDisc = <span className="block size-9 rounded-full" style={{ background: WARM_GRADIENT }} />;

const DANGER = [
  "Bleeding in pregnancy or after birth",
  "Fits or convulsions",
  "Severe headache with blurred vision",
  "Very high blood pressure",
  "Water leaking before labour",
  "Baby moving less than usual",
  "High fever",
];

const STEPS = [
  { title: "Ask", body: "Tap the orb and speak in Punjabi or Hindi, or type. The phone\u2019s own speech recognition turns speech into text." },
  { title: "Search", body: "Keyword and meaning search run together over the guideline pages and their results are merged. Off-topic questions stop here." },
  { title: "Answer", body: "A language model writes a short answer from those passages only and must cite one. No citation, no answer. The phone reads the reply aloud." },
];

export function Landing() {
  const tier = useTier();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-hero] > *", { y: 28, opacity: 0, duration: 0.8, stagger: 0.09, ease: "power3.out" });
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) =>
          gsap.from(el, { y: 36, opacity: 0, duration: 0.8, ease: "power2.out", scrollTrigger: { trigger: el, start: "top 82%" } }),
        );
      });
    }, root);
    return () => ctx.revert();
  }, []);

  const webgl = tier !== "low";

  return (
    <div ref={root}>
      <SmoothScroll />

      {/* Hero: two WebGL contexts at most (gradient + logo), both unmounted once the hero leaves the screen. */}
      <div className="relative">
        <header className="mx-auto flex max-w-7xl items-center gap-3 px-5 pt-5 lg:px-8">
          {webgl ? <WhenVisible className="size-9" fallback={flatDisc}><LogoMark /></WhenVisible> : flatDisc}
          <span className="text-lg font-semibold tracking-tight">Saathi</span>
          <nav className="ml-auto flex gap-5 text-sm text-muted">
            <Link href="/supervisor" className="hover:text-ink">Supervisor view</Link>
          </nav>
        </header>
        <section className="mx-auto grid min-h-[calc(100dvh-4.5rem)] max-w-7xl items-center gap-10 px-5 pb-12 pt-10 lg:grid-cols-[1.05fr_1fr] lg:px-8">
          <div data-hero className="flex flex-col items-start gap-6">
            <h1 className="max-w-[16ch] text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">Ask the guidelines out loud.</h1>
            <p className="max-w-[44ch] text-lg leading-relaxed text-muted">
              ASHA workers ask in Punjabi or Hindi. Saathi answers from official maternal-health guidelines and shows the page it used.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/ask" className="rounded-full bg-accent px-6 py-3 font-semibold text-on-accent transition active:scale-[0.98]">
                Open Saathi
              </Link>
              <a href="#safety" className="rounded-full border border-line px-6 py-3 font-semibold transition hover:bg-surface active:scale-[0.98]">
                How it stays safe
              </a>
            </div>
          </div>
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[2rem] sm:aspect-[4/3] lg:aspect-auto lg:h-[min(76dvh,720px)]" style={{ background: WARM_GRADIENT }}>
            {webgl && (
              <WhenVisible className="absolute inset-0">
                <HeroGradient dense={tier === "high"} />
              </WhenVisible>
            )}
            {/* A real answer from the live app (Hindi, iron tablets), shown as the app shows it. */}
            <figure className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/40 bg-white/80 p-5 text-zinc-900 shadow-[0_24px_60px_-24px_rgba(124,45,18,0.7)] backdrop-blur-md sm:inset-x-auto sm:bottom-6 sm:left-6 sm:max-w-sm">
              <figcaption className="text-xs font-medium text-zinc-600">Asked in Hindi</figcaption>
              <p lang="hi" className="mt-2 text-sm text-zinc-600">गर्भावस्था में आयरन की गोली कितने दिन खानी चाहिए?</p>
              <p lang="hi" className="mt-2 text-lg font-semibold leading-snug">गर्भावस्था में आयरन की गोली हर दिन कम से कम 100 दिनों तक लेनी चाहिए।</p>
              <a href="#page" className="mt-3 inline-block text-xs font-semibold text-[#9a3412] underline-offset-4 hover:underline">
                Source: antenatal care guidelines 2010, page 37
              </a>
            </figure>
          </div>
        </section>
      </div>

      <section id="page" className="mx-auto grid max-w-7xl scroll-mt-10 gap-10 px-5 py-24 lg:grid-cols-[1fr_1.2fr] lg:items-start lg:px-8">
        <div data-reveal className="flex flex-col gap-4 lg:sticky lg:top-24">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Every answer shows its page.</h2>
          <p className="max-w-[48ch] leading-relaxed text-muted">
            A worker can check what Saathi said against the printed guideline. Drag the lens over this page from the 2010 antenatal care guidelines, the
            page Saathi cites when asked how long to take iron tablets.
          </p>
        </div>
        <div data-reveal>
          <WhenVisible fallback={<div className="aspect-[1/1.41] rounded-2xl bg-line/50" />}>
            <LensDemo src="/pages/anc-sba-guidelines-2010.pdf/37.webp" alt="Page 37 of the 2010 MoHFW guidelines for antenatal care, on iron and folic acid." />
          </WhenVisible>
        </div>
      </section>

      <section id="safety" className="mx-auto max-w-7xl scroll-mt-10 px-5 py-24 lg:px-8">
        <div data-reveal className="grid gap-8 rounded-[2rem] border border-danger/30 bg-danger-soft p-8 md:grid-cols-[1fr_1.3fr] md:p-12">
          <div className="flex flex-col gap-4">
            <h2 className="text-3xl font-semibold tracking-tight text-danger md:text-4xl">Danger signs go straight to referral.</h2>
            <p className="max-w-[44ch] leading-relaxed">
              Questions that mention a danger sign skip the search. Saathi says refer now and shows a button to call 108. Questions the guidelines do not
              cover get a plain no, never a guess.
            </p>
          </div>
          <ul className="flex flex-wrap content-start gap-2">
            {DANGER.map((d) => (
              <li key={d} className="rounded-full border border-danger/30 bg-surface/70 px-4 py-2 font-medium">
                {d}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="relative isolate overflow-hidden" style={{ background: BRAND.deep }}>
        {webgl && (
          <WhenVisible className="absolute inset-0">
            <WavesBackground color={parseInt(BRAND.deep.slice(1), 16)} />
          </WhenVisible>
        )}
        <section className="relative mx-auto max-w-7xl px-5 py-28 lg:px-8">
          <h2 data-reveal className="text-3xl font-semibold tracking-tight text-white md:text-4xl">
            How it works
          </h2>
          <ol className="mt-10 grid gap-4 md:grid-cols-[1.2fr_1fr_1fr]">
            {STEPS.map((s) => (
              <li key={s.title} data-reveal className="rounded-2xl bg-surface/95 p-6 backdrop-blur">
                <h3 className="text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-24 md:grid-cols-2 lg:px-8">
        <div data-reveal className="flex flex-col gap-3">
          <h2 className="text-2xl font-semibold tracking-tight">Works on a slow connection</h2>
          <p className="leading-relaxed text-muted">
            Saathi installs to the home screen. A typed question asked with no signal is saved on the phone and asked when the signal returns. Recent answers and
            the pages they cite stay readable offline.
          </p>
        </div>
        <div data-reveal className="flex flex-col gap-3">
          <h2 className="text-2xl font-semibold tracking-tight">Supervisors see counts, not people</h2>
          <p className="leading-relaxed text-muted">
            The supervisor view shows referrals and answers by district and the guideline pages cited most. Question text, voices and names are never
            stored.
          </p>
          <Link href="/supervisor" className="mt-1 font-semibold text-accent underline-offset-4 hover:underline">
            Supervisor view
          </Link>
        </div>
      </section>

      <footer className="mx-auto max-w-7xl border-t border-line px-5 py-10 text-sm text-muted lg:px-8">
        <p>
          Sources: MoHFW Guidelines for Antenatal Care and Skilled Attendance at Birth by ANMs/LHVs/SNs (2010); NHM Maternal Health training module for
          Community Health Officers (2022).
        </p>
        <p className="mt-2">Saathi supports a health worker&apos;s judgement. It does not replace a doctor or the referral protocol.</p>
      </footer>
    </div>
  );
}
