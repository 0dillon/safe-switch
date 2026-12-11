const { ethers, artifacts, network } = require("hardhat");
const writeContracts = require("./write-contracts");

async function main() {
  if (!["baseSepolia", "localhost", "hardhat"].includes(network.name)) {
    throw new Error("SafeSwitch is testnet-only: deploy to baseSepolia or a local node.");
  }
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("Set DEPLOYER_PRIVATE_KEY in contracts/.env (a throwaway testnet key).");

  const addresses = {};
  for (const [key, name] of [["safeSwitch", "SafeSwitch"], ["demoDeed", "DemoDeed"]]) {
    const contract = await ethers.deployContract(name);
    await contract.waitForDeployment();
    addresses[key] = contract.target;
    console.log(`${name}: ${contract.target}`);
  }
  // Local addresses are throwaway, so they must not overwrite the Base Sepolia ones.
  if (network.name === "baseSepolia") await writeContracts(artifacts, addresses);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
