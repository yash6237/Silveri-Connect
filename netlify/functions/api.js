import serverless from "serverless-http";
import { connectLambda, getStore } from "@netlify/blobs";
import { app } from "../../server/app.js";

const base = "/.netlify/functions/api";
const storeName = "silveri-leads";
const request = serverless(app, {
  // Express sends uploaded logos and menu photos as raw image Buffers. Without
  // this, serverless-http decodes them as UTF-8 strings, replacing every byte
  // with 0xEF 0xBF 0xBD so the browser receives a broken image.
  binary: ["image/*"],
});

app.locals.onLead = async (lead) => {
  const store = getStore(storeName);
  await store.setJSON(lead.id, lead);
};

app.locals.countLeads = async () => {
  const store = getStore(storeName);
  let count = 0;
  for await (const page of store.list({ paginate: true })) {
    count += page.blobs.filter((blob) => blob.key.startsWith("lead_")).length;
  }
  return count;
};

export const handler = async (event, context) => {
  connectLambda(event);
  if (typeof event.path === "string" && event.path.startsWith(base)) {
    event.path = `/api${event.path.slice(base.length)}`;
  }
  return request(event, context);
};
