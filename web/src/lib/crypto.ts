/** Client-side capsule encryption using only the Web Crypto API. */
export type MediaPart = { name: string; type: string; data: string };
export type CapsuleContent = { letter?: string; audio?: MediaPart; video?: MediaPart; document?: MediaPart };

const ITERATIONS = 600_000;
const enc = new TextEncoder();

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function blobToPart(blob: Blob, name: string): Promise<MediaPart> {
  return { name, type: blob.type, data: toB64(new Uint8Array(await blob.arrayBuffer())) };
}

export const partToBlob = (p: MediaPart) => new Blob([fromB64(p.data)], { type: p.type });

export async function sha256Hex(text: string): Promise<`0x${string}`> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  return `0x${Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Returns the exact string to store; its SHA-256 is what gets anchored onchain. */
export async function sealCapsule(content: CapsuleContent, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(content)));
  return JSON.stringify({
    v: 1,
    cipher: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iterations: ITERATIONS,
    salt: toB64(salt),
    iv: toB64(iv),
    data: toB64(new Uint8Array(cipher)),
  });
}

export async function openCapsule(capsule: string, passphrase: string): Promise<CapsuleContent> {
  const c = JSON.parse(capsule);
  const key = await deriveKey(passphrase, fromB64(c.salt), c.iterations);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(c.iv) }, key, fromB64(c.data));
  return JSON.parse(new TextDecoder().decode(plain));
}
