# SafeSwitch

SafeSwitch is a non-custodial dead-man's switch for the things you want to leave behind. Seal ETH, tokenized documents and a personal message for each person you choose. While you keep checking in, everything stays locked. If you stop, a grace period begins, and after it each recipient can claim their own envelope.

> [!WARNING]
> SafeSwitch runs on the **Base Sepolia testnet** only. The contracts have not been audited, and a vault is not a legal will. Do not use real funds.

## Contents

- [The story](#the-story)
- [Features](#features)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Deploying the contracts](#deploying-the-contracts)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Security model and limitations](#security-model-and-limitations)
- [Built with](#built-with)
- [Contributing](#contributing)
- [License](#license)

## The story

Almost nobody around us has a will sitting in a lawyer's office. Most of what we leave behind lives in our heads, on our phones, or in accounts only we can unlock. When someone dies unexpectedly—or is suddenly unable to speak for themselves—the people they provided for are left guessing: what exists, who was meant to have what, and how to access it while bills keep coming.

SafeSwitch was built around a simpler idea: preparing for that day should feel like sealing a few envelopes in a drawer, not hiring an estate attorney. You put aside what matters—funds, tokenized documents, a letter, a voice note, or a short video—assign each envelope to a specific person, and go on living your life. Your family doesn't need to sign up, remember passwords, or touch crypto until the day they actually need it.

Putting the switch on Base Sepolia means the rule itself is neutral. No company, custodian, or administrator decides when it is time—only whether you checked in. If you stop answering after the grace period, the contract hands over what you left behind, exactly as you divided it.

## Features

- **Envelopes per recipient.** Each person gets a share of the vault's ETH, any NFTs assigned to them and an optional message.
- **Timers enforced by the contract.** Check-in deadlines and grace periods are computed from `block.timestamp`.
- **Encrypted messages.** Letters, voice notes, videos and PDFs are encrypted in the browser before upload.
- **No recipient accounts.** The owner enters a name, email address and wallet address. Recipients claim with that wallet.
- **Email notifications.** Check-in reminders and claim links, sent through Resend and listed in an in-app outbox.
- **Reversible until claimed.** The owner can cancel and recover all assets until the first claim is made.

## How it works

| State | When | What can happen |
| --- | --- | --- |
| `ACTIVE` | Before the check-in deadline | The owner checks in, deposits, seals envelopes or cancels. Nothing can be claimed. |
| `GRACE_PERIOD` | The deadline has passed | Reminder emails go out. The owner can still check in or cancel. Nothing can be claimed. |
| `UNLOCKED` | The grace period has expired | Each recipient claims their own envelope. The owner can no longer reset the timer. |

No server, administrator or keeper can unlock a vault early.

A few rules follow from this:

- Any owner action, such as sealing an envelope or adding funds, counts as a check-in.
- Once a vault is unlocked, the owner cannot check in, deposit or edit, so a release cannot be silently re-locked.
- The owner can change the schedule with `setTimers` while the vault is still locked.
- Payouts use a balance snapshot taken at the first claim, so shares stay exact in any claim order.

## Architecture

```
Browser (Next.js, viem, MetaMask)
 ├─ encrypts messages with AES-256-GCM
 ├─ writes ──► SafeSwitch.sol on Base Sepolia: ETH, NFTs, shares, timers, message hashes
 └─ writes ──► Next.js server: encrypted messages and contact emails (local disk)

Notification worker (inside the Next.js server, every 3 seconds)
 └─ reads vault state from the chain ──► sends email through Resend and records it in the outbox
```

| Component | Responsibility |
| --- | --- |
| [`SafeSwitch.sol`](contracts/contracts/SafeSwitch.sol) | Holds ETH and ERC-721 tokens, enforces timers and pays out envelopes. It has no admin or upgrade path. |
| [`DemoDeed.sol`](contracts/contracts/DemoDeed.sol) | A freely mintable ERC-721 that stands in for deeds and certificates. It proves nothing about real-world ownership. |
| [`web/`](web) | The application and its API routes. |
| [`landing/`](landing) | A standalone static marketing page. |

### Application routes

| Route | Page |
| --- | --- |
| `/` | Introduction |
| `/login` | Sign in with a wallet |
| `/app` | Owner dashboard |
| `/claim/[vaultId]?env=N` | Recipient claim page |
| `/deploy` | One-time contract deployment from a browser wallet |

### Deployed contracts (Base Sepolia)

| Contract | Address |
| --- | --- |
| SafeSwitch | [`0x28259bb0490f5ee3100e61f42295a89b901d6d8b`](https://sepolia.basescan.org/address/0x28259bb0490f5ee3100e61f42295a89b901d6d8b) |
| DemoDeed | [`0x8cb2eef0dbfe309ceefe60b7c46363533fc400b5`](https://sepolia.basescan.org/address/0x8cb2eef0dbfe309ceefe60b7c46363533fc400b5) |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 22 or later
- [MetaMask](https://metamask.io)
- Base Sepolia test ETH from a faucet

### Install and run

```bash
git clone https://github.com/0dillon/safe-switch.git
cd safe-switch

# Contracts: install, test and export the ABIs
cd contracts
npm install
npm test
npm run export

# Web application
cd ../web
npm install
npm run dev
```

The application runs at http://localhost:3000.

To serve the landing page, run this from the repository root:

```bash
node landing/serve.js
```

It runs at http://localhost:4173. See [`landing/README.md`](landing/README.md) for details.

### First vault

1. Sign in and create a vault. The demo timer preset gives short deadlines for trying things out.
2. Mint a demo deed and seal an envelope for each recipient.
3. Stop checking in and watch the vault move through the grace period to unlocked.
4. Switch to a recipient's wallet, open the claim link and enter the message passphrase.

## Configuration

Copy the example file in each package and fill in what you need. The copies are ignored by git.

**`web/.env.local`** (from [`web/.env.example`](web/.env.example))

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Sends real email. Without it, messages appear only in the in-app outbox. |
| `RESEND_FROM` | Sender address for those emails. |
| `NEXT_PUBLIC_APP_URL` | Base URL used in claim links. |
| `NEXT_PUBLIC_SAFESWITCH_ADDRESS` | Overrides the SafeSwitch address. |
| `NEXT_PUBLIC_DEMODEED_ADDRESS` | Overrides the DemoDeed address. |
| `NEXT_PUBLIC_CHAIN` | Set to `local` to use a Hardhat node. |

With Resend's default sender, `onboarding@resend.dev`, you can only email your own Resend account address. Verify a domain to email others.

**`contracts/.env`** (from [`contracts/.env.example`](contracts/.env.example)), needed only for Hardhat deployment

| Variable | Purpose |
| --- | --- |
| `DEPLOYER_PRIVATE_KEY` | Key for a throwaway testnet account. Never use a key that holds real funds. |
| `BASE_SEPOLIA_RPC_URL` | RPC endpoint. Defaults to the public one. |

## Deploying the contracts

The repository is already configured for the addresses above. To deploy your own copy, choose one:

- **From a browser wallet:** open http://localhost:3000/deploy and confirm two transactions. No private key is stored on disk.
- **With Hardhat:** set up `contracts/.env`, then run `npm run deploy` in `contracts/`. The new addresses are written to `web/src/lib/contracts.ts`.

To verify the source through Sourcify:

```bash
npx hardhat verify --network baseSepolia <address>
```

For a local chain, run `npm run node` in `contracts/`, set `NEXT_PUBLIC_CHAIN=local` in `web/.env.local`, restart the web application and deploy from `/deploy`.

## Testing

```bash
cd contracts && npm test
```

The contract tests cover the three states, share payouts, deed transfers, cancellation and access control. The web application and landing page have no automated tests. Run `npm run build` in `web/` to type-check and build the application.

## Project structure

```
.
├── contracts/
│   ├── contracts/      Solidity sources
│   ├── scripts/        Deploy and ABI export scripts
│   └── test/           Hardhat tests
├── web/
│   └── src/
│       ├── app/        Pages and API routes
│       ├── components/ React components
│       └── lib/        Chain, wallet, encryption and server code
└── landing/            Static marketing page
```

## Security model and limitations

**Enforced onchain.** Custody of ETH and NFTs, the timers and who can claim each envelope. If the website disappears, a recipient can still call `claimEnvelope(vaultId, envelopeIndex)` directly on the contract.

**Dependent on the application.** Personal messages are verifiable but not trustless:

- Messages are encrypted in the browser with a passphrase (PBKDF2-SHA256, 600,000 iterations, then AES-256-GCM). The server receives only ciphertext.
- A SHA-256 hash of each encrypted message is stored onchain, so changes are detected before decryption.
- The ciphertext is stored on the application server. If that storage is lost, so is the message.
- The delay on messages is enforced by the application, not by cryptography. Anyone with both the encrypted file and the passphrase could decrypt it early.
- If the passphrase is lost, the message cannot be recovered.

**Known limitations**

- Everything onchain is public, including vault names, envelope labels, recipient addresses, shares and deed details. Avoid sensitive labels.
- Contact emails are stored on the server, and the outbox shows them to anyone who can open the application.
- The contact registry does not require a wallet signature.
- If shares total less than 100%, the remainder stays in the contract permanently after the first claim.
- The owner can still cancel after unlock, until the first recipient claims.

## Built with

| Area | Tools |
| --- | --- |
| Smart contracts | Solidity 0.8.24, [OpenZeppelin Contracts](https://github.com/OpenZeppelin/openzeppelin-contracts) |
| Contract tooling | [Hardhat](https://hardhat.org), ethers, Mocha, Chai, dotenv |
| Web application | [Next.js](https://nextjs.org), React, TypeScript, [Tailwind CSS](https://tailwindcss.com) |
| Chain access | [viem](https://viem.sh), MetaMask (EIP-1193), BaseScan |
| Media and cryptography | `MediaRecorder` and Web Crypto APIs |
| Graphics | WebGL and CSS |
| Email | [Resend](https://resend.com) |
| Fonts | Newsreader and Geist, from [Google Fonts](https://fonts.google.com) |
| Imagery | Hosted AI-generated grass video and stills |

## Contributing

Issues and pull requests are welcome. For larger changes, open an issue first to discuss the approach. Before submitting a pull request, run the contract tests and a web build.

## License

The smart contracts are released under the MIT License, as marked by their SPDX identifiers. No license has been declared for the rest of the repository.
