import { calculateAge, sha256Hex } from "./utils.js";

export async function generateProofPackage(profile, options) {
  const age = calculateAge(profile.dob);
  const claim = evaluateClaim(options.type, age, profile.vaccination);
  const challengeId = options.challengeId?.trim() || `REQ-${new Date().getFullYear()}-AUTO`;
  const publicSignals = buildPublicSignals({
    proofType: options.type,
    age,
    vaccination: profile.vaccination,
    challengeId,
  });

  const noirAdapter = await resolveNoirAdapter();
  if (noirAdapter) {
    const noirProof = await noirAdapter.generateProof({
      patient: profile,
      claimType: options.type,
      age,
      challengeId,
      publicSignals,
    });

    return {
      engine: "noir",
      challengeId,
      verified: claim,
      publicSignals,
      proofHash: noirProof.proofHash,
      proofBlob: noirProof.proofBlob,
      circuit: noirProof.circuit || "medvault_claims",
    };
  }

  const proofSeed = [
    profile.name,
    profile.dob,
    profile.vaccination,
    options.type,
    profile.wallet,
    challengeId,
  ].join("|");

  return {
    engine: "local",
    challengeId,
    verified: claim,
    publicSignals,
    proofHash: await sha256Hex(proofSeed),
    proofBlob: await sha256Hex(`${proofSeed}|blob`),
    circuit: "medvault_claims",
  };
}

export function buildVerifierRequest({ organization, type, wallet, requestId }) {
  return {
    id: requestId?.trim() || `REQ-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    organization: organization || "Unnamed verifier",
    type,
    wallet: wallet || "demo-verifier",
    createdAt: new Date().toISOString(),
  };
}

export function verifyProofAgainstRequest({ proof, request, records }) {
  const registryMatch = records.some((record) => record.wallet === proof.wallet);
  const challengeMatch = proof.challengeId === request.id;

  return {
    contractVerdict: Boolean(proof.verified && registryMatch && challengeMatch),
    registryMatch,
    challengeMatch,
  };
}

function buildPublicSignals({ proofType, age, vaccination, challengeId }) {
  if (proofType === "age_over_18") {
    return [
      `claim:age_over_18`,
      `challenge:${challengeId}`,
      `age_bucket:${age >= 18 ? "adult" : "minor"}`,
      `result:${age >= 18}`,
    ];
  }

  return [
    `claim:vaccinated`,
    `challenge:${challengeId}`,
    `status:${vaccination}`,
    `result:${vaccination === "vaccinated"}`,
  ];
}

function evaluateClaim(type, age, vaccination) {
  if (type === "age_over_18") {
    return age >= 18;
  }

  return vaccination === "vaccinated";
}

async function resolveNoirAdapter() {
  if (!window.medVaultNoirAdapter?.generateProof) {
    return null;
  }

  return window.medVaultNoirAdapter;
}
