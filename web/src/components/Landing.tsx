"use client";

import { useWallet } from "@/lib/wallet";
import { GrassHills } from "./GrassHills";
import { HeroPanel } from "./HeroPanel";
import { HowItWorks } from "./HowItWorks";
import { NeedsSetup } from "./ui";

const BUILT_WITH = ["Base Sepolia", "OpenZeppelin", "viem", "Web Crypto", "MetaMask", "Next.js"];

export function Landing() {
  const { connect } = useWallet();
  const delay = (n: number) => ({ animationDelay: `${n * 0.07}s` });

  return (
    <>
      <section className="on-blue relative h-[clamp(760px,67vw,990px)] overflow-hidden text-center">
        <div className="relative z-30 px-4 pt-12">
          <div className="rise inline-flex items-center gap-2 rounded-full border border-white/30 py-1 pr-4 pl-1 text-[11px] tracking-wide" style={delay(0)}>
            <span className="grid size-6 place-items-center rounded-full bg-white text-hero">≋</span>
            ENFORCED ONCHAIN · BASE SEPOLIA TESTNET
          </div>
          <h1 className="rise mt-5 text-[clamp(2.9rem,4.6vw,4.4rem)] leading-[.99]" style={delay(1)}>
            A switch that
            <br />
            protects your family
          </h1>
          <p className="rise mx-auto mt-4 max-w-xl text-sm text-white/85" style={delay(2)}>
            Seal ETH, deeds and a final message for each person you love. Stop checking in, and the contract releases them.
          </p>
          <div className="rise mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-6" style={delay(3)}>
            <button className="btn-primary h-11 px-6" onClick={connect}>
              Create your vault
            </button>
            <a href="#how" className="text-sm font-medium">
              ▷ See how it works
            </a>
          </div>
          <div className="mx-auto mt-4 max-w-md text-left">
            <NeedsSetup />
          </div>
        </div>
        <div className="rise absolute top-[clamp(390px,31vw,450px)] left-1/2 z-10 w-[min(980px,calc(100%-24px))] -translate-x-1/2 [--rise:80px]">
          <HeroPanel />
        </div>
        <GrassHills className="-bottom-40 z-20" />
        <div className="pointer-events-none absolute inset-x-0 bottom-9 z-30 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_20%,black_80%,transparent)]">
          <div className="marquee flex w-max">
            {[...BUILT_WITH, ...BUILT_WITH, ...BUILT_WITH, ...BUILT_WITH].map((name, i) => (
              <span key={i} className="mr-20 text-xl font-semibold whitespace-nowrap">
                ◆ {name}
              </span>
            ))}
          </div>
        </div>
      </section>
      <HowItWorks />
    </>
  );
}
