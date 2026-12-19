import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ShieldedPool, createKeyring, isValidPayAddress,
  createDisclosureReceipt, verifyDisclosureReceipt,
} from "../lib/shielded-pool.js";
import { parseIntent, sdkSnippet } from "../lib/intent-parser.js";
import { AnomaPayAdapter } from "../lib/anomapay-adapter.js";

test("pay address round-trips and validates", async () => {
  const alice = await createKeyring("Alice");
  assert.equal(await isValidPayAddress(alice.payAddress), true);
  assert.equal(await isValidPayAddress("veil1garbage"), false);
  assert.equal(await isValidPayAddress("0x1234"), false);
});

test("mint -> shielded transfer -> burn conserves value", async () => {
  const pool = new ShieldedPool();
  const alice = await createKeyring("Alice");
  const bob = await createKeyring("Bob");

  await pool.mint(alice, "USDT", 100, "0xAliceEvm");
  assert.equal(await pool.balanceOf(alice, "USDT"), 100);

  const res = await pool.transfer(alice, bob.payAddress, "USDT", 30);
  assert.ok(res.receiverCommitment);
  assert.ok(res.changeCommitment);
  assert.equal(await pool.balanceOf(alice, "USDT"), 70);
  assert.equal(await pool.balanceOf(bob, "USDT"), 30);

  await pool.burn(bob, "USDT", 30, "0xBobEvm");
  assert.equal(await pool.balanceOf(bob, "USDT"), 0);
  assert.equal(await pool.balanceOf(alice, "USDT"), 70);
});

test("observer view hides shielded amounts and parties", async () => {
  const pool = new ShieldedPool();
  const alice = await createKeyring("Alice");
  const bob = await createKeyring("Bob");
  await pool.mint(alice, "USDT", 100, "0xAliceEvm");
  await pool.transfer(alice, bob.payAddress, "USDT", 30);

  const view = pool.publicLedgerView();
  const serialized = JSON.stringify(view);
  // Boundary mint is public; the shielded transfer of 30 must not appear.
  assert.equal(view.boundaryEvents.length, 1);
  assert.equal(view.boundaryEvents[0].type, "mint");
  assert.ok(!serialized.includes('"amount":30'), "shielded amount leaked");
  assert.ok(!serialized.includes("Bob"), "receiver identity leaked");
  assert.equal(view.spentNullifiers.length, 1);
  for (const n of view.notes) {
    assert.ok(n.commitment && n.ciphertext, "notes expose only commitment + ciphertext");
  }
});

test("double-spend and overspend are rejected", async () => {
  const pool = new ShieldedPool();
  const alice = await createKeyring("Alice");
  const bob = await createKeyring("Bob");
  await pool.mint(alice, "USDT", 50, "0xAliceEvm");
  await assert.rejects(() => pool.transfer(alice, bob.payAddress, "USDT", 51), /insufficient/);
  await pool.transfer(alice, bob.payAddress, "USDT", 50);
  await assert.rejects(() => pool.transfer(alice, bob.payAddress, "USDT", 1), /insufficient/);
  await assert.rejects(() => pool.transfer(alice, "veil1bad", "USDT", 1), /Invalid Pay Address/);
});

test("selective disclosure receipt verifies and detects tampering", async () => {
  const pool = new ShieldedPool();
  const alice = await createKeyring("Alice");
  const commitment = await pool.mint(alice, "USDT", 100, "0xAliceEvm");
  const receipt = await createDisclosureReceipt(pool, alice, commitment, ["token", "amount"]);
  assert.equal(receipt.revealed.amount, 100);
  assert.equal(await verifyDisclosureReceipt(receipt), true);
  const tampered = { ...receipt, revealed: { ...receipt.revealed, amount: 999 } };
  assert.equal(await verifyDisclosureReceipt(tampered), false);
});

test("intent parser: English transfer", () => {
  const plan = parseIntent("Pay Bob 20 USDT privately, don't show my balance");
  assert.equal(plan.action, "transfer");
  assert.equal(plan.amount, 20);
  assert.equal(plan.token, "USDT");
  assert.equal(plan.recipient, "Bob");
  assert.equal(plan.ready, true);
  assert.ok(plan.warnings.length >= 1);
  assert.ok(sdkSnippet(plan).includes("ParametersDraftResolver"));
});

test("intent parser: Chinese transfer, mint, burn", () => {
  const t = parseIntent("私密地给 Bob 转 20 USDT");
  assert.equal(t.action, "transfer");
  assert.equal(t.amount, 20);
  assert.equal(t.recipient, "Bob");

  const m = parseIntent("存入 100 USDC 到屏蔽池");
  assert.equal(m.action, "mint");
  assert.equal(m.token, "USDC");
  assert.ok(m.warnings[0].includes("public boundary"));

  const b = parseIntent("withdraw 15 USDT to my wallet");
  assert.equal(b.action, "burn");
  assert.equal(b.amount, 15);
});

test("intent parser flags missing fields", () => {
  const plan = parseIntent("send some USDT privately");
  assert.equal(plan.ready, false);
  assert.ok(plan.missing.includes("amount"));
});

test("adapter demo mode runs the full flow; live mode refuses without credentials", async () => {
  const demo = new AnomaPayAdapter({ mode: "demo" });
  const alice = await demo.createAccount("Alice");
  const bob = await demo.createAccount("Bob");
  await demo.mint(alice, "USDT", 40, "0xAliceEvm");
  await demo.transfer(alice, bob.payAddress, "USDT", 15);
  assert.equal(await demo.balance(bob, "USDT"), 15);

  const live = new AnomaPayAdapter({ mode: "live" });
  await assert.rejects(() => live.transfer(alice, bob.payAddress, "USDT", 1), /credentials/);
});
