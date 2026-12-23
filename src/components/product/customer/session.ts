import { CUSTOMER_PHONE_KEY, CUSTOMER_TOKEN_KEY } from "../../../lib/app-api";

export function readLocal(key: string): string {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

export function writeLocal(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* storage may be blocked; the page still works for this visit */
  }
}

/** One verified mobile number is shared by the queue and reward pages. */
export function readCustomer() {
  return { token: readLocal(CUSTOMER_TOKEN_KEY), phone: readLocal(CUSTOMER_PHONE_KEY) };
}

export function saveCustomer(token: string, phone: string) {
  writeLocal(CUSTOMER_TOKEN_KEY, token);
  writeLocal(CUSTOMER_PHONE_KEY, phone);
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : digits;
}

export function isSignInError(err: unknown): boolean {
  return err instanceof Error && /sign-in required|sign in with/i.test(err.message);
}
