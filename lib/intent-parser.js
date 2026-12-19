// VeilPay Copilot — natural-language intent layer.
//
// Turns a plain sentence ("pay Bob 20 USDT privately, don't show my
// balance" / "私密地给 Bob 转 20 USDT") into a structured, explainable
// AnomaPay payment plan: the action, the exact steps, what stays private,
// what becomes public, and the SDK calls that would execute it. The parser
// is deterministic and runs fully offline; `buildLlmPrompt()` produces the
// prompt an optional LLM refinement step would use, which is how the
// "LLM-assisted" UX works without sending user data anywhere by default.

const TOKEN_RE = /\b(USDT|USDC|USDG|BNB|ETH|BTC|DAI)\b/i;
const AMOUNT_RE = /(\d+(?:\.\d+)?)\s*(USDT|USDC|USDG|BNB|ETH|BTC|DAI)?/i;

const ACTION_PATTERNS = [
  { action: "burn", re: /\b(withdraw|unshield|cash ?out)\b|提现|取出|转出到钱包/i },
  { action: "mint", re: /\b(deposit|shield|top ?up|fund)\b|存入|充值|屏蔽存入/i },
  { action: "transfer", re: /\b(pay|send|transfer|give)\b|转给|付给|支付|转账|打款/i },
];

function extractRecipient(text) {
  const m = text.match(/\b(?:to|pay|send)\s+([A-Z][a-zA-Z0-9_]{1,30})\b/i)
    || text.match(/(?:给|转给|付给)\s*([A-Za-z][A-Za-z0-9_]{1,30})/)
    || text.match(/(veil1[A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

export function parseIntent(text) {
  const raw = String(text || "").trim();
  const lower = raw.toLowerCase();

  let action = "transfer";
  for (const p of ACTION_PATTERNS) {
    if (p.re.test(raw)) { action = p.action; break; }
  }

  const amountMatch = raw.match(AMOUNT_RE);
  const amount = amountMatch ? Number(amountMatch[1]) : null;
  const tokenMatch = raw.match(TOKEN_RE);
  const token = tokenMatch ? tokenMatch[1].toUpperCase() : "USDT";
  const recipient = action === "transfer" ? extractRecipient(raw) : null;

  const privacy = {
    hideAmount: /privat|hide|secret|anonymous|私密|隐藏|匿名|不公开/.test(lower) || true,
    hideCounterparty: /privat|anonymous|私密|匿名/.test(lower),
    discloseToAuditor: /audit|receipt|proof|审计|凭证|证明/.test(lower),
  };

  const warnings = [];
  if (action === "mint") {
    warnings.push("Depositing (mint) is a public boundary event: your wallet address and deposit amount are visible on-chain. Privacy starts after the deposit lands in the shielded pool.");
  }
  if (action === "burn") {
    warnings.push("Withdrawing (burn) is a public boundary event: the destination address and amount are visible. Consider withdrawing to a fresh address.");
  }
  if (action === "transfer") {
    warnings.push("Shielded transfers hide the amount and both parties. The receiver only needs your Pay Address — never share your keyring or seed phrase.");
  }
  if (amount !== null && amount >= 10000) {
    warnings.push("Large amount: consider splitting into several shielded transfers to reduce timing correlation at the deposit/withdrawal boundaries.");
  }

  const steps = {
    mint: [
      "Connect your EVM wallet on BNB Chain",
      `Sign a Permit2 authorization for ${amount ?? "the amount"} ${token}`,
      "AnomaPay forwarder deposits the tokens and creates your private resource (note)",
      "Your shielded balance updates; only you can decrypt it",
    ],
    transfer: [
      "Resolve the receiver's Pay Address",
      "Select your unspent shielded notes covering the amount",
      "Generate the zero-knowledge proof locally (AnomaPay backend proves in ~15s)",
      "Submit; the chain records only nullifiers + new encrypted notes",
      "Receiver's balance updates privately; change returns to you as a new note",
    ],
    burn: [
      "Select shielded notes covering the withdrawal amount",
      "Generate the proof and submit with your EVM destination address",
      "Tokens land in the destination wallet; the withdrawal amount becomes public",
    ],
  }[action];

  return {
    raw,
    action,
    amount,
    token,
    recipient,
    privacy,
    warnings,
    steps,
    ready: amount !== null && amount > 0 && (action !== "transfer" || recipient !== null),
    missing: [
      ...(amount === null ? ["amount"] : []),
      ...(action === "transfer" && recipient === null ? ["recipient Pay Address or name"] : []),
    ],
  };
}

/** Prompt for the optional LLM refinement step. The app works without it;
 *  with it, the LLM only rephrases explanations and fills missing fields —
 *  it never sees keys, note plaintexts, or balances. */
export function buildLlmPrompt(plan) {
  return [
    "You are a privacy-payments copilot. Rewrite the plan below in friendly,",
    "non-technical language. Explain in one sentence what stays private and",
    "what becomes public. Do not invent amounts, addresses, or fees.",
    "",
    JSON.stringify(plan, null, 2),
  ].join("\n");
}

/** The AnomaPay SDK calls that execute this plan on BNB Chain. */
export function sdkSnippet(plan) {
  const amt = plan.amount ?? 0;
  if (plan.action === "mint") {
    return `// AnomaPay SDK — mint (deposit) on BSC
import { TransferBuilder, TransferBackendClient, getPermit2Data, signPermit, toDeadline }
  from "@anomaorg/anoma-app-sdk";

const transferBuilder = await TransferBuilder.init();
const mintResources = transferBuilder.client.createMintResources({
  userAddress: walletAddress,
  forwarderAddress: config.chain.forwarderAddress, // BSC entry from allSupportedChains
  token: tokenAddress, quantity: ${amt}n, keyring,
});
const { signature } = await signPermit(signTypedDataAsync, permit2Props, walletAddress);
const parameters = transferBuilder.buildMintParameters(mintResources, { deadline, nonce, signature }, walletAddress, tokenAddress, keyring);
const { transaction_hash } = await new TransferBackendClient(config.backendUrl).transfer(parameters);`;
  }
  if (plan.action === "burn") {
    return `// AnomaPay SDK — burn (withdraw) to an EVM address
import { TransferBuilder, TransferBackendClient, ParametersDraftResolver, PayloadBuilder }
  from "@anomaorg/anoma-app-sdk";

const transferBuilder = await TransferBuilder.init();
const resolver = new ParametersDraftResolver(transferBuilder, keyring);
resolver.addReceiver({ type: "EvmAddress", address: withdrawToAddress, quantity: ${amt}n, token });
const resolved = resolver.build(availableResources, config.chain.forwarderAddress);
const parameters = new PayloadBuilder(resolved).withAuthorization(keyring.authorityKeyPair.privateKey).build();
const { transaction_hash } = await new TransferBackendClient(config.backendUrl).transfer(parameters);`;
  }
  return `// AnomaPay SDK — shielded transfer on BSC
import { TransferBuilder, TransferBackendClient, ParametersDraftResolver, PayloadBuilder, decodePayAddress }
  from "@anomaorg/anoma-app-sdk";

const transferBuilder = await TransferBuilder.init();
const resolver = new ParametersDraftResolver(transferBuilder, keyring);
resolver.addReceiver({
  type: "AnomaAddress",
  userPublicKeys: decodePayAddress(receiverPayAddress),
  quantity: ${amt}n, token,
});
const resolved = resolver.build(availableResources, config.chain.forwarderAddress);
const parameters = new PayloadBuilder(resolved).withAuthorization(keyring.authorityKeyPair.privateKey).build();
const { transaction_hash } = await new TransferBackendClient(config.backendUrl).transfer(parameters);`;
}
