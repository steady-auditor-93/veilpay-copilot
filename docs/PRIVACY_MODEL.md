# VeilPay Copilot — Privacy Model

This document states precisely what stays private, who can still see what,
and how the rules are verified — for the demo engine in this repo and for the
AnomaPay live path it mirrors.

## Actors

- **Payer / receiver** — hold keyrings (encryption key + nullifier secret).
- **Chain observer** — anyone reading BNB Chain / the pool's public ledger.
- **Auditor** — a third party the payer chooses to disclose a receipt to.
- **AnomaPay backend/indexer (live mode)** — proves and routes shielded
  transactions; sees encrypted resources and proofs, not note plaintexts.

## What is private

| Data | Shielded transfer | Mint (deposit) | Burn (withdrawal) |
|---|---|---|---|
| Amount | Hidden | Public | Public |
| Sender identity | Hidden | Public (EVM address) | n/a |
| Receiver identity | Hidden | n/a | Public (EVM address) |
| Balances | Hidden (notes are AES-256-GCM ciphertexts) | Deposit amount public | Withdrawal amount public |
| Link sender↔receiver | Broken (nullifiers + fresh notes) | n/a | n/a |
| Note contents | Encrypted to owner only | Encrypted to owner | Encrypted to owner |

## How it works in the demo engine

1. **Notes.** Value lives in notes. Each note's plaintext (id, token, amount,
   salt, owner) is encrypted with the owner's AES-256-GCM key. The pool
   stores only `commitment = SHA256("note|id|token|amount|salt")`, the IV,
   and the ciphertext.
2. **Spending.** Spending a note publishes its
   `nullifier = SHA256("nullifier|secret|noteId")`. The pool rejects any
   nullifier seen before, so double-spends fail without revealing which
   note was spent.
3. **Transfers.** A shielded transfer spends the sender's notes, creates a
   new encrypted note for the receiver's Pay Address, and a change note for
   the sender. Value is conserved; the observer sees new commitments and
   spent nullifiers, nothing else.
4. **Boundaries.** Mint and burn are recorded as public events with address
   and amount — the same boundary visibility AnomaPay documents for deposits
   and withdrawals. The copilot warns about this before execution and
   suggests fresh withdrawal addresses and split deposits for large amounts.
5. **Selective disclosure.** A receipt reveals chosen fields of one note
   plus its opening (noteId, salt). Anyone can recompute the commitment and
   check it against the pool — or against `DisclosureRegistry` on BNB Chain,
   which stores commitments only. Other notes, balances, and history stay
   hidden. Receipt amounts are anchored in whole units in this demo;
   production use should anchor minor units (e.g. 6-decimal USDT base units).

## What the copilot adds

- **Intent → plan.** Natural language becomes a structured plan with steps,
  privacy warnings, and the exact AnomaPay SDK calls (`lib/intent-parser.js`).
- **Pre-signing explanations.** Every plan states what stays private and what
  becomes public *before* the user signs anything.
- **LLM safety.** The optional LLM refinement only rephrases explanations and
  fills missing fields from the plan JSON. It never receives keys, note
  plaintexts, balances, or Pay Addresses beyond what the user typed.

## Verification

- `node --test test/veilpay.test.js` — 9 tests covering value conservation,
  observer-view hiding, double-spend rejection, receipt tamper detection,
  intent parsing (EN/中文), and adapter mode safety.
- `contracts/DisclosureRegistry.sol` compiles under solc 0.8.28; its
  `verify()` recomputes the same SHA-256 commitment the JS engine creates
  (identical packed string `note|id|token|amount|salt`).
- Live mode (`lib/anomapay-adapter.js`) delegates proving and settlement to
  AnomaPay's audited SDK/backend on BSC; demo mode never moves real funds.
