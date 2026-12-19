// VeilPay Copilot — end-to-end CLI demo (no funds, no network).
// Run: node demo.mjs
import { AnomaPayAdapter } from "./lib/anomapay-adapter.js";
import { createDisclosureReceipt, verifyDisclosureReceipt } from "./lib/shielded-pool.js";
import { parseIntent, sdkSnippet } from "./lib/intent-parser.js";

const adapter = new AnomaPayAdapter({ mode: "demo" });
const alice = await adapter.createAccount("Alice");
const bob = await adapter.createAccount("Bob");

console.log("Alice Pay Address:", alice.payAddress.slice(0, 42) + "…");
console.log("Bob   Pay Address:", bob.payAddress.slice(0, 42) + "…\n");

console.log("1) Alice shields 100 USDT (mint — public boundary event)");
const commitment = await adapter.mint(alice, "USDT", 100, "0xAliceEvmWallet");
console.log("   note commitment:", commitment.slice(0, 24) + "…");
console.log("   Alice shielded balance:", await adapter.balance(alice, "USDT"), "USDT\n");

console.log('2) Copilot parses: "Pay Bob 30 USDT privately"');
const plan = parseIntent("Pay Bob 30 USDT privately");
console.log("   plan:", JSON.stringify({ action: plan.action, amount: plan.amount, token: plan.token, recipient: plan.recipient }));
console.log("   warning:", plan.warnings[0], "\n");

console.log("3) Shielded transfer Alice -> Bob (30 USDT)");
const res = await adapter.transfer(alice, bob.payAddress, "USDT", 30);
console.log("   spent nullifiers:", res.spentNullifiers.map((n) => n.slice(0, 16) + "…"));
console.log("   Alice balance:", await adapter.balance(alice, "USDT"), "| Bob balance:", await adapter.balance(bob, "USDT"), "\n");

console.log("4) What a chain observer sees:");
const view = adapter.pool.publicLedgerView();
console.log("   notes on chain:", view.notes.length, "(commitments + ciphertexts only)");
console.log("   boundary events:", JSON.stringify(view.boundaryEvents.map((e) => `${e.type}:${e.amount}`)));
console.log("   shielded 30 USDT transfer visible?", JSON.stringify(view).includes('"amount":30'), "\n");

console.log("5) Selective disclosure: Alice proves her 100 USDT deposit to an auditor");
const receipt = await createDisclosureReceipt(adapter.pool, alice, commitment, ["token", "amount"]);
console.log("   receipt reveals:", JSON.stringify(receipt.revealed));
console.log("   verification:", await verifyDisclosureReceipt(receipt), "\n");

console.log("6) Bob withdraws 30 USDT to his EVM wallet (burn — public boundary)");
await adapter.burn(bob, "USDT", 30, "0xBobEvmWallet");
console.log("   Bob shielded balance:", await adapter.balance(bob, "USDT"), "\n");

console.log("7) Live-mode SDK code for the same transfer (BSC, AnomaPay):");
console.log(sdkSnippet(plan).split("\n").slice(0, 6).join("\n"), "\n…");
console.log("\nDemo complete. No real funds moved; switch AnomaPayAdapter to live mode with Heliax credentials for real shielded transfers.");
