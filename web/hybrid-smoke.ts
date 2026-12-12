// Synthetic ES256 authenticator for the Testnet contract. No production secrets.
import { account } from "./src/chain.ts";
import { hash, Keypair } from "@stellar/stellar-sdk";
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const fee = Keypair.random();
const pq = ml_dsa44.keygen();
const pair = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const point = pair.publicKey
  .export({ format: "der", type: "spki" })
  .subarray(-65);
const wasm = readFileSync("public/hybrid.wasm");
let fault = "";
const wallet = account({
  payer: fee.publicKey(),
  pq: pq.publicKey,
  loadCode: async (hybrid) => {
    assert.ok(hybrid);
    return wasm;
  },
  sign: async (kind, raw) =>
    kind === "fee" ? fee.sign(hash(raw)) : ml_dsa44.sign(raw, pq.secretKey),
  prove: async (key, msg) => {
    assert.ok(point.equals(key));
    const auth = Buffer.concat([
      hash("axowallet.xyz"),
      Buffer.from([fault === "uv" ? 1 : 5, 0, 0, 0, 0]),
    ]);
    const client = Buffer.from(
      JSON.stringify({
        type: "webauthn.get",
        challenge: Buffer.from(hash(msg)).toString("base64url"),
        origin:
          fault === "origin"
            ? "https://invalid.example"
            : "android:apk-key-hash:p2Um_BntSwHvle00zLFM1xit6g3ueQKZW-JXPgiw7k8",
        crossOrigin: false,
      }),
    );
    const proof = sign("sha256", Buffer.concat([auth, hash(client)]), {
      key: pair.privateKey,
      dsaEncoding: "ieee-p1363",
    });
    const order = BigInt(
      "0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551",
    );
    const s = BigInt("0x" + proof.subarray(32).toString("hex"));
    if (s > order / 2n)
      proof.set(
        Buffer.from((order - s).toString(16).padStart(64, "0"), "hex"),
        32,
      );
    if (fault === "signature") proof[2] ^= 1;
    return [auth, client, proof];
  },
});
const id = await wallet.deploy(wasm, point);
console.log("Hybrid", id);
await wallet.fund(id);
for (const mode of ["signature", "ml", "uv", "origin"]) {
  fault = mode;
  await assert.rejects(
    wallet.send(id, wallet.payer, "1", mode === "ml"),
    /Crypto|WasmVm|InvalidAction|UnreachableCodeReached|trap/i,
  );
  console.log("Rejected", mode);
}
fault = "";
console.log("Confirmed", await wallet.send(id, wallet.payer, "1"));
assert.equal(await wallet.balance(id), 99);
console.log("99 XLM");
