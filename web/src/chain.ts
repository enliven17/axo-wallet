import {
  Address,
  Asset,
  Contract,
  hash,
  nativeToScVal,
  Networks,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";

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
export function account(keys: {
  payer: string;
  pq: Uint8Array;
  expected?: string;
  prove?: (publicKey: Uint8Array, msg: Uint8Array) => Promise<Uint8Array[]>;
  loadCode?: (hybrid: boolean) => Promise<Uint8Array>;
  sign: (kind: "fee" | "payment", raw: Uint8Array) => Promise<Uint8Array>;
}) {
  const { payer, pq, expected } = keys;
  async function inspect(id: string) {
    const { entries } = await server.getLedgerEntries(
      new Contract(id).getFootprint(),
    );
    if (!entries.length) return null;
    const data = entries[0].val;
    if (
      data.type !== "contractData" ||
      data.contractData.val.type !== "scvContractInstance"
    )
      throw Error("Missing vault.");
    const instance = data.contractData.val.instance;
    const value = instance.storage?.find(
      (entry) => scValToNative(entry.key) === "key",
    )?.val;
    const key = value?.type === "scvBytes" && value.bytes.value;
    const pk = instance.storage?.find(
      (entry) => scValToNative(entry.key) === "passkey",
    )?.val;
    const point = pk?.type === "scvBytes" ? pk.bytes.value : undefined;
    if (pk && (!point || point.length !== 65 || point[0] !== 4))
      throw Error("Invalid passkey.");
    const wasm = keys.loadCode
      ? await keys.loadCode(!!point)
      : new Uint8Array(
          await (
            await fetch(point ? "./hybrid.wasm" : "./axo.wasm")
          ).arrayBuffer(),
        );
    const code =
      instance.executable.type === "contractExecutableWasm" &&
      instance.executable.wasmHash.value;
    if (
      !key ||
      key.length !== pq.length ||
      !pq.every((v, i) => v === key[i]) ||
      !code ||
      !hash(wasm).every((v, i) => v === code[i])
    )
      throw Error("Vault verification failed.");
    return { point };
  }
  async function discover() {
    return expected && (await inspect(expected)) ? expected : "";
  }
  async function run(op: xdr.Operation, read = false) {
    const tx = new TransactionBuilder(await server.getAccount(payer), {
      fee: "1000",
      networkPassphrase,
    })
      .addOperation(op)
      .setTimeout(90)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim))
      throw Error("error" in sim ? sim.error : "Restore required");
    if (read) return scValToNative(sim.result!.retval);
    const prepared = rpc.assembleTransaction(tx, sim).build();
    const signature = await keys.sign("fee", prepared.signatureBase());
    prepared.addSignature(payer, btoa(String.fromCharCode(...signature)));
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
    payer,
    discover,
    async protection(id: string) {
      const state = await inspect(id);
      if (!state) throw Error("Vault unavailable.");
      return state.point;
    },
    async deploy(wasm: Uint8Array, point?: Uint8Array, progress = () => {}) {
      const existing = await discover();
      if (existing)
        throw Error("Vault already exists. Reopen Axo to recover it.");
      try {
        await server.getAccount(payer);
      } catch {
        await server.requestAirdrop(payer);
      }
      progress();
      await run(Operation.uploadContractWasm({ wasm }));
      const r = await run(
        Operation.createCustomContract({
          address: new Address(payer),
          salt: new Uint8Array(32),
          wasmHash: hash(wasm),
          constructorArgs: [
            bytes(pq),
            addr(asset),
            ...(point ? [bytes(point)] : []),
          ],
        }),
      );
      return String(r.value);
    },
    async fund(id: string) {
      return run(
        new Contract(asset).call(
          "transfer",
          addr(payer),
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
      const state = await inspect(id);
      if (!state) throw Error("Vault unavailable.");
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
      const sig = await keys.sign("payment", msg);
      if (tamper) sig[0] ^= 1;
      const proof = state.point ? await keys.prove?.(state.point, msg) : [];
      if (!proof || (state.point && proof.length !== 3))
        throw Error("Passkey verification required.");
      return run(
        c.call(
          "send",
          addr(to),
          amount,
          expiry,
          bytes(sig),
          ...proof.map(bytes),
        ),
      );
    },
  };
}
