// oxlint-disable effecttsgo/node-builtin-import -- A stranger's P-256 key, and the compressed form of a phone's.
import * as NodeCrypto from "node:crypto";

import { assert, it } from "vite-plus/test";

import { AES_128_GCM, readsAsSealKey, sealTo } from "./seal.ts";
import { openWith } from "./seal.testkit.ts";

const hex = (value: string) => new Uint8Array(Buffer.from(value.replaceAll(/\s/g, ""), "hex"));

// RFC 9180, A.3.1: DHKEM(P-256, HKDF-SHA256), HKDF-SHA256, AES-128-GCM, base mode.
const RFC = {
  info: hex("4f6465206f6e2061204772656369616e2055726e"),
  skEm: hex("4995788ef4b9d6132b249ce59a77281493eb39af373d236a1fe415cb0c2d7beb"),
  pkRm: hex(`04fe8c19ce0905191ebc298a9245792531f26f0cece2460639e8bc39cb7f70
    6a826a779b4cf969b8a0e539c7f62fb3d30ad6aa8f80e30f1d128aafd68a2ce72ea0`),
  skRm: hex("f3ce7fdae57e1a310d87f1ebbde6f328be0a99cdbcadf4d6589cf29de4b8ffd2"),
  enc: hex(`04a92719c6195d5085104f469a8b9814d5838ff72b60501e2c4466e5e67b325
    ac98536d7b61a1af4b78e5b7f951c0900be863c403ce65c9bfcb9382657222d18c4`),
  pt: hex("4265617574792069732074727574682c20747275746820626561757479"),
  aad: hex("436f756e742d30"),
  ct: hex(`5ad590bb8baa577f8619db35a36311226a896e7342a6d836d8b7bcd2f20b6c7f
    9076ac232e3ab2523f39513434`),
};

it("seals RFC 9180's test vector byte for byte", () => {
  const sealed = sealTo(RFC.pkRm, RFC.pt, {
    info: RFC.info,
    aad: RFC.aad,
    ephemeral: RFC.skEm,
    aead: AES_128_GCM,
  });
  assert.deepStrictEqual(sealed, Buffer.concat([RFC.enc, RFC.ct]));
});

it("derives what CryptoKit does on the phone's suite", () => {
  // Sealed on this Mac by CryptoKit's `HPKE.Sender` with `.P256_SHA256_AES_GCM_256`, info
  // `stemcells push v1`, to the RFC's recipient key: the phone's own suite and words.
  const fromCryptoKit = new Uint8Array(
    Buffer.from(
      "BKx2AAmT03nZ6MNKDsg1p9OR/Kf1EIuLX7CRdCY3JV+eH9QD1HEkrICA8nWf2l/0GO9aXe7Y23grpsbQ60Mwc1jbhUg/URyUlNHV3uWdJm7JLH+oeiFE/RuJQZbwoFvTee74qO7RqCBORovvhFC3/xi7",
      "base64",
    ),
  );
  assert.strictEqual(openWith(RFC.skRm, fromCryptoKit), '{"title":"CryptoKit to Node ✓"}');
});

it("seals each push under a fresh key, readable only with the phone's", () => {
  const words = new TextEncoder().encode("A Cell asks: deploy to production?");
  const first = sealTo(RFC.pkRm, words);
  const second = sealTo(RFC.pkRm, words);
  assert.notDeepEqual(first.subarray(0, 65), second.subarray(0, 65));
  assert.isFalse(Buffer.from(first).includes(Buffer.from("deploy")));
  assert.strictEqual(openWith(RFC.skRm, first), "A Cell asks: deploy to production?");
  const stranger = NodeCrypto.createECDH("prime256v1");
  stranger.generateKeys();
  assert.throws(() => openWith(new Uint8Array(stranger.getPrivateKey()), first));
});

it("takes an uncompressed P-256 point as a phone's key and nothing else", () => {
  assert.isTrue(readsAsSealKey(RFC.pkRm));
  assert.isFalse(readsAsSealKey(RFC.pkRm.subarray(0, 64)));
  const compressed = new Uint8Array(
    NodeCrypto.ECDH.convertKey(
      RFC.pkRm,
      "prime256v1",
      undefined,
      undefined,
      "compressed",
    ) as Buffer,
  );
  assert.isFalse(readsAsSealKey(compressed));
  const offCurve = RFC.pkRm.slice();
  offCurve[64] = (offCurve[64] ?? 0) ^ 1;
  assert.isFalse(readsAsSealKey(offCurve));
});
