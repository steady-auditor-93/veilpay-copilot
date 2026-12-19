# VeilPay Copilot — Onchain Privacy Made Easy

**BNB Chain Privacy Hackathon · AnomaPay track ($10,000) · LLM-assisted entry**

VeilPay Copilot turns a plain sentence — *"Pay Bob 30 USDT privately"* — into an
explainable AnomaPay payment plan on BNB Chain: what happens step by step, what
stays private, what becomes public, and the exact SDK calls that execute it.
It ships with a working shielded-payments demo (real AES-256-GCM encrypted
notes, SHA-256 commitments and nullifiers, double-spend rejection) plus a
selective-disclosure receipt system anchored by a BNB Chain contract.

## Why this fits the AnomaPay track

The track asks builders to *use AnomaPay to make onchain privacy easier to use
or understand*, and explicitly welcomes LLM-assisted projects. VeilPay attacks
the exact barrier that keeps shielded payments niche: users cannot tell what
a shielded transfer hides, what a deposit reveals, or how to prove a payment
to an auditor without exposing everything. The copilot answers all three in
plain language before any transaction is signed.

## Run it (zero cost, no funds, no keys)

```bash
node --test test/veilpay.test.js   # 9 tests: pool, parser, receipts, adapter
node demo.mjs                      # end-to-end CLI walkthrough
node serve.mjs                     # web demo at http://localhost:8080
```

Requires Node 22+. No dependencies, no network, no wallet.

## What's inside

| Path | What it is |
|---|---|
| `index.html` | App website: intent copilot, Alice/Bob shielded wallets, observer view, SDK code pane |
| `lib/shielded-pool.js` | Shielded-pool engine: keyrings, Pay Addresses, mint/transfer/burn, disclosure receipts |
| `lib/intent-parser.js` | Natural-language (EN/中文) intent → payment plan + warnings + AnomaPay SDK snippet |
| `lib/anomapay-adapter.js` | Demo/live adapter over `@anomaorg/anoma-app-sdk` (BSC config; live mode needs Heliax credentials per Anoma docs) |
| `contracts/DisclosureRegistry.sol` | BNB Chain anchor for disclosure-receipt commitments (compiles with solc 0.8.28) |
| `test/veilpay.test.js` | 9 passing tests (see `evidence/test-output.txt`) |
| `docs/PRIVACY_MODEL.md` | What stays private, who sees what, how rules are verified |
| `docs/DEMO_SCRIPT.md` | 90-second video pitch script + storyboard |
| `docs/SUBMISSION.md` | HackQuest submission draft + X post draft |

## Demo mode vs live mode — honestly

AnomaPay's real shielded transfers run through its backend/indexer, which
require credentials from Heliax (per docs.anoma.net/build-simple-app), and
settle real ERC-20 value on BSC mainnet. This entry therefore runs the full
AnomaPay flow — mint, shielded transfer, burn, selective disclosure — against
a local shielded-pool engine with the same semantics and the same privacy
boundaries, and includes the production SDK adapter (`lib/anomapay-adapter.js`)
that performs the identical operations through `@anomaorg/anoma-app-sdk` once
credentials and a funded wallet are provided. No mainnet funds were used to
build or test this entry.

## Privacy boundaries (summary)

- **Shielded transfers** hide amount, sender, receiver, and balances. The
  chain sees only nullifiers and encrypted notes.
- **Mint (deposit)** and **burn (withdrawal)** are public boundary events —
  address and amount visible — exactly as AnomaPay documents.
- **Disclosure receipts** reveal chosen fields (e.g. token + amount) of one
  note to an auditor, verifiable against the note commitment and anchorable
  on BNB Chain via `DisclosureRegistry`, without exposing other notes.

Full model: `docs/PRIVACY_MODEL.md`.

## License

MIT
