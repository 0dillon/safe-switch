# SafeSwitch: Legacy Envelopes

A trustless dead-man's switch that releases test ETH, tokenized deeds and encrypted final messages to the people you choose. Built for Build Onchain Lagos on **Base Sepolia (testnet only)**.

Most families have no will and no lawyer. When a breadwinner dies or is suddenly incapacitated, relatives can be locked out of emergency money, documents and final wishes. SafeSwitch lets someone seal one envelope per loved one. Beneficiaries need no account: only an email address and a wallet address, entered by the owner.

## The three stages (enforced onchain)

| State | When | What can happen |
| --- | --- | --- |
| `ACTIVE` | Before the check-in deadline | Owner checks in, deposits, seals envelopes, cancels. Nobody can claim. |
| `GRACE_PERIOD` | Deadline missed | Reminder emails go out. Owner can still check in or cancel. Nobody can claim. |
| `UNLOCKED` | Grace period expired | Each beneficiary claims their own envelope. The owner can no longer reset the timer. |

State is computed from `block.timestamp` inside the contract. No server, admin or keeper can unlock a vault early.

## Architecture

```
Browser (Next.js + viem + MetaMask)
 ├─ encrypts letter / voice / video / PDF with AES-256-GCM
 ├─ writes ──► SafeSwitch.sol on Base Sepolia: ETH, NFTs, shares, timers, SHA-256 of each capsule
 └─ writes ──► Next.js server: encrypted capsule + contact emails (local disk)

Next.js server "keeper" (every 3s)
 └─ reads vault state from the chain ──► emails via Resend + in-app Live Email Outbox
```

- **`contracts/contracts/SafeSwitch.sol`**: the vault. Holds ETH and ERC-721s, enforces the timers, pays each envelope. No owner or upgrade path.
- **`contracts/contracts/DemoDeed.sol`**: a freely mintable ERC-721 used to demo land deeds and certificates. It proves nothing about real-world ownership.
- **`web/`**: the app. Intro page (`/`), sign in (`/login`), owner dashboard (`/app`), beneficiary portal (`/claim/[vaultId]?env=N`), one-time deploy page (`/deploy`).
- **`landing/`**: standalone marketing page in plain HTML, CSS and JavaScript. Its buttons open the app's `/login`. See [`landing/README.md`](landing/README.md).

## What is trustless, and what is not

**Trustless:** the ETH and NFTs. If this website disappears, a beneficiary can still call `claimEnvelope(vaultId, envelopeIndex)` directly on the contract (on BaseScan once the source is verified).

**Verifiable but not trustless:** the personal messages.

- Encryption happens in the browser (PBKDF2-SHA256, 600,000 iterations, then AES-256-GCM). The server only receives ciphertext.
- The capsule's SHA-256 is stored onchain, so any change to the owner's final words is detected before decryption.
- The ciphertext lives on this app's server. If that disk is lost, the message is lost.
- **The time lock on messages is enforced by the app, not by cryptography.** Anyone holding both the capsule and the family passphrase could decrypt early. A production version would release keys through Lit Protocol threshold decryption (not implemented here).

**Other limits of this prototype**

- Everything onchain is public: vault name, envelope labels, beneficiary addresses, shares and deed details. Don't use sensitive labels.
- Contact emails are stored offchain on the server, and the Live Email Outbox shows them to anyone who can open the app. It is a demo feature.
- The contact registry has no wallet-signature authentication.
- Shares below 100% leave the remainder in the contract for good once the first claim is made.
- The owner can still cancel after unlock, **until the first beneficiary claims**.
- This is not a legal will, and the contracts are unaudited.

## Design choices worth knowing

- Any owner action (seal, top up, lock a deed) counts as a check-in.
- Once unlocked, the owner cannot check in, deposit or edit, so a release can't be silently re-locked.
- `setTimers` lets the owner change the schedule. The **Live Demo** preset starts relaxed so envelopes can be sealed, then **Arm demo timer** switches to 20s active + 15s grace.
- Payouts use a balance snapshot taken at the first claim, so percentages stay exact whatever order people claim in.

## Run it locally

Requirements: Node 22 and MetaMask with some Base Sepolia test ETH (from a faucet).

```bash
cd contracts && npm install && npm test && npm run export
cd ../web && npm install && npm run dev
```

Open http://localhost:3000.

The marketing page runs on its own, from the repository root:

```bash
node landing/serve.js   # http://localhost:4173
```

### Deploy the contracts (pick one)

1. **From your wallet (recommended, no private key on disk):** open http://localhost:3000/deploy and confirm two transactions.
2. **With Hardhat:** copy `contracts/.env.example` to `contracts/.env`, add a throwaway testnet key, then `npm run deploy` in `contracts/`. This writes the addresses into `web/src/lib/contracts.ts`.

Optional source verification (Sourcify, no API key): `npx hardhat verify --network baseSepolia <address>`.

### Real emails (optional)

Copy `web/.env.example` to `web/.env.local` and set `RESEND_API_KEY`. With Resend's default `onboarding@resend.dev` sender you can only email your own Resend account address; verify a domain to email others. Without a key, every email still appears in the Live Email Outbox.

### Local chain for development

Run `npm run node` in `contracts/`, set `NEXT_PUBLIC_CHAIN=local` in `web/.env.local`, restart the web app and deploy from `/deploy`.

## Demo script (about 2 minutes)

1. Create a vault with the **Live Demo** preset.
2. Mint a Land deed. Seal envelopes for "Wife" (40%, deed, video) and "Mum" (60%, voice note).
3. Open a beneficiary view and press **Try Claim Early**: the contract refuses.
4. Back on the dashboard, press **Arm demo timer** and stop checking in.
5. Watch the clock turn amber, then red, while the outbox fills with warnings and claim links.
6. Switch MetaMask to the beneficiary, claim, and open the message with the passphrase.

## Base Sepolia deployment

| Contract | Address |
| --- | --- |
| SafeSwitch | [`0x28259bb0490f5ee3100e61f42295a89b901d6d8b`](https://sepolia.basescan.org/address/0x28259bb0490f5ee3100e61f42295a89b901d6d8b) |
| DemoDeed | [`0x8cb2eef0dbfe309ceefe60b7c46363533fc400b5`](https://sepolia.basescan.org/address/0x8cb2eef0dbfe309ceefe60b7c46363533fc400b5) |

## Open-source libraries, SDKs, APIs and templates

| Used for | Dependency |
| --- | --- |
| Smart contracts | Solidity 0.8.24, [OpenZeppelin Contracts](https://github.com/OpenZeppelin/openzeppelin-contracts) (`ERC721`, `ERC721Enumerable`, `ReentrancyGuard`) |
| Contract tooling and tests | [Hardhat](https://hardhat.org), `@nomicfoundation/hardhat-toolbox` (ethers, Mocha, Chai), `dotenv` |
| Web app | [Next.js](https://nextjs.org), React, TypeScript, [Tailwind CSS](https://tailwindcss.com) |
| Chain access | [viem](https://viem.sh), MetaMask (EIP-1193), Base Sepolia public RPC, BaseScan |
| Media and cryptography | Browser `MediaRecorder` and Web Crypto APIs |
| Animation | WebGL (one small shader, no 3D library) and CSS |
| Fonts | [Google Fonts](https://fonts.google.com): Newsreader, Geist |
| Grass video and images | Hosted AI-generated media from `d8j0ntlcm91z4.cloudfront.net` and `images.higgs.ai` |
| Email | [Resend](https://resend.com) REST API (optional) |
| Templates | No code template. The visual style follows a written design brief for a grass-hills landing page |

Built with AI assistance (Claude Code).
