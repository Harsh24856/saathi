"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { GuidelineReader } from "@/components/GuidelineReader";
import { VoiceOrb, type OrbHandle } from "@/components/VoiceOrb";
import { answers, ask, flushQueue, pageUrl, queue, type Citation, type Lang, type Result, type Saved } from "@/lib/api";
import { DISTRICTS } from "@/lib/districts";
import { LANGS, t } from "@/lib/strings";
import { useTier } from "@/lib/tier";

gsap.registerPlugin(ScrollTrigger);

type Phase = "idle" | "listening" | "thinking" | "speaking";
type Recognizer = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  onspeechstart: () => void;
  onspeechend: () => void;
};

function useStored<T extends string>(key: string, initial: T) {
  const value = useSyncExternalStore(
    (onChange) => {
      addEventListener("storage", onChange);
      return () => removeEventListener("storage", onChange);
    },
    () => (localStorage.getItem(key) as T | null) ?? initial,
    () => initial,
  );
  const set = (v: T) => {
    localStorage.setItem(key, v);
    dispatchEvent(new StorageEvent("storage", { key }));
  };
  return [value, set] as const;
}

export function AskApp() {
  const [lang, setLang] = useStored<Lang>("saathi.lang", "pa");
  const [district, setDistrict] = useStored<string>("saathi.district", "");
  const [phase, setPhase] = useState<Phase>("idle");
  const tier = useTier();
  const [current, setCurrent] = useState<Saved | null>(null);
  const [recent, setRecent] = useState<Saved[]>([]);
  const [pending, setPending] = useState(0);
  const [notice, setNotice] = useState<"offline" | "offlineVoice" | "error" | "micDenied" | "heard" | "noSpeech" | "noVoice" | null>(null);
  const [typed, setTyped] = useState("");
  const [reading, setReading] = useState<Citation | null>(null);

  const orb = useRef<OrbHandle>(null);
  const orbWrap = useRef<HTMLDivElement>(null);
  const halo = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const recorder = useRef<{ stop(): void } | null>(null);
  const resultCard = useRef<HTMLElement>(null);

  // Voice states as one timeline; each state is a label, and a state change tweens the playhead.
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      timeline.current = gsap
        .timeline({ paused: true, defaults: { duration: 0.35, ease: "power2.out" } })
        .addLabel("idle")
        .to(orbWrap.current, { scale: 1.08 })
        .to(halo.current, { opacity: 1, scale: 1.3 }, "<")
        .addLabel("listening")
        .to(orbWrap.current, { scale: 0.86 })
        .to(halo.current, { opacity: 0.35, scale: 1.04 }, "<")
        .addLabel("thinking")
        .to(orbWrap.current, { scale: 1 })
        .to(halo.current, { opacity: 0.7, scale: 1.16 }, "<")
        .addLabel("speaking");
    });
    return () => mm.revert();
  }, []);

  useEffect(() => {
    timeline.current?.tweenTo(phase, { duration: 0.4 });
    if (phase === "thinking") orb.current?.setLevel(0.6);
    if (phase === "idle") orb.current?.setLevel(0);
  }, [phase]);

  // The cited passages scroll into view under the answer.
  useEffect(() => {
    if (!current || !resultCard.current) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from(resultCard.current!.querySelectorAll("[data-cite]"), {
        y: 24, opacity: 0, duration: 0.5, stagger: 0.08, ease: "power2.out",
        scrollTrigger: { trigger: resultCard.current, start: "top 85%" },
      });
    });
    return () => mm.revert();
  }, [current]);

  const refresh = useCallback(
    () =>
      Promise.all([answers.all(), queue.all()]).then(([saved, waiting]) => {
        setRecent(saved);
        setPending(waiting.length);
      }),
    [],
  );

  const flush = useCallback(async () => {
    try {
      await flushQueue(() => {});
    } catch {
      /* still offline: try again on the next "online" event */
    }
    refresh();
  }, [refresh]);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (navigator.onLine) flush(); // flush ends with refresh()
    else refresh();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [flush, refresh]);

  const speak = useCallback((result: Result) => {
    const bcp47 = LANGS.find((l) => l.id === result.lang)!.bcp47;
    const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(bcp47.slice(0, 2)));
    // The phone's own voice: works offline, costs no data. No voice for the language: the text is shown only.
    if (!voice) return setNotice("noVoice");
    setPhase("speaking");
    const u = new SpeechSynthesisUtterance(result.text);
    u.voice = voice;
    u.lang = voice.lang;
    u.onend = u.onerror = () => setPhase("idle");
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }, []);

  const save = useCallback(
    async (question: string, result: Result) => {
      const saved = { question, result, at: Date.now() };
      await answers.add(saved);
      setCurrent(saved);
      refresh();
      if (result.kind === "refer") navigator.vibrate?.([200, 100, 200]);
      // Warm the service worker cache so the cited pages open offline later.
      if (result.kind === "answer") result.citations.forEach((c) => fetch(pageUrl(c)).catch(() => {}));
      speak(result);
    },
    [refresh, speak],
  );

  const keep = useCallback(
    async (text: string) => {
      await queue.add({ text, lang, district: district || null, at: Date.now() });
      setNotice("offline");
      setPhase("idle");
      refresh();
    },
    [district, lang, refresh],
  );

  const submit = useCallback(
    async (question: string) => {
      if (!navigator.onLine) return keep(question);
      setPhase("thinking");
      setNotice(null);
      try {
        await save(question, await ask(question, district || null));
      } catch (e) {
        if (e instanceof TypeError) return keep(question); // network dropped mid-request
        setNotice("error");
        setPhase("idle");
      }
    },
    [district, keep, save],
  );

  // The browser's own speech recognition (Chrome sends audio to Google; Saathi's server never gets it).
  // ponytail: the orb follows speech start and end, not the live mic level; a second mic stream for a level
  // meter fights the recogniser on Android. Add an AnalyserNode where both can share the mic.
  const startListening = useCallback(() => {
    setNotice(null);
    speechSynthesis.cancel();
    const w = window as unknown as Record<string, (new () => Recognizer) | undefined>;
    const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Recognition) return setNotice("noSpeech");
    if (!navigator.onLine) return setNotice("offlineVoice");
    const rec = new Recognition();
    rec.lang = LANGS.find((l) => l.id === lang)!.bcp47;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    let heard = "";
    let failed = false;
    rec.onspeechstart = () => orb.current?.setLevel(0.9);
    rec.onspeechend = () => orb.current?.setLevel(0.2);
    rec.onresult = (e) => (heard = e.results[0][0].transcript.trim());
    rec.onerror = (e) => {
      failed = true;
      setNotice(e.error === "not-allowed" || e.error === "service-not-allowed" ? "micDenied" : e.error === "network" ? "offlineVoice" : "heard");
    };
    rec.onend = () => {
      recorder.current = null;
      if (heard.length > 1) return void submit(heard);
      if (!failed) setNotice("heard");
      setPhase("idle");
    };
    rec.start();
    recorder.current = rec;
    setPhase("listening");
  }, [lang, submit]);

  const onOrb = () => {
    if (phase === "listening") recorder.current?.stop();
    else if (phase === "speaking") {
      speechSynthesis.cancel();
      setPhase("idle");
    } else if (phase === "idle") startListening();
  };

  const status = phase === "idle" ? t("tap", lang) : t(phase, lang);
  const r = current?.result;

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-4 pb-10" lang={lang}>
      <header className="flex items-center justify-between gap-3 py-4">
        <span className="text-lg font-semibold tracking-tight">Saathi</span>
        <div role="radiogroup" aria-label="Language" className="flex rounded-full border border-line bg-surface p-1">
          {LANGS.map((l) => (
            <button
              key={l.id}
              role="radio"
              aria-checked={lang === l.id}
              onClick={() => setLang(l.id)}
              className={`rounded-full px-3 py-1.5 text-sm ${lang === l.id ? "bg-accent text-on-accent" : "text-muted"}`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </header>

      <label className="flex flex-col gap-1.5 text-sm text-muted">
        {t("district", lang)}
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="rounded-xl border border-line bg-surface px-3 py-2.5 text-base text-ink"
        >
          <option value="">-</option>
          {DISTRICTS.map((d) => (
            <option key={d.name}>{d.name}</option>
          ))}
        </select>
      </label>

      <section className="flex flex-col items-center gap-5 pt-10 pb-6">
        <button
          onClick={onOrb}
          disabled={phase === "thinking"}
          aria-label={status}
          className="relative size-48 rounded-full outline-offset-8 disabled:cursor-wait"
        >
          <div ref={halo} aria-hidden className={`absolute -inset-3 rounded-full bg-accent/20 opacity-0 ${phase === "thinking" ? "animate-pulse" : ""}`} />
          <div ref={orbWrap} className="relative size-full">
            <VoiceOrb tier={tier} ref={orb} />
          </div>
        </button>
        <p aria-live="polite" className="min-h-7 text-center text-lg font-medium">
          {status}
        </p>
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (typed.trim().length < 2 || phase !== "idle") return;
          submit(typed.trim());
          setTyped("");
        }}
        className="flex flex-col gap-1.5"
      >
        <label htmlFor="typed" className="text-sm text-muted">
          {t("typeInstead", lang)}
        </label>
        <div className="flex gap-2">
          <input
            id="typed"
            value={typed}
            maxLength={500}
            onChange={(e) => setTyped(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2.5 text-base"
          />
          <button disabled={phase !== "idle"} className="rounded-xl bg-accent px-4 font-semibold text-on-accent active:scale-[0.98] disabled:opacity-50">
            {t("ask", lang)}
          </button>
        </div>
      </form>

      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-sm">
          {t(notice, lang)}
        </p>
      )}
      {pending > 0 && (
        <p className="mt-2 text-sm text-muted">
          {t("waiting", lang)}: {pending}
        </p>
      )}

      {current && r && (
        <article
          ref={resultCard}
          aria-live="polite"
          className={`mt-6 rounded-2xl border p-5 ${r.kind === "refer" ? "border-danger bg-danger-soft" : "border-line bg-surface"}`}
        >
          <p className="text-sm text-muted">
            {t("you", lang)}: {current.question}
          </p>
          {r.kind === "refer" && <h2 className="mt-3 text-2xl font-semibold text-danger">{t("referNow", lang)}</h2>}
          {r.kind === "refuse" && <h2 className="mt-3 text-lg font-semibold">{t("notCovered", lang)}</h2>}
          <p className="mt-2 text-lg leading-relaxed" lang={r.lang}>
            {r.text}
          </p>

          {r.kind === "refer" && (
            <div className="mt-4 flex flex-col gap-2">
              <a href="tel:108" className="rounded-xl bg-danger py-3 text-center text-lg font-semibold text-on-danger active:scale-[0.98]">
                {t("call108", lang)}
              </a>
              {r.facility && (
                <a href={r.facility.phone ? `tel:${r.facility.phone}` : undefined} className="rounded-xl border border-danger py-3 text-center font-semibold">
                  {r.facility.name}
                </a>
              )}
            </div>
          )}

          {r.kind === "answer" && (
            <ul className="mt-5 flex flex-col gap-3">
              {r.citations.map((c) => (
                <li key={`${c.file}-${c.page}`} data-cite className="rounded-xl bg-bg p-4">
                  <p className="text-xs text-muted">
                    {t("source", lang)}: {c.title}, {t("page", lang)} {c.page}
                  </p>
                  <p className="mt-1 line-clamp-4 text-sm leading-relaxed" lang="en">
                    {c.text}
                  </p>
                  <button onClick={() => setReading(c)} className="mt-2 text-sm font-semibold text-accent underline-offset-4 hover:underline">
                    {t("openPage", lang)}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button onClick={() => speak(r)} disabled={phase !== "idle"} className="mt-4 text-sm font-semibold text-accent disabled:opacity-50">
            {t("again", lang)}
          </button>
        </article>
      )}

      {!current && recent.length === 0 && <p className="mt-6 text-center text-muted">{t("empty", lang)}</p>}

      {recent.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted">{t("recent", lang)}</h2>
          <ul className="mt-2 divide-y divide-line">
            {recent.slice(0, 8).map((s) => (
              <li key={s.id}>
                <button onClick={() => setCurrent(s)} className="flex w-full items-center gap-3 py-3 text-left">
                  <span className={`size-2 shrink-0 rounded-full ${s.result.kind === "refer" ? "bg-danger" : "bg-line"}`} aria-hidden />
                  <span className="line-clamp-1">{s.question}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {reading && <GuidelineReader citation={reading} lang={lang} onClose={() => setReading(null)} />}
    </main>
  );
}
