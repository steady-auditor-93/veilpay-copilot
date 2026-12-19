# HackQuest Submission Draft — VeilPay Copilot

**Hackathon:** BNB Chain Privacy Hackathon (HackQuest)
**Track:** AnomaPay — Onchain Privacy Made Easy ($10,000)
**Deadline:** 2027-01-15 23:59 UTC

## Project name

VeilPay Copilot

## Tagline

Say "pay Bob 30 USDT privately" — get an explainable AnomaPay payment plan,
a working shielded transfer, and an auditor receipt. Privacy you can
understand before you sign.

## Description (paste into HackQuest)

VeilPay Copilot makes AnomaPay shielded payments on BNB Chain usable by
people who will never read a cryptography paper. Users describe a payment in
plain language (English or Chinese); the copilot converts it into a
structured plan with step-by-step execution, explicit privacy warnings
(deposits and withdrawals are public boundary events; shielded transfers
hide amount and parties), and the exact AnomaPay SDK calls for BSC.

The entry ships a working end-to-end demo: a shielded-pool engine with real
AES-256-GCM encrypted notes, SHA-256 commitments and nullifiers, and
double-spend rejection; an observer view proving shielded amounts and
counterparties never appear in public data; selective-disclosure receipts
that reveal chosen fields of one note to an auditor and verify against the
note commitment; and `DisclosureRegistry`, a BNB Chain contract that anchors
receipt commitments on-chain without storing amounts or parties. A live-mode
adapter wraps the production `@anomaorg/anoma-app-sdk` flow (mint, shielded
transfer, burn) for BSC; demo mode runs the identical semantics locally with
zero funds, since AnomaPay backend access requires Heliax credentials.

Nine automated tests pass (value conservation, observer hiding, double-spend
rejection, receipt tamper detection, EN/中文 intent parsing, adapter safety).
The contract compiles under solc 0.8.28.

## Submission links (fill in at submit time)

- Project codebase: <GitHub repo URL — push this folder>
- App website: <deployed demo URL — any static host; or repo + `node serve.mjs` instructions>
- X post: <link after posting the draft below>
- Video pitch: <YouTube/Loom link — script in docs/DEMO_SCRIPT.md>

## X post draft (EN)

> Your wallet is a public diary. VeilPay Copilot changes that.
>
> Say "pay Bob 30 USDT privately" → get an explainable AnomaPay plan on BNB
> Chain, a shielded transfer that hides amount + parties, and an auditor
> receipt that proves one payment without exposing the rest.
>
> Built for the @BNBChain Privacy Hackathon (AnomaPay track). Demo + code: <link>
>
> #BNBChain #Privacy #AnomaPay

## X post draft (中文备选)

> 你的钱包就是一本公开日记。VeilPay Copilot 让你说一句「私密地给 Bob 转 30 USDT」，
> 就能拿到可解释的 AnomaPay 支付计划、隐藏金额与双方的屏蔽转账，以及只证明一笔付款的审计凭证。
> 为 BNB Chain Privacy Hackathon（AnomaPay 赛道）而建。演示与代码：<link>

## Judging alignment (AnomaPay: easier to use or understand)

- **Understand:** every plan explains private vs public before signing;
  observer view makes the privacy guarantee inspectable, not asserted.
- **Use:** natural-language intents (EN/中文), one-click execution in demo,
  generated SDK code for live mode.
- **Accountable privacy:** selective-disclosure receipts + on-chain
  commitment anchoring — privacy with receipts, the payroll/merchant case.
- **Honest boundaries:** mint/burn visibility is surfaced, not hidden;
  demo vs live mode is explicit in README and UI.
