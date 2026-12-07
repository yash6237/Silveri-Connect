import cors from "cors";
import express from "express";
import { z } from "zod";

export const app = express();

const allowedOrigins = (process.env.ALLOWED_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    methods: ["GET", "POST"],
  })
);
app.use(express.json({ limit: "32kb" }));

const leadSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(80),
  email: z.string().trim().email("Please enter a valid email.").max(160),
  business: z.string().trim().max(80).optional().default("Other"),
  phone: z
    .string()
    .trim()
    .max(24)
    .regex(/^[0-9+\-\s()]*$/, "Please enter a valid phone number.")
    .optional()
    .default(""),
  tools: z.array(z.string().trim().max(80)).max(20).optional().default([]),
});

const hits = new Map();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 8;

function rateLimit(req, res, next) {
  const forwarded = req.headers["x-nf-client-connection-ip"] ?? req.headers["x-forwarded-for"];
  const ip =
    (typeof forwarded === "string" ? forwarded.split(",")[0] : "")?.trim() ||
    req.socket.remoteAddress ||
    "unknown";
  const now = Date.now();
  const entry = hits.get(ip) ?? { count: 0, reset: now + WINDOW_MS };
  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + WINDOW_MS;
  }
  entry.count += 1;
  hits.set(ip, entry);
  if (hits.size > 5000) hits.clear();
  if (entry.count > MAX_REQUESTS) {
    res
      .set("Retry-After", String(Math.max(1, Math.ceil((entry.reset - now) / 1000))))
      .status(429)
      .json({ error: "Too many requests. Please try again in a minute." });
    return;
  }
  next();
}

let leadCount = 0;
const startedAt = Date.now();

app.get("/api/health", async (_req, res) => {
  let leads = leadCount;
  let storage = "memory";
  if (typeof app.locals.countLeads === "function") {
    try {
      leads = await app.locals.countLeads();
      storage = "blobs";
    } catch {
      storage = "memory-fallback";
    }
  }
  res.json({
    ok: true,
    service: "silveri-connect-api",
    leads,
    storage,
    uptime: Math.round((Date.now() - startedAt) / 1000),
  });
});

app.post("/api/lead", rateLimit, async (req, res) => {
  const parsed = leadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please check your details and try again.",
      issues: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const lead = {
    id: `lead_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };

  leadCount += 1;
  console.log(`[lead] received ${lead.id} (${lead.business})`);

  if (typeof app.locals.onLead === "function") {
    try {
      await app.locals.onLead(lead);
    } catch {
      console.warn(`[lead] durable persistence failed for ${lead.id}`);
    }
  }

  const webhook = process.env.LEAD_WEBHOOK_URL;
  if (webhook) {
    try {
      await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lead),
      });
    } catch {
      console.warn(`[lead] webhook delivery failed for ${lead.id}`);
    }
  }

  res.status(201).json({ ok: true, id: lead.id, message: "Lead received." });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found." });
});
