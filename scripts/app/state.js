const DEFAULT_KEYS = {
  records: "medvault-records",
  proofs: "medvault-proofs",
  requests: "medvault-requests",
  activity: "medvault-activity",
};

export function createState() {
  return {
    walletAddress: "",
    chainId: "",
    providerMode: "demo",
    records: loadCollection(DEFAULT_KEYS.records),
    proofs: loadCollection(DEFAULT_KEYS.proofs),
    requests: loadCollection(DEFAULT_KEYS.requests),
    activity: loadCollection(DEFAULT_KEYS.activity),
  };
}

export function persistCollection(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function appendActivity(state, event) {
  state.activity.unshift({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...event,
  });
  state.activity = state.activity.slice(0, 12);
  persistCollection(DEFAULT_KEYS.activity, state.activity);
}

export function saveRecords(state) {
  persistCollection(DEFAULT_KEYS.records, state.records);
}

export function saveProofs(state) {
  persistCollection(DEFAULT_KEYS.proofs, state.proofs);
}

export function saveRequests(state) {
  persistCollection(DEFAULT_KEYS.requests, state.requests);
}

function loadCollection(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}
