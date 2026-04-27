import { sha256Hex, bytesToHex } from "./utils.js";

export async function encryptMedicalRecord(file, patient, options = {}) {
  const buffer = await file.arrayBuffer();
  const adapter = options.preferLit ? await resolveLitAdapter() : null;

  if (adapter) {
    const litResult = await adapter.encryptFile(file, patient);
    return {
      mode: "lit",
      cid: `bafy${litResult.digest.slice(0, 32)}`,
      digest: litResult.digest,
      keyHint: litResult.keyHint,
      iv: litResult.iv,
      cipherSize: litResult.cipherSize,
      accessControl: litResult.accessControl,
      encryptedSymmetricKey: litResult.encryptedSymmetricKey,
      bundle: litResult.bundle,
    };
  }

  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, buffer);
  const exportedKey = await crypto.subtle.exportKey("raw", key);
  const digest = await sha256Hex(ciphertext);
  const keyHint = (await sha256Hex(exportedKey)).slice(0, 24);
  const encryptedSymmetricKey = await sha256Hex(`${digest}:${keyHint}:${patient.wallet}`);
  const accessControl = buildAccessControl(patient.wallet);

  return {
    mode: "local",
    cid: `bafy${digest.slice(0, 32)}`,
    digest,
    keyHint,
    iv: bytesToHex(iv),
    cipherSize: ciphertext.byteLength,
    accessControl,
    encryptedSymmetricKey,
    bundle: {
      version: 1,
      kind: "medvault-encrypted-record",
      patientWallet: patient.wallet,
      fileName: file.name,
      digest,
      iv: bytesToHex(iv),
      keyHint,
      cipherSize: ciphertext.byteLength,
      generatedAt: new Date().toISOString(),
      accessControl,
      encryptedSymmetricKey,
    },
  };
}

function buildAccessControl(wallet) {
  return [
    {
      contractAddress: "",
      standardContractType: "",
      chain: "polygonzkEVM",
      method: "",
      parameters: [":userAddress"],
      returnValueTest: {
        comparator: "=",
        value: wallet || "demo-unlinked",
      },
    },
  ];
}

async function resolveLitAdapter() {
  if (!window.medVaultLitAdapter?.encryptFile) {
    return null;
  }

  return window.medVaultLitAdapter;
}
