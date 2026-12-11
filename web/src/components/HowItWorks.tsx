"use client";

import { useEffect, useRef, useState } from "react";

const higgs = (file: string, w: number) =>
  `https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2F${file}&w=${w}&q=88`;
const HILL = higgs("hf_20261204_011352_4b303e86-b02b-4b54-b032-b156a30b93df.png", 1600);
const CLOSEUP = higgs("hf_20261204_011418_dc4d707b-fbde-44d3-8e67-c8d60191cc44.png", 1800);

/** Navy card with grass that shifts against the pointer. */
function Card({ grass, className = "", children }: { grass: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown(true), { threshold: 0.15 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);

  return (
    <article
      ref={ref}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        img.current!.style.transform = `translate(${-x * 32}px, ${-y * 16}px) scale(1.08)`;
      }}
      className={`relative h-[446px] overflow-hidden bg-navy bg-[radial-gradient(rgba(255,255,255,.12)_1px,transparent_1px)] bg-[size:40px_40px] text-white transition duration-700 ${
        shown ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"
      } ${className}`}
    >
      <div className="absolute -top-40 -right-24 size-96 rounded-full border border-white/25" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={grass}
        alt=""
        className="pointer-events-none absolute bottom-0 left-0 h-3/5 w-full scale-[1.08] object-cover object-bottom transition-transform duration-200 [mask-image:linear-gradient(transparent,black_35%)]"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-navy to-transparent" />
      {children}
    </article>
  );
}

const Title = ({ children, text }: { children: React.ReactNode; text: string }) => (
  <>
    <h3 className="text-2xl font-medium">{children}</h3>
    <p className="mt-2 text-base text-white/80">{text}</p>
  </>
);

/** Two sprung discs joined by a rod: fling one and the other swings. */
function Discs() {
  const box = useRef<HTMLDivElement>(null);
  const els = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const rod = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const home = [{ x: -52, y: -34 }, { x: 52, y: 34 }];
    const discs = home.map((h) => ({ x: h.x, y: h.y, vx: 0, vy: 0 }));
    const rest = Math.hypot(104, 68);
    const pointer = { x: 0, y: 0, near: false, held: -1 };
    const el = box.current!;
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.x = e.clientX - r.left - r.width / 2;
      pointer.y = e.clientY - r.top - r.height / 2;
    };
    const move = (e: PointerEvent) => {
      at(e);
      pointer.near = Math.hypot(pointer.x, pointer.y) < 200;
    };
    const down = (e: PointerEvent) => {
      at(e);
      pointer.held = discs.findIndex((d) => Math.hypot(d.x - pointer.x, d.y - pointer.y) < 56);
      if (pointer.held >= 0) el.setPointerCapture(e.pointerId);
    };
    const up = () => (pointer.held = -1);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", () => (pointer.near = false));

    let raf = 0;
    const tick = () => {
      discs.forEach((d, i) => {
        if (pointer.held === i) {
          d.vx = pointer.x - d.x;
          d.vy = pointer.y - d.y;
        } else {
          d.vx += (home[i].x - d.x) * 0.02 + (pointer.near ? (pointer.x - d.x) * 0.006 : 0);
          d.vy += (home[i].y - d.y) * 0.02 + (pointer.near ? (pointer.y - d.y) * 0.006 : 0);
          d.vx *= 0.9;
          d.vy *= 0.9;
        }
        d.x += d.vx;
        d.y += d.vy;
      });
      // Keep the rod rigid; a held disc doesn't give way.
      const [a, b] = discs;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const off = (dist - rest) / dist;
      const wa = pointer.held === 0 ? 0 : pointer.held === 1 ? 1 : 0.5;
      a.x += dx * off * wa;
      a.y += dy * off * wa;
      b.x -= dx * off * (1 - wa);
      b.y -= dy * off * (1 - wa);
      els.forEach((ref, i) => (ref.current!.style.transform = `translate(-50%,-50%) translate(${discs[i].x}px,${discs[i].y}px)`));
      rod.current!.style.transform = `translate(${a.x}px,${a.y}px) rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const disc = "absolute top-1/2 left-1/2 grid cursor-grab place-items-center rounded-full bg-white text-ink shadow-xl select-none";
  return (
    <div ref={box} className="relative z-10 h-64 touch-none">
      <div ref={rod} className="absolute top-1/2 left-1/2 h-3 w-[124px] origin-left -translate-y-1/2 bg-white" />
      <div ref={els[0]} className={`${disc} size-24 text-4xl`}>♥</div>
      <div ref={els[1]} className={`${disc} size-[74px] text-3xl`}>⏱</div>
    </div>
  );
}

const SEAL = [
  { title: "Write", text: "A letter to your wife", cursor: "so true" },
  { title: "Record", text: "Your voice, or a video", cursor: "that's Dad" },
  { title: "Lock", text: "ETH share and land deed", cursor: "sealed" },
];

/** Three steps with a pointer-following label. */
function Steps() {
  const [over, setOver] = useState<number | null>(null);
  const [idle, setIdle] = useState(0);
  const tag = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setInterval(() => setIdle((n) => (n + 1) % 2), 1400);
    return () => clearInterval(t);
  }, []);

  return (
    <div
      className="relative z-10 flex h-48 items-center justify-center px-4"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        tag.current!.style.transform = `translate(${Math.min(e.clientX - r.left, r.width - 110)}px, ${e.clientY - r.top}px)`;
      }}
      onPointerLeave={() => {
        setOver(null);
        tag.current!.style.transform = "translate(45%, 150px)";
      }}
    >
      {SEAL.map((s, i) => (
        <div key={s.title} className="flex min-w-0 flex-1 items-center">
          {i > 0 && (
            <div
              className={`h-0.5 w-4 shrink-0 ${(over === null ? idle === i - 1 : over >= i) ? "animate-pulse bg-white" : "bg-white/30"}`}
            />
          )}
          <div
            onPointerEnter={() => setOver(i)}
            className={`min-w-0 flex-1 border border-white/30 p-3 text-xs transition ${over === i ? "-translate-y-1 bg-white/25" : "bg-white/10"}`}
          >
            <div className="font-semibold">{s.title} ⋮</div>
            <div className="mt-1 text-white/75">{s.text}</div>
          </div>
        </div>
      ))}
      <div ref={tag} className="pointer-events-none absolute top-0 left-0 transition-transform duration-200" style={{ transform: "translate(45%, 150px)" }}>
        <span className="text-lg">➤</span>
        <span className="ml-1 rounded-full bg-ink px-3 py-1 text-xs whitespace-nowrap">{SEAL[over ?? 1].cursor}</span>
      </div>
    </div>
  );
}

const REST_DAY = 12;
const curveY = (x: number) => 150 - 125 * x ** 2.2;

/** Slide across to walk the real-world schedule: 30 days active, then 7 days of grace. */
function Timeline() {
  const [day, setDay] = useState(REST_DAY);
  const x = day / 45;
  const [state, tone] =
    day < 30 ? ["Active", "text-emerald-300"] : day < 37 ? ["Grace period", "text-amber-300"] : ["Unlocked", "text-rose-300"];

  return (
    <div
      className="absolute inset-y-0 right-0 z-10 w-full touch-pan-y sm:w-3/5"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setDay(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 45));
      }}
      onPointerLeave={() => setDay(REST_DAY)}
    >
      <div className="p-6">
        <div className="text-sm text-white/70">Days since your last check-in</div>
        <div className={`font-serif text-4xl ${tone}`}>{state}</div>
      </div>
      <div className="absolute inset-x-0 bottom-16 h-44">
        <svg viewBox="0 0 100 160" preserveAspectRatio="none" className="size-full">
          <path d={`M0 160 ${Array.from({ length: 21 }, (_, i) => `L${i * 5} ${curveY(i / 20)}`).join(" ")} L100 160Z`} fill="rgba(255,255,255,.09)" />
          <path
            d={`M${Array.from({ length: 21 }, (_, i) => `${i * 5} ${curveY(i / 20)}`).join(" L")}`}
            fill="none"
            stroke="white"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="absolute h-full border-l border-dashed border-white/50" style={{ left: `${x * 100}%`, top: `${(curveY(x) / 160) * 100}%` }} />
        <div
          className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-50 ring-8 ring-amber-50/25"
          style={{ left: `${x * 100}%`, top: `${(curveY(x) / 160) * 100}%` }}
        />
        <div
          className="absolute rounded-full bg-white px-3 py-1 text-xs font-medium whitespace-nowrap text-ink"
          style={{ left: `${x * 100}%`, top: `${(curveY(x) / 160) * 100}%`, translate: `${-x * 100}% -170%` }}
        >
          Day {day}
        </div>
      </div>
    </div>
  );
}

export function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-16 bg-white px-4 pt-24 pb-24 sm:px-11">
      <div className="inline-flex items-center gap-2 rounded-full bg-neutral-100 py-1 pr-4 pl-1 text-xs tracking-wide">
        <span className="grid size-8 place-items-center rounded-full bg-ink text-white">≋</span>
        HOW IT WORKS
      </div>
      <div className="mt-6 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <h2 className="text-5xl leading-none sm:text-6xl">
          A plan for
          <br />
          every someday
        </h2>
        <p className="max-w-md text-xl text-neutral-700">
          SafeSwitch keeps what you leave behind sealed while you&apos;re here, and hands it over when you can&apos;t.
        </p>
      </div>
      <div className="mt-12 grid gap-5 lg:grid-cols-[498fr_842fr]">
        <Card grass={HILL} className="text-center">
          <Discs />
          <div className="absolute inset-x-6 bottom-6 z-10">
            <Title text="One tap resets the timer and keeps every envelope sealed.">Check in</Title>
          </div>
        </Card>
        <Card grass={HILL} className="text-center">
          <div className="pt-10">
            <Steps />
          </div>
          <div className="absolute inset-x-6 bottom-6 z-10">
            <Title text="One envelope per loved one: money, deeds and a message encrypted on your device.">Seal envelopes</Title>
          </div>
        </Card>
        <Card grass={CLOSEUP} className="lg:col-span-2">
          <Timeline />
          <div className="pointer-events-none absolute bottom-6 left-6 z-20 max-w-sm">
            <Title text="Miss the deadline and the grace period, and each person can claim their envelope.">Release on silence</Title>
          </div>
        </Card>
      </div>
    </section>
  );
}
