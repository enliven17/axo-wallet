import { account } from "./src/chain.ts";
import { readFileSync } from "node:fs";
import { Keypair, hash } from "@stellar/stellar-sdk";
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
const fee = Keypair.random();
const pq = ml_dsa44.keygen();
const a = account({
  payer: fee.publicKey(),
  pq: pq.publicKey,
  loadCode: async () => readFileSync("public/axo.wasm"),
  sign: async (kind, raw) =>
    kind === "fee" ? fee.sign(hash(raw)) : ml_dsa44.sign(raw, pq.secretKey),
});
const id = await a.deploy(readFileSync("public/axo.wasm"));
console.log(id);
await a.fund(id);
console.log(await a.balance(id));
try {
  await a.send(id, a.payer, "1", true);
  throw Error("accepted forgery");
} catch (e) {
  if (!String(e).includes("Crypto")) throw e;
  console.log("Invalid signature rejected");
}
console.log(await a.send(id, a.payer, "1"));
if ((await a.balance(id)) !== 99) throw Error("Unexpected balance");
