# VeilPay Copilot — 90-second video pitch

Record with the web demo (`node serve.mjs` → http://localhost:8080) on screen.
Total target: 90 seconds. Speak the bold lines; the rest is on-screen action.

| Time | Screen action | Narration |
|---|---|---|
| 0:00–0:10 | Title card: VeilPay Copilot | **"Sending crypto today means publishing your salary, your rent, and your balance to the whole internet. VeilPay Copilot fixes that — with AnomaPay on BNB Chain."** |
| 0:10–0:25 | Type "Pay Bob 30 USDT privately", click *Build plan* | **"You just say what you want. The copilot turns it into a payment plan — and tells you, before you sign anything, exactly what stays private and what becomes public."** |
| 0:25–0:40 | Click *Shield 100 USDT (mint)* on Alice's card | **"Alice shields 100 USDT. The deposit is a public boundary event — the copilot says so upfront. From here on, her balance is encrypted. Only she can read it."** |
| 0:40–0:55 | Click *Execute plan*; show Alice 70 / Bob 30 | **"One click: a shielded transfer to Bob. Amount hidden, parties hidden, change note back to Alice automatically."** |
| 0:55–1:08 | Scroll to *What a chain observer sees* | **"This is everything the chain sees: commitments, nullifiers, ciphertexts. Search it — the 30 USDT payment is not in there."** |
| 1:08–1:20 | Click *Auditor receipt* | **"Privacy doesn't mean unaccountable. Alice can prove one payment to an auditor — amount and token only — verifiable against the on-chain commitment, anchored on BNB Chain. Her other notes stay hidden."** |
| 1:20–1:30 | Show SDK code pane; end card | **"Under the hood it's the real AnomaPay SDK on BSC — mint, shielded transfer, burn. VeilPay Copilot: onchain privacy, finally easy to understand. Thank you."** |

## Recording checklist

- [ ] Fresh browser window, demo at http://localhost:8080, zoom 110–125%
- [ ] Balances start at 0 (reload page before recording)
- [ ] Record 1080p, system audio off, voiceover per script (or captions)
- [ ] End card (last 3s): project name, track "AnomaPay — Onchain Privacy Made Easy", repo link
- [ ] Export MP4, upload to YouTube (unlisted is fine) or Loom; paste link into HackQuest submission

## Fallback if recording is not possible

Run `node demo.mjs` in a terminal and screen-record the output while reading
the same narration — the CLI demo shows the identical flow and the observer
check (`shielded 30 USDT transfer visible? false`).
