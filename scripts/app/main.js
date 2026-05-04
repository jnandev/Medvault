import { getElements } from "./dom.js";
import {
  appendActivity,
  createState,
  replaceBackendState,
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
} from "../lib/proof.js";
import { downloadJson } from "../lib/utils.js";
import { connectWallet, hydrateWallet, subscribeWalletChanges } from "../lib/web3.js";
import { api } from "../lib/api.js";

export function createApp() {
  const state = createState();
  const elements = getElements();

  bootstrap(state, elements).catch((error) => {
    setResult(
      elements.verificationResult,
      "Backend connection failed.",
      error.message || "MedVault could not load its API state.",
      "danger"
    );
  });
}

async function bootstrap(state, elements) {
  wireEvents(state, elements);
  syncWalletUI(elements, state);
  hydrateWalletState(state, elements);
  subscribeWalletChanges((nextWallet) => {
    state.walletAddress = nextWallet.walletAddress;
    state.chainId = nextWallet.chainId;
    state.providerMode = nextWallet.providerMode;
    syncWalletUI(elements, state);
  });

  if (window.location.protocol === "file:") {
    setResult(
      elements.verificationResult,
      "Use the local server to enable backend APIs.",
      "Open MedVault through http://localhost:4173 after starting node server.js.",
      "danger"
    );
    renderRecords(elements, state);
    renderProofs(elements, state);
    renderActivity(elements, state);
    renderPayloadPreview(elements, null);
    return;
  }

  const response = await api("/state", { method: "GET" });
  replaceBackendState(state, response);
  renderRecords(elements, state);
  renderProofs(elements, state);
  renderActivity(elements, state);
  renderPayloadPreview(elements, state.records[0]?.registryPayload || null);
  setResult(
    elements.verificationResult,
    "Backend connected.",
    `MedVault API is running on ${state.meta.network}.`,
    "success"
  );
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
      setResult(
        elements.verificationResult,
        "Wallet connected.",
        `Connected ${wallet.walletAddress} on ${wallet.chainId === "demo" ? "demo mode" : "a supported zkEVM network"}.`,
        "success"
      );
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

    const response = await api("/records", {
      method: "POST",
      body: JSON.stringify(record),
    });
    replaceBackendState(state, response.state);
    renderRecords(elements, state);
    renderActivity(elements, state);
    renderPayloadPreview(elements, response.record.registryPayload);

    if (elements.downloadBundleToggle.checked) {
      downloadJson(`${file.name}.medvault.json`, result.bundle);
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

    api("/requests", {
      method: "POST",
      body: JSON.stringify(request),
    }).then((response) => {
      replaceBackendState(state, response.state);
      renderProofs(elements, state);
      renderActivity(elements, state);
    }).catch((error) => {
      setResult(
        elements.verificationResult,
        "Request creation failed.",
        error.message,
        "danger"
      );
    });

    renderProofs(elements, state);

    if (!elements.proofChallenge.value.trim()) {
      elements.proofChallenge.value = request.id;
    }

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

    const response = await api("/proofs", {
      method: "POST",
      body: JSON.stringify(proof),
    });
    replaceBackendState(state, response.state);
    renderProofs(elements, state);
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
    if (!requestId) {
      setResult(
        elements.verificationResult,
        "Missing verifier request.",
        "Create or enter a request ID before running verification.",
        "danger"
      );
      return;
    }

    api("/verify", {
      method: "POST",
      body: JSON.stringify({
        requestId,
        type: elements.verifyType.value,
      }),
    })
      .then((response) => {
        replaceBackendState(state, response.state);
        renderActivity(elements, state);
        renderProofs(elements, state);
        setResult(
          elements.verificationResult,
          response.contractVerdict ? "Verified badge issued." : "Verification failed.",
          response.contractVerdict
            ? `${response.request.organization} received a valid zkEVM-compatible verification outcome.`
            : `${response.request.organization} could not be issued a verified badge because the proof package failed one of the checks.`,
          response.contractVerdict ? "success" : "danger",
          [
            `Request ID: ${response.request.id}`,
            `Proof hash: ${response.proof.proofHash}`,
            `Registry linked: ${response.registryMatch ? "yes" : "no"}`,
            `Challenge matched: ${response.challengeMatch ? "yes" : "no"}`,
            `Contract verdict: ${response.contractVerdict ? "true" : "false"}`,
          ]
        );
      })
      .catch((error) => {
        setResult(
          elements.verificationResult,
          "Verification failed.",
          error.message,
          "danger"
        );
      });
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
