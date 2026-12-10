import { useEffect } from "react";

/**
 * Per-page metadata for a single-page app.
 *
 * Every shareable link on this site is opened by someone who was handed a QR or
 * a WhatsApp message, so the preview has to say *which outlet* it is before the
 * site even loads. `index.html` can only describe the homepage; this hook
 * rewrites the title, description, canonical URL, Open Graph/Twitter tags and a
 * JSON-LD block whenever a real page mounts.
 *
 * All values are written, never appended, so navigating between pages cannot
 * leave two `og:title` tags behind.
 */

export const SITE_URL = "https://silveri-connect.netlify.app";
export const SITE_NAME = "Silveri Connect";
export const DEFAULT_TITLE = "Silveri Connect | Digital Business Tools for Indian Businesses";
export const DEFAULT_DESCRIPTION =
  "QR reviews, digital menus and walk-in queues for Indian businesses. One link per outlet, real ratings only, no app for the customer.";
export const DEFAULT_IMAGE = `${SITE_URL}/og.png`;

export type PageMeta = {
  title?: string;
  description?: string;
  /** Path only, e.g. `/r/sdk-koramangala-01`. Canonical is built from it. */
  path?: string;
  image?: string;
  /** Admin, owner and customer pages should never be indexed. */
  noindex?: boolean;
  /** schema.org object (or a list of them) rendered as page JSON-LD. */
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
};

function metaTag(attr: "name" | "property", key: string): HTMLMetaElement {
  const selector = `meta[${attr}="${key}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (existing) return existing;
  const el = document.createElement("meta");
  el.setAttribute(attr, key);
  document.head.appendChild(el);
  return el;
}

function linkTag(rel: string): HTMLLinkElement {
  const existing = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (existing) return existing;
  const el = document.createElement("link");
  el.rel = rel;
  document.head.appendChild(el);
  return el;
}

function absolute(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

const JSON_LD_ID = "page-jsonld";

export function applyPageMeta(meta: PageMeta): void {
  if (typeof document === "undefined") return;

  const path = meta.path ?? `${window.location.pathname}${window.location.search}`;
  const url = absolute(path);
  const title = meta.title || DEFAULT_TITLE;
  const description = meta.description || DEFAULT_DESCRIPTION;
  const image = absolute(meta.image || DEFAULT_IMAGE);

  document.title = title;

  metaTag("name", "description").content = description;
  metaTag("name", "robots").content = meta.noindex
    ? "noindex, nofollow"
    : "index, follow, max-image-preview:large";

  linkTag("canonical").href = url;

  metaTag("property", "og:type").content = "website";
  metaTag("property", "og:site_name").content = SITE_NAME;
  metaTag("property", "og:locale").content = "en_IN";
  metaTag("property", "og:url").content = url;
  metaTag("property", "og:title").content = title;
  metaTag("property", "og:description").content = description;
  metaTag("property", "og:image").content = image;

  metaTag("name", "twitter:card").content = "summary_large_image";
  metaTag("name", "twitter:title").content = title;
  metaTag("name", "twitter:description").content = description;
  metaTag("name", "twitter:image").content = image;

  const old = document.getElementById(JSON_LD_ID);
  if (old) old.remove();
  if (meta.jsonLd) {
    const script = document.createElement("script");
    script.id = JSON_LD_ID;
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(meta.jsonLd);
    document.head.appendChild(script);
  }
}

export function usePageMeta(meta: PageMeta): void {
  const key = JSON.stringify(meta);
  useEffect(() => {
    applyPageMeta(meta);
    // `key` stands in for every field: callers pass literals, so a shallow
    // string compare is enough to avoid rewriting the head on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** A place, not a product page: gives Google the name, address and score. */
export function localBusinessJsonLd(input: {
  name: string;
  url: string;
  address?: string;
  phone?: string;
  image?: string;
  rating?: { count: number; avg: number | null; demo?: boolean } | null;
}): Record<string, unknown> {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: input.name,
    url: absolute(input.url),
  };
  if (input.address) data.address = { "@type": "PostalAddress", streetAddress: input.address };
  if (input.phone) data.telephone = input.phone;
  if (input.image) data.image = absolute(input.image);

  // Only real guest ratings are published as structured data. A demo sample is
  // not an opinion, and marking it up as one would be a lie to Google.
  if (input.rating && !input.rating.demo && input.rating.count > 0 && input.rating.avg != null) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(input.rating.avg.toFixed(1)),
      reviewCount: input.rating.count,
      bestRating: 5,
      worstRating: 1,
    };
  }
  return data;
}
