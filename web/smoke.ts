import { account } from "./src/chain.ts";
import { readFileSync } from "node:fs";
const a = account(crypto.getRandomValues(new Uint8Array(64)));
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
