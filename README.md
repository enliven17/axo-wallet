<p align="center"><img src="brand/readme-banner.png" alt="Axo Wallet, post-quantum payments on Stellar Testnet" width="100%"></p>

<p align="center">
  <a href="https://github.com/enliven17/axo-wallet/releases/latest/download/axo-wallet.apk"><b>Download Android APK</b></a>
  &nbsp;&nbsp;&nbsp; <a href="https://axowallet.xyz/">Explore the wallet</a>
  &nbsp;&nbsp;&nbsp; <a href="https://github.com/enliven17/axo-wallet/releases">Release notes</a>
  &nbsp;&nbsp;&nbsp; <a href="brand/">Brand assets</a>
</p>

Axo is an Android wallet for people who want to ask an AI assistant to prepare a Stellar payment and keep the final decision on their phone. The assistant drafts the payment. You review the address and amount. A Soroban vault verifies a post-quantum signature before releasing test XLM.

Built for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). This is a **Testnet preview**. Use test funds only.

## Inside the app

<p align="center">
  <img src="brand/screens/wallet.png" width="24%" alt="Wallet with 100 test XLM">
  <img src="brand/screens/chat.png" width="24%" alt="Ask Axo with wallet access off">
  <img src="brand/screens/receive.png" width="24%" alt="Receive using a contract address and QR code">
  <img src="brand/screens/activity.png" width="24%" alt="Searchable local activity">
</p>

The Android captures show v0.3.1. The contact example below shows the v0.3.0 flow. The website also includes an illustrative payment walkthrough.

## Try a transfer

1. Install the universal APK on Android 10 or newer with a current Android System WebView. The supported architectures are arm64 and x86_64.
2. Tap **Set up wallet** to create a vault. Friendbot funds a separate fee account. Axo uploads the contract, deploys your vault and deposits 100 test XLM.
3. Open **Receive** on a second device and copy the contract address. You can also use an existing Stellar Testnet account as the destination.
4. On the first device, tap **Send**, enter 1 XLM and review the full address before signing. Tap the payment in **Activity** to review its details and copy its transaction hash. Refresh the receiving balance manually.

### Send to a saved contact

Open **Contacts**, tap **New contact** and save a unique name with a valid Stellar account or contract address. Use the pencil icon to edit or remove an entry. You can also choose a contact while entering a payment.

In **Axo AI**, enable **Wallet access** and enter a command such as “Send 5 XLM to Alex” or “Ayşe’ye 5 XLM gönder”. Supported commands are parsed locally, including without a connected subscription. The app checks for an exact saved name, then displays the full destination and amount for approval. It never signs a payment automatically. The address book stays in app storage and is lost if the app is uninstalled. Other prompts go to the selected provider, so avoid including personal information.

<p align="center">
  <img src="brand/screens/contacts.png" width="24%" alt="Local contacts">
  <img src="brand/screens/send.png" width="24%" alt="Payment draft to a saved recipient">
  <img src="brand/screens/review.png" width="24%" alt="Review before signing">
  <img src="brand/screens/settings.png" width="24%" alt="Wallet settings">
</p>

### Connect an assistant

Open Settings and choose ChatGPT via Codex or Claude Code. First use downloads Alpine Linux and the selected CLI. Sign in with an eligible subscription. The CLI runs on the phone and sends your conversation to the chosen provider.

In **Axo AI**, enable wallet access to share the address and balance and allow payment drafts. Try “Send 1 XLM to” followed by a full Stellar address. Changing permissions or switching providers clears the in-app conversation. Never paste a private key into chat.

## How the vault works

| Component | Responsibility |
| --- | --- |
| [Android](app/src/main/java/axo/Main.kt) | Wraps the local seed with Android Keystore and connects the WebView to Linux clients. |
| [Wallet](web/src/main.tsx) | Handles permission changes, draft review, QR codes and searchable local activity. |
| [Stellar client](web/src/chain.ts) | Serializes payment data, signs with ML-DSA-44 and submits through Stellar RPC. |
| [Soroban vault](vault/src/lib.rs) | Checks the signature, expiry and nonce before transferring native XLM through the Stellar Asset Contract. |

The signature covers the network ID, vault address, recipient, amount in stroops, nonce and expiry in one XDR vector. The nonce advances after each authorized transfer to prevent replay. A separate Ed25519 account pays fees. Its signature alone cannot withdraw from the vault.

### Evidence and limits

The [integration test](web/smoke.ts) created a vault, deposited 100 test XLM, checked rejection of a tampered signature in simulation and completed a [1 XLM payment](https://stellar.expert/explorer/testnet/tx/f18a9f9b6a764cef5d4b88f80f7b42ea3e7755e00d80e83a01f14e67abb41c7f). The final balance was 99 XLM. Testnet resets can erase this record. Android installation, vault creation and funding were verified on the emulator. Live subscription login and chat still need end-to-end verification.

This debug-signed preview has no security audit, biometric lock, recovery, automatic rent renewal or key rotation. Uninstalling or clearing app data loses access. WebView code handles unwrapped key material during use. PRoot shares the app UID and does not isolate untrusted clients. The permission switch controls prompt context and payment drafts. The model has no wallet signing tool. Post-quantum verification protects the vault withdrawal path only.

## Build locally

Install JDK 17, Android SDK 35, Node 24 and npm. Configure ANDROID_HOME or local.properties.

```sh
cd web
npm ci
npx vitest run src/contacts.test.ts
npm test
cd ..
./gradlew assembleRelease
```

The test uses ephemeral keys and Friendbot. On Windows use `gradlew.bat assembleRelease`. Find the universal APK under `app/build/outputs/apk/release/`. Vite alone renders a non-signing preview with sample data.

For contract changes use Stellar CLI 30, Rust 1.98.1 and the wasm32v1-none target. Run `stellar contract build` inside `vault` and copy `target/wasm32v1-none/release/axo.wasm` to `web/public` before rebuilding Android.

Run `python -m http.server 4173 --directory docs --bind 127.0.0.1` to preview the [landing page](http://127.0.0.1:4173/). GSAP and Lenis are served locally. The WebGL background uses point sprites and respects reduced motion.

## Website analytics

[axowallet.xyz](https://axowallet.xyz/) uses the [Stellarcope pilot](https://stellarcope.xyz/docs) on the public page after opt-in. Open Privacy in the footer to change your choice. The tracker records page views and clicks on downloads, repository links, releases and tour steps. A click is not an installation. The Android app does not load this tracker. Contact data, balances, transaction details and chat content are not analytics properties.

## Credits

PRoot binaries, Alpine setup and provider sign-in flows were adapted from [Nimbus](https://github.com/enliven17/nimbus). The wallet, transaction flow and vault were built for Axo. Manrope and Nunito are distributed under the SIL Open Font License.