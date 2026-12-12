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

/* ------------------------------------------------------------------ */
/* Topic (category) reviews                                            */
/* ------------------------------------------------------------------ */

/**
 * The guest can narrow the drafts to a topic — Food, Staff Behaviour, Hygiene,
 * Pricing and so on. The neutral pool is AI-written; topic pools are composed
 * from these human-written trait lines so a chip tap is instant, free and works
 * even when the AI key is missing. Every topic keeps the same rating tone as the
 * neutral pool (1-2 negative, 3 neutral, 4-5 positive).
 */
const TRAITS = {
  food: {
    good: [
      "The food was fresh, hot and full of flavour.",
      "Portions were generous and every dish tasted good.",
      "The food came out well cooked and well presented.",
    ],
    mid: [
      "The food was decent but nothing memorable.",
      "A couple of dishes could have been better.",
      "Food was okay, just not special.",
    ],
    bad: [
      "The food was cold and bland.",
      "The food did not taste fresh.",
      "Portion size and quality were disappointing.",
    ],
  },
  taste: {
    good: [
      "The taste was spot on and well balanced.",
      "Every bite had proper flavour, not just spice.",
      "The taste was exactly what I hoped for.",
    ],
    mid: [
      "The taste was fine but a bit flat.",
      "Some dishes tasted better than others.",
      "Flavours were average overall.",
    ],
    bad: [
      "The taste was disappointing and bland.",
      "The flavours felt off.",
      "Nothing tasted fresh or well seasoned.",
    ],
  },
  service: {
    good: [
      "The service was quick and the staff were polite.",
      "Someone checked on us without us having to ask.",
      "Service was smooth from start to finish.",
    ],
    mid: [
      "Service was fine but a little slow.",
      "The staff were okay, not very attentive.",
      "Service worked, though it could be quicker.",
    ],
    bad: [
      "The service was slow and unattentive.",
      "Nobody seemed to notice us for a long time.",
      "Service felt disorganised.",
    ],
  },
  staff: {
    good: [
      "The staff were warm, polite and helpful.",
      "The team was well trained and friendly.",
      "Staff made the whole visit comfortable.",
    ],
    mid: [
      "The staff were polite but not proactive.",
      "Staff behaviour was average.",
      "The team was okay, nothing more.",
    ],
    bad: [
      "The staff were rude and inattentive.",
      "Staff behaviour was poor.",
      "The team did not seem to care.",
    ],
  },
  "staff behaviour": {
    good: [
      "Staff behaviour was polite and professional.",
      "The team spoke to every guest respectfully.",
      "Staff behaviour made the visit pleasant.",
    ],
    mid: [
      "Staff behaviour was acceptable but not warm.",
      "The team was civil, nothing more.",
      "Staff behaviour was average.",
    ],
    bad: [
      "Staff behaviour was rude and dismissive.",
      "The team was unprofessional with guests.",
      "Staff behaviour needs serious improvement.",
    ],
  },
  behaviour: {
    good: [
      "Staff behaviour was polite and professional.",
      "The team treated every guest respectfully.",
      "Behaviour of the staff was genuinely good.",
    ],
    mid: [
      "Staff behaviour was acceptable but not warm.",
      "The team was civil, nothing more.",
      "Behaviour was average overall.",
    ],
    bad: [
      "Staff behaviour was rude and dismissive.",
      "The team was unprofessional with guests.",
      "Behaviour of the staff needs improvement.",
    ],
  },
  hygiene: {
    good: [
      "Hygiene was clearly maintained throughout.",
      "The place felt hygienic and well looked after.",
      "Clean counters and fresh linen — hygiene was visible.",
    ],
    mid: [
      "Hygiene was okay but could be better.",
      "Some areas needed a quick clean.",
      "Hygiene was average for this kind of place.",
    ],
    bad: [
      "Hygiene was not up to the mark.",
      "The place did not feel clean or hygienic.",
      "Basic hygiene standards were missing.",
    ],
  },
  pricing: {
    good: [
      "Pricing felt fair for the quality.",
      "Good value for the money.",
      "The price was reasonable for what we got.",
    ],
    mid: [
      "Pricing was okay but slightly high.",
      "Value for money was average.",
      "Price felt a bit much for the portion.",
    ],
    bad: [
      "Pricing felt too high for what we got.",
      "Not worth the money.",
      "Overpriced for the quality.",
    ],
  },
  price: {
    good: [
      "The price was fair for the quality.",
      "Good value at this price.",
      "Pricing was honest and reasonable.",
    ],
    mid: [
      "The price was okay but not a bargain.",
      "Average value for the money.",
      "Price was slightly on the higher side.",
    ],
    bad: [
      "The price was too high for the quality.",
      "Not worth what we paid.",
      "Overpriced, honestly.",
    ],
  },
  haircut: {
    good: [
      "The haircut came out exactly how I asked.",
      "Clean cut, neat finish, exactly what I wanted.",
      "The haircut was sharp and well done.",
    ],
    mid: [
      "The haircut was okay but not exactly what I asked.",
      "Cut was decent, finishing could be better.",
      "Haircut was average overall.",
    ],
    bad: [
      "The haircut was not what I asked for.",
      "The cut was uneven and rushed.",
      "I was not happy with the haircut at all.",
    ],
  },
  product: {
    good: [
      "The product quality was solid.",
      "The product was exactly as described.",
      "Good product range and genuine quality.",
    ],
    mid: [
      "Product quality was average.",
      "The product was okay but not great.",
      "Limited choice in the product range.",
    ],
    bad: [
      "The product quality was below expectations.",
      "The product did not match what was shown.",
      "Poor product quality.",
    ],
  },
  cleanliness: {
    good: [
      "The place was clean and well kept.",
      "Tables and counters were spotless.",
      "Cleanliness was clearly a priority.",
    ],
    mid: [
      "Cleanliness was okay but not perfect.",
      "A few corners needed attention.",
      "The place was reasonably clean.",
    ],
    bad: [
      "The place was not clean.",
      "Cleanliness was clearly neglected.",
      "Tables and floors were dirty.",
    ],
  },
  ambience: {
    good: [
      "The ambience was calm, clean and comfortable.",
      "Lighting, music and seating all felt right.",
      "Great ambience for sitting and relaxing.",
    ],
    mid: [
      "The ambience was okay but a bit plain.",
      "Ambience could be improved with a little effort.",
      "Nothing wrong with the ambience, nothing great either.",
    ],
    bad: [
      "The ambience felt dull and cramped.",
      "Too noisy and uncomfortable to sit for long.",
      "The ambience did not match the price.",
    ],
  },
  delivery: {
    good: [
      "Delivery was quick and everything arrived intact.",
      "The order reached hot and well packed.",
      "Delivery timing was exactly as promised.",
    ],
    mid: [
      "Delivery was okay but took longer than expected.",
      "Packing was fine, timing was average.",
      "Delivery was acceptable, nothing more.",
    ],
    bad: [
      "Delivery was late and badly packed.",
      "The order arrived cold.",
      "Delivery took far too long.",
    ],
  },
  waiting: {
    good: [
      "There was hardly any waiting time.",
      "We were seated and served quickly.",
      "The wait was shorter than expected.",
    ],
    mid: [
      "The waiting time was average.",
      "We had to wait a bit longer than expected.",
      "Waiting was fine, not too long.",
    ],
    bad: [
      "The waiting time was far too long.",
      "We waited ages with no update.",
      "Waiting was badly managed.",
    ],
  },
  quality: {
    good: [
      "The quality was consistently good.",
      "Quality matched the price and the hype.",
      "Everything felt well made and well handled.",
    ],
    mid: [
      "Quality was average overall.",
      "Some things were good, some were not.",
      "Quality could be more consistent.",
    ],
    bad: [
      "The quality was poor.",
      "Quality did not match the price.",
      "Standards were well below expectations.",
    ],
  },
};

function genericTraits(label) {
  const topic = label.trim().toLowerCase();
  return {
    good: [`The ${topic} was genuinely good.`, `No complaints about the ${topic}.`, `${label} was handled really well.`],
    mid: [`The ${topic} was average.`, `${label} could be better.`, `Nothing special about the ${topic}.`],
    bad: [`The ${topic} was disappointing.`, `${label} needs serious improvement.`, `I expected much better ${topic}.`],
  };
}

/** Rating-aware topic pool: 10 drafts per star, same shape as `fallbackPool`. */
export function categoryPool(business, category) {
  const label = String(category || "").trim();
  const traits = TRAITS[label.toLowerCase()] || genericTraits(label || "experience");
  const pool = {};
  for (const rating of [1, 2, 3, 4, 5]) {
    const mids =
      rating >= 4 ? traits.good : rating === 3 ? traits.mid : traits.bad;
    const openers = OPEN[rating] || OPEN[3];
    const closers = CLOSE[rating] || CLOSE[3];
    const lines = new Set();
    for (let i = 0; lines.size < 10 && i < 80; i += 1) {
      const opener = openers[i % openers.length].replace("{b}", business);
      const mid = mids[Math.floor(i / openers.length) % mids.length];
      const close = closers[(i + rating) % closers.length];
      lines.add(`${opener} ${mid} ${close}`.replace(/\s+/g, " ").trim());
    }
    pool[rating] = [...lines].slice(0, 10);
  }
  return pool;
}
