"use client";

import { useEffect, useRef, useState } from "react";

type Point = { x: number; y: number };

const W = 760;
const H = 340;
const STEPS = [
  { id: "owner", w: 210, h: 78, at: { x: 30, y: 108 } },
  { id: "alive", w: 214, h: 46, at: { x: 300, y: 26 } },
  { id: "wife", w: 232, h: 78, at: { x: 392, y: 104 } },
  { id: "mum", w: 232, h: 78, at: { x: 330, y: 232 } },
] as const;
const initial = () => Object.fromEntries(STEPS.map((s) => [s.id, s.at])) as Record<string, Point>;

const CARDS: Record<string, [string, string]> = {
  owner: ["Trigger", "You stop checking in"],
  wife: ["Envelope · Wife", "40% ETH + Land Deed + video"],
  mum: ["Envelope · Mum", "60% ETH + voice note"],
};

/** An illustrative vault you can tilt and rearrange. Nothing here touches the chain. */
export function HeroPanel() {
  const panel = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(initial);
  const [held, setHeld] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [dragged, setDragged] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const target = { x: 0, y: 0 };
    const eased = { x: 0, y: 0 };
    let raf = 0;
    const move = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const tick = () => {
      eased.x += (target.x - eased.x) * 0.08;
      eased.y += (target.y - eased.y) * 0.08;
      if (panel.current) {
        panel.current.style.transform = `translateY(${eased.y * 8}px) rotateY(${eased.x * 4.5}deg) rotateX(${-eased.y * 4}deg)`;
      }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  /** Pointer position in canvas units, independent of how the canvas is scaled. */
  function local(e: React.PointerEvent) {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  function move(e: React.PointerEvent) {
    if (!held) return;
    const step = STEPS.find((s) => s.id === held.id)!;
    const p = local(e);
    const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
    setPos((all) => ({ ...all, [held.id]: { x: clamp(p.x - held.dx, W - step.w), y: clamp(p.y - held.dy, H - step.h) } }));
    setDragged(true);
  }

  const owner = pos.owner;
  const curve = (id: "alive" | "wife" | "mum") => {
    const to = STEPS.find((s) => s.id === id)!;
    const a = { x: owner.x + STEPS[0].w, y: owner.y + STEPS[0].h / 2 };
    const b = { x: pos[id].x, y: pos[id].y + to.h / 2 };
    const bend = Math.max(40, Math.abs(b.x - a.x) / 2);
    return `M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${b.x - bend} ${b.y}, ${b.x} ${b.y}`;
  };

  return (
    <div className="[perspective:1600px]">
      <div ref={panel} className="flex border border-white/40 bg-white text-left text-ink shadow-2xl shadow-blue-950/60">
        <aside className="hidden w-44 shrink-0 border-r border-neutral-200 bg-neutral-50 p-4 text-sm lg:block">
          <div className="font-medium">SafeSwitch</div>
          <div className="mt-5 text-[10px] tracking-widest text-neutral-400 uppercase">Example vault</div>
          {["Check-in", "Envelopes", "Valuables", "Outbox"].map((l) => (
            <div key={l} className={`mt-1 px-2 py-1.5 ${l === "Envelopes" ? "bg-neutral-200 font-medium" : "text-neutral-600"}`}>
              {l}
            </div>
          ))}
        </aside>
        <div className="min-w-0 flex-1">
          <div className="flex h-12 items-center justify-between border-b border-neutral-200 px-4 text-sm">
            <span className="truncate text-neutral-500">
              Vaults / <b className="text-ink">Chidi&apos;s Family Vault</b>
            </span>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">● Active</span>
          </div>
          <div className="relative overflow-hidden bg-[#efeff1] bg-[radial-gradient(#c9c9cf_1px,transparent_1px)] bg-[size:19px_19px] p-3">
            {!dragged && <div className="absolute top-3 right-4 text-xs text-neutral-500">✥ Drag the steps</div>}
            <div className="@container">
              <div ref={canvas} className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
                <div
                  className="absolute top-0 left-0 origin-top-left"
                  style={{ width: W, height: H, transform: `scale(calc(100cqw / ${W}px))` }}
                >
                  <svg width={W} height={H} className="absolute inset-0" fill="none" stroke="#E8853A" strokeWidth="2">
                    {(["alive", "wife", "mum"] as const).map((id) => (
                      <path key={id} className="march" d={curve(id)} />
                    ))}
                  </svg>
                  {STEPS.map((s) => (
                    <div
                      key={s.id}
                      style={{ left: pos[s.id].x, top: pos[s.id].y, width: s.w, height: s.h }}
                      className={`absolute cursor-grab touch-none bg-white text-sm select-none ${
                        held?.id === s.id ? "z-10 cursor-grabbing shadow-xl ring-2 ring-hero" : "shadow-md"
                      } ${s.id === "alive" ? "flex items-center gap-2 rounded-full px-3" : ""}`}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        const p = local(e);
                        setHeld({ id: s.id, dx: p.x - pos[s.id].x, dy: p.y - pos[s.id].y });
                      }}
                      onPointerMove={move}
                      onPointerUp={() => setHeld(null)}
                      onPointerCancel={() => setHeld(null)}
                    >
                      {s.id === "alive" ? (
                        <>
                          <span className="grid size-6 place-items-center rounded-full bg-emerald-500 text-xs text-white">✓</span>
                          Check in: stays sealed
                        </>
                      ) : (
                        <>
                          <div className="bg-violet-100 px-3 py-1 text-xs font-medium text-violet-700">{CARDS[s.id][0]}</div>
                          <div className="px-3 py-3">{CARDS[s.id][1]}</div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
