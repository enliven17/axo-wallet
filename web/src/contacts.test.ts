import { test, expect } from "vitest";
import { paymentRequest, validContact } from "./contacts";
import { Keypair } from "@stellar/stellar-sdk";
test("English and Turkish payment commands require an explicit instruction", () => {
  expect(paymentRequest("Ayşe’ye 5 XLM gönder")).toEqual({
    recipient: "ayşe",
    amount: "5",
  });
  expect(paymentRequest("Ahmet Can'a 1,25 xlm at")).toEqual({
    recipient: "ahmet can",
    amount: "1.25",
  });
  expect(paymentRequest("Send 10 XLM to İpek")).toEqual({
    recipient: "ipek",
    amount: "10",
  });
  expect(paymentRequest("pay Alex 3")).toEqual({
    recipient: "alex",
    amount: "3",
  });
  expect(paymentRequest("Should I send 5 XLM to Alex?")).toBeNull();
  expect(paymentRequest("Alex 2")).toBeNull();
});
test("address book rejects duplicates, invalid addresses and own address", () => {
  const a = Keypair.random().publicKey(),
    b = Keypair.random().publicKey();
  const c = { name: "İpek", address: a };
  expect(validContact([], c, b)).toBe("");
  expect(validContact([c], c, b, c)).toBe("");
  expect(validContact([c], { name: "ipek", address: b }, "")).toContain("name");
  expect(validContact([c], { name: "John", address: a }, "")).toContain(
    "already",
  );
  expect(validContact([], { name: "John", address: "Gfake" }, "")).toContain(
    "valid",
  );
  expect(validContact([], c, a)).toContain("own");
});
test("the pre-saved fee account contact is valid, never duplicated and matches the prefilled command", () => {
  const fee = { name: "My fee account", address: Keypair.random().publicKey() };
  expect(validContact([], fee, "")).toBe("");
  expect(validContact([fee], fee, "")).not.toBe("");
  expect(validContact([{ name: "My fee account", address: Keypair.random().publicKey() }], fee, "")).toContain("name");
  expect(paymentRequest("Send 5 XLM to " + fee.name)).toEqual({ recipient: "my fee account", amount: "5" });
});
