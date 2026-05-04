const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "registry.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const defaultState = {
  meta: {
    app: "MedVault",
    network: "Polygon zkEVM Cardona",
    version: 1,
  },
  records: [
    {
      id: "sample-record-1",
      name: "Aarav Sharma",
      dob: "2001-04-12",
      vaccination: "vaccinated",
      note: "Annual physical 2026",
      fileName: "health-checkup.pdf",
      wallet: "0x9A7d0000DemoWallet000000000000000000000000",
      cid: "bafy4e70e4f9e7129482610b510f5f8cf",
      digest: "4e70e4f9e7129482610b510f5f8cf6ee0c5075a15b2899a74cc4a0a9bce8112a",
      keyHint: "f1ab14bca92161c80e8b66d1",
      iv: "6a241bcf01e313f7ea147019",
      cipherSize: 182114,
      encryptionMode: "local",
      encryptedSymmetricKey: "2dfc73460e8e8937d0ca2f5ddd5d7c91a5d68a61c0f579ff7dd3d361564856bb",
      accessControl: [
        {
          chain: "polygonzkEVM",
          parameters: [":userAddress"],
          returnValueTest: {
            comparator: "=",
            value: "0x9A7d0000DemoWallet000000000000000000000000",
          },
        },
      ],
      createdAt: new Date().toISOString(),
      registryPayload: {
        contract: "MedVaultRegistry",
        method: "registerRecord",
        chain: "0x5a2",
        args: {
          patient: "0x9A7d0000DemoWallet000000000000000000000000",
          cid: "bafy4e70e4f9e7129482610b510f5f8cf",
          digest: "4e70e4f9e7129482610b510f5f8cf6ee0c5075a15b2899a74cc4a0a9bce8112a",
        },
      },
    },
  ],
  proofs: [
    {
      id: "sample-proof-1",
      type: "vaccinated",
      holder: "Aarav Sharma",
      wallet: "0x9A7d0000DemoWallet000000000000000000000000",
      challengeId: "REQ-2026-041",
      publicSignals: [
        "claim:vaccinated",
        "challenge:REQ-2026-041",
        "status:vaccinated",
        "result:true",
      ],
      proofHash: "cdf3f21e9ec05fa4bc8db3a0df3f73acd9ddb02db60d17f31d7b2f0e70ea4b11",
      proofBlob: "3f0c7a0ae998a52a1930f65f52f7e20d6ccca136627e3d80278dc70f2dbe04ff",
      circuit: "medvault_claims",
      engine: "local",
      verified: true,
      createdAt: new Date().toISOString(),
    },
  ],
  requests: [
    {
      id: "REQ-2026-041",
      organization: "Northstar Fitness",
      type: "vaccinated",
      wallet: "0xVerifier000000000000000000000000000000",
      createdAt: new Date().toISOString(),
    },
  ],
  activity: [
    {
      id: "seed-activity-1",
      title: "Backend initialized",
      description: "MedVault local registry was restored with seed medical proof data.",
      badge: "System",
      createdAt: new Date().toISOString(),
    },
  ],
};

ensureDataFile();

function ensureDataFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultState, null, 2));
  }
}

function readState() {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function writeState(state) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
  return state;
}

function json(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1e6) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME_TYPES[ext] || "application/octet-stream";
  fs.readFile(filePath, (error, buffer) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": type });
    res.end(buffer);
  });
}

function serveStatic(res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(ROOT, safePath);
  if (!filePath.startsWith(ROOT)) {
    json(res, 403, { error: "Forbidden" });
    return;
  }
  sendFile(res, filePath);
}

function appendActivity(state, event) {
  state.activity.unshift({
    id: cryptoRandomId(),
    createdAt: new Date().toISOString(),
    ...event,
  });
  state.activity = state.activity.slice(0, 20);
}

function cryptoRandomId() {
  return `mv-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizeRecord(body) {
  return {
    id: String(body.id || cryptoRandomId()),
    name: String(body.name || "").trim(),
    dob: String(body.dob || "").trim(),
    vaccination: String(body.vaccination || "").trim(),
    note: String(body.note || "").trim(),
    fileName: String(body.fileName || "record.bin").trim(),
    wallet: String(body.wallet || "").trim(),
    cid: String(body.cid || "").trim(),
    digest: String(body.digest || "").trim(),
    keyHint: String(body.keyHint || "").trim(),
    iv: String(body.iv || "").trim(),
    cipherSize: Number(body.cipherSize || 0),
    encryptionMode: String(body.encryptionMode || "local").trim(),
    encryptedSymmetricKey: String(body.encryptedSymmetricKey || "").trim(),
    accessControl: Array.isArray(body.accessControl) ? body.accessControl : [],
    createdAt: String(body.createdAt || new Date().toISOString()),
    registryPayload: body.registryPayload || null,
  };
}

function sanitizeProof(body) {
  return {
    id: String(body.id || cryptoRandomId()),
    type: String(body.type || "").trim(),
    holder: String(body.holder || "").trim(),
    wallet: String(body.wallet || "").trim(),
    challengeId: String(body.challengeId || "").trim(),
    publicSignals: Array.isArray(body.publicSignals) ? body.publicSignals : [],
    proofHash: String(body.proofHash || "").trim(),
    proofBlob: String(body.proofBlob || "").trim(),
    circuit: String(body.circuit || "medvault_claims").trim(),
    engine: String(body.engine || "local").trim(),
    verified: Boolean(body.verified),
    createdAt: String(body.createdAt || new Date().toISOString()),
  };
}

function sanitizeRequest(body) {
  return {
    id: String(body.id || cryptoRandomId()),
    organization: String(body.organization || "Unnamed verifier").trim(),
    type: String(body.type || "").trim(),
    wallet: String(body.wallet || "demo-verifier").trim(),
    createdAt: String(body.createdAt || new Date().toISOString()),
  };
}

function summarizeState(state) {
  return {
    meta: state.meta,
    records: state.records,
    proofs: state.proofs,
    requests: state.requests,
    activity: state.activity,
  };
}

function findProofForRequest(state, requestId, type) {
  return state.proofs.find(
    (item) => item.type === type && (!requestId || item.challengeId === requestId)
  );
}

async function handleApi(req, res, pathname) {
  const state = readState();

  if (req.method === "GET" && pathname === "/api/health") {
    json(res, 200, { ok: true, app: "MedVault", network: state.meta.network });
    return;
  }

  if (req.method === "GET" && pathname === "/api/state") {
    json(res, 200, summarizeState(state));
    return;
  }

  if (req.method === "POST" && pathname === "/api/records") {
    const body = await parseBody(req);
    const record = sanitizeRecord(body);
    state.records.unshift(record);
    appendActivity(state, {
      title: "Encrypted record stored",
      description: `${record.fileName} prepared for registry sync.`,
      badge: "Registry",
    });
    writeState(state);
    json(res, 201, { record, state: summarizeState(state) });
    return;
  }

  if (req.method === "POST" && pathname === "/api/requests") {
    const body = await parseBody(req);
    const request = sanitizeRequest(body);
    state.requests.unshift(request);
    appendActivity(state, {
      title: "Verifier request created",
      description: `${request.organization} requested ${request.type}.`,
      badge: "Request",
    });
    writeState(state);
    json(res, 201, { request, state: summarizeState(state) });
    return;
  }

  if (req.method === "POST" && pathname === "/api/proofs") {
    const body = await parseBody(req);
    const proof = sanitizeProof(body);
    state.proofs.unshift(proof);
    appendActivity(state, {
      title: "Proof package stored",
      description: `${proof.holder} generated ${proof.type} with ${proof.engine}.`,
      badge: "Proof",
    });
    writeState(state);
    json(res, 201, { proof, state: summarizeState(state) });
    return;
  }

  if (req.method === "POST" && pathname === "/api/verify") {
    const body = await parseBody(req);
    const requestId = String(body.requestId || "").trim();
    const type = String(body.type || "").trim();
    const request = state.requests.find((item) => item.id === requestId) || null;
    const proof = findProofForRequest(state, requestId, type);

    if (!request) {
      json(res, 404, { error: "Request not found" });
      return;
    }

    if (!proof) {
      json(res, 404, { error: "Proof not found" });
      return;
    }

    const registryMatch = state.records.some((record) => record.wallet === proof.wallet);
    const challengeMatch = proof.challengeId === request.id;
    const contractVerdict = Boolean(proof.verified && registryMatch && challengeMatch);

    appendActivity(state, {
      title: contractVerdict ? "Verifier badge issued" : "Verification failed",
      description: `${request.organization} checked ${request.type} for ${request.id}.`,
      badge: contractVerdict ? "Verified" : "Failed",
    });
    writeState(state);
    json(res, 200, {
      request,
      proof,
      registryMatch,
      challengeMatch,
      contractVerdict,
      state: summarizeState(state),
    });
    return;
  }

  if (req.method === "POST" && pathname === "/api/reset") {
    writeState(structuredClone(defaultState));
    json(res, 200, { state: summarizeState(readState()) });
    return;
  }

  if (req.method === "GET" && pathname === "/api/export") {
    json(res, 200, {
      exportedAt: new Date().toISOString(),
      ...summarizeState(state),
    });
    return;
  }

  json(res, 404, { error: "API route not found" });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url.pathname);
      return;
    }
    serveStatic(res, url.pathname);
  } catch (error) {
    json(res, 500, { error: error.message || "Server error" });
  }
});

server.listen(PORT, () => {
  console.log(`MedVault server running at http://localhost:${PORT}`);
});
