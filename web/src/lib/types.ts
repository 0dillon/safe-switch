import type { Address, Hex } from "viem";

export type Addresses = { safeSwitch: Address; demoDeed: Address };

export const STATE = { ACTIVE: 0, GRACE: 1, UNLOCKED: 2, CANCELLED: 3 } as const;

export type Vault = {
  owner: Address;
  name: string;
  balance: bigint;
  initialBalance: bigint;
  checkInInterval: bigint;
  gracePeriod: bigint;
  lastCheckIn: bigint;
  cancelled: boolean;
  distributionStarted: boolean;
};

export type Envelope = {
  label: string;
  beneficiary: Address;
  shareBps: number;
  contentHash: Hex;
  capsuleId: string;
  claimed: boolean;
  nfts: readonly { nftContract: Address; tokenId: bigint }[];
};

export type Deed = { tokenId: bigint; title: string; category: string; referenceId: string };

export type Email = {
  id: string;
  at: number;
  to: string;
  kind: "warning" | "final" | "release";
  subject: string;
  body: string;
  link?: string;
  delivery: "sent" | "outbox-only" | "failed";
};
