"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { short } from "@/components/ui";
import { chain } from "@/lib/chain";

export type AppTab = "overview" | "vaults" | "deeds" | "outbox" | "new" | "vault-detail";

type AppShellProps = {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  account: string;
  displayName: string;
  unreadEmails: number;
  vaultCount: number;
  deedCount: number;
  children: React.ReactNode;
};

const TITLES: Record<AppTab, string> = {
  overview: "Account Overview",
  vaults: "My Vaults",
  "vault-detail": "Manage Vault",
  deeds: "Tokenized Valuables",
  outbox: "Live Email Outbox",
  new: "Create New Vault",
};

export function AppShell({
  activeTab,
  onSelectTab,
  account,
  displayName,
  unreadEmails,
  vaultCount,
  deedCount,
  children,
}: AppShellProps) {
  const router = useRouter();
  const [mobileMenu, setMobileMenu] = useState(false);

  const navItems: { id: AppTab; label: string; badge?: number }[] = [
    { id: "overview", label: "Dashboard" },
    { id: "vaults", label: "My Vaults", badge: vaultCount || undefined },
    { id: "deeds", label: "Valuables & Deeds", badge: deedCount || undefined },
    { id: "outbox", label: "Email Outbox", badge: unreadEmails || undefined },
  ];

  const handleNav = (id: AppTab) => {
    onSelectTab(id);
    setMobileMenu(false);
  };

  return (
    <div className="flex min-h-screen bg-white text-ink">
      {/* Left Sidebar — matches HeroPanel.tsx architectural neutral-50 style */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-neutral-200 bg-neutral-50 lg:flex">
        <div className="flex h-14 items-center border-b border-neutral-200 px-5">
          <button onClick={() => handleNav("overview")} className="flex items-center gap-2.5 text-left">
            <span className="grid size-7 place-items-center rounded-full bg-hero text-white">
              <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden="true">
                <path d="M12 2c5 3 8 7 8 11h-5v9H9v-9H4C4 9 7 5 12 2Z" />
              </svg>
            </span>
            <span className="text-base font-medium tracking-tight text-ink">SafeSwitch</span>
          </button>
        </div>

        <div className="p-4">
          <button onClick={() => handleNav("new")} className="btn-primary w-full py-2.5">
            + Create new vault
          </button>
        </div>

        <div className="px-4 pt-2 pb-1 text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
          Workspace
        </div>

        <nav className="flex-1 space-y-0.5 px-3">
          {navItems.map((item) => {
            const active = activeTab === item.id || (item.id === "vaults" && activeTab === "vault-detail");
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition ${
                  active ? "bg-neutral-200 font-medium text-ink" : "text-neutral-600 hover:bg-neutral-100 hover:text-ink"
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      item.id === "outbox" && unreadEmails > 0
                        ? "bg-rose-600 text-white"
                        : "bg-white text-neutral-600 border border-neutral-200"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-neutral-200 bg-white p-4">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-ink">{displayName || "Account Owner"}</div>
            <div className="truncate font-mono text-xs text-neutral-500">{short(account)}</div>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
              ● {chain.name}
            </span>
            <button onClick={() => router.push("/login")} className="text-neutral-500 underline hover:text-ink">
              Profile
            </button>
          </div>
          <div className="border-t border-neutral-100 pt-2">
            <Link href="/" className="text-xs text-neutral-400 hover:text-ink">
              ← Public landing page
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top App Bar — matches HeroPanel.tsx top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-neutral-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 text-sm">
            <button
              className="border border-neutral-300 px-2.5 py-1 text-xs lg:hidden"
              onClick={() => setMobileMenu(!mobileMenu)}
              aria-label="Toggle menu"
            >
              ☰
            </button>
            <span className="truncate text-neutral-500">
              SafeSwitch / <b className="font-medium text-ink">{TITLES[activeTab]}</b>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => handleNav("outbox")} className="btn-ghost relative h-9 px-3 text-xs">
              ✉ Outbox
              {unreadEmails > 0 && (
                <span className="ml-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] text-white">{unreadEmails}</span>
              )}
            </button>
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 font-mono text-xs font-medium text-emerald-800 sm:inline-flex">
              ● {short(account)}
            </span>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        {mobileMenu && (
          <div className="border-b border-neutral-200 bg-neutral-50 p-3 lg:hidden">
            <div className="flex flex-wrap gap-1.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleNav(item.id)}
                  className={`px-3 py-1.5 text-xs font-medium ${
                    activeTab === item.id ? "bg-ink text-white" : "border border-neutral-300 bg-white text-ink"
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button onClick={() => handleNav("new")} className="btn-primary py-1.5 text-xs">
                + New vault
              </button>
            </div>
          </div>
        )}

        {/* Dotted Workspace Canvas — directly echoes HeroPanel.tsx */}
        <main className="flex-1 bg-[#f3f3f5] bg-[radial-gradient(#d1d1d7_1px,transparent_1px)] bg-[size:19px_19px] p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
