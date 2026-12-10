// Local-only: the sitemap must list real outlet links and never private ones.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const SITE = "https://silveri-connect.netlify.app";
let pass = 0;
let fail = 0;

function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

const res = await fetch(`${BASE}/api/public/sitemap.xml`);
const xml = await res.text();

check("sitemap answers 200", res.status === 200, String(res.status));
check(
  "sitemap is XML",
  String(res.headers.get("content-type") || "").includes("xml"),
  String(res.headers.get("content-type"))
);
check(
  "sitemap is a urlset",
  xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'),
  xml.slice(0, 80)
);

check("homepage is listed", xml.includes(`<loc>${SITE}/</loc>`));
check("store finder is listed", xml.includes(`<loc>${SITE}/find</loc>`));

// These outlets were created by smoke-search.mjs against the same server.
check(
  "brand page is listed once",
  xml.split(`<loc>${SITE}/b/amazon-fresh</loc>`).length === 2,
  String(xml.split(`<loc>${SITE}/b/amazon-fresh</loc>`).length - 1)
);
check(
  "rated outlet review link is listed",
  xml.includes(`<loc>${SITE}/r/amazon-koramangala-01</loc>`)
);
check(
  "rated outlet menu link is listed",
  xml.includes(`<loc>${SITE}/m/amazon-koramangala-01</loc>`)
);
check(
  "a queue-disabled outlet has no queue link",
  !xml.includes(`/q/amazon-koramangala-01`)
);
check(
  "unrated outlet link is still listed",
  xml.includes(`<loc>${SITE}/r/amazon-gachibowli-02</loc>`)
);

// Private surfaces must never appear in a public sitemap.
check("admin is not listed", !xml.includes("/admin"));
check("owner console is not listed", !xml.includes("/owner"));
check("customer history is not listed", !xml.includes(`<loc>${SITE}/c/`));

check(
  "every url is absolute",
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].every((match) => match[1].startsWith(SITE)),
  String([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].length)
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
