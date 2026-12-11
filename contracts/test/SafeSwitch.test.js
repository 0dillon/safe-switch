const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

const INTERVAL = 100;
const GRACE = 50;
const ONE = ethers.parseEther("1");
const HASH = ethers.sha256(ethers.toUtf8Bytes("capsule"));
const [ACTIVE, GRACE_PERIOD, UNLOCKED, CANCELLED] = [0n, 1n, 2n, 3n];

async function fixture() {
  const [owner, wife, mum, stranger] = await ethers.getSigners();
  const vault = await ethers.deployContract("SafeSwitch");
  const deed = await ethers.deployContract("DemoDeed");
  await vault.createVault("Tunde's Family Vault", INTERVAL, GRACE, { value: ONE });
  await vault.addEnvelope(1, "Wife", wife.address, 4000, HASH, "cap-wife");
  await vault.addEnvelope(1, "Mum", mum.address, 6000, HASH, "cap-mum");
  await deed.mintDeed(owner.address, "Plot 42 Lekki Phase 1 Land Deed", "Land", "LK-042");
  await deed.approve(vault.target, 1);
  await vault.depositNFT(1, 0, deed.target, 1);
  return { vault, deed, owner, wife, mum, stranger };
}

const unlock = () => time.increase(INTERVAL + GRACE + 1);

describe("SafeSwitch", () => {
  it("1. creates a vault with two envelopes and a locked deed", async () => {
    const { vault, deed } = await loadFixture(fixture);
    expect(await vault.getEnvelopeCount(1)).to.equal(2);
    expect((await vault.getVault(1)).balance).to.equal(ONE);
    expect((await vault.getEnvelope(1, 0)).nfts.length).to.equal(1);
    expect(await deed.ownerOf(1)).to.equal(vault.target);
    expect((await deed.getDeed(1)).referenceId).to.equal("LK-042");
  });

  it("2. rejects a claim while ACTIVE", async () => {
    const { vault, wife } = await loadFixture(fixture);
    expect(await vault.getVaultState(1)).to.equal(ACTIVE);
    await expect(vault.connect(wife).claimEnvelope(1, 0)).to.be.revertedWith("Vault is still locked");
  });

  it("3. rejects a claim in GRACE_PERIOD and check-in resets to ACTIVE", async () => {
    const { vault, wife } = await loadFixture(fixture);
    await time.increase(INTERVAL + 1);
    expect(await vault.getVaultState(1)).to.equal(GRACE_PERIOD);
    await expect(vault.connect(wife).claimEnvelope(1, 0)).to.be.revertedWith("Vault is still locked");
    await vault.checkIn(1);
    expect(await vault.getVaultState(1)).to.equal(ACTIVE);
  });

  it("4. releases exact shares and the deed once UNLOCKED", async () => {
    const { vault, deed, wife, mum } = await loadFixture(fixture);
    await unlock();
    expect(await vault.getVaultState(1)).to.equal(UNLOCKED);
    expect(await vault.isUnlocked(1)).to.equal(true);
    await expect(vault.connect(wife).claimEnvelope(1, 0)).to.changeEtherBalance(wife, (ONE * 4n) / 10n);
    expect(await deed.ownerOf(1)).to.equal(wife.address);
    await expect(vault.connect(mum).claimEnvelope(1, 1)).to.changeEtherBalance(mum, (ONE * 6n) / 10n);
    expect((await vault.getVault(1)).balance).to.equal(0);
  });

  it("5. cancel before unlock returns the ETH and NFT", async () => {
    const { vault, deed, owner } = await loadFixture(fixture);
    await expect(vault.cancelVault(1)).to.changeEtherBalance(owner, ONE);
    expect(await deed.ownerOf(1)).to.equal(owner.address);
    expect(await vault.getVaultState(1)).to.equal(CANCELLED);
    await expect(vault.cancelVault(1)).to.be.revertedWith("Vault cancelled");
  });

  it("6. only the beneficiary can claim, and only once", async () => {
    const { vault, wife, stranger } = await loadFixture(fixture);
    await unlock();
    await expect(vault.connect(stranger).claimEnvelope(1, 0)).to.be.revertedWith("Not beneficiary");
    await vault.connect(wife).claimEnvelope(1, 0);
    await expect(vault.connect(wife).claimEnvelope(1, 0)).to.be.revertedWith("Already claimed");
    await expect(vault.cancelVault(1)).to.be.revertedWith("Distribution started");
  });

  it("7. an unlocked vault cannot be re-locked by the owner", async () => {
    const { vault, wife } = await loadFixture(fixture);
    await unlock();
    const gone = "Vault already unlocked";
    await expect(vault.checkIn(1)).to.be.revertedWith(gone);
    await expect(vault.depositETH(1, { value: 1n })).to.be.revertedWith(gone);
    await expect(vault.addEnvelope(1, "Late", wife.address, 0, HASH, "x")).to.be.revertedWith(gone);
    await expect(vault.setTimers(1, 1000, 1000)).to.be.revertedWith(gone);
  });

  it("8. guards ownership, share totals, zero timers and stray NFTs", async () => {
    const { vault, deed, owner, wife, stranger } = await loadFixture(fixture);
    await expect(vault.connect(stranger).checkIn(1)).to.be.revertedWith("Not vault owner");
    await expect(vault.connect(stranger).cancelVault(1)).to.be.revertedWith("Not vault owner");
    await expect(vault.addEnvelope(1, "Extra", wife.address, 1, HASH, "x")).to.be.revertedWith("Shares exceed 100%");
    await expect(vault.createVault("bad", 0, GRACE)).to.be.revertedWith("Zero timer");
    await deed.mintDeed(owner.address, "Car", "Vehicle", "V1");
    await expect(
      deed["safeTransferFrom(address,address,uint256)"](owner.address, vault.target, 2),
    ).to.be.revertedWith("Use depositNFT");
  });

  it("9. setTimers switches an active vault to a short demo countdown", async () => {
    const { vault } = await loadFixture(fixture);
    await vault.setTimers(1, 20, 15);
    await time.increase(36);
    expect(await vault.getVaultState(1)).to.equal(UNLOCKED);
  });
});
