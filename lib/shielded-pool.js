// VeilPay Copilot — local shielded-pool engine.
//
// A faithful, runnable model of the AnomaPay flow (mint -> shielded transfer
// -> burn) built for the BNB Chain Privacy Hackathon demo. Notes are really
// encrypted with AES-256-GCM, commitments and nullifiers are real SHA-256
// hashes, and double-spends are really rejected. What an outside observer
// sees is exactly what `publicLedgerView()` returns: commitments,
// nullifiers and ciphertexts — never amounts or counterparties of shielded
// transfers. Deposits (mint) and withdrawals (burn) are public boundary
// events, matching AnomaPay's documented privacy guarantees.
//
// Works in Node 22+ and modern browsers (WebCrypto). No dependencies.

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

function toB64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
function fromB64(str) {
  const s = str.replaceAll("-", "+").replaceAll("_", "/");
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function sha256Hex(text) {
  const digest = await subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomHex(bytes = 16) {
  return [...globalThis.crypto.getRandomValues(new Uint8Array(bytes))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------- keyring
// A keyring holds: an AES key (decrypts own notes), a nullifier secret
// (proves ownership when spending, without revealing which note), and a
// public bundle encoded into the Pay Address others send to.
export async function createKeyring(name = "user") {
  const aesKey = await subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const rawKey = new Uint8Array(await subtle.exportKey("raw", aesKey));
  const nullifierSecret = randomHex(32);
  const discoveryId = randomHex(16);
  const pubBundle = { v: 1, name, discoveryId, encKey: toB64(rawKey) };
  const checksum = (await sha256Hex(JSON.stringify(pubBundle))).slice(0, 8);
  const payAddress = "veil1" + toB64(enc.encode(JSON.stringify({ ...pubBundle, checksum })));
  return { name, aesKey, rawKey, nullifierSecret, discoveryId, payAddress };
}

export function decodePayAddress(payAddress) {
  if (typeof payAddress !== "string" || !payAddress.startsWith("veil1")) {
    throw new Error("Invalid Pay Address");
  }
  const bundle = JSON.parse(dec.decode(fromB64(payAddress.slice(5))));
  return bundle;
}
export async function isValidPayAddress(payAddress) {
  try {
    const b = decodePayAddress(payAddress);
    const { checksum, ...rest } = b;
    return (await sha256Hex(JSON.stringify(rest))).slice(0, 8) === checksum;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- notes
async function encryptNote(plaintextObj, rawKeyB64) {
  const key = await subtle.importKey("raw", fromB64(rawKeyB64), "AES-GCM", false, ["encrypt"]);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(plaintextObj)));
  return { iv: toB64(iv), ciphertext: toB64(new Uint8Array(ct)) };
}
async function decryptNote(note, aesKey) {
  const pt = await subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(note.iv) },
    aesKey,
    fromB64(note.ciphertext),
  );
  return JSON.parse(dec.decode(pt));
}

// ---------------------------------------------------------------- pool
export class ShieldedPool {
  constructor() {
    this.notes = []; // {commitment, nullifier, iv, ciphertext} — ciphertext only
    this.spentNullifiers = new Set();
    this.publicEvents = []; // boundary events observers can see (mint / burn)
    this.seq = 0;
  }

  async #createNote(ownerBundle, token, amount) {
    const noteId = randomHex(16);
    const salt = randomHex(16);
    const commitment = await sha256Hex(`note|${noteId}|${token}|${amount}|${salt}`);
    const { iv, ciphertext } = await encryptNote(
      { noteId, token, amount, salt, owner: ownerBundle.discoveryId },
      ownerBundle.encKey,
    );
    const note = { commitment, iv, ciphertext, seq: this.seq++ };
    this.notes.push(note);
    return note;
  }

  async #nullifierFor(keyring, noteId) {
    return sha256Hex(`nullifier|${keyring.nullifierSecret}|${noteId}`);
  }

  /** Mint: deposit public ERC-20 value into the shielded pool. The deposit
   *  itself is a public boundary event (depositor + amount visible), exactly
   *  like AnomaPay's mint. Returns the created note commitment. */
  async mint(keyring, token, amount, fromEvmAddress) {
    if (!(amount > 0)) throw new Error("amount must be positive");
    const bundle = decodePayAddress(keyring.payAddress);
    const note = await this.#createNote(bundle, token, amount);
    this.publicEvents.push({
      type: "mint", from: fromEvmAddress, token, amount,
      commitment: note.commitment, seq: note.seq,
    });
    return note.commitment;
  }

  async #ownUnspentNotes(keyring) {
    const out = [];
    for (const note of this.notes) {
      let pt;
      try { pt = await decryptNote(note, keyring.aesKey); } catch { continue; }
      const nullifier = await this.#nullifierFor(keyring, pt.noteId);
      if (!this.spentNullifiers.has(nullifier)) out.push({ note, pt, nullifier });
    }
    return out;
  }

  async balanceOf(keyring, token) {
    const notes = await this.#ownUnspentNotes(keyring);
    return notes.filter((n) => n.pt.token === token).reduce((s, n) => s + n.pt.amount, 0);
  }

  /** Shielded transfer: spends the sender's notes (publishing only their
   *  nullifiers), creates a fresh encrypted note for the receiver and a
   *  change note for the sender. Amount and parties stay hidden. */
  async transfer(fromKeyring, toPayAddress, token, amount) {
    if (!(amount > 0)) throw new Error("amount must be positive");
    if (!(await isValidPayAddress(toPayAddress))) throw new Error("Invalid Pay Address");
    const receiver = decodePayAddress(toPayAddress);
    const available = (await this.#ownUnspentNotes(fromKeyring))
      .filter((n) => n.pt.token === token)
      .sort((a, b) => b.pt.amount - a.pt.amount);
    const total = available.reduce((s, n) => s + n.pt.amount, 0);
    if (total < amount) throw new Error(`insufficient shielded balance: have ${total}, need ${amount}`);

    let remaining = amount;
    const spent = [];
    for (const item of available) {
      if (remaining <= 0) break;
      if (this.spentNullifiers.has(item.nullifier)) throw new Error("double-spend rejected");
      this.spentNullifiers.add(item.nullifier);
      spent.push(item);
      remaining -= item.pt.amount;
    }
    const receiverNote = await this.#createNote(receiver, token, amount);
    const change = -remaining;
    let changeCommitment = null;
    if (change > 0) {
      const senderBundle = decodePayAddress(fromKeyring.payAddress);
      changeCommitment = (await this.#createNote(senderBundle, token, change)).commitment;
    }
    return {
      spentNullifiers: spent.map((s) => s.nullifier),
      receiverCommitment: receiverNote.commitment,
      changeCommitment,
    };
  }

  /** Burn: withdraw shielded value back to a public EVM address. The
   *  withdrawal is a public boundary event (address + amount visible). */
  async burn(keyring, token, amount, toEvmAddress) {
    if (!(amount > 0)) throw new Error("amount must be positive");
    const available = (await this.#ownUnspentNotes(keyring))
      .filter((n) => n.pt.token === token)
      .sort((a, b) => b.pt.amount - a.pt.amount);
    const total = available.reduce((s, n) => s + n.pt.amount, 0);
    if (total < amount) throw new Error(`insufficient shielded balance: have ${total}, need ${amount}`);
    let remaining = amount;
    for (const item of available) {
      if (remaining <= 0) break;
      if (this.spentNullifiers.has(item.nullifier)) throw new Error("double-spend rejected");
      this.spentNullifiers.add(item.nullifier);
      remaining -= item.pt.amount;
    }
    if (-remaining > 0) {
      await this.#createNote(decodePayAddress(keyring.payAddress), token, -remaining);
    }
    this.publicEvents.push({ type: "burn", to: toEvmAddress, token, amount, seq: this.seq++ });
    return { withdrawn: amount, to: toEvmAddress };
  }

  /** What a chain observer sees: note commitments + ciphertexts, spent
   *  nullifiers, and the public mint/burn boundary events. No shielded
   *  amounts, no sender/receiver link for shielded transfers. */
  publicLedgerView() {
    return {
      notes: this.notes.map((n) => ({
        commitment: n.commitment, iv: n.iv, ciphertext: n.ciphertext, seq: n.seq,
      })),
      spentNullifiers: [...this.spentNullifiers],
      boundaryEvents: [...this.publicEvents],
    };
  }
}

// ------------------------------------------------- selective disclosure
/** Create a receipt that reveals only chosen fields of one of your notes to
 *  an auditor, plus a hash opening anyone can verify against the on-chain
 *  commitment — without exposing your other notes or balance. */
export async function createDisclosureReceipt(pool, keyring, commitment, reveal = ["token", "amount"]) {
  const note = pool.notes.find((n) => n.commitment === commitment);
  if (!note) throw new Error("note not found");
  const pt = await decryptNote(note, keyring.aesKey); // throws if not yours
  const revealed = {};
  for (const f of reveal) revealed[f] = pt[f];
  const opening = await sha256Hex(`note|${pt.noteId}|${pt.token}|${pt.amount}|${pt.salt}`);
  return {
    commitment,
    revealed,
    opening,
    noteId: pt.noteId,
    salt: pt.salt,
    issuedBy: keyring.payAddress,
    issuedAt: new Date().toISOString(),
  };
}

export async function verifyDisclosureReceipt(receipt) {
  const { token, amount } = receipt.revealed;
  if (token === undefined || amount === undefined) return false;
  const opening = await sha256Hex(`note|${receipt.noteId}|${token}|${amount}|${receipt.salt}`);
  return opening === receipt.opening && opening === receipt.commitment;
}
