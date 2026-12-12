import {
  Address,
  Asset,
  Contract,
  hash,
  Keypair,
  nativeToScVal,
  Networks,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";

const server = new rpc.Server("https://soroban-testnet.stellar.org");
const networkPassphrase = Networks.TESTNET;
const native = Asset.native();
const asset = native.contractId(networkPassphrase);
const addr = (s: string) => new Address(s).toScVal();
const bytes = (b: Uint8Array) => xdr.ScVal.scvBytes(b);
const integer = (n: bigint, type: "i128" | "u64" = "i128") =>
  nativeToScVal(n, { type });
export function units(s: string) {
  if (!/^\d{1,9}(\.\d{1,7})?$/.test(s))
    throw Error("Enter a positive XLM amount with up to 7 decimals.");
  const [a, b = ""] = s.split(".");
  const n = BigInt(a + b.padEnd(7, "0"));
  if (!n) throw Error("Enter an amount.");
  return n;
}
export function account(seed: Uint8Array) {
  const fee = Keypair.fromRawEd25519Seed(seed.slice(0, 32));
  const pq = ml_dsa44.keygen(seed.slice(32));
  async function run(op: xdr.Operation, read = false) {
    const tx = new TransactionBuilder(
      await server.getAccount(fee.publicKey()),
      { fee: "1000", networkPassphrase },
    )
      .addOperation(op)
      .setTimeout(90)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim))
      throw Error("error" in sim ? sim.error : "Restore required");
    if (read) return scValToNative(sim.result!.retval);
    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(fee);
    const result = await server.sendTransaction(prepared);
    if (result.status === "ERROR") throw Error("Rejected by Stellar");
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 1800));
      const receipt = await server.getTransaction(result.hash);
      if (receipt.status === "SUCCESS")
        return {
          hash: result.hash,
          value: receipt.returnValue && scValToNative(receipt.returnValue),
        };
      if (receipt.status === "FAILED") throw Error("Failed " + result.hash);
    }
    throw Error("Status unknown. Check " + result.hash);
  }
  return {
    payer: fee.publicKey(),
    async deploy(wasm: Uint8Array) {
      try {
        await server.getAccount(fee.publicKey());
      } catch {
        await server.requestAirdrop(fee.publicKey());
      }
      await run(Operation.uploadContractWasm({ wasm }));
      const r = await run(
        Operation.createCustomContract({
          address: new Address(fee.publicKey()),
          wasmHash: hash(wasm),
          constructorArgs: [bytes(pq.publicKey), addr(asset)],
        }),
      );
      return String(r.value);
    },
    async fund(id: string) {
      return run(
        new Contract(asset).call(
          "transfer",
          addr(fee.publicKey()),
          addr(id),
          integer(units("100")),
        ),
      );
    },
    async balance(id: string) {
      return (
        Number(await run(new Contract(asset).call("balance", addr(id)), true)) /
        1e7
      );
    },
    async send(id: string, to: string, s: string, tamper = false) {
      const c = new Contract(id);
      const amount = integer(units(s));
      const nonce = integer(await run(c.call("nonce"), true), "u64");
      const expiry = integer(
        BigInt(Math.floor(Date.now() / 1000) + 120),
        "u64",
      );
      const msg = xdr.ScVal.scvVec([
        bytes(hash(networkPassphrase)),
        addr(id),
        addr(to),
        amount,
        nonce,
        expiry,
      ]).toXDR();
      const sig = ml_dsa44.sign(msg, pq.secretKey);
      if (tamper) sig[0] ^= 1;
      return run(c.call("send", addr(to), amount, expiry, bytes(sig)));
    },
  };
}
