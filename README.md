<p align="center"><img src="brand/readme-banner.png" alt="Axo Wallet, post-quantum payments on Stellar Testnet" width="100%"></p>

<p align="center">
  <a href="https://github.com/enliven17/axo-wallet/releases/latest/download/axo-wallet.apk"><b>Download Android APK</b></a>
  &nbsp;&nbsp;&nbsp; <a href="https://axowallet.xyz/">Explore the wallet</a>
  &nbsp;&nbsp;&nbsp; <a href="https://github.com/enliven17/axo-wallet/releases">Release notes</a>
  &nbsp;&nbsp;&nbsp; <a href="brand/">Brand assets</a>
</p>

Axo is an Android wallet for people who want to ask an AI assistant to prepare a Stellar payment and keep the final decision on their phone. The assistant drafts the payment. You review the address and amount. A Soroban vault verifies a post-quantum signature before releasing test XLM.

Built for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). This is a **Testnet preview**. Use test funds only.

## Inside Axo Wallet v0.5.2

<p align="center">
  <a href="brand/screens/v0.5.0/wallet.png"><img src="brand/screens/v0.5.0/wallet.png" width="24%" alt="Wallet with 99 test XLM and a passkey-protected vault"></a>
  <a href="brand/screens/v0.5.1/chat.png"><img src="brand/screens/v0.5.1/chat.png" width="24%" alt="Ask Axo with the assistant selector, wallet access switch and suggested questions"></a>
  <a href="brand/screens/v0.5.0/receive.png"><img src="brand/screens/v0.5.0/receive.png" width="24%" alt="Receive test XLM using the vault QR code"></a>
  <a href="brand/screens/v0.5.0/activity.png"><img src="brand/screens/v0.5.0/activity.png" width="24%" alt="Activity showing a 100 XLM deposit and a 1 XLM payment"></a>
</p>

The [v0.5.1 chat screens](brand/screens/v0.5.1/) show the assistant and wallet permissions together, followed by example payments in the conversation. The [other screenshots](brand/screens/v0.5.0/) show v0.5.0. The v0.5.2 onboarding changes are described below and are not captured yet. These examples use Stellar Testnet and sample contacts. Select any image to view it at full size.

## Try a transfer

1. Install the universal APK on Android 10 or newer with a current Android System WebView. The supported architectures are arm64 and x86_64.
2. Create your wallet, record and verify your words, then tap **Set up wallet** to create a vault. Friendbot funds a separate fee account. Setup shows three steps as they finish: requesting test XLM, deploying the vault and depositing 100 XLM.
3. When the vault is funded, Axo saves your own fee account as the contact **My fee account**. Tap **Try it: ask Axo to send 5 XLM**. Axo AI opens with the command ready.
4. Send it, then tap **Review and sign** in the draft card and sign on your phone. The card turns into a receipt with the transaction hash. No AI subscription is needed for this.

To pay another device instead, open **Receive** on it and copy the contract address, or use an existing Stellar Testnet account. On the first device, tap **Send**, enter 1 XLM and review the full address before signing. Tap the payment in **Activity** to review its details and copy its transaction hash. Refresh the receiving balance manually.

### Send to a saved contact

Open **Contacts**, tap **New contact** and save a unique name with a valid Stellar account or contract address. Use the pencil icon to edit or remove an entry. You can also choose a contact while entering a payment.

In **Axo AI**, enter a command such as “Send 5 XLM to Alex” or “Ayşe’ye 5 XLM gönder”. Supported commands are parsed locally, without wallet access and without a connected subscription. The app checks for an exact saved name, then displays the full destination and amount for approval. It never signs a payment automatically. The address book stays in app storage and is lost if the app is uninstalled. Other prompts go to the selected provider, so avoid including personal information.

<p align="center">
  <a href="brand/screens/v0.5.0/contacts.png"><img src="brand/screens/v0.5.0/contacts.png" width="32%" alt="Saved contacts and Stellar addresses"></a>
  <a href="brand/screens/v0.5.0/send.png"><img src="brand/screens/v0.5.0/send.png" width="32%" alt="Draft payment of 5 XLM to Alex"></a>
  <a href="brand/screens/v0.5.0/review.png"><img src="brand/screens/v0.5.0/review.png" width="32%" alt="Review the amount and full recipient address before signing"></a>
</p>

### Payments in Axo AI

Review the amount and recipient in the chat before signing. Once Stellar confirms the payment, you can copy the transaction hash from the card. The two screens below come from two separate example payments.

<p align="center">
  <a href="brand/screens/v0.5.1/chat-draft.png"><img src="brand/screens/v0.5.1/chat-draft.png" width="32%" alt="Axo AI drafts a 10 XLM payment to Alex inside the conversation"></a>
  <a href="brand/screens/v0.5.1/chat-sent.png"><img src="brand/screens/v0.5.1/chat-sent.png" width="32%" alt="Confirmed Testnet payment in Axo AI with a button to copy the transaction hash"></a>
</p>

### Connect an assistant

In **Axo AI**, tap **Assistant** to choose ChatGPT via Codex or Claude Code. First use downloads Alpine Linux and the selected CLI. Sign in with an eligible subscription. The CLI runs on the phone and sends your conversation to the chosen provider.

Questions that go to the provider need wallet access before Axo shares the address and balance or lets the provider draft a payment. Enable it in **Axo AI** and try “Send 1 XLM to” followed by a full Stellar address. Changing permissions or switching providers clears the in-app conversation. Never paste a private key into chat.

## How the vault works

| Component | Responsibility |
| --- | --- |
| [Android](app/src/main/java/axo/Main.kt) | Wraps the local seed with Android Keystore and connects the WebView to Linux clients. |
| [Wallet](web/src/main.tsx) | Handles permission changes, draft review, QR codes and searchable local activity. |
| [Stellar client](web/src/chain.ts) | Serializes payment data, signs with ML-DSA-44 and submits through Stellar RPC. |
| [Soroban vault](vault/src/lib.rs) | Checks the signature, expiry and nonce before transferring native XLM through the Stellar Asset Contract. |

The signature covers the network ID, vault address, recipient, amount in stroops, nonce and expiry in one XDR vector. The nonce advances after each authorized transfer to prevent replay. A separate Ed25519 account pays fees. Its signature alone cannot withdraw from the vault.

### Evidence and limits

The [integration test](web/smoke.ts) created a vault, deposited 100 test XLM, checked rejection of a tampered signature in simulation and completed a [1 XLM payment](https://stellar.expert/explorer/testnet/tx/f18a9f9b6a764cef5d4b88f80f7b42ea3e7755e00d80e83a01f14e67abb41c7f). The final balance was 99 XLM. Testnet resets can erase this record. On Android, the native signer completed a [1 XLM payment](https://stellar.expert/explorer/testnet/tx/3e6612a216f01fd1f352f2f5ecb4330ecf76a93a5a9dc778f7d9e36a37acfb41) from an imported public test vector. Re-deriving the vault found the same 99 XLM balance. Never use a public test phrase for personal funds. Live subscription login and chat still need end-to-end verification.

## Passkeys on Android

<p align="center">
  <a href="brand/screens/v0.5.0/create.png"><img src="brand/screens/v0.5.0/create.png" width="32%" alt="Require a payment passkey during vault creation"></a>
  <a href="brand/screens/v0.5.0/settings.png"><img src="brand/screens/v0.5.0/settings.png" width="32%" alt="Security and recovery in Android wallet settings"></a>
  <a href="brand/screens/v0.5.0/security.png"><img src="brand/screens/v0.5.0/security.png" width="32%" alt="Separate controls for device unlock and vault payment protection"></a>
</p>

**Settings > Security and recovery > Unlock Axo** enables a passkey for this installation. Choose the **Axo Unlock** credential. The Android screen lock remains available if the provider is unavailable. Disabling unlock leaves the provider's credential in place. Existing contracts keep their payment rules.

**Create vault > More protection (optional) > Require a passkey** permanently enables two signatures for withdrawals from a new Testnet vault. Save the **Axo Vault** passkey with a compatible credential provider, then verify it before deploying. Keep access to that provider. Neither recovery words nor an encrypted Axo file can replace this credential. There is no passkey rotation or reset in this version.

[The hybrid contract](vault/src/passkey.rs) checks a WebAuthn ES256 assertion over the SHA-256 digest of the same nonce-bound payment signed by ML-DSA-44. It checks the Android signing origin, RP ID hash, challenge, type, presence and verification flags. Passkeys use conventional P-256 cryptography. The post-quantum signature comes from ML-DSA-44. Only the public point is stored for passkey verification.

The [Testnet integration test](web/hybrid-smoke.ts) uses a synthetic authenticator. It rejected invalid signatures, missing user verification and an incorrect origin before a [successful transfer](https://stellar.expert/explorer/testnet/tx/101229c5652003bdff62a9211c161a2cfaa0497efc14a9b96bea0070cb0c028b). Physical provider enrollment and synchronization still need testing. The test build pins the current APK signing certificate in Android, the contract and [Digital Asset Links](docs/.well-known/assetlinks.json). A different signing certificate requires updating all three and deploying a compatible vault. Use only test funds.

## Recovery and signing

Create a new wallet, record the 24 English words in numbered order and verify three words. Use **Settings > Security and recovery** to view them again or save an encrypted .axo file. Keep the file and its password separately. Choose **Import wallet** on a fresh installation. Existing installations keep their original keys. Pre-0.4 wallets use 64 random bytes and require a file backup after vault creation. Never uninstall before testing a backup on another device.

New wallets use [BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki) with 256 bits of entropy and an empty passphrase. Axo splits the 64-byte result into Ed25519 and ML-DSA-44 seeds. This is Axo-specific. An ordinary Stellar secret cannot recover the vault. A zero contract salt gives each payer a reproducible Testnet address. The app looks up the contract and verifies its code and public key. Network resets and expired contracts can still prevent access.

The Android Keystore wraps local material with AES-GCM. Native Kotlin uses Bouncy Castle for signing and parses Stellar XDR before approval. With a device lock configured, Android prompts for biometrics or device credentials on unlock, export and approval. Without a lock this preview uses a warning and manual confirmation. This is an application-level gate. The Keystore key is not bound to authentication. Backup files use a random 16-byte salt, PBKDF2-HMAC-SHA512 with 600,000 iterations, and AES-256-GCM with a random 12-byte IV. Contacts, history and provider logins are excluded.

This debug-signed Testnet preview has no security audit, automatic rent renewal or key rotation. PRoot shares the app UID and does not isolate untrusted clients. The permission switch controls prompt context and payment drafts. The model has no wallet signing tool. Post-quantum verification protects the vault withdrawal path only.

## Build locally

Install JDK 17, Android SDK 35, Node 24 and npm. Configure ANDROID_HOME or local.properties.

```sh
cd web
npm ci
npx vitest run src/contacts.test.ts
npm test
node hybrid-smoke.ts
cd ..
./gradlew testDebugUnitTest assembleRelease
```

The test uses ephemeral keys and Friendbot. On Windows use `gradlew.bat assembleRelease`. Find the universal APK under `app/build/outputs/apk/release/`. Vite alone renders a non-signing preview with sample data.

For contract changes use Stellar CLI 30, Rust 1.98.1 and the wasm32v1-none target. Run `stellar contract build` inside `vault` and copy `target/wasm32v1-none/release/axo.wasm` to `web/public` before rebuilding Android. Build the second variant with `stellar contract build --features hybrid` and copy its output to `web/public/hybrid.wasm`. Keep the original deployed Wasm hashes available when changing code.

Run `python -m http.server 4173 --directory docs --bind 127.0.0.1` to preview the [landing page](http://127.0.0.1:4173/). GSAP and Lenis are served locally. The WebGL background uses point sprites and respects reduced motion.

## Website analytics

[axowallet.xyz](https://axowallet.xyz/) uses the [Stellarcope pilot](https://stellarcope.xyz/docs) on the public page after opt-in. Open Privacy in the footer to change your choice. The tracker records page views and clicks on downloads, repository links, releases and tour steps. A click is not an installation. The Android app does not load this tracker. Contact data, balances, transaction details and chat content are not analytics properties.

## Credits

PRoot binaries, Alpine setup and provider sign-in flows were adapted from [Nimbus](https://github.com/enliven17/nimbus). The wallet, transaction flow and vault were built for Axo. Manrope and Nunito are distributed under the SIL Open Font License.