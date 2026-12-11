require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const key = process.env.DEPLOYER_PRIVATE_KEY;

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun" },
  },
  networks: {
    // `HH_BLOCK_MS=1000 npm run node` mines on a timer, like a real chain, for local UI testing.
    hardhat: process.env.HH_BLOCK_MS ? { mining: { auto: true, interval: Number(process.env.HH_BLOCK_MS) } } : {},
    baseSepolia: {
      url: process.env.BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org",
      chainId: 84532,
      accounts: key ? [key] : [],
    },
  },
  sourcify: { enabled: true },
  etherscan: { enabled: false },
};
