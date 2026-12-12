// oxlint-disable effecttsgo/node-builtin-import -- The phone's side of HPKE, rebuilt from node:crypto's ECDH and AES-GCM.
import * as NodeCrypto from "node:crypto";

import { AES_256_GCM, keyScheduleOf, SEAL_INFO } from "./seal.ts";

/** A phone's key pair, as the app makes one: the private half stays with the test. */
export function phoneKey(): { readonly privateKey: Uint8Array; readonly publicKey: Uint8Array } {
  const ecdh = NodeCrypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    privateKey: new Uint8Array(ecdh.getPrivateKey()),
    publicKey: new Uint8Array(ecdh.getPublicKey(null, "uncompressed")),
  };
}

/** What the phone's extension does with a sealed push: CryptoKit's `HPKE.Recipient`, in node. */
export function openWith(privateKey: Uint8Array, sealed: Uint8Array): string {
  const ecdh = NodeCrypto.createECDH("prime256v1");
  ecdh.setPrivateKey(privateKey);
  const enc = sealed.subarray(0, 65);
  const body = sealed.subarray(65, -16);
  const { key, nonce } = keyScheduleOf({
    dh: new Uint8Array(ecdh.computeSecret(enc)),
    enc,
    recipient: new Uint8Array(ecdh.getPublicKey(null, "uncompressed")),
    info: SEAL_INFO,
    aead: AES_256_GCM,
  });
  const decipher = NodeCrypto.createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(sealed.subarray(-16));
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
