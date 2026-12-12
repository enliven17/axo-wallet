import { StrKey } from "@stellar/stellar-sdk";
export type Contact = { name: string; address: string };
export const key = (s: string) =>
  s
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFC")
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i");
export function validContact(
  list: Contact[],
  contact: Contact,
  own: string,
  editing?: Contact,
) {
  const { name, address } = contact;
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'_-]{0,35}$/u.test(name))
    return "Enter a name of up to 36 characters.";
  if (
    !StrKey.isValidContract(address) &&
    !StrKey.isValidEd25519PublicKey(address)
  )
    return "Enter a valid Stellar G or C address.";
  if (address === own) return "This is your own vault.";
  const others = list.filter((c) => c !== editing);
  if (others.some((c) => key(c.name) === key(name)))
    return "This name is already saved. Choose a unique name.";
  if (others.some((c) => c.address === address))
    return "This address is already saved.";
  return "";
}
// Recognize complete commands only. Resolve names locally, never by prefix.
export function paymentRequest(raw: string) {
  const s = key(raw).replace(/[.!]$/, "").replaceAll("’", "'");
  const en = s.match(
    /^(?:please )?(?:send|pay|transfer) (\d+(?:[.,]\d+)?)(?: xlm)? to (.+)$/,
  );
  const tr = s.match(
    /^(.+?) (\d+(?:[.,]\d+)?)(?: xlm)? (?:gönder|gonder|yolla|at|aktar)$/,
  );
  const pay = s.match(/^(?:pay|send) (.+?) (\d+(?:[.,]\d+)?)(?: xlm)?$/);
  if (!en && !tr && !pay) return null;
  const recipient = en?.[2] ?? tr?.[1] ?? pay![1];
  return {
    recipient: tr ? recipient.replace(/'y?[ae]$/, "") : recipient,
    amount: (en?.[1] ?? tr?.[2] ?? pay![2]).replace(",", "."),
  };
}
