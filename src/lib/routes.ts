export type AppRoute =
  | { name: "landing" }
  | { name: "legacy-review"; hash: string }
  | { name: "admin" }
  | { name: "owner-login" }
  | { name: "login" }
  | { name: "scale-contact" }
  | { name: "signup" }
  | { name: "confirm-email" }
  | { name: "forgot-password" }
  | { name: "reset-password" }
  | { name: "owner"; token: string }
  | { name: "client-access-preview"; combo: string }
  | { name: "user-access-preview"; combo: string }
  | { name: "customer-login" }
  | { name: "review"; slug: string; qrId: string; restaurantId: string; storeCode: string }
  | { name: "menu"; slug: string }
  | { name: "queue"; slug: string }
  | { name: "queue-status"; slug: string }
  | { name: "customer-home"; businessId: string }
  | { name: "unavailable"; product: string }
  | { name: "thanks"; type: string }
  | { name: "reward"; slug: string; qr: string }
  | { name: "reward-wallet" }
  | { name: "store"; code: string; purpose: "review" | "menu" | "queue" }
  | { name: "short"; code: string }
  | { name: "brand"; brandId: string; purpose: "review" | "menu" | "queue"; storeCode: string }
  | { name: "customer"; id: string }
  | { name: "changelog" }
  | { name: "find"; query: string; sort: string }
  | { name: "about" }
  | { name: "industries" }
  | { name: "company" }
  | { name: "not-found" };

type Purpose = "review" | "menu" | "queue";

function purposeFrom(value: string | null | undefined): Purpose {
  return value === "menu" || value === "queue" ? value : "review";
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function segments(pathname: string): string[] {
  return pathname
    .replace(/\/+$/, "")
    .split("/")
    .filter(Boolean)
    .map(decode);
}

/**
 * URL map:
 *   /                         â†’ marketing landing page
 *   /admin                    â†’ super-admin console
 *   /login                    â†’ login page (admin / owner select on same page)
 *   /owner/login              â†’ owner email + password login
 *   /contact/scale            â†’ Scale plan requirement form
 *   /owner/<token>            â†’ owner dashboard (access link)
 *   /review/<businessSlug>    â†’ public review page (?b=<id>&q=<qrId>)
 *   /menu/<businessSlug>      â†’ public digital menu
 *   /reward/<businessSlug>    → public reward claim (?q=<signed QR token>)
 *   /reward/wallet            → signed-in guest points and claims
 *   /queue/<businessSlug>     â†’ public queue join + live token
 *   /r/<storeCode>            â†’ same as /review/<slug>, stable code links
 *   /m/<storeCode>            â†’ same as /menu/<slug>
 *   /q/<storeCode>            â†’ same as /queue/<slug>
 *   /x/<shortCode>            â†’ server-side QR mapping, redirects to a store page
 *   /b/<brandId>              â†’ brand store finder (?purpose=review|menu|queue)
 *   /c/<customerId>           â†’ this phone's past tokens
 *
 * Old hash links (#admin, #owner?token=, #r/<slug>) still resolve so QR codes
 * printed before the path migration keep working.
 */
export function parseRoute(pathname: string, hash = ""): AppRoute {
  const parts = segments(pathname);

  if (parts.length === 0) {
    const raw = hash.replace(/^#/, "");
    if (!raw) return { name: "landing" };

    const [pathPart, queryPart = ""] = raw.split("?");
    const params = new URLSearchParams(queryPart);

    if (pathPart === "admin") return { name: "admin" };
    if (pathPart === "owner/login") return { name: "owner-login" };
    if (pathPart === "owner") {
      return { name: "owner", token: params.get("token")?.trim() ?? "" };
    }
    if (pathPart.startsWith("r/")) {
      const slug = decode(pathPart.slice(2));
      if (!slug) return { name: "landing" };
      return {
        name: "review",
        slug,
        qrId: params.get("q")?.trim() ?? "",
        restaurantId: params.get("b")?.trim() ?? "",
        storeCode: params.get("store")?.trim() ?? "",
      };
    }
    if (pathPart === "review") return { name: "legacy-review", hash };
    return { name: "landing" };
  }

  const [first, second] = parts;
  const params = new URLSearchParams(hash.includes("?") ? hash.split("?")[1] : "");
  // Path query is read from window.location by callers when needed; hash params
  // are still accepted for old links that carried ?b=&q= after the hash.
  const search =
    typeof window !== "undefined" && parts.length > 0
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();

  if (first === "admin") return { name: "admin" };
  if (first === "internal" && second === "access" && parts[2] === "client") {
    return { name: "client-access-preview", combo: decode(parts[3] || "") };
  }
  if (first === "internal" && second === "access" && parts[2] === "user") {
    return { name: "user-access-preview", combo: decode(parts[3] || "") };
  }
  if (first === "user" && second === "login") return { name: "customer-login" };
  if (first === "login") return { name: "login" };
  if (first === "contact" && second === "scale") return { name: "scale-contact" };
  if (first === "signup") return { name: "signup" };
  if (first === "owner" && second === "login") return { name: "owner-login" };
  if (first === "confirm-email") return { name: "confirm-email" };
  if (first === "owner" && second === "forgot") return { name: "forgot-password" };
  if (first === "owner" && second === "reset") return { name: "reset-password" };
  if (first === "owner" && second) return { name: "owner", token: second };

  if (first === "review" && second) {
    return {
      name: "review",
      slug: second,
      qrId: search.get("q")?.trim() || params.get("q")?.trim() || "",
      restaurantId: search.get("b")?.trim() || params.get("b")?.trim() || "",
      storeCode: search.get("store")?.trim() || params.get("store")?.trim() || "",
    };
  }

  if (first === "menu" && second) return { name: "menu", slug: second };
  if (first === "queue" && second === "status") return { name: "queue-status", slug: "" };
  if (first === "queue" && second && parts[2] === "status") {
    return { name: "queue-status", slug: second };
  }
  if (first === "queue" && second) return { name: "queue", slug: second };
  if (first === "u" && second) return { name: "customer-home", businessId: second };
  if (first === "unavailable" && second) return { name: "unavailable", product: second };
  if (first === "thanks" && second) return { name: "thanks", type: second };
  if (first === "reward" && second === "wallet") return { name: "reward-wallet" };
  if (first === "reward" && second) {
    return {
      name: "reward",
      slug: second,
      qr: search.get("q")?.trim() || params.get("q")?.trim() || "",
    };
  }

  // Stable per-store codes. The API resolves either the slug or the code, so
  // printed `storeCode` links keep working even after a rename.
  if ((first === "r" || first === "m" || first === "q") && second) {
    return {
      name: "store",
      code: second,
      purpose: first === "r" ? "review" : first === "m" ? "menu" : "queue",
    };
  }

  if (first === "x" && second) return { name: "short", code: second };
  if (first === "b" && second) {
    return {
      name: "brand",
      brandId: second,
      purpose: purposeFrom(search.get("purpose")),
      storeCode: search.get("store")?.trim() ?? "",
    };
  }
  if (first === "c" && second) return { name: "customer", id: second };
  // Long-form alias used by the customer sign-in redirect and visit links.
  // `history` resolves through the signed-in session; an id covers old links.
  if (first === "customer" && second) return { name: "customer", id: second };

  if (first === "changelog") return { name: "changelog" };
  // REMOVED per client 13-Dec: /find and /search hidden. Keep landing redirect.
  if (first === "find" || first === "search") {
    return {
      name: "find",
      query: search.get("q")?.trim() ?? "",
      sort: search.get("sort")?.trim() || "rating",
    };
  }
  if (first === "about") return { name: "about" };
  if (first === "company") return { name: "company" };
  if (first === "industries") return { name: "industries" };

  return { name: "not-found" };
}
