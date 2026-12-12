use crate::{Vault, VaultClient, VaultArgs};
use base64ct::{Base64UrlUnpadded, Encoding};
use serde::Deserialize;
use soroban_sdk::{contractimpl, symbol_short, token, xdr::ToXdr, Address, Bytes, BytesN, Env};

#[derive(Deserialize)]
struct ClientData<'a> {
    #[serde(rename = "type")]
    kind: &'a str,
    origin: &'a str,
    challenge: &'a str,
    #[serde(rename = "crossOrigin", default)]
    cross_origin: bool,
}

#[contractimpl]
impl Vault {
    pub fn __constructor(env: Env, key: BytesN<1312>, asset: Address, passkey: BytesN<65>) {
        assert_eq!(passkey.get(0), Some(4));
        let store = env.storage().instance();
        store.set(&symbol_short!("key"), &key);
        store.set(&symbol_short!("asset"), &asset);
        store.set(&symbol_short!("passkey"), &passkey);
    }

    pub fn nonce(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("nonce")).unwrap_or(0)
    }

    pub fn send(env: Env, to: Address, amount: i128, expiry: u64, sig: BytesN<2420>,
                mut auth: Bytes, client: Bytes, proof: BytesN<64>) {
        assert!(amount > 0 && env.ledger().timestamp() <= expiry);
        let store = env.storage().instance();
        let key = store.get(&symbol_short!("key")).unwrap();
        let passkey = store.get(&symbol_short!("passkey")).unwrap();
        let asset = store.get(&symbol_short!("asset")).unwrap();
        let nonce = Self::nonce(env.clone());
        let vault = env.current_contract_address();
        let msg = (env.ledger().network_id(), vault.clone(), to.clone(), amount, nonce, expiry).to_xdr(&env);
        let crypto = env.crypto();

        // Validate the full WebAuthn assertion before consuming the same nonce as ML-DSA.
        assert!((37..=512).contains(&auth.len()) && client.len() <= 1024);
        let rp = crypto.sha256(&Bytes::from_slice(&env, b"axowallet.xyz"));
        assert_eq!(auth.slice(0..32), Bytes::from_slice(&env, &rp.to_array()));
        let flags = auth.get(32).unwrap();
        assert_eq!(flags & 0x45, 0x05); // user present, verified, no attested credential
        let mut buffer = [0u8; 1024];
        let json = &mut buffer[..client.len() as usize];
        client.copy_into_slice(json);
        let (data, used) = serde_json_core::from_slice::<ClientData>(json).unwrap();
        assert_eq!(used, json.len());
        assert!(data.kind == "webauthn.get" && !data.cross_origin);
        assert!(data.origin == "android:apk-key-hash:p2Um_BntSwHvle00zLFM1xit6g3ueQKZW-JXPgiw7k8");
        let mut encoded = [0u8;43];
        assert!(data.challenge == Base64UrlUnpadded::encode(&crypto.sha256(&msg).to_array(), &mut encoded).unwrap());
        auth.append(&Bytes::from_slice(&env, &crypto.sha256(&client).to_array()));
        crypto.secp256r1_verify(&passkey, &crypto.sha256(&auth), &proof);
        crypto.ml_dsa_44_verify(&key, &msg, &sig, &Bytes::new(&env));
        store.set(&symbol_short!("nonce"), &nonce.checked_add(1).unwrap());
        token::Client::new(&env, &asset).transfer(&vault, &to, &amount);
    }
}
