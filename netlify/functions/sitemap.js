import { connectLambda } from "@netlify/blobs";
import { buildSitemap } from "../../server/sitemap.js";

/**
 * `/sitemap.xml` for the live site.
 *
 * The builder lives in `server/sitemap.js` so the same XML is covered by the
 * local smoke tests; this wrapper only wires it into a Netlify function.
 */
export const handler = async (event) => {
  connectLambda(event);

  const xml = await buildSitemap();

  return {
    statusCode: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=600, stale-while-revalidate=3600",
    },
    body: xml,
  };
};
