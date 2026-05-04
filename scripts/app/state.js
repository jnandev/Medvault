export function createState() {
  return {
    meta: {
      app: "MedVault",
      network: "Polygon zkEVM Cardona",
      version: 1,
    },
    walletAddress: "",
    chainId: "",
    providerMode: "demo",
    records: [],
    proofs: [],
    requests: [],
    activity: [],
  };
}

export function replaceBackendState(state, nextState) {
  state.meta = nextState.meta || state.meta;
  state.records = Array.isArray(nextState.records) ? nextState.records : [];
  state.proofs = Array.isArray(nextState.proofs) ? nextState.proofs : [];
  state.requests = Array.isArray(nextState.requests) ? nextState.requests : [];
  state.activity = Array.isArray(nextState.activity) ? nextState.activity : [];
}

export function appendActivity(state, event) {
  state.activity.unshift({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...event,
  });
  state.activity = state.activity.slice(0, 12);
}
