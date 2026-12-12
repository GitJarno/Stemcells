// oxlint-disable effecttsgo/node-builtin-import -- HPKE is built from node:crypto's ECDH, HMAC and AES-GCM; Effect's Crypto has none of the three.
/**
 * Seals a push so only the phone can read it: HPKE (RFC 9180) in base mode with
 * DHKEM(P-256, HKDF-SHA256), HKDF-SHA256 and AES-256-GCM, the suite CryptoKit's
 * `HPKE.Recipient` opens on the phone. The phone keeps the private key; this Mac
 * holds only its public key, and each push uses a fresh ephemeral key.
 */
import * as NodeCrypto from "node:crypto";

/** What the phone's extension passes as HPKE's `info`; a new layout gets a new one. */
export const SEAL_INFO = new TextEncoder().encode("stemcells push v1");

export interface Aead {
  readonly id: number;
  readonly cipher: "aes-128-gcm" | "aes-256-gcm";
  readonly keyLength: number;
}

export const AES_256_GCM: Aead = { id: 0x0002, cipher: "aes-256-gcm", keyLength: 32 };
/** Only RFC 9180's own test vectors use it. */
export const AES_128_GCM: Aead = { id: 0x0001, cipher: "aes-128-gcm", keyLength: 16 };

const KEM_ID = 0x0010;
const KDF_ID = 0x0001;
const HASH_LENGTH = 32;
const NONCE_LENGTH = 12;
/** An uncompressed P-256 point: 0x04, then x and y. */
const POINT_LENGTH = 65;
const text = (value: string) => new TextEncoder().encode(value);

const twoBytes = (value: number) => Uint8Array.of(value >> 8, value & 0xff);

const hmac = (key: Uint8Array, data: Uint8Array) =>
  new Uint8Array(NodeCrypto.createHmac("sha256", key).update(data).digest());

function expand(prk: Uint8Array, info: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let block = new Uint8Array(0);
  for (let filled = 0, counter = 1; filled < length; counter += 1) {
    block = hmac(prk, Buffer.concat([block, info, Uint8Array.of(counter)]));
    out.set(block.subarray(0, length - filled), filled);
    filled += block.length;
  }
  return out;
}

const labeledExtract = (suite: Uint8Array, salt: Uint8Array, label: string, ikm: Uint8Array) =>
  hmac(salt, Buffer.concat([text("HPKE-v1"), suite, text(label), ikm]));

const labeledExpand = (
  suite: Uint8Array,
  prk: Uint8Array,
  label: string,
  info: Uint8Array,
  length: number,
) =>
  expand(prk, Buffer.concat([twoBytes(length), text("HPKE-v1"), suite, text(label), info]), length);

/**
 * The AEAD key and base nonce both sides derive from a DH output: the KEM's
 * shared secret, then base mode's key schedule. Exported for the test kit's
 * opener, which must derive exactly what the phone does.
 */
export function keyScheduleOf(input: {
  readonly dh: Uint8Array;
  readonly enc: Uint8Array;
  readonly recipient: Uint8Array;
  readonly info: Uint8Array;
  readonly aead: Aead;
}): { readonly key: Uint8Array; readonly nonce: Uint8Array } {
  const kem = Buffer.concat([text("KEM"), twoBytes(KEM_ID)]);
  const empty = new Uint8Array(0);
  const eaePrk = labeledExtract(kem, empty, "eae_prk", input.dh);
  const shared = labeledExpand(
    kem,
    eaePrk,
    "shared_secret",
    Buffer.concat([input.enc, input.recipient]),
    HASH_LENGTH,
  );
  const suite = Buffer.concat([
    text("HPKE"),
    twoBytes(KEM_ID),
    twoBytes(KDF_ID),
    twoBytes(input.aead.id),
  ]);
  const context = Buffer.concat([
    Uint8Array.of(0x00),
    labeledExtract(suite, empty, "psk_id_hash", empty),
    labeledExtract(suite, empty, "info_hash", input.info),
  ]);
  const secret = labeledExtract(suite, shared, "secret", empty);
  return {
    key: labeledExpand(suite, secret, "key", context, input.aead.keyLength),
    nonce: labeledExpand(suite, secret, "base_nonce", context, NONCE_LENGTH),
  };
}

/** Whether `key` is an uncompressed point on P-256, the only public key a phone may give. */
export function readsAsSealKey(key: Uint8Array): boolean {
  if (key.length !== POINT_LENGTH || key[0] !== 0x04) return false;
  try {
    // node checks that a point is on the curve only when it uses it.
    const probe = NodeCrypto.createECDH("prime256v1");
    probe.generateKeys();
    probe.computeSecret(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * `plaintext` sealed to `recipient` (an uncompressed P-256 point): the
 * ephemeral public key followed by the ciphertext and its tag, one message at
 * sequence 0. `ephemeral` and `aead` are for RFC 9180's vectors only.
 */
export function sealTo(
  recipient: Uint8Array,
  plaintext: Uint8Array,
  options: {
    readonly info?: Uint8Array;
    readonly aad?: Uint8Array;
    readonly ephemeral?: Uint8Array;
    readonly aead?: Aead;
  } = {},
): Uint8Array {
  const aead = options.aead ?? AES_256_GCM;
  const ecdh = NodeCrypto.createECDH("prime256v1");
  if (options.ephemeral === undefined) ecdh.generateKeys();
  else ecdh.setPrivateKey(options.ephemeral);
  const enc = new Uint8Array(ecdh.getPublicKey(null, "uncompressed"));
  const dh = new Uint8Array(ecdh.computeSecret(recipient));
  const { key, nonce } = keyScheduleOf({
    dh,
    enc,
    recipient,
    info: options.info ?? SEAL_INFO,
    aead,
  });
  const cipher = NodeCrypto.createCipheriv(aead.cipher, key, nonce);
  if (options.aad !== undefined) cipher.setAAD(options.aad);
  return Buffer.concat([enc, cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
}
