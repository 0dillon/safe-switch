"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Landing } from "@/components/Landing";
import { useWallet } from "@/lib/wallet";

/** Pure marketing landing page. Connecting a wallet from here navigates straight into /app. */
export default function HomePage() {
  const router = useRouter();
  const { account } = useWallet();
  const prevAccount = useRef<string | null>(account);

  useEffect(() => {
    if (!prevAccount.current && account) {
      router.push("/app");
    }
    prevAccount.current = account;
  }, [account, router]);

  return <Landing />;
}
