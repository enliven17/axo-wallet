#![no_std]

#[cfg(feature = "hybrid")]
mod passkey;
use soroban_sdk::contract;
#[cfg(not(feature = "hybrid"))]
use soroban_sdk::{contractimpl, symbol_short, token, xdr::ToXdr, Address, Bytes, BytesN, Env};

#[contract]
pub struct Vault;

#[cfg(not(feature = "hybrid"))]
#[contractimpl]
impl Vault {
    pub fn __constructor(env: Env, key: BytesN<1312>, asset: Address) {
        let store = env.storage().instance();
        store.set(&symbol_short!("key"), &key);
        store.set(&symbol_short!("asset"), &asset);
    }

    pub fn nonce(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("nonce")).unwrap_or(0)
    }

    pub fn send(env: Env, to: Address, amount: i128, expiry: u64, sig: BytesN<2420>) {
        assert!(amount > 0 && env.ledger().timestamp() <= expiry);
        let store = env.storage().instance();
        let key = store.get(&symbol_short!("key")).unwrap();
        let asset = store.get(&symbol_short!("asset")).unwrap();
        let nonce = Self::nonce(env.clone());
        let vault = env.current_contract_address();
        let msg = (env.ledger().network_id(), vault.clone(), to.clone(), amount, nonce, expiry).to_xdr(&env);
        env.crypto().ml_dsa_44_verify(&key, &msg, &sig, &Bytes::new(&env));
        store.set(&symbol_short!("nonce"), &(nonce + 1));
        token::Client::new(&env, &asset).transfer(&vault, &to, &amount);
    }
}
