/**
 * Review-pool builder.
 * Primary: AI (Groq) so the text is original, not copied from any reference site.
 * Fallback: deterministic human-written templates so the app always works
 * even without an API key (e.g. local dev / AI outage).
 */

const OPEN = {
  5: [
    "Had a genuinely great experience at {b}.",
    "Really enjoyed my visit to {b}.",
    "{b} exceeded my expectations.",
    "Loved my time at {b}.",
  ],
  4: [
    "Good experience at {b}.",
    "Happy with my visit to {b}.",
    "Solid choice with {b}.",
    "Pretty pleased with {b}.",
  ],
  3: [
    "Decent experience at {b}.",
    "An okay visit to {b}.",
    "Mixed feelings about {b}.",
    "Average visit to {b}.",
  ],
  2: [
    "Not the best experience at {b}.",
    "A bit disappointed with {b}.",
    "My visit to {b} could have been better.",
    "Expected more from {b}.",
  ],
  1: [
    "Really disappointed with {b}.",
    "Poor experience at {b}.",
    "Not happy with {b} at all.",
    "{b} needs serious improvement.",
  ],
};

const MID = {
  5: [
    "The food was fresh, hot and full of flavour.",
    "Service was quick and the staff were warm and helpful.",
    "The place was clean, comfortable and welcoming.",
    "Everything felt well managed and worth the price.",
  ],
  4: [
    "Most things were handled well.",
    "Service was smooth and the staff were polite.",
    "The food was tasty and the portions were fair.",
    "Overall it felt worth the money.",
  ],
  3: [
    "Nothing went wrong, but nothing stood out either.",
    "A few things could be better.",
    "Service was fine but a bit slow.",
    "Overall it was just okay.",
  ],
  2: [
    "Service felt slow and a bit disorganised.",
    "A few things were off during my visit.",
    "The experience felt rushed.",
    "It did not feel well managed.",
  ],
  1: [
    "The service was poor and nobody seemed to care.",
    "Things did not go well at all.",
    "It was a frustrating visit.",
    "Basic standards were missing.",
  ],
};

const CLOSE = {
  5: ["Highly recommended!", "Will definitely come back.", "Keep up the great work.", "A must-visit for sure."],
  4: ["Would visit again.", "Happy overall.", "Good job, team.", "Recommended."],
  3: ["Could improve with a little more attention.", "Some room to grow.", "Hoping it gets better next time.", "Fine for a quick visit."],
  2: ["Hoping it improves.", "Please look into this.", "Would think twice before returning.", "Could be much better."],
  1: ["Please take this feedback seriously.", "Expected much better.", "Hope the team fixes this.", "Would not recommend."],
};

function midsFor(type) {
  if (type === "salon" || type === "shop") {
    return {
      5: [
        "The service was quick and the staff were warm and helpful.",
        "The place was clean, comfortable and welcoming.",
        "Everything felt well managed and worth the price.",
        "I left genuinely happy with the result.",
      ],
      4: [
        "Most things were handled well.",
        "Service was smooth and the staff were polite.",
        "The result was good and the pricing felt fair.",
        "Overall it felt worth the money.",
      ],
      3: [
        "Nothing went wrong, but nothing stood out either.",
        "A few things could be better.",
        "Service was fine but a bit slow.",
        "Overall it was just okay.",
      ],
      2: [
        "Service felt slow and a bit disorganised.",
        "A few things were off during my visit.",
        "The experience felt rushed.",
        "It did not feel well managed.",
      ],
      1: [
        "The service was poor and nobody seemed to care.",
        "Things did not go well at all.",
        "It was a frustrating visit.",
        "Basic standards were missing.",
      ],
    };
  }
  return MID;
}

function templateFor(rating, business, type = "restaurant") {
  const openers = OPEN[rating];
  const mids = midsFor(type)[rating];
  const closers = CLOSE[rating];
  const out = new Set();
  for (let i = 0; out.size < 10 && i < 64; i++) {
    const opener = openers[i % openers.length].replace("{b}", business);
    const mid = mids[Math.floor(i / openers.length) % mids.length];
    const close = closers[i % closers.length];
    out.add(`${opener} ${mid} ${close}`.replace(/\s+/g, " ").trim());
  }
  return [...out].slice(0, 10);
}

export function fallbackPool(business, type = "restaurant") {
  return {
    1: templateFor(1, business, type),
    2: templateFor(2, business, type),
    3: templateFor(3, business, type),
    4: templateFor(4, business, type),
    5: templateFor(5, business, type),
  };
}

async function aiPool(business, address, type = "restaurant") {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "qwen/qwen3.8-27b",
        temperature: 0.9,
        max_tokens: 3200,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You write natural, varied Google review drafts in a real customer voice. Reply with strict JSON only, no markdown fences.",
          },
          {
            role: "user",
            content:
              `Business: ${business}.` +
              (address ? ` Address: ${address}.` : "") +
              ` Type: ${type}. ` +
              " Create exactly 10 short review drafts for each star rating 1,2,3,4,5. " +
              "1-2 stars: negative but constructive, never abusive. 3: neutral. 4-5: positive. " +
              "Each draft 10-25 words, varied sentence structure, no quotes, no emojis, no numbering. " +
              'Return only this JSON object: {"1":[10 strings],"2":[10],"3":[10],"4":[10],"5":[10]}',
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return null;

    const cleanedContent = content
      .trim()
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim();
    const start = cleanedContent.indexOf("{");
    const end = cleanedContent.lastIndexOf("}");
    const jsonText =
      start >= 0 && end > start ? cleanedContent.slice(start, end + 1) : cleanedContent;
    const parsed = JSON.parse(jsonText);

    const pool = {};
    let aiRatings = 0;
    for (const rating of [1, 2, 3, 4, 5]) {
      const arr = parsed?.[String(rating)];
      const cleaned = Array.isArray(arr)
        ? arr
            .map((item) => String(item).replace(/^["'\s]+|["'\s]+$/g, "").trim())
            .filter((item) => item.length > 8)
        : [];
      const unique = [...new Set(cleaned)].slice(0, 10);
      if (unique.length >= 8) aiRatings += 1;
      if (unique.length < 10) {
        for (const template of templateFor(rating, business, type)) {
          if (unique.length >= 10) break;
          if (!unique.includes(template)) unique.push(template);
        }
      }
      pool[rating] = unique.slice(0, 10);
    }
    if (aiRatings === 0) return null;
    return pool;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function buildReviewPool(business, address, type = "restaurant") {
  const ai = await aiPool(business, address, type);
  if (ai) return { source: "ai", byRating: ai };
  return { source: "template", byRating: fallbackPool(business, type) };
}
