import { getElements } from "./dom.js";
import {
  appendActivity,
  createState,
  saveProofs,
  saveRecords,
  saveRequests,
} from "./state.js";
import {
  renderActivity,
  renderPayloadPreview,
  renderProofs,
  renderRecords,
  setEngineMode,
  setResult,
  syncWalletUI,
} from "./render.js";
import { encryptMedicalRecord } from "../lib/crypto.js";
import {
  buildVerifierRequest,
  generateProofPackage,
  verifyProofAgainstRequest,
} from "../lib/proof.js";
import { downloadJson } from "../lib/utils.js";
import { connectWallet, hydrateWallet, subscribeWalletChanges } from "../lib/web3.js";

export function createApp() {
  const state = createState();
  const elements = getElements();

  bootstrap(state, elements);
}

function bootstrap(state, elements) {
  wireEvents(state, elements);
  renderRecords(elements, state);
  renderProofs(elements, state);
  renderActivity(elements, state);
  renderPayloadPreview(elements, state.records[0]?.registryPayload || null);
  syncWalletUI(elements, state);
  hydrateWalletState(state, elements);
  subscribeWalletChanges((nextWallet) => {
    state.walletAddress = nextWallet.walletAddress;
    state.chainId = nextWallet.chainId;
    state.providerMode = nextWallet.providerMode;
    syncWalletUI(elements, state);
  });
}

function wireEvents(state, elements) {
  elements.walletButton.addEventListener("click", async () => {
    try {
      const wallet = await connectWallet();
      state.walletAddress = wallet.walletAddress;
      state.chainId = wallet.chainId;
      state.providerMode = wallet.providerMode;
      syncWalletUI(
        elements,
        state,
        wallet.providerMode === "demo" ? "No injected wallet found. Using demo wallet mode." : ""
      );
      appendActivity(state, {
        title: "Wallet session started",
        description: `Connected through ${wallet.providerMode} provider.`,
        badge: wallet.providerMode === "demo" ? "Demo" : "Wallet",
      });
      renderActivity(elements, state);
    } catch (error) {
      setResult(
        elements.verificationResult,
        "Wallet connection rejected.",
        error?.message || "Please approve the wallet request to continue.",
        "danger"
      );
    }
  });

  elements.encryptButton.addEventListener("click", async () => {
    const file = elements.recordFile.files[0];
    const patient = collectPatientProfile(state, elements);

    if (!file || !patient.name || !patient.dob || !patient.note) {
      setResult(
        elements.encryptionResult,
        "Missing information.",
        "Add patient details, a note, and choose a file before encrypting.",
        "danger"
      );
      return;
    }

    const result = await encryptMedicalRecord(file, patient, {
      preferLit: elements.litModeToggle.checked,
    });

    const record = {
      id: crypto.randomUUID(),
      ...patient,
      fileName: file.name,
      cid: result.cid,
      digest: result.digest,
      keyHint: result.keyHint,
      iv: result.iv,
      cipherSize: result.cipherSize,
      encryptionMode: result.mode,
      encryptedSymmetricKey: result.encryptedSymmetricKey,
      accessControl: result.accessControl,
      createdAt: new Date().toISOString(),
    };

    record.registryPayload = {
      contract: "MedVaultRegistry",
      method: "registerRecord",
      chain: state.chainId || "demo",
      args: {
        patient: patient.wallet,
        cid: record.cid,
        digest: record.digest,
      },
      metadata: {
        fileName: record.fileName,
        note: record.note,
        encryptionMode: record.encryptionMode,
        iv: record.iv,
        keyHint: record.keyHint,
      },
    };

    state.records.unshift(record);
    saveRecords(state);
    renderRecords(elements, state);
    renderPayloadPreview(elements, record.registryPayload);

    appendActivity(state, {
      title: "Encrypted record registered",
      description: `${record.fileName} prepared with ${record.encryptionMode} mode.`,
      badge: "Registry",
    });
    renderActivity(elements, state);

    if (elements.downloadBundleToggle.checked) {
      downloadJson(`${file.name}.medvault.json`, result.bundle);
      appendActivity(state, {
        title: "Encrypted bundle exported",
        description: `Downloaded encrypted bundle for ${record.fileName}.`,
        badge: "Export",
      });
      renderActivity(elements, state);
    }

    setResult(
      elements.encryptionResult,
      "Encrypted and registry-ready.",
      `${file.name} was encrypted locally and prepared for a MedVault registry write.`,
      "success",
      [
        `Mode: ${result.mode}`,
        `CID: ${record.cid}`,
        `Cipher digest: ${record.digest}`,
        `Access control entries: ${record.accessControl.length}`,
      ]
    );
  });

  elements.createRequestButton.addEventListener("click", () => {
    const request = buildVerifierRequest({
      organization: elements.verifierOrg.value.trim(),
      type: elements.verifyType.value,
      wallet: elements.verifierWallet.value.trim(),
      requestId: elements.verifierRequestId.value.trim(),
    });

    state.requests.unshift(request);
    saveRequests(state);
    renderProofs(elements, state);

    if (!elements.proofChallenge.value.trim()) {
      elements.proofChallenge.value = request.id;
    }

    appendActivity(state, {
      title: "Proof request created",
      description: `${request.organization} requested ${request.type}.`,
      badge: "Request",
    });
    renderActivity(elements, state);

    setResult(
      elements.verificationResult,
      "Proof request created.",
      "The request ID can now be used as the proof challenge in the patient dashboard.",
      "success",
      [`Request ID: ${request.id}`, `Verifier wallet: ${request.wallet}`]
    );
  });

  elements.generateProofButton.addEventListener("click", async () => {
    const patient = collectPatientProfile(state, elements);

    if (!patient.name || !patient.dob) {
      setResult(
        elements.proofResult,
        "Patient profile incomplete.",
        "Fill in patient identity fields before generating a proof.",
        "danger"
      );
      return;
    }

    const proofPackage = await generateProofPackage(patient, {
      type: elements.proofType.value,
      challengeId: elements.proofChallenge.value,
    });

    setEngineMode(elements, proofPackage.engine);

    const proof = {
      id: crypto.randomUUID(),
      type: elements.proofType.value,
      holder: patient.name,
      wallet: patient.wallet,
      createdAt: new Date().toISOString(),
      challengeId: proofPackage.challengeId,
      publicSignals: proofPackage.publicSignals,
      proofHash: proofPackage.proofHash,
      proofBlob: proofPackage.proofBlob,
      circuit: proofPackage.circuit,
      engine: proofPackage.engine,
      verified: proofPackage.verified,
    };

    state.proofs.unshift(proof);
    saveProofs(state);
    renderProofs(elements, state);

    appendActivity(state, {
      title: "Claim proof generated",
      description: `${proof.holder} generated ${proof.type} using ${proof.engine}.`,
      badge: "Proof",
    });
    renderActivity(elements, state);

    setResult(
      elements.proofResult,
      proof.verified ? "Proof generated successfully." : "Proof generated, but claim is false.",
      proof.verified
        ? "The proof package is ready for verifier submission."
        : "The proof package was generated, but the selected claim does not satisfy the patient data.",
      proof.verified ? "success" : "danger",
      [
        `Engine: ${proof.engine}`,
        `Challenge: ${proof.challengeId}`,
        `Proof hash: ${proof.proofHash}`,
        `Public inputs: ${proof.publicSignals.join(" | ")}`,
      ]
    );
  });

  elements.verifyButton.addEventListener("click", () => {
    const requestId = elements.verifierRequestId.value.trim();
    const request = state.requests.find((item) => item.id === requestId) || null;
    const proof = state.proofs.find(
      (item) => item.type === elements.verifyType.value && (!requestId || item.challengeId === requestId)
    );

    if (!proof) {
      setResult(
        elements.verificationResult,
        "No proof available.",
        "Generate a matching proof in the patient dashboard before requesting verification.",
        "danger"
      );
      return;
    }

    if (!request) {
      setResult(
        elements.verificationResult,
        "Missing verifier request.",
        "Create or enter a request ID before running verification.",
        "danger"
      );
      return;
    }

    const verdict = verifyProofAgainstRequest({
      proof,
      request,
      records: state.records,
    });

    appendActivity(state, {
      title: verdict.contractVerdict ? "Verifier badge issued" : "Verification failed",
      description: `${request.organization} checked ${request.type} for request ${request.id}.`,
      badge: verdict.contractVerdict ? "Verified" : "Failed",
    });
    renderActivity(elements, state);

    setResult(
      elements.verificationResult,
      verdict.contractVerdict ? "Verified badge issued." : "Verification failed.",
      verdict.contractVerdict
        ? `${request.organization} received a valid zkEVM-compatible verification outcome.`
        : `${request.organization} could not be issued a verified badge because the proof package failed one of the checks.`,
      verdict.contractVerdict ? "success" : "danger",
      [
        `Request ID: ${request.id}`,
        `Proof hash: ${proof.proofHash}`,
        `Registry linked: ${verdict.registryMatch ? "yes" : "no"}`,
        `Challenge matched: ${verdict.challengeMatch ? "yes" : "no"}`,
        `Contract verdict: ${verdict.contractVerdict ? "true" : "false"}`,
      ]
    );
  });
}

function hydrateWalletState(state, elements) {
  const wallet = hydrateWallet();
  if (!wallet) {
    return;
  }

  state.walletAddress = wallet.walletAddress;
  state.chainId = wallet.chainId;
  state.providerMode = wallet.providerMode;
  syncWalletUI(elements, state);
}

function collectPatientProfile(state, elements) {
  return {
    name: elements.patientName.value.trim(),
    dob: elements.patientDob.value,
    vaccination: elements.patientVaccination.value,
    note: elements.recordNote.value.trim(),
    wallet: state.walletAddress || "demo-unlinked",
  };
}
