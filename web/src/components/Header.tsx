"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Email } from "@/lib/types";
import { useWallet } from "@/lib/wallet";
import { Notice, short } from "./ui";

const KIND = { warning: "text-amber-700", final: "text-rose-700", release: "text-emerald-700" };
const DELIVERY = { sent: "delivered by Resend", "outbox-only": "outbox only", failed: "email delivery failed" };

export function Header() {
  const { account, connect, error } = useWallet();
  const [emails, setEmails] = useState<Email[]>([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);

  useEffect(() => {
    setSeen(Number(localStorage.getItem("outboxSeen") ?? 0));
    const load = () =>
      fetch("/api/notify", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setEmails(d.emails))
        .catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  const unread = emails.filter((e) => e.at > seen).length;

  function toggle() {
    const latest = emails[0]?.at ?? 0;
    setSeen(latest);
    localStorage.setItem("outboxSeen", String(latest));
    setOpen(!open);
  }

  return (
    <header className="sticky top-0 z-40 bg-hero text-white">
      <div className="flex h-[4.25rem] items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-full bg-white text-hero">
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
              <path d="M12 2c5 3 8 7 8 11h-5v9H9v-9H4C4 9 7 5 12 2Z" />
            </svg>
          </span>
          <span className="text-lg font-medium">SafeSwitch</span>
        </Link>
        <nav className="ml-16 hidden gap-7 text-xs tracking-wide uppercase md:flex">
          <a href="/app">App</a>
          <a href="/#how">How it works</a>
          <a href="/deploy">Setup</a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button className="btn-outline-white relative h-10" onClick={toggle} aria-label={`Email outbox, ${unread} unread`}>
            ✉ <span className="hidden sm:inline">Outbox</span>
            {unread > 0 && (
              <span className="absolute -top-1.5 -right-1.5 rounded-full bg-rose-500 px-1.5 text-xs">{unread}</span>
            )}
          </button>
          <Link href={account ? "/app" : "/login"} className="btn-white flex h-10 items-center">
            {account ? `Dashboard (${short(account)})` : "Sign In"}
          </Link>
        </div>
      </div>
      {error && (
        <div className="px-4 pb-2">
          <Notice>{error}</Notice>
        </div>
      )}
      {open && (
        <aside className="fixed top-0 right-0 z-50 h-screen w-full max-w-md overflow-y-auto border-l border-neutral-200 bg-neutral-100 p-4 text-ink shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <div className="font-serif text-2xl">Live Email Outbox</div>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
          {emails.length === 0 && <p className="text-sm text-neutral-500">No emails yet.</p>}
          <ul className="space-y-3">
            {emails.map((e) => (
              <li key={e.id} className="border border-neutral-200 bg-white p-4 text-sm">
                <div className={`font-semibold ${KIND[e.kind]}`}>{e.subject}</div>
                <div className="text-xs text-neutral-500">
                  To {e.to} · {new Date(e.at).toLocaleTimeString()} · {DELIVERY[e.delivery]}
                </div>
                <p className="mt-2 break-words text-neutral-700">{e.body}</p>
                {e.link && (
                  <a className="mt-2 inline-block text-hero underline" href={e.link}>
                    Open link →
                  </a>
                )}
              </li>
            ))}
          </ul>
        </aside>
      )}
    </header>
  );
}
