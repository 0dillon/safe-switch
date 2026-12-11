const { artifacts, run } = require("hardhat");
const writeContracts = require("./write-contracts");

async function main() {
  await run("compile");
  await writeContracts(artifacts);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
