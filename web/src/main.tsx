import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  Plus,
  Copy,
  Wallet,
  QrCode,
  Search,
  History,
  Settings2,
  ArrowUp,
  X,
  Eye,
  EyeOff,
  RefreshCw,
  Check,
  ChevronRight,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { StrKey } from "@stellar/stellar-sdk";
import { account, units } from "./chain";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/nunito/index.css";
import "./style.css";
const bridge = (window as any).Axo;
const store = localStorage;
const demo = !bridge;
const axo = account(
  demo
    ? crypto.getRandomValues(new Uint8Array(64))
    : Uint8Array.from(atob(bridge.seed()), (c) => c.charCodeAt(0)),
);
const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-5);
const face = <img src="./axo.svg" width="38" />;
const providers = ["codex", "claude"];
function App() {
  const [query, search] = useState("");
  const [id, setId] = useState<string>(demo ? "" : store.vault || "");
  const [tab, go] = useState("Wallet"),
    [sheet, open] = useState(""),
    [hidden, hide] = useState(false);
  const [busy, work] = useState(""),
    [error, warn] = useState(""),
    [amount, sum] = useState(""),
    [to, dest] = useState("");
  const [bal, setBal] = useState<number>(
    demo ? 1284.56 : Number(store.balance || 0),
  );
  const [items, setItems] = useState<string[][]>(
    JSON.parse(store.items || "[]"),
  );
  const [messages, chat] = useState<string[]>([]),
    [input, type] = useState(""),
    [access, allow] = useState(false);
  const [provider, choose] = useState("codex"),
    [stage, status] = useState(""),
    [code, enter] = useState("");
  useEffect(() => {
    if (id) refresh().catch(() => warn("Offline, showing saved balance"));
  }, []);
  const connected = bridge?.connected(provider);
  function modal(s: string) {
    warn("");
    open(s);
  }
  async function task(label: string, fn: () => Promise<void>) {
    if (busy) return;
    warn("");
    work(label);
    try {
      await fn();
    } catch (e) {
      warn(String(e).slice(0, 180));
    } finally {
      work("");
    }
  }
  async function refresh(v = id) {
    const b = await axo.balance(v);
    store.balance = b;
    setBal(b);
  }
  function record(label: string, n: string, hash: string) {
    const next = [[label, n, hash, new Date().toLocaleString()], ...items];
    store.items = JSON.stringify(next);
    setItems(next);
  }
  function fund() {
    task(id ? "Adding 100 XLM…" : "Creating your vault…", async () => {
      if (demo) throw Error("Install the Android app to use Testnet.");
      let v = id;
      if (!v) {
        v = await axo.deploy(
          new Uint8Array(await (await fetch("./axo.wasm")).arrayBuffer()),
        );
        if (!StrKey.isValidContract(v)) throw Error("Invalid vault");
        store.vault = v;
        setId(v);
      }
      work("Funding vault…");
      const r = await axo.fund(v);
      record("Testnet faucet", "+100", r.hash);
      modal("");
      await refresh(v);
    });
  }
  function review() {
    try {
      if (!id) throw Error("Add test funds first.");
      if (!StrKey.isValidEd25519PublicKey(to) && !StrKey.isValidContract(to))
        throw Error("Check the Stellar address.");
      if (to === id || units(amount) > BigInt(Math.round(bal * 1e7)))
        throw Error("Check recipient and balance.");
      modal("Review transfer");
    } catch (e) {
      warn(String(e));
    }
  }
  function send() {
    task("Signing & submitting…", async () => {
      const r = await axo.send(id, to, amount);
      record("Sent to " + short(to), "−" + amount, r.hash);
      sum("");
      dest("");
      modal("Sent");
      await refresh();
    });
  }
  (window as any).eventAxo = (e: any) => {
    if (e.reply) {
      work("");
      const m = e.reply.match(/^PAY (\d+(?:\.\d+)?) ([CG][A-Z2-7]{55})$/m);
      chat((old) => [
        ...old,
        m ? "Check the details before signing." : e.reply,
      ]);
      if (m && access) {
        sum(m[1]);
        dest(m[2]);
        modal("Send");
      }
    } else {
      if (e.stage === "done") {
        allow(false);
        chat([]);
      }
      status(
        e.stage === "done"
          ? ""
          : e.stage === "error"
            ? "Connection failed. Try again."
            : e.stage === "device"
              ? "Device code " + e.code
              : e.stage,
      );
      if (e.stage === "error") {
        work("");
        warn("Provider error. Check sign-in and network.");
      }
      if (e.stage === "done") modal("");
    }
  };
  function ask() {
    if (!input.trim() || busy) return;
    if (!connected) {
      modal("AI accounts");
      return;
    }
    const history = messages
      .slice(-6)
      .map((m, i) => (i % 2 ? "Assistant: " : "User: ") + m)
      .join("\n");
    chat([...messages, input]);
    type("");
    work("Thinking…");
    bridge.action(
      provider,
      "ask",
      "You are Axo on Stellar Testnet. No tools or filesystem. Never request secrets. Never claim payments executed. " +
        (access
          ? "Balance " +
            bal +
            " XLM, address " +
            id +
            ". On explicit transfer request output only PAY <decimal amount> <full Stellar address>."
          : "No wallet permission. Answer general questions only.") +
        "\n" +
        history +
        "\nUser: " +
        input,
    );
  }
  useEffect(() => {
    window.scrollTo(0, 0);
    search("");
  }, [tab]);
  const rows = items
    .filter(
      (row) =>
        tab !== "Activity" ||
        row.join(" ").toLowerCase().includes(query.trim().toLowerCase()),
    )
    .map(([label, n, h, date]) => (
      <button
        className="row transfer"
        key={h}
        onClick={() =>
          navigator.clipboard
            .writeText(h)
            .then(() => warn("Transaction hash copied"))
        }
      >
        <div className="direction">
          {n.startsWith("+") ? <ArrowDownLeft /> : <ArrowUpRight />}
        </div>
        <span>
          {label}
          <small>{date}</small>
        </span>
        {hidden ? "Hidden" : n + " XLM"}
      </button>
    ));
  const settings = (
    <>
      {providers.map((p, i) => (
        <button
          disabled={!!busy}
          className="row"
          key={p}
          onClick={() => {
            if (p !== provider) {
              chat([]);
              allow(false);
            }
            choose(p);
            status("");
            modal("AI accounts");
          }}
        >
          {i ? "Claude" : "ChatGPT"}
          <small>{bridge?.connected(p) ? "Connected" : "Connect"}</small>
          <ChevronRight />
        </button>
      ))}
    </>
  );
  return (
    <main>
      <header>
        <strong>{face}axo</strong>
        <small className="network">
          <img src="./stellar.svg" alt="Stellar" /> Testnet
        </small>
        <button aria-label="Settings" onClick={() => go("Settings")}>
          <Settings2 />
        </button>
      </header>
      <section key={tab}>
        {tab === "Wallet" ? (
          <>
            <article>
              <div>
                Total balance{" "}
                <button
                  aria-label="Toggle balance"
                  onClick={() => hide(!hidden)}
                >
                  {hidden ? <EyeOff /> : <Eye />}
                </button>
              </div>
              <h1
                style={{
                  fontSize:
                    !hidden &&
                    bal.toLocaleString("en-US", { maximumFractionDigits: 7 })
                      .length > 10
                      ? "6.3vw"
                      : undefined,
                }}
              >
                {hidden
                  ? "Hidden"
                  : bal.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 7,
                    })}{" "}
                <em>XLM</em>
              </h1>
              <button onClick={() => modal("Receive")}>
                {id ? short(id) : demo ? "Preview wallet" : "Set up vault"}{" "}
                <ChevronRight size={16} />
              </button>
              <footer>
                <ShieldCheck size={16} /> ML-DSA-44{" "}
                <button
                  aria-label="Receive with QR"
                  onClick={() => modal("Receive")}
                >
                  <QrCode size={22} />
                </button>
              </footer>
            </article>
            <div className="actions">
              {[ArrowUpRight, ArrowDownLeft, Plus].map((Icon, i) => (
                <button
                  key={i}
                  onClick={() => modal(["Send", "Receive", "Add funds"][i])}
                >
                  <span>
                    <Icon />
                  </span>
                  {["Send", "Receive", "Add funds"][i]}
                </button>
              ))}
            </div>
            <button className="ask" onClick={() => go("Axo AI")}>
              {face}
              <span>
                Ask Axo<small>Chat with your AI account</small>
              </span>
              <ChevronRight />
            </button>
            <h3>
              Balance
              <button
                aria-label="Refresh"
                disabled={!id || !!busy}
                onClick={() => task("Refreshing…", () => refresh())}
              >
                <RefreshCw size={18} />
              </button>
            </h3>
            <button className="row asset" onClick={() => modal("Receive")}>
              <b className="stellar">
                <img src="./stellar.svg" alt="" />
              </b>
              <span>
                Stellar<small>XLM</small>
              </span>
              {hidden
                ? "Hidden"
                : bal.toLocaleString("en-US", { maximumFractionDigits: 7 }) +
                  " XLM"}
            </button>
            <h3>
              Recent activity
              <button className="all" onClick={() => go("Activity")}>
                View all <ChevronRight size={15} />
              </button>
            </h3>
            {rows.slice(0, 2)}
          </>
        ) : tab === "Activity" ? (
          <>
            <h2>Activity</h2>
            <label className="search">
              <Search size={20} />
              <input
                placeholder="Search transfers"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <p>Saved on this device. Tap to copy the transaction hash.</p>
            {query && !rows.length && <p>No matching transfers</p>}
            {rows}
          </>
        ) : tab === "Settings" ? (
          <>
            <h2>Settings</h2>
            <h3>AI accounts</h3>
            {settings}
            <h3>Security</h3>
            <p>
              ML-DSA-44 vault. Testnet only. Your keys stay on this device.
              Uninstalling removes access. No recovery or real assets.
            </p>
            <p>
              Linux clients share the app sandbox. Only connect providers you
              trust.
            </p>
          </>
        ) : (
          <>
            {!messages.length && (
              <div className="welcome">
                {face}
                <h2>Ask Axo</h2>
              </div>
            )}
            <button
              className="row"
              disabled={!!busy}
              onClick={() => modal("AI accounts")}
            >
              {provider === "codex" ? "ChatGPT" : "Claude"}{" "}
              <small>{connected ? "Connected" : "Connect"}</small>
              <ChevronRight />
            </button>
            <button
              disabled={!!busy}
              className="row"
              onClick={() => {
                allow(!access);
                chat([]);
              }}
            >
              <span>
                Wallet access
                <small>Read balance and address, draft payments</small>
              </span>
              <b className={access ? "on switch" : "switch"}>
                {access ? "On" : "Off"}
              </b>
            </button>
            <p>
              You review every payment. Changing access clears this chat. Never
              share private keys.
            </p>
            {!messages.length && (
              <div className="prompts">
                {["How does this vault work?", "Help me send XLM"].map((q) => (
                  <button key={q} onClick={() => type(q)}>
                    {q}
                    <ArrowUpRight size={17} />
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <div className={"bubble b" + (i % 2)} key={i}>
                {m}
              </div>
            ))}
            <div className="compose">
              <input
                value={input}
                placeholder="Ask Axo anything"
                onChange={(e) => type(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && ask()}
              />
              <button disabled={!!busy} onClick={ask}>
                <ArrowUp />
              </button>
            </div>
          </>
        )}
        {!items.length && ["Wallet", "Activity"].includes(tab) && (
          <p>No transfers yet</p>
        )}
      </section>
      <nav>
        {[Wallet, null, History].map((Icon, i) => {
          const name = ["Wallet", "Axo AI", "Activity"][i];
          return (
            <button
              key={name}
              className={tab === name ? "active" : ""}
              onClick={() => {
                warn("");
                go(name);
              }}
            >
              {Icon ? <Icon /> : face}
              {name}
            </button>
          );
        })}
      </nav>
      {sheet && (
        <aside onClick={() => !busy && modal("")}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>
              {sheet}
              <button disabled={!!busy} onClick={() => modal("")}>
                <X />
              </button>
            </h2>
            {sheet === "AI accounts" ? (
              <>
                {settings}
                <p>
                  {provider === "codex" ? "ChatGPT via Codex" : "Claude Code"}.
                  Alpine Linux downloads on first use. Requires an eligible
                  subscription. Prompts go to the selected provider.
                </p>
                <p>{stage}</p>
                {stage === "url" ? (
                  <>
                    <input
                      placeholder="Authorization code"
                      value={code}
                      onChange={(e) => enter(e.target.value)}
                    />
                    <button
                      className="primary"
                      onClick={() => {
                        bridge.action(provider, "code", code);
                        enter("");
                      }}
                    >
                      Continue
                    </button>
                  </>
                ) : (
                  <button
                    className="primary"
                    onClick={() =>
                      bridge
                        ? bridge.action(
                            provider,
                            connected ? "logout" : "login",
                            "",
                          )
                        : warn("Android required")
                    }
                  >
                    {connected ? "Disconnect" : "Sign in to"}{" "}
                    {provider === "codex" ? "ChatGPT" : "Claude"}
                  </button>
                )}
              </>
            ) : sheet === "Sent" ? (
              <>
                <Check /> Transfer confirmed
              </>
            ) : sheet === "Add funds" || !id ? (
              <>
                <p>
                  {id
                    ? "Move 100 test XLM from your fee account."
                    : "Create a post-quantum vault and deposit 100 test XLM. This can take a minute. No real funds."}
                </p>
                <button className="primary" disabled={!!busy} onClick={fund}>
                  {id ? "Add 100 XLM" : "Create & fund vault"}
                </button>
              </>
            ) : sheet === "Receive" ? (
              <>
                <QRCodeSVG value={id} marginSize={3} size={200} />
                <p>Stellar Testnet. XLM via contract transfer</p>
                <p>{id}</p>
                <button
                  className="primary"
                  onClick={() =>
                    navigator.clipboard.writeText(id).then(() => warn("Copied"))
                  }
                >
                  <Copy /> Copy address
                </button>
              </>
            ) : sheet === "Send" ? (
              <>
                <input
                  placeholder="Recipient (G or C address)"
                  value={to}
                  onChange={(e) => dest(e.target.value.trim())}
                />
                <input
                  placeholder="Amount in XLM"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => sum(e.target.value.replace(",", "."))}
                />
                <button className="primary" onClick={review}>
                  Review transfer
                </button>
              </>
            ) : (
              <>
                <h2>{amount} XLM</h2>
                <p>To {to}</p>
                <p>
                  Stellar Testnet. Fee paid separately by your test account.
                </p>
                <button disabled={!!busy} className="primary" onClick={send}>
                  Sign & send
                </button>
              </>
            )}
          </div>
        </aside>
      )}
      {(busy || error) && (
        <button className="notice" onClick={() => warn("")}>
          {busy || error}
        </button>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
