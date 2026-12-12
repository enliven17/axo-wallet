# Axo Wallet

[Download the Android preview](https://enliven17.github.io/axo-wallet/) · [Releases](https://github.com/enliven17/axo-wallet/releases)

A Stellar Testnet wallet for Android users who want to draft payments in chat and authorize them on device. Built for Stellar Hacks Full Orbit. English interface. No mainnet support.

## Try it

1. Install the universal APK on Android 10+ (arm64 or x86_64, current Android System WebView). This hackathon build uses Android debug signing.
2. Choose Add funds and create a vault. Friendbot funds a separate fee account. Axo uploads the bundled Wasm, deploys a new vault and transfers 100 test XLM to it. Allow a minute. Refresh Assets to see incoming funds.
3. Use Receive to copy the contract address. Use Send with another vault or an existing Stellar test account. Activity only lists local submissions.
4. Under Settings select ChatGPT (Codex) or Claude Code. First use downloads Alpine Linux and the selected CLI. Complete the provider login with an eligible subscription. Prompts and recent chat go to the provider. In Axo AI enable wallet access to share the balance and address and ask to send 1 XLM to a full address. Check the draft, then review and sign.

## What is protected

The Soroban vault holds native XLM through the Stellar Asset Contract. Its only withdrawal method verifies an ML-DSA-44 signature over an XDR vector of network ID, vault address, recipient, amount in stroops, nonce and expiry. The fee account uses ordinary Ed25519. A fee signature alone cannot withdraw from the vault. No claim of system-wide quantum immunity.

[Testnet payment](https://stellar.expert/explorer/testnet/tx/f18a9f9b6a764cef5d4b88f80f7b42ea3e7755e00d80e83a01f14e67abb41c7f) from the integration test. A corrupted signature failed simulation. Testnet resets can erase this evidence.

## Limitations

Unaudited preview. Never use real funds or sensitive data. Android Keystore wraps the seed at rest, but WebView code handles unwrapped key material. There is no backup, biometric lock, key rotation, automatic rent renewal or recovery from network resets. Clearing app data loses access. The Linux runtime adapted from [Nimbus](https://github.com/enliven17/nimbus) runs under PRoot, which shares the app UID and is not a security boundary. Provider login data stays in app storage. The permission switch controls prompt context and draft parsing. No wallet signing tool is exposed to the model. CLI downloads rely on provider distribution endpoints. Live subscription sessions have not been verified end to end.

## Build

Use JDK 17, Android SDK 35, Node 24 and npm. Set ANDROID_HOME or local.properties.

    cd web
    npm ci
    npm test
    cd ..
    ./gradlew assembleRelease

The live test uses ephemeral keys and Friendbot. The APK is in app/build/outputs/apk/release. For contract changes run stellar contract build inside vault with Stellar CLI 30 and Rust 1.98.1 (wasm32v1-none), then copy target/wasm32v1-none/release/axo.wasm to web/public before building. The website is served from docs. Running Vite alone shows a non-signing preview with sample data.

PRoot binaries and Alpine integration come from the existing Nimbus launcher. Wallet UI, contract and transaction flow were built for Axo. Fonts include Manrope and Nunito under the SIL Open Font License.