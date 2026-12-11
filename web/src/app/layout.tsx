import type { Metadata } from "next";
import { MarketingChrome } from "@/components/MarketingChrome";
import { WalletProvider } from "@/lib/wallet";
import "./globals.css";

export const metadata: Metadata = {
  title: "SafeSwitch: Legacy Envelopes",
  description: "A dead-man's switch for the people you love, on Base Sepolia.",
};

const FONTS =
  "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Newsreader:opsz,wght@6..72,300;6..72,400&display=swap";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={FONTS} />
      </head>
      <body>
        <WalletProvider>
          <MarketingChrome>{children}</MarketingChrome>
        </WalletProvider>
      </body>
    </html>
  );
}
