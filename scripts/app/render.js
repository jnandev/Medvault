import { formatProofType, formatWallet, prettyJson } from "../lib/utils.js";
import { getChainLabel } from "../lib/web3.js";

export function syncWalletUI(elements, state, optionalMessage = "") {
  const isConnected = Boolean(state.walletAddress);
  elements.walletButton.textContent = isConnected ? "Wallet Connected" : "Connect Wallet";
  elements.walletStatus.textContent = optionalMessage || formatWallet(state.walletAddress);
  elements.walletStatus.className = `status-pill ${isConnected ? "success" : "muted"}`;
  elements.networkBadge.textContent = getChainLabel(state.chainId);
  elements.heroWallet.textContent = formatWallet(state.walletAddress);
  elements.patientChain.textContent = getChainLabel(state.chainId);
  elements.stackModeBadge.textContent =
    state.providerMode === "injected" ? "Wallet-linked secure mode" : "Local secure mode";
}

export function renderRecords(elements, state) {
  elements.recordCount.textContent = `${state.records.length} ${state.records.length === 1 ? "record" : "records"}`;
  renderList(
    elements.listItemTemplate,
    elements.registryList,
    state.records,
    (record) => ({
      title: `${record.name} • ${record.fileName}`,
      meta: `${record.note} • ${new Date(record.createdAt).toLocaleString()} • CID ${record.cid.slice(0, 18)}...`,
      badge: record.encryptionMode === "lit" ? "Lit-ready" : "Encrypted",
    }),
    "No encrypted records yet."
  );
}

export function renderProofs(elements, state) {
  const proofAndRequestCount = state.proofs.length + state.requests.length;
  elements.proofCount.textContent = `${proofAndRequestCount} items`;

  const rows = [
    ...state.requests.map((request) => ({
      title: `${request.organization} • ${formatProofType(request.type)}`,
      meta: `Request ${request.id} • ${new Date(request.createdAt).toLocaleString()} • ${formatWallet(request.wallet)}`,
      badge: "Request",
    })),
    ...state.proofs.map((proof) => ({
      title: `${proof.holder} • ${formatProofType(proof.type)}`,
      meta: `${proof.challengeId} • ${new Date(proof.createdAt).toLocaleString()} • ${proof.engine}`,
      badge: proof.verified ? "Proof ready" : "Claim false",
    })),
  ];

  renderList(
    elements.listItemTemplate,
    elements.proofList,
    rows,
    (item) => item,
    "No generated proofs yet."
  );
}

export function renderActivity(elements, state) {
  elements.activityCount.textContent = `${state.activity.length} ${state.activity.length === 1 ? "event" : "events"}`;

  renderList(
    elements.listItemTemplate,
    elements.activityList,
    state.activity,
    (item) => ({
      title: item.title,
      meta: `${new Date(item.createdAt).toLocaleString()} • ${item.description}`,
      badge: item.badge,
    }),
    "No activity yet."
  );
}

export function renderPayloadPreview(elements, payload) {
  elements.payloadPreview.textContent = payload ? prettyJson(payload) : "Waiting for encrypted record package...";
}

export function setEngineMode(elements, engine) {
  elements.proofEngineBadge.textContent =
    engine === "noir" ? "Noir adapter active" : "Noir-style local mode";
  elements.heroEngine.textContent =
    engine === "noir" ? "Noir browser adapter" : "Browser secure compute";
}

export function setResult(element, title, description, tone, details = []) {
  element.classList.remove("hidden");
  element.innerHTML = `
    <strong>${title}</strong>
    <span>${description}</span>
    ${details.map((detail) => `<code>${detail}</code>`).join("")}
  `;
  element.dataset.tone = tone;
}

function renderList(template, container, items, formatter, emptyMessage) {
  if (!items.length) {
    container.className = "list-shell empty-state";
    container.textContent = emptyMessage;
    return;
  }

  container.className = "list-shell";
  container.innerHTML = "";

  items.forEach((item) => {
    const fragment = template.content.cloneNode(true);
    const config = formatter(item);
    fragment.querySelector(".item-title").textContent = config.title;
    fragment.querySelector(".item-meta").textContent = config.meta;
    fragment.querySelector(".item-badge").textContent = config.badge;
    container.appendChild(fragment);
  });
}
