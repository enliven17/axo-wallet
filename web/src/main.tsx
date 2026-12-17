import { createRoot } from "react-dom/client";
import { Flow } from "./Flow";
import { useEffect, useRef, useState, type ReactNode } from "react";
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
  ChevronLeft,
  MessageSquare,
  Users,
  Pencil,
  LockKeyhole,
  Info,
  LoaderCircle,
  RotateCcw,
  SquarePen,
  ChevronDown,
  Link2,
  FileText,
  CircleAlert,
  Landmark,
  Fingerprint,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { StrKey } from "@stellar/stellar-sdk";
import { key, validContact, paymentRequest, type Contact } from "./contacts";
import { account, units } from "./chain";
import "@fontsource-variable/manrope/index.css";

import "./style.css";
const bridge = (window as any).Axo;
const store = localStorage;
const demo = !bridge;
const identity = bridge && JSON.parse(bridge.identity());
const decode = (value: string) =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
function credential(
  action: "create" | "prove" | "enable" | "disable",
  key?: Uint8Array,
): Promise<Uint8Array[]> {
  return new Promise((resolve, reject) => {
    const w = window as any;
    if (!bridge || w.axoCredential)
      return reject(Error("Passkey provider unavailable."));
    w.axoCredential = (parts: string[]) => {
      delete w.axoCredential;
      if (parts.length === (action === "prove" ? 3 : 1))
        resolve(parts.map(decode));
      else
        reject(
          Error(
            "Passkey cancelled or unavailable. Check your provider, screen lock and selected Axo passkey.",
          ),
        );
    };
    bridge.passkey(action, key ? btoa(String.fromCharCode(...key)) : "");
  });
}
const axo = account({
  prove: (key) => credential("prove", key),
  payer: demo ? "" : StrKey.encodeEd25519PublicKey(decode(identity.fee)),
  pq: demo ? new Uint8Array() : decode(identity.pq),
  expected: identity?.expected,
  sign(kind, raw) {
    return new Promise((resolve, reject) => {
      const w = window as any;
      if (!bridge || w.axoSigned) return reject(Error("Signer unavailable."));
      w.axoSigned = (sig: string) => {
        delete w.axoSigned;
        if (sig) resolve(decode(sig));
        else reject(Error("Signature declined or transaction invalid."));
      };
      bridge.sign(
        kind,
        btoa(Array.from(raw, (c) => String.fromCharCode(c)).join("")),
      );
    });
  },
});
const savedVault =
  identity?.vault ||
  (identity?.legacy &&
  StrKey.isValidContract(store.vault || "") &&
  bridge.register(store.vault)
    ? store.vault
    : "");

const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-5);
const face = <img src="./axo.svg" width="34" alt="" />;
const providers = ["codex", "claude"];
const names: Record<string, string> = { codex: "ChatGPT", claude: "Claude" };
const tabs = ["Wallet", "Activity", "Axo AI", "Contacts", "Settings"];
const money = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 7,
  });
const logo = (
  <span className="coin">
    <img src="./stellar.svg" alt="" />
  </span>
);
/** A payment draft lives in the conversation as an assistant turn; the marker keeps it apart from text. */
const DRAFT = "\u0001";
const SETUP = ["Requesting test XLM…", "Deploying vault…", "Depositing 100 XLM…"];
type Draft = { amount: string; to: string; name: string; hash?: string };
const readDraft = (m: string): Draft | null => (m.startsWith(DRAFT) ? JSON.parse(m.slice(1)) : null);
const asText = (m: string) => {
  const d = readDraft(m);
  return d ? `Drafted a payment of ${d.amount} XLM to ${d.name || d.to}${d.hash ? ", signed and sent" : ""}.` : m;
};

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Reveals a new reply a few words at a time so it can be read as it arrives; `after` (a draft card) follows once the text is done. */
function Typed({ text, live, after }: { text: string; live: boolean; after?: ReactNode }) {
  const words = text.split(/(\s+)/);
  const [n, setN] = useState(live && !calm ? 0 : words.length);
  useEffect(() => {
    if (n >= words.length) return;
    const t = setTimeout(() => {
      setN((v) => Math.min(words.length, v + 2));
      const log = document.querySelector(".thread");
      if (log) log.scrollTop = log.scrollHeight;
    }, 55);
    return () => clearTimeout(t);
  }, [n, words.length]);
  const done = n >= words.length;
  useEffect(() => {
    // the card lands after the text, so bring it fully into view once it is there
    if (done && after && live) setTimeout(() => document.querySelector(".thread")?.scrollTo({ top: 1e6, behavior: calm ? "auto" : "smooth" }), 60);
  }, [done]);
  return (
    <>
      {words.slice(0, n).map((w, k) => (/^\s+$/.test(w) ? w : <span key={k} className={live && !calm ? "w" : undefined}>{w}</span>))}
      {n >= words.length && after && <div className="arrive">{after}</div>}
    </>
  );
}

function App() {
  const [unlock, setUnlock] = useState(Boolean(bridge?.hasPasskey?.()));
  const [hybrid, setHybrid] = useState(false);
  const [point, setPoint] = useState<Uint8Array>();
  const [protection, protect] = useState<
    "checking" | "hybrid" | "standard" | "unknown"
  >("checking");
  const [filter, selectFilter] = useState("All");
  const [receipt, select] = useState<string[]>([]);

  const [syncing, sync] = useState(false);
  const [stale, offline] = useState(false);
  const [notice, notify] = useState("");
  const [auth, setAuth] = useState(false);
  const [origin, setOrigin] = useState("");

  const [accepted, accept] = useState(false);
  const [query, search] = useState("");
  const [id, setId] = useState<string>(savedVault);
  const [tab, setTab] = useState("Wallet"),
    [sheet, open] = useState(""),
    [hidden, hide] = useState(store.hide === "1");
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
  const [provider, choose] = useState<string>(store.provider || "codex"),
    [stage, status] = useState(""),
    [code, enter] = useState("");
  useEffect(() => {
    if (id) refresh();
    else if (!demo)
      axo
        .discover()
        .then((v) => {
          if (v && bridge.register(v)) {
            setId(v);
            refresh(v);
          }
        })
        .catch(() => offline(true));
  }, []);
  useEffect(() => {
    if (id)
      axo
        .protection(id)
        .then((key) => protect(key ? "hybrid" : "standard"))
        .catch(() => protect("unknown"));
  }, [id]);
  const connected = bridge?.connected(provider);
  const [contacts, setContacts] = useState<Contact[]>(() =>
    JSON.parse(store.contacts || "[]"),
  );
  const [editing, edit] = useState<Contact>();
  const [person, setPerson] = useState("");
  const [accountId, setAccountId] = useState("");
  const [contactSearch, find] = useState("");
  const [returnTo, returnAfter] = useState("");
  const recipient = contacts.find((c) => c.address === to);
  const feeContact = contacts.find((c) => c.address === axo.payer);
  function editContact(c?: Contact, from = "", prefill = "") {
    edit(c);
    setPerson(c?.name || "");
    setAccountId(c?.address || prefill);
    returnAfter(from);
    modal(c ? "Edit contact" : "New contact");
  }
  function saveContact(remove = false) {
    const clean = {
      name: person.trim().replace(/\s+/g, " "),
      address: accountId.trim(),
    };
    if (!remove) {
      const error = validContact(contacts, clean, id, editing);
      if (error) return warn(error);
    }
    const list = contacts.filter((c) => c !== editing);
    if (!remove) list.push(clean);
    list.sort((a, b) => a.name.localeCompare(b.name));
    try {
      store.contacts = JSON.stringify(list);
    } catch {
      return warn("Unable to save contacts. Check device storage.");
    }
    setContacts(list);
    find("");
    if (returnTo === "Send" && !remove) dest(clean.address);
    modal(returnTo);
    notify(remove ? "Contact deleted" : "Contact saved");
  }
  function useContact(c: Contact, pick: boolean) {
    if (!id) return setup();
    if (!pick) {
      sum("");
      setOrigin("");
    }
    dest(c.address);
    modal("Send");
  }
  function directory(pick = false) {
    const matches = contacts.filter(
      (c) =>
        key(c.name).includes(key(contactSearch)) ||
        c.address.includes(contactSearch.trim().toUpperCase()),
    );
    return (
      <>
        <label className="search">
          <Search />
          <input
            value={contactSearch}
            onChange={(e) => find(e.target.value)}
            placeholder="Search name or address"
          />
          {contactSearch && (
            <button aria-label="Clear search" onClick={() => find("")}>
              <X />
            </button>
          )}
        </label>
        <p>Saved on this device. Tap a name to send XLM.</p>
        {matches.length ? (
          <div className="group">
            {matches.map((c) => (
              <div className="person" key={c.address}>
                <button className="row" onClick={() => useContact(c, pick)}>
                  <span className="icon">{c.name[0].toUpperCase()}</span>
                  <span>
                    {c.name}
                    <small>{short(c.address)}</small>
                  </span>
                  {pick && <ChevronRight />}
                </button>
                {!pick && (
                  <button
                    aria-label={"Edit " + c.name}
                    onClick={() => editContact(c)}
                  >
                    <Pencil />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">
            <Users />
            <b>{contacts.length ? "No matches" : "No contacts yet"}</b>
            <small>
              {contacts.length
                ? "Try a different name or address."
                : "Save a name and Stellar address to use in payments and chat."}
            </small>
          </div>
        )}
        <button
          className="primary addPerson"
          onClick={() => editContact(undefined, pick ? "Send" : "")}
        >
          <Plus />
          New contact
        </button>
      </>
    );
  }
  const [direction, move] = useState(1);
  const [transition, animate] = useState("");
  function go(next: string) {
    move(tabs.indexOf(next) > tabs.indexOf(tab) ? 1 : -1);
    setTab(next);
  }
  function modal(s: string) {
    warn("");
    notify("");
    if (
      !s &&
      sheet &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      animate("closing");
      return;
    }
    animate(sheet && s ? "changing" : "");
    open(s);
  }
  useEffect(() => {
    if (transition !== "closing") return;
    const timer = setTimeout(() => {
      open("");
      animate("");
    }, 200);
    return () => clearTimeout(timer);
  }, [transition]);
  async function task(label: string, fn: () => Promise<void>) {
    if (busy) return;
    warn("");
    work(label);
    try {
      await fn();
    } catch (e) {
      const detail = String(e).replace(/^Error: /, "");
      warn(
        detail.startsWith("Status unknown")
          ? detail + " Check before retrying."
          : detail.includes("Failed to fetch")
            ? "Connection lost. Check your balance before retrying."
            : detail.slice(0, 180),
      );
    } finally {
      work("");
    }
  }
  async function refresh(v = id) {
    if (syncing) return;
    sync(true);
    try {
      const b = await axo.balance(v);
      store.balance = b;
      setBal(b);
      offline(false);
    } catch {
      offline(true);
    } finally {
      sync(false);
    }
  }
  function record(label: string, n: string, hash: string, address = "") {
    const entry = [label, n, hash, new Date().toLocaleString(), address];
    select(entry);
    const next = [entry, ...items];
    store.items = JSON.stringify(next);
    setItems(next);
  }
  function fund() {
    task(id ? "Adding 100 XLM…" : "Creating your vault…", async () => {
      if (demo) throw Error("Install the Android app to use Testnet.");
      let v = id;
      if (!v) {
        let enrolled = point;
        const restored = await axo.discover();
        if (restored) {
          if (!bridge.register(restored))
            throw Error("Cannot save vault address.");
          setId(restored);
          await refresh(restored);
          modal("Vault security");
          return;
        }
        if (hybrid && !enrolled) {
          work("Create and verify your passkey");
          [enrolled] = await credential("create");
          setPoint(enrolled);
        }
        work(SETUP[0]);
        v = await axo.deploy(
          new Uint8Array(
            await (
              await fetch(enrolled ? "./hybrid.wasm" : "./axo.wasm")
            ).arrayBuffer(),
          ),
          enrolled,
          () => work(SETUP[1]),
        );
        if (!StrKey.isValidContract(v)) throw Error("Invalid vault");
        if (!bridge.register(v)) throw Error("Cannot save vault address.");
        setId(v);
      }
      work(id ? "Funding vault…" : SETUP[2]);
      const r = await axo.fund(v);
      record("Testnet deposit", "+100", r.hash, axo.payer);
      // once per install: a recipient the user owns, so a first chat payment needs no second wallet
      if (!store.feeContact)
        try {
          const own = { name: "My fee account", address: axo.payer };
          if (!validContact(contacts, own, v)) {
            const list = [...contacts, own].sort((a, b) => a.name.localeCompare(b.name));
            store.contacts = JSON.stringify(list);
            setContacts(list);
          }
          store.feeContact = "1";
        } catch {}
      modal("Funds added");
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
      warn(String(e).replace(/^Error: /, ""));
    }
  }
  function send() {
    task("Signing & submitting…", async () => {
      const r = await axo.send(id, to, amount);
      if (origin === "Axo AI")
        chat((old) => {
          const drafts = old.map(readDraft);
          let i = drafts.length - 1;
          while (i >= 0 && !(drafts[i] && !drafts[i]!.hash && drafts[i]!.to === to && drafts[i]!.amount === amount)) i--;
          return i < 0 ? old : old.map((m, j) => (j === i ? DRAFT + JSON.stringify({ ...readDraft(m)!, hash: r.hash }) : m));
        });
      record(
        "Sent to " + (recipient?.name || short(to)),
        "−" + amount,
        r.hash,
        to,
      );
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
        m
          ? access && id
            ? DRAFT + JSON.stringify({ amount: m[1], to: m[2], name: contacts.find((c) => c.address === m[2])?.name ?? "" })
            : "Enable wallet access to draft a payment."
          : e.reply,
      ]);
    } else {
      if (e.stage === "done" || e.stage === "error") setAuth(false);
      if (e.stage === "done") {
        enter("");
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
        if (busy === "Thinking…")
          chat((old) => [
            ...old,
            "I couldn’t reach the provider. Please try again.",
          ]);
        work("");
        warn("Provider error. Check sign-in and network.");
      }
      if (e.stage === "done" && sheet === "AI accounts") modal("");
    }
  };
  function ask() {
    if (!input.trim() || busy || auth) return;
    if (/S[A-Z2-7]{55}/i.test(input) || bridge?.sensitive(input)) {
      warn("Remove private keys or recovery words before sending.");
      return;
    }
    warn("");
    const request = paymentRequest(input);
    if (
      request &&
      !StrKey.isValidContract(request.recipient.toUpperCase()) &&
      !StrKey.isValidEd25519PublicKey(request.recipient.toUpperCase())
    ) {
      // local drafts send nothing to the provider, so wallet access is not needed
      if (!id) return setup();
      const c = contacts.find((c) => key(c.name) === request.recipient);
      const asked = input;
      type("");
      warn("");
      chat([...messages, asked]);
      work("Checking contacts…");
      // parsed on the device, so no provider sees the contact list
      setTimeout(() => {
        work("");
        let reply: string;
        if (!c) reply = `I couldn’t find a contact named “${request.recipient}”. Check the saved name in Contacts and ask again.`;
        else if (c.address === id) reply = "That contact is this wallet’s own address. Pick another recipient.";
        else if (units(request.amount) > BigInt(Math.round(bal * 1e7))) reply = `Your balance is ${money(bal)} XLM, which is not enough for ${request.amount} XLM.`;
        else if (stale) reply = "Refresh your balance on the Wallet tab first, then ask again.";
        else reply = DRAFT + JSON.stringify({ amount: request.amount, to: c.address, name: c.name });
        chat((old) => [...old, reply]);
      }, 700);
      return;
    }
    if (!connected) {
      modal("AI accounts");
      return;
    }
    const history = messages
      .slice(-6)
      .map((m, i) => (i % 2 ? "Assistant: " : "User: ") + asText(m))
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
  const sending = !!busy && busy !== "Thinking…";
  const name = names[provider];
  function back() {
    if (sending) return true;
    if (sheet) {
      modal(
        sheet === "Review transfer" || sheet === "Choose contact"
          ? "Send"
          : sheet === "Delete contact"
            ? "Edit contact"
            : sheet === "New contact"
              ? returnTo
              : "",
      );
      return true;
    }
    if (tab !== "Wallet") {
      go("Wallet");
      return true;
    }
    return false;
  }
  useEffect(() => {
    (window as any).axoBack = back;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") back();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  });
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 2300);
    return () => clearTimeout(timer);
  }, [notice]);
  // replies already on screen are not typed again when the chat remounts
  const seen = useRef(0);
  useEffect(() => {
    seen.current = messages.length;
  }, [messages]);
  useEffect(() => {
    const log = document.querySelector(".thread");
    if (log) log.scrollTop = messages.length ? log.scrollHeight : 0;
  }, [messages, tab, busy]);
  function reviewDraft(d: Draft) {
    if (units(d.amount) > BigInt(Math.round(bal * 1e7))) return warn("Check recipient and balance.");
    if (stale) return warn("Refresh the balance before sending.");
    setOrigin("Axo AI");
    sum(d.amount);
    dest(d.to);
    modal("Review transfer");
  }
  function draft(text: string) {
    type(text);
    document.querySelector<HTMLTextAreaElement>(".compose textarea")?.focus();
  }
  useEffect(() => {
    const field =
      document.querySelector<HTMLTextAreaElement>(".compose textarea");
    if (field) {
      field.style.height = "auto";
      field.style.height = Math.min(field.scrollHeight, 112) + "px";
    }
  }, [input, tab]);
  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
    if (sheet)
      document
        .querySelector<HTMLButtonElement>(".sheet header button")
        ?.focus({ preventScroll: true });
  }, [sheet]);
  function copy(value: string) {
    navigator.clipboard
      .writeText(value)
      .then(() => notify("Copied to clipboard"))
      .catch(() => warn("Press and hold the address to copy it."));
  }
  function startSend() {
    sum("");
    dest("");
    setOrigin("");
    modal(id ? "Send" : "Create vault");
  }
  function setup() {
    accept(false);
    modal(id ? "Add funds" : "Create vault");
  }
  function showBalance() {
    hide(!hidden);

    store.hide = hidden ? "0" : "1";
  }
  function permission() {
    if (access) {
      allow(false);
      chat([]);
      notify("Wallet access off");
    } else if (!id) setup();
    else modal("Wallet access");
  }
  const balance = hidden ? "Hidden" : money(bal);
  const rows = items
    .filter(
      (row) =>
        tab !== "Activity" ||
        ((filter === "All" ||
          row[1].startsWith("+") === (filter === "Received")) &&
          row.join(" ").toLowerCase().includes(query.trim().toLowerCase())),
    )
    .map((row) => {
      const [label, n, h, date] = row;
      const incoming = n.startsWith("+");
      return (
        <button
          key={h}
          className="row"
          onClick={() => {
            select(row);
            modal("Transaction details");
          }}
        >
          <span className={"icon " + (incoming ? "credit" : "")}>
            {incoming ? <ArrowDownLeft /> : <ArrowUpRight />}
          </span>
          <span>
            {label}
            <small>{date}</small>
          </span>
          <b className={incoming ? "green" : ""}>
            {hidden ? "Hidden" : n + " XLM"}
          </b>
        </button>
      );
    });
  const accounts = providers.map((p) => (
    <button
      key={p}
      className="row"
      disabled={auth || !!busy}
      onClick={() => {
        if (p !== provider) {
          chat([]);
          allow(false);
          type("");
        }
        store.provider = p;
        choose(p);
        status("");
        enter("");
        modal("AI accounts");
      }}
    >
      <span className="icon">
        <Link2 />
      </span>
      <span>
        {names[p]}
        <small>{p === "codex" ? "OpenAI Codex" : "Claude Code"}</small>
      </span>
      <small>
        {bridge?.connected(p)
          ? "Connected"
          : provider === p
            ? "Selected"
            : "Select"}
      </small>
      <ChevronRight />
    </button>
  ));
  const actionbar = (
    <div className="actions">
      <button className="primary" onClick={startSend}>
        <ArrowUpRight />
        Send
      </button>
      <button onClick={() => modal("Receive")}>
        <ArrowDownLeft />
        Receive
      </button>
      <button onClick={setup}>
        <Plus />
        Add funds
      </button>
    </div>
  );
  const refreshButton = (
    <button
      aria-label="Refresh balance"
      disabled={!id || syncing || sending}
      onClick={() => refresh()}
    >
      <RefreshCw className={syncing ? "spin" : ""} />
    </button>
  );
  const empty = (
    <div className="empty">
      <History />
      <b>{items.length ? "No matching transactions" : "No transactions yet"}</b>
      <small>
        {items.length
          ? "Try a different search or filter."
          : "Payments made on this device will appear here."}
      </small>
      {!!items.length && (
        <button
          onClick={() => {
            search("");
            selectFilter("All");
          }}
        >
          Reset filters
        </button>
      )}
    </div>
  );
  const address = (v: string, label: string) => (
    <div className="address">
      <small>{label}</small>
      <code>{v}</code>
      <button onClick={() => copy(v)}>
        <Copy />
        Copy {label.toLowerCase()}
      </button>
    </div>
  );
  const feedback = (
    <>
      {error && (
        <div className="error" role="alert">
          <CircleAlert />
          <span>{error}</span>
          <button aria-label="Dismiss" onClick={() => warn("")}>
            <X />
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </>
  );
  const history = (
    <>
      <h3>
        Recent activity
        <button
          onClick={() => {
            modal("");
            go("Activity");
          }}
        >
          View all <ChevronRight />
        </button>
      </h3>
      {rows.length ? <div className="group">{rows.slice(0, 3)}</div> : empty}
    </>
  );
  const network = (
    <small className="network">
      <img src="./stellar.svg" alt="Stellar" />
      Testnet
    </small>
  );
  const accessRow = (
    <button
      role="switch"
      aria-checked={access}
      disabled={!!busy || auth}
      className="row"
      onClick={permission}
    >
      <span className="icon">
        <LockKeyhole />
      </span>
      <span>
        Wallet access
        <small>
          {access ? "Read balance and draft payments" : "No wallet data shared"}
        </small>
      </span>
      <b className="switch">{access ? "On" : "Off"}</b>
    </button>
  );
  return (
    <main>
      <div
        aria-hidden={!!sheet}
        ref={(node) => {
          if (node) node.inert = !!sheet;
        }}
      >
        {/* the chat tab carries its own bar */}
        {tab !== "Axo AI" && (
          <header>
            <strong>{face}Axo Wallet</strong>
            {network}
          </header>
        )}
        <section
          key={tab}
          style={{ "--travel": direction * 18 + "px" } as React.CSSProperties}
        >
          {tab === "Wallet" ? (
            <>
              {id || demo ? (
                <>
                  <article>
                    <Flow />
                    <div className="line">
                      Available balance
                      <button aria-label="Toggle balance" onClick={showBalance}>
                        {hidden ? <EyeOff /> : <Eye />}
                      </button>
                      {refreshButton}
                    </div>
                    <h1 className={balance.length > 10 ? "long" : ""}>
                      {balance} <em>XLM</em>
                    </h1>
                    <footer>
                      <button onClick={() => (id ? copy(id) : setup())}>
                        {id ? short(id) : "Preview wallet"}
                        <Copy />
                      </button>
                      <button
                        aria-label="Receive with QR"
                        onClick={() => modal("Receive")}
                      >
                        <QrCode />
                      </button>
                    </footer>
                  </article>
                  {stale && (
                    <button className="retry" onClick={() => refresh()}>
                      Saved balance only. Retry connection <RefreshCw />
                    </button>
                  )}
                  {actionbar}
                </>
              ) : (
                <article className="onboard">
                  <Flow />
                  <ShieldCheck />
                  <h1>Create your vault</h1>
                  <p>
                    Start with 100 test XLM on Stellar. You approve each payment
                    on this device.
                  </p>
                  <button className="primary" onClick={setup}>
                    Set up wallet <ChevronRight />
                  </button>
                </article>
              )}
              <h3>Assets</h3>
              <button className="group row" onClick={() => modal("Stellar")}>
                {logo}
                <span>
                  Stellar<small>Native asset</small>
                </span>
                <b>{id || demo ? balance + " XLM" : "No vault"}</b>
                <ChevronRight />
              </button>
              {history}
              <button
                className="row security"
                onClick={() => modal("Vault security")}
              >
                <ShieldCheck />
                {protection === "hybrid"
                  ? "Passkey and ML-DSA-44"
                  : "ML-DSA-44 vault security"}
                <ChevronRight />
              </button>
            </>
          ) : tab === "Activity" ? (
            <>
              <h2>Activity</h2>
              <label className="search">
                <Search />
                <input
                  placeholder="Search by address, amount or hash"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {query && (
                  <button aria-label="Clear search" onClick={() => search("")}>
                    <X />
                  </button>
                )}
              </label>
              <div className="filters">
                {["All", "Received", "Sent"].map((f) => (
                  <button
                    aria-pressed={filter === f}
                    key={f}
                    onClick={() => selectFilter(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <p>Transactions submitted from this device</p>
              {rows.length ? <div className="group">{rows}</div> : empty}
            </>
          ) : tab === "Contacts" ? (
            <>
              <h2>Contacts</h2>
              {directory()}
            </>
          ) : tab === "Settings" ? (
            <>
              <h2>Settings</h2>
              <h3>Wallet</h3>
              <div className="group">
                <button
                  className="row"
                  onClick={() => (id ? modal("Vault details") : setup())}
                >
                  <span className="icon">
                    <Landmark />
                  </span>
                  <span>
                    {id ? "Vault details" : "Create vault"}
                    <small>{id ? short(id) : "Stellar Testnet"}</small>
                  </span>
                  <ChevronRight />
                </button>
                <button className="row" onClick={() => modal("Vault security")}>
                  <span className="icon">
                    <ShieldCheck />
                  </span>
                  <span>Security and recovery</span>
                  <ChevronRight />
                </button>
                <button
                  className="row"
                  role="switch"
                  aria-checked={hidden}
                  onClick={showBalance}
                >
                  <span className="icon">
                    <EyeOff />
                  </span>
                  <span>Hide balances</span>
                  <b className="switch">{hidden ? "On" : "Off"}</b>
                </button>
              </div>
              <h3>AI accounts</h3>
              <div className="group">
                {accounts}
                {accessRow}
              </div>
              <h3>Support</h3>
              <div className="group">
                <button className="row" onClick={() => modal("Help")}>
                  <FileText />
                  <span>Using Axo Wallet</span>
                  <ChevronRight />
                </button>
                <button
                  className="row"
                  onClick={() => modal("Website analytics")}
                >
                  <ShieldCheck />
                  <span>Privacy</span>
                  <ChevronRight />
                </button>
                <button className="row" onClick={() => modal("About Axo")}>
                  <Info />
                  <span>About Axo</span>
                  <small>v0.5.2</small>
                  <ChevronRight />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="chatRoom">
                <header className="chatTools">
                  <strong>
                    {face}
                    Axo
                  </strong>
                  {!!messages.length && (
                    <button
                      className="newChat"
                      disabled={!!busy}
                      onClick={() => modal("Clear chat")}
                    >
                      <SquarePen />
                      New chat
                    </button>
                  )}
                </header>
                <div className="thread" role="log" aria-label="Conversation">
                  {!messages.length ? (
                    <>
                      <div className="welcome askCard">
                        <Flow />
                        <h2>Ask Axo</h2>
                        <p>
                          Payments to saved contacts are read on this device.
                          Never share your recovery words.
                        </p>
                        <div className="askSettings">
                          <button
                            disabled={!!busy || auth}
                            onClick={() => modal("AI accounts")}
                          >
                            <span>
                              Assistant
                              <small>
                                {auth ? "Signing in" : connected ? "Connected" : "Not connected"}
                              </small>
                            </span>
                            <b>
                              {name}
                              <ChevronDown />
                            </b>
                          </button>
                          <button
                            role="switch"
                            aria-checked={access}
                            disabled={!!busy || auth}
                            onClick={permission}
                          >
                            <span>
                              Wallet access
                              <small>
                                {access ? "Balance and payment drafts" : "Nothing shared"}
                              </small>
                            </span>
                            <i className="toggle" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <div className="quickAsk">
                        {[
                          contacts.length
                            ? "Send 5 XLM to " + contacts[0].name
                            : "How do I send XLM?",
                          "How does my vault work?",
                        ].map((q) => (
                          <button key={q} onClick={() => draft(q)}>
                            {q}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    messages.map((m, i) =>
                      i % 2 === 0 ? (
                        <div className="bubble b0" key={i}>
                          {m}
                        </div>
                      ) : (
                        <div key={i} className="answer">
                          <div className="byline">
                            {face}
                            {readDraft(m) ? "Axo" : name}
                          </div>
                          {readDraft(m) ? (() => {
                            const d = readDraft(m)!;
                            return (
                              <Typed
                                live={i >= seen.current}
                                text={d.hash ? "Done. The payment is signed and confirmed on Stellar Testnet." : "Here is the payment I drafted. Check the recipient, then sign it on this device."}
                                after={
                                  <div className="payDraft">
                                    <div className="summary">
                                      <Flow />
                                      <small>{d.hash ? "Sent" : "Payment draft"}</small>
                                      <h2>{d.amount} XLM</h2>
                                      {d.name ? "To " + d.name : "Stellar Testnet"}
                                    </div>
                                    <code>{d.to}</code>
                                    {d.hash ? (
                                      <button className="full" onClick={() => copy(d.hash!)}>
                                        <Copy />
                                        Copy transaction hash
                                      </button>
                                    ) : (
                                      <button className="primary" disabled={!!busy} onClick={() => reviewDraft(d)}>
                                        <LockKeyhole />
                                        Review and sign
                                      </button>
                                    )}
                                  </div>
                                }
                              />
                            );
                          })() : i >= seen.current ? (
                            <Typed live text={m.replace(/\*\*|`/g, "")} />
                          ) : m
                            .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
                            .map((part, j) =>
                              part.startsWith("**") ? (
                                <b key={j}>{part.slice(2, -2)}</b>
                              ) : part.startsWith(String.fromCharCode(96)) ? (
                                <code key={j}>{part.slice(1, -1)}</code>
                              ) : (
                                part
                              ),
                            )}
                          <div className="answerActions">
                            <button
                              aria-label="Copy response"
                              onClick={() => copy(asText(m))}
                            >
                              <Copy />
                            </button>
                            <button
                              disabled={!!busy}
                              onClick={() => draft(messages[i - 1])}
                            >
                              <RotateCcw />
                              Edit question
                            </button>
                          </div>
                        </div>
                      ),
                    )
                  )}
                  {(busy === "Thinking…" || busy === "Checking contacts…") && (
                    <div className="byline" role="status">
                      <LoaderCircle className="spin" />
                      {busy === "Thinking…" ? name + " is responding" : "Axo is checking your contacts"}
                    </div>
                  )}
                </div>
                <form
                  className="compose"
                  onSubmit={(e) => {
                    e.preventDefault();
                    ask();
                  }}
                >
                  <textarea
                    rows={1}
                    maxLength={4000}
                    value={input}
                    aria-label="Message"
                    placeholder={
                      access ? "Ask or draft a payment" : "Message " + name
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        ask();
                      }
                    }}
                    onChange={(e) => type(e.target.value)}
                  />
                  <button
                    aria-label="Send message"
                    disabled={!!busy || !input.trim() || auth}
                    className="primary"
                  >
                    <ArrowUp />
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
        <nav style={{ "--tab": tabs.indexOf(tab) } as React.CSSProperties}>
          {[Wallet, History, MessageSquare, Users, Settings2].map((Icon, i) => (
            <button
              key={i}
              aria-current={tab === tabs[i] ? "page" : undefined}
              onClick={() => {
                warn("");
                go(tabs[i]);
              }}
            >
              <Icon />
              {tabs[i]}
            </button>
          ))}
        </nav>
      </div>
      {!sheet && feedback}
      {sheet && (
        <aside
          className={transition}
          onClick={() => {
            if (!sending) modal("");
          }}
        >
          <div
            key={sheet}
            role="dialog"
            aria-modal="true"
            aria-label={sheet}
            className="sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              {sheet === "Review transfer" && (
                <button
                  aria-label="Edit transfer"
                  disabled={sending}
                  onClick={back}
                >
                  <ChevronLeft />
                </button>
              )}
              <h3>{sheet}</h3>
              <button
                disabled={sending}
                aria-label="Close"
                onClick={() => modal("")}
              >
                <X />
              </button>
            </header>
            <div className="content">
              {sending ? (
                <div className="empty" role="status">
                  <LoaderCircle className="spin" />
                  <h3>{busy}</h3>
                  {SETUP.includes(busy) && (
                    <ol className="steps">
                      {SETUP.map((s, i) => (
                        <li key={s} className={i < SETUP.indexOf(busy) ? "done" : ""}>
                          {i < SETUP.indexOf(busy) ? <Check /> : <LoaderCircle className={s === busy ? "spin" : ""} />}
                          {s.slice(0, -1)}
                        </li>
                      ))}
                    </ol>
                  )}
                  <p>Keep Axo open while Stellar processes your request.</p>
                </div>
              ) : sheet === "Create vault" || sheet === "Add funds" ? (
                <>
                  <div className="summary">
                    <Flow />
                    <small>{id ? "Deposit" : "Starting balance"}</small>
                    <h2>100 XLM</h2>Stellar Testnet
                  </div>
                  <p>
                    {id
                      ? "Move test XLM from your fee account into your vault."
                      : "Axo creates a vault and requests test funds. Setup can take a minute. Test XLM has no monetary value."}
                  </p>
                  {!id && (
                    <>
                      <details className="more">
                        <summary>More protection (optional)</summary>
                        <p>Add a passkey that every payment also needs.</p>
                        <div className="group">
                          <button
                            className="row"
                            role="switch"
                            aria-checked={hybrid}
                            disabled={!!point}
                            onClick={() => {
                              setHybrid(!hybrid);
                              accept(false);
                            }}
                          >
                            <Fingerprint />
                            <span>
                              Require a passkey
                              <small>
                                {point
                                  ? "Verified for deployment"
                                  : "Optional at creation"}
                              </small>
                            </span>
                            <b className="switch">{hybrid ? "On" : "Off"}</b>
                          </button>
                        </div>
                        {hybrid && (
                          <p>
                            Choose a provider such as Google Password Manager.
                            Both the passkey and your wallet keys are required for
                            every payment. This cannot be disabled later.
                          </p>
                        )}
                      </details>
                      {(hybrid || !identity?.checked) && (
                        <label className="agree">
                          <input
                            type="checkbox"
                            checked={accepted}
                            onChange={(e) => accept(e.target.checked)}
                          />
                          {hybrid
                            ? "I understand my backup cannot replace a lost passkey. I will keep both."
                            : "I have saved my Axo recovery words or will export an encrypted backup after setup."}
                        </label>
                      )}
                    </>
                  )}
                  <button
                    className="primary"
                    // the 3-word check on this install already confirmed the backup
                    disabled={!id && !accepted && (hybrid || !identity?.checked)}
                    onClick={fund}
                  >
                    {id ? "Add 100 XLM" : "Create and fund vault"}
                  </button>
                </>
              ) : sheet === "Stellar" ? (
                <>
                  <div className="summary">
                    <Flow />
                    {logo}
                    <h2>{id ? balance + " XLM" : "Stellar"}</h2>Native asset on
                    Stellar Testnet
                  </div>
                  {id ? (
                    actionbar
                  ) : (
                    <button className="primary" onClick={setup}>
                      Create vault
                    </button>
                  )}
                  {history}
                </>
              ) : sheet === "Vault details" ? (
                <>
                  {address(id, "Vault address")}
                  {address(axo.payer, "Fee account")}
                  <p>
                    Receive XLM at your vault address. The separate fee account
                    covers transaction costs.
                  </p>
                  <button className="primary" onClick={() => modal("Receive")}>
                    Show QR code
                  </button>
                </>
              ) : sheet === "Website analytics" ? (
                <>
                  <h3>Android app</h3>
                  <p>
                    Stellarcope does not run in this app. Wallet activity, chat
                    and contacts are excluded from website analytics.
                  </p>
                  <h3>axowallet.xyz</h3>
                  <p>
                    We use Stellarcope to understand how visitors use this
                    website and to improve its content and usability. We count
                    page views, tour selections, GitHub links and APK download
                    clicks. A click does not confirm installation.
                  </p>
                  <p>
                    Stellarcope?s analytics tracker does not use tracking
                    cookies or browser local storage. It estimates daily
                    visitors using a pseudonymous identifier specific to this
                    website and UTC day. Axo saves your analytics choice in this
                    browser.
                  </p>
                  <p>
                    Stellarcope briefly processes IP addresses and browser
                    information to generate this identifier and filter automated
                    traffic. Analytics records include page paths, referring
                    domains, campaign labels, timestamps, country, browser and
                    device categories, and the daily visitor identifier. They
                    exclude raw IP addresses and raw browser user-agent strings.
                    Hosting providers may process request information separately
                    for service delivery and security.
                  </p>
                  <p>
                    During the pilot, a weekly cleanup deletes website analytics
                    events older than 90 days. Backup copies may retain
                    information until their configured expiry.
                  </p>
                  <p>
                    The pilot currently uses US-hosted infrastructure.
                    Stellarcope plans to process and store production analytics
                    in the European Union, with primary infrastructure in
                    Germany, standby infrastructure in Ireland and EU-based
                    backups.
                  </p>
                  <p>
                    We ask for your consent under GDPR Article 6(1)(a). You can
                    decline or withdraw consent at any time in Privacy on
                    axowallet.xyz. Withdrawal does not affect earlier
                    processing. You may lodge a complaint with the relevant data
                    protection authority.
                  </p>
                  <button
                    className="row"
                    onClick={() =>
                      bridge
                        ? bridge.privacy()
                        : window.open(
                            "https://stellarcope.xyz/docs/data-processing",
                            "_blank",
                            "noopener",
                          )
                    }
                  >
                    Stellarcope data processing
                    <ArrowUpRight />
                  </button>
                </>
              ) : sheet === "Vault security" ? (
                <>
                  <div className="summary">
                    <Flow />
                    <Fingerprint />
                    <h3>ML-DSA-44</h3>Post-quantum signatures
                  </div>
                  <h3>Passkey unlock</h3>
                  <div className="group">
                    <button
                      className="row"
                      role="switch"
                      aria-checked={unlock}
                      disabled={demo}
                      onClick={() =>
                        task("Confirm passkey settings", async () => {
                          await credential(unlock ? "disable" : "enable");
                          setUnlock(bridge.hasPasskey());
                        })
                      }
                    >
                      <Fingerprint />
                      <span>
                        Unlock Axo<small>On this installation</small>
                      </span>
                      <b className="switch">{unlock ? "On" : "Off"}</b>
                    </button>
                  </div>
                  <p>
                    Sign in with an Axo Unlock passkey or your Android screen
                    lock. This setting does not change your vault or delete
                    credentials from your provider.
                  </p>
                  <h3>Payment passkey</h3>
                  <p>
                    {!id
                      ? "Choose Require a passkey when creating a new vault."
                      : protection === "hybrid"
                        ? "Select the Axo Vault passkey for every payment. Wallet backups do not include it. Losing this passkey can permanently lock your funds."
                        : protection === "standard"
                          ? "This vault uses ML-DSA-44. A payment passkey can only be added when creating a vault."
                          : protection === "checking"
                            ? "Checking your vault..."
                            : "Unable to verify protection. Check your connection."}
                  </p>
                  <h3>Signing</h3>
                  <p>
                    The vault checks your signature before releasing funds. The
                    separate Ed25519 account pays network fees.
                  </p>
                  <h3>Storage and recovery</h3>
                  <p>
                    {identity?.secure
                      ? "Android verifies your identity when opening Axo, signing or accessing backups."
                      : "Set a screen lock in Android to enable device verification."}{" "}
                    {identity?.legacy
                      ? "This earlier wallet needs an encrypted file. Export again after creating a vault."
                      : "Restore with 24 Axo words or a password-protected file."}
                  </p>
                  {bridge && (
                    <div className="group">
                      {!identity.legacy && (
                        <button
                          className="row"
                          onClick={() => bridge.manage("phrase")}
                        >
                          <Eye />
                          Show recovery phrase
                          <ChevronRight />
                        </button>
                      )}
                      <button
                        className="row"
                        onClick={() => bridge.manage("backup")}
                      >
                        <LockKeyhole />
                        Export encrypted backup
                        <ChevronRight />
                      </button>
                    </div>
                  )}
                  <p>
                    Choose Import wallet on a fresh installation. Never enter
                    recovery words in chat. Keep a copy offline before
                    uninstalling.
                  </p>
                  <h3>AI permissions</h3>
                  <p>
                    Linux clients share the app sandbox. Only connect accounts
                    you trust. Wallet access controls what Axo includes in the
                    chat and allows payment drafts. You approve each transfer.
                  </p>
                </>
              ) : sheet === "Receive" ? (
                <>
                  <div className="qr">
                    <QRCodeSVG size={208} marginSize={4} value={id} />
                  </div>
                  <p>
                    Receive test XLM using a Stellar contract transfer. Confirm
                    the sender supports contract addresses.
                  </p>
                  {address(id, "Vault address")}
                </>
              ) : sheet === "Choose contact" ? (
                directory(true)
              ) : sheet === "New contact" || sheet === "Edit contact" ? (
                <>
                  <label>
                    Contact name
                    <input
                      value={person}
                      placeholder="Full name or nickname"
                      maxLength={36}
                      onChange={(e) => setPerson(e.target.value)}
                    />
                  </label>
                  <label>
                    Stellar address
                    <textarea
                      value={accountId}
                      spellCheck={false}
                      autoCapitalize="characters"
                      rows={3}
                      placeholder="G or C address"
                      onChange={(e) => setAccountId(e.target.value.trim())}
                    />
                  </label>
                  <p>
                    Check the full address with the recipient. Contacts are
                    stored only on this device.
                  </p>
                  <button
                    className="primary"
                    disabled={!person.trim() || !accountId}
                    onClick={() => saveContact()}
                  >
                    Save contact
                  </button>
                  {editing && (
                    <button
                      className="full danger"
                      onClick={() => modal("Delete contact")}
                    >
                      Delete contact
                    </button>
                  )}
                </>
              ) : sheet === "Delete contact" ? (
                <>
                  <p>
                    Remove {editing?.name} from this device? Your transaction
                    history will stay unchanged.
                  </p>
                  <code>{editing?.address}</code>
                  <button
                    className="full danger"
                    onClick={() => saveContact(true)}
                  >
                    Confirm deletion
                  </button>
                  <button className="full" onClick={back}>
                    Cancel
                  </button>
                </>
              ) : sheet === "Send" ? (
                <>
                  {origin && (
                    <p>
                      Draft from Axo AI. Verify the full address and amount.
                    </p>
                  )}
                  <button
                    className="pick"
                    onClick={() => {
                      find("");
                      modal("Choose contact");
                    }}
                  >
                    <Users />
                    {recipient?.name || "Choose contact"}
                    <ChevronRight />
                  </button>
                  <label>
                    Recipient
                    <textarea
                      rows={3}
                      value={to}
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder="Stellar account or contract address"
                      onChange={(e) => dest(e.target.value.trim())}
                    />
                  </label>
                  {!recipient &&
                    (StrKey.isValidContract(to) ||
                      StrKey.isValidEd25519PublicKey(to)) &&
                    to !== id && (
                      <button
                        className="pick"
                        onClick={() => editContact(undefined, "Send", to)}
                      >
                        <Plus />
                        Save as contact
                      </button>
                    )}
                  <label>
                    Amount in XLM
                    <input
                      inputMode="decimal"
                      placeholder="0.00"
                      value={amount}
                      onChange={(e) => sum(e.target.value.replace(",", "."))}
                    />
                  </label>
                  <div className="line">
                    <small>Available {balance} XLM</small>
                    <button
                      onClick={() => sum(bal.toFixed(7).replace(/\.?0+$/, ""))}
                    >
                      Use max
                    </button>
                  </div>
                  {stale && (
                    <button className="retry" onClick={() => refresh()}>
                      Retry balance refresh
                    </button>
                  )}
                  <button
                    className="primary"
                    disabled={!amount || !to || stale}
                    onClick={review}
                  >
                    Review transfer
                  </button>
                </>
              ) : sheet === "Review transfer" ? (
                <>
                  <div className="summary">
                    <Flow />
                    <small>Sending</small>
                    <h2>{amount} XLM</h2>Stellar Testnet
                  </div>
                  <small>Recipient</small>
                  {recipient && <h3>{recipient.name}</h3>}
                  <code>{to}</code>
                  <p>
                    Network fees are paid by your fee account. Confirm the
                    recipient before signing. Transfers cannot be reversed.
                  </p>
                  <button className="primary" onClick={send}>
                    <LockKeyhole />
                    Sign and send
                  </button>
                  <button className="full" onClick={() => modal("Send")}>
                    Edit transfer
                  </button>
                </>
              ) : ["Sent", "Funds added", "Transaction details"].includes(
                  sheet,
                ) ? (
                <>
                  <div className="summary">
                    <Flow />
                    <Check />
                    <h2>{hidden ? "Hidden" : receipt[1] + " XLM"}</h2>Confirmed
                    on Stellar Testnet
                  </div>
                  <p>
                    {receipt[0]}
                    <br />
                    {receipt[3]}
                  </p>
                  {receipt[4] &&
                    address(
                      receipt[4],
                      receipt[1].startsWith("+") ? "Source" : "Recipient",
                    )}
                  {address(receipt[2], "Transaction hash")}
                  {sheet === "Funds added" && feeContact && (
                    <button
                      className="primary"
                      onClick={() => {
                        modal("");
                        go("Axo AI");
                        draft("Send 5 XLM to " + feeContact.name);
                      }}
                    >
                      Try it: ask Axo to send 5 XLM
                    </button>
                  )}
                  <button
                    className={sheet === "Funds added" && feeContact ? "full" : "primary"}
                    onClick={() => modal("")}
                  >
                    Done
                  </button>
                </>
              ) : sheet === "Wallet access" ? (
                <>
                  <h3>Share wallet data with {name}?</h3>
                  <p>
                    Named payments use local contacts. Axo includes your balance
                    and public address in other messages to {name}. {name} can
                    draft payments for your review. You still sign each payment.
                  </p>
                  <p>
                    Changing access clears this chat. Permission ends when the
                    app restarts or you switch providers.
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      allow(true);
                      chat([]);
                      modal("");
                    }}
                  >
                    Allow wallet access
                  </button>
                  <button className="full" onClick={() => modal("")}>
                    Keep access off
                  </button>
                </>
              ) : sheet === "Clear chat" ? (
                <>
                  <p>
                    Remove this conversation from Axo. This does not delete
                    records held by your provider.
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      chat([]);
                      type("");
                      modal("");
                    }}
                  >
                    Clear conversation
                  </button>
                </>
              ) : sheet === "AI accounts" ? (
                <>
                  <div className="group">{accounts}</div>
                  <p>
                    {name} runs through{" "}
                    {provider === "codex" ? "Codex" : "Claude Code"} on Alpine
                    Linux. First use downloads the Linux runtime. An eligible
                    subscription is required.
                  </p>
                  {stage && (
                    <p role="status">
                      {stage === "url"
                        ? "Paste the authorization code from Claude."
                        : stage}
                    </p>
                  )}
                  {stage === "url" ? (
                    <>
                      <input
                        value={code}
                        autoComplete="off"
                        type="password"
                        placeholder="Authorization code"
                        onChange={(e) => enter(e.target.value)}
                      />
                      <button
                        className="primary"
                        disabled={!code.trim()}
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
                      disabled={auth || !!busy}
                      onClick={() => {
                        if (!bridge)
                          return warn("Install Axo on Android to sign in.");
                        setAuth(true);
                        status(
                          connected ? "Disconnecting…" : "Preparing sign-in…",
                        );
                        bridge.action(
                          provider,
                          connected ? "logout" : "login",
                          "",
                        );
                      }}
                    >
                      {auth
                        ? "Please wait"
                        : (connected ? "Disconnect " : "Sign in to ") + name}
                    </button>
                  )}
                </>
              ) : sheet === "Help" ? (
                <>
                  <h3>Send by name</h3>
                  <p>
                    Save a contact, open Axo AI and type
                    “Send 5 XLM to Alex” or “Ayşe’ye 5 XLM gönder”. The app
                    looks up the exact name locally. Review the address before
                    signing.
                  </p>
                  <h3>How do I start?</h3>
                  <p>
                    Create a vault from Wallet. The faucet provides 100 test
                    XLM. Use Add funds to deposit from the remaining test
                    balance in your fee account.
                  </p>
                  <h3>Where is my payment?</h3>
                  <p>
                    Refresh the balance in Wallet. Activity lists only transfers
                    made on this device. Copy the transaction hash from its
                    details to look it up on a Stellar Testnet explorer.
                  </p>
                  <h3>Can I recover my wallet?</h3>
                  <p>
                    Use Import wallet on a fresh installation. Earlier versions
                    require a backup file exported after vault setup. Testnet
                    can reset at any time.
                  </p>
                </>
              ) : (
                <>
                  <div className="summary">
                    <Flow />
                    {face}
                    <h3>Axo Wallet</h3>Version 0.5.2
                  </div>
                  <p>
                    Android preview for Stellar Testnet. This software uses a
                    debug signing certificate and has not been audited. Use test
                    funds only.
                  </p>
                  <p>
                    Includes the Nimbus Linux runtime, Stellar SDK and ML-DSA-44
                    from Bouncy Castle.
                  </p>
                </>
              )}
              {feedback}
            </div>
          </div>
        </aside>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
