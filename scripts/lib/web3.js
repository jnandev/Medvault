const CHAIN_LABELS = {
  "0x44d": "Polygon zkEVM",
  "0x5a2": "Polygon zkEVM Testnet",
};

export async function connectWallet() {
  if (!window.ethereum?.request) {
    return {
      walletAddress: "0x9A7d0000DemoWallet000000000000000000000000",
      chainId: "demo",
      providerMode: "demo",
    };
  }

  const [walletAddress] = await window.ethereum.request({ method: "eth_requestAccounts" });
  const chainId = await window.ethereum.request({ method: "eth_chainId" });

  return {
    walletAddress: walletAddress || "",
    chainId: chainId || "",
    providerMode: "injected",
  };
}

export function hydrateWallet() {
  if (!window.ethereum?.selectedAddress) {
    return null;
  }

  return {
    walletAddress: window.ethereum.selectedAddress,
    chainId: window.ethereum.chainId || "",
    providerMode: "injected",
  };
}

export function subscribeWalletChanges(onChange) {
  if (!window.ethereum?.on) {
    return;
  }

  window.ethereum.on("accountsChanged", (accounts) => {
    onChange({
      walletAddress: accounts[0] || "",
      chainId: window.ethereum.chainId || "",
      providerMode: "injected",
    });
  });

  window.ethereum.on("chainChanged", (chainId) => {
    onChange({
      walletAddress: window.ethereum.selectedAddress || "",
      chainId,
      providerMode: "injected",
    });
  });
}

export function getChainLabel(chainId) {
  if (!chainId || chainId === "demo") {
    return "Polygon zkEVM demo";
  }

  return CHAIN_LABELS[chainId] || `Chain ${chainId}`;
}
