"use client";

import { usePathname } from "next/navigation";
import { Header } from "./Header";

export function MarketingChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAppRoute = pathname.startsWith("/app") || pathname.startsWith("/login");

  if (isAppRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <Header />
      <main>{children}</main>
      <footer className="bg-white px-6 py-6 text-center text-xs text-neutral-500">
        Testnet prototype. Test funds only. Not a legal will.
      </footer>
    </>
  );
}
