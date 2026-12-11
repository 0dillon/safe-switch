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

  const navItems: { id: AppTab; label: string; icon: string; badge?: number }[] = [
    { id: "overview", label: "Dashboard", icon: "◫" },
    { id: "vaults", label: "My Vaults", icon: "🔐", badge: vaultCount || undefined },
    { id: "deeds", label: "Valuables & Deeds", icon: "🏷️", badge: deedCount || undefined },
    { id: "outbox", label: "Email Outbox", icon: "✉️", badge: unreadEmails || undefined },
  ];

  const handleNav = (id: AppTab) => {
    onSelectTab(id);
    setMobileMenu(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button onClick={() => handleNav("overview")} className="flex items-center gap-2.5 text-left">
            <span className="grid size-8 place-items-center rounded-lg bg-hero text-white">
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path d="M12 2c5 3 8 7 8 11h-5v9H9v-9H4C4 9 7 5 12 2Z" />
              </svg>
            </span>
            <div>
              <div className="text-sm font-bold leading-tight text-slate-900">SafeSwitch</div>
              <div className="text-[11px] text-slate-500">Legacy App</div>
            </div>
          </button>
        </div>

        <div className="p-4">
          <button
            onClick={() => handleNav("new")}
            className="w-full rounded-lg bg-hero px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            + Create New Vault
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {navItems.map((item) => {
            const active = activeTab === item.id || (item.id === "vaults" && activeTab === "vault-detail");
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active ? "bg-blue-50 text-hero" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-base">{item.icon}</span>
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      item.id === "outbox" && unreadEmails > 0
                        ? "bg-rose-500 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-2.5 rounded-lg bg-slate-50 p-2.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white">
              {(displayName || account.slice(2, 4)).slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-slate-900">{displayName || "Account Owner"}</div>
              <div className="truncate font-mono text-[11px] text-slate-500">{short(account)}</div>
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
              <span className="size-2 rounded-full bg-emerald-500" />
              {chain.name}
            </span>
            <button onClick={() => router.push("/login")} className="font-medium text-slate-600 hover:text-slate-900 underline">
              Switch / Profile
            </button>
          </div>
          <Link href="/" className="block text-center text-[11px] text-slate-400 hover:text-slate-600">
            ← Public Landing Page
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top App Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm lg:hidden"
              onClick={() => setMobileMenu(!mobileMenu)}
              aria-label="Toggle menu"
            >
              ☰
            </button>
            <h1 className="font-sans text-base font-bold text-slate-900 sm:text-lg">
              {activeTab === "overview" && "Account Overview"}
              {activeTab === "vaults" && "My Vaults"}
              {activeTab === "vault-detail" && "Manage Vault"}
              {activeTab === "deeds" && "Tokenized Valuables & Deeds"}
              {activeTab === "outbox" && "Live Email Outbox"}
              {activeTab === "new" && "Create New Vault"}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => handleNav("outbox")}
              className="relative rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              ✉️ Outbox
              {unreadEmails > 0 && (
                <span className="ml-1.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadEmails}
                </span>
              )}
            </button>
            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-mono text-slate-700 sm:flex">
              <span className="size-2 rounded-full bg-emerald-500" />
              {short(account)}
            </div>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenu && (
          <div className="border-b border-slate-200 bg-white p-3 lg:hidden">
            <div className="flex flex-wrap gap-2">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleNav(item.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                    activeTab === item.id ? "bg-hero text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {item.icon} {item.label}
                </button>
              ))}
              <button onClick={() => handleNav("new")} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">
                + New Vault
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
