import { listBusinesses } from "./business.js";

/**
 * A real sitemap instead of one hardcoded URL.
 *
 * Every outlet on the site has its own shareable review, menu and queue link,
 * and every chain has a store-finder page. Those are exactly the pages a search
 * engine should discover, and they change whenever an owner adds an outlet — so
 * the list is built from the same store the app reads, at request time.
 *
 * Owner and admin consoles are deliberately absent: they are private.
 *
 * Lives in `server/` (not only in the Netlify function) so the exact XML the
 * live site serves is also testable locally through the API.
 */

const DEFAULT_SITE = "https://silveri-connect.netlify.app";

export function siteOrigin() {
  return String(process.env.URL || DEFAULT_SITE).replace(/\/$/, "");
}

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function urlEntry(loc, { priority = 0.6, changefreq = "weekly", lastmod } = {}) {
  const lines = [`    <loc>${xmlEscape(loc)}</loc>`];
  if (lastmod) lines.push(`    <lastmod>${xmlEscape(lastmod)}</lastmod>`);
  lines.push(`    <changefreq>${changefreq}</changefreq>`);
  lines.push(`    <priority>${priority.toFixed(1)}</priority>`);
  return `  <url>\n${lines.join("\n")}\n  </url>`;
}

export async function buildSitemap() {
  const site = siteOrigin();

  let rawBusinesses = [];
  try {
    rawBusinesses = await listBusinesses();
  } catch (error) {
    console.warn("[sitemap] could not list stores:", (error && error.message) || error);
  }

  // Disabled / unapproved / expired stores must not be advertised to crawlers.
  const businesses = rawBusinesses.filter((doc) => {
    if (["pending", "rejected", "disabled", "expired"].includes(doc.status)) return false;
    return doc.subscription?.status !== "expired";
  });

  const entries = [
    urlEntry(`${site}/`, { priority: 1.0, changefreq: "monthly" }),
    urlEntry(`${site}/find`, { priority: 0.9 }),
    urlEntry(`${site}/demo`, { priority: 0.8, changefreq: "monthly" }),
    urlEntry(`${site}/changelog`, { priority: 0.5, changefreq: "weekly" }),
  ];

  const seen = new Set(["/", "/find", "/demo", "/changelog"]);
  const brands = new Set();

  for (const doc of businesses) {
    if (!doc || !doc.storeCode) continue;
    const code = encodeURIComponent(doc.storeCode);
    const lastmod = String(doc.updatedAt || doc.createdAt || "").slice(0, 10) || undefined;

    if (doc.brandId && !brands.has(doc.brandId)) {
      brands.add(doc.brandId);
      const path = `/b/${encodeURIComponent(doc.brandId)}`;
      if (!seen.has(path)) {
        seen.add(path);
        entries.push(urlEntry(`${site}${path}`, { priority: 0.8, lastmod }));
      }
    }

    const modules = doc.modules || { review: true, menu: true, queue: true };
    if (modules.review !== false) {
      const path = `/r/${code}`;
      if (!seen.has(path)) {
        seen.add(path);
        entries.push(urlEntry(`${site}${path}`, { priority: 0.7, lastmod }));
      }
    }
    if (modules.menu) {
      const path = `/m/${code}`;
      if (!seen.has(path)) {
        seen.add(path);
        entries.push(urlEntry(`${site}${path}`, { priority: 0.6, lastmod }));
      }
    }
    if (modules.queue) {
      const path = `/q/${code}`;
      if (!seen.has(path)) {
        seen.add(path);
        entries.push(urlEntry(`${site}${path}`, { priority: 0.5, lastmod }));
      }
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}
