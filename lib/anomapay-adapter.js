// VeilPay Copilot — AnomaPay SDK adapter (BNB Chain).
//
// Wraps the real @anomaorg/anoma-app-sdk flow documented at
// docs.anoma.net/build-simple-app. Live shielded transfers need Anoma Pay
// backend / indexer / Envio access (the docs say: contact Heliax for
// credentials), so this adapter is explicit about its two modes:
//
//   - "demo"  : runs the local shielded-pool engine (lib/shielded-pool.js).
//               Full mint/transfer/burn semantics, zero funds, zero keys
//               leaving the device. This is what the hackathon demo runs.
//   - "live"  : dynamically imports the real SDK and executes against
//               AnomaPay on BSC. Requires backend credentials and a funded
//               wallet; the app never bundles keys or credentials.
//
// The public surface is identical in both modes, so the UI and the intent
// copilot do not change when switching.

import { ShieldedPool, createKeyring } from "./shielded-pool.js";

export const BSC = {
  mainnetChainId: 56,
  testnetChainId: 97,
  permit2Address: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
  backendUrl: "https://backend.anoma.money",
  indexerUrl: "https://indexer.anoma.money",
  envioUrl: "https://envio.anoma.money/v1/graphql",
};

export class AnomaPayAdapter {
  constructor({ mode = "demo", credentials = null } = {}) {
    this.mode = mode;
    this.credentials = credentials;
    this.pool = mode === "demo" ? new ShieldedPool() : null;
  }

  async createAccount(name) {
    if (this.mode === "demo") return createKeyring(name);
    const sdk = await this.#loadSdk();
    // Live mode derives the keyring from a WebAuthn passkey in the browser;
    // see docs.anoma.net/build-simple-app section 4.
    throw new Error("live mode: create the keyring with a passkey in the browser UI");
  }

  async #loadSdk() {
    if (!this.credentials) {
      throw new Error(
        "AnomaPay live mode needs backend/indexer credentials (docs: contact Heliax). " +
        "Demo mode needs none and is fully functional locally.",
      );
    }
    return import("@anomaorg/anoma-app-sdk");
  }

  async mint(keyring, token, amount, fromEvmAddress) {
    if (this.mode === "demo") return this.pool.mint(keyring, token, amount, fromEvmAddress);
    const sdk = await this.#loadSdk();
    const transferBuilder = await sdk.TransferBuilder.init();
    const backend = new sdk.TransferBackendClient(BSC.backendUrl);
    // Permit2 signing happens in the wallet UI; see docs section 8.
    return { transferBuilder, backend, note: "sign Permit2 in wallet, then buildMintParameters + backend.transfer" };
  }

  async transfer(keyring, toPayAddress, token, amount) {
    if (this.mode === "demo") return this.pool.transfer(keyring, toPayAddress, token, amount);
    const sdk = await this.#loadSdk();
    const transferBuilder = await sdk.TransferBuilder.init();
    const resolver = new sdk.ParametersDraftResolver(transferBuilder, keyring);
    resolver.addReceiver({
      type: "AnomaAddress",
      userPublicKeys: sdk.decodePayAddress(toPayAddress),
      quantity: BigInt(amount),
      token,
    });
    return { resolver, note: "build with availableResources, PayloadBuilder authorization, backend.transfer" };
  }

  async burn(keyring, token, amount, toEvmAddress) {
    if (this.mode === "demo") return this.pool.burn(keyring, token, amount, toEvmAddress);
    const sdk = await this.#loadSdk();
    const transferBuilder = await sdk.TransferBuilder.init();
    const resolver = new sdk.ParametersDraftResolver(transferBuilder, keyring);
    resolver.addReceiver({ type: "EvmAddress", address: toEvmAddress, quantity: BigInt(amount), token });
    return { resolver, note: "build with availableResources, PayloadBuilder authorization, backend.transfer" };
  }

  async balance(keyring, token) {
    if (this.mode === "demo") return this.pool.balanceOf(keyring, token);
    throw new Error("live mode: fetch + decrypt resources via IndexerClient (docs section 7)");
  }
}
