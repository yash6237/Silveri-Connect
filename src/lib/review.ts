export type RatingValue = 1 | 2 | 3 | 4 | 5;

export type RatingMeta = {
  value: RatingValue;
  label: string;
  emoji: string;
  tagline: string;
  /** tailwind text colour for the active state */
  tone: string;
};

/**
 * Each star gets a human name + a one-line tagline.
 * 1 = worst, 5 = best (nicer wording than a bare "Poor").
 */
export const RATINGS: RatingMeta[] = [
  {
    value: 1,
    label: "Very Poor",
    emoji: "😞",
    tagline: "Something went really wrong.",
    tone: "text-red-400",
  },
  {
    value: 2,
    label: "Poor",
    emoji: "🙁",
    tagline: "Not a great experience.",
    tone: "text-orange-400",
  },
  {
    value: 3,
    label: "Average",
    emoji: "😐",
    tagline: "It was okay, nothing special.",
    tone: "text-amber-300",
  },
  {
    value: 4,
    label: "Great",
    emoji: "😊",
    tagline: "Really enjoyed it.",
    tone: "text-lime-300",
  },
  {
    value: 5,
    label: "Excellent",
    emoji: "🤩",
    tagline: "Absolutely loved it!",
    tone: "text-emerald-300",
  },
];

export function getRating(value: number): RatingMeta {
  return RATINGS.find((r) => r.value === value) ?? RATINGS[0];
}

export type ReviewConfig = {
  business: string;
  google: string;
  items: string;
};

export const EMPTY_CONFIG: ReviewConfig = {
  business: "",
  google: "",
  items: "",
};

/**
 * Build a paste-ready Google review link if the owner left it blank.
 */
export function resolveGoogleUrl(config: ReviewConfig): string {
  const custom = config.google.trim();
  if (custom) {
    return /^https?:\/\//i.test(custom) ? custom : `https://${custom}`;
  }
  const q = encodeURIComponent(`${config.business.trim() || "this business"} reviews`);
  return `https://www.google.com/search?q=${q}`;
}

const OPENERS: Record<RatingValue, string[]> = {
  5: [
    "Had a really good experience at {b}.",
    "Visited {b} recently and loved it.",
    "Genuinely impressed with {b}.",
  ],
  4: [
    "Good experience at {b}.",
    "Happy with my visit to {b}.",
    "Solid experience at {b}.",
  ],
  3: [
    "Decent experience at {b}.",
    "An okay visit to {b}.",
    "Mixed feelings about {b}.",
  ],
  2: [
    "Not the best experience at {b}.",
    "A bit disappointed with {b}.",
    "My visit to {b} could have been better.",
  ],
  1: [
    "Disappointed with my visit to {b}.",
    "Had a poor experience at {b}.",
    "Not happy with {b} at all.",
  ],
};

const MIDDLES: Record<RatingValue, string[]> = {
  5: [
    "Everything was smooth, the team was friendly and the place felt welcoming.",
    "Great service, clean place and genuine value for money.",
    "The staff really took care of us and the quality was top notch.",
  ],
  4: [
    "Service was quick and the staff were polite.",
    "Most things were handled well and it felt worth it.",
    "The team was helpful and the overall experience was smooth.",
  ],
  3: [
    "It was okay overall, though a few things could be better.",
    "Nothing went wrong, but nothing stood out either.",
    "Average experience — good in parts, could improve in others.",
  ],
  2: [
    "Service could be improved and I expected a bit more.",
    "A few things were off and it did not feel well managed.",
    "The experience felt rushed and could be handled better.",
  ],
  1: [
    "Things did not go well and it clearly needs improvement.",
    "The service was poor and nobody really seemed to care.",
    "I would not recommend it based on this visit.",
  ],
};

const CLOSERS: Record<RatingValue, string[]> = {
  5: ["Highly recommended!", "Will definitely come back.", "Keep it up!"],
  4: ["Happy overall and would visit again.", "Would recommend to friends.", "Good job overall."],
  3: ["Could be better with a little more attention.", "Some room to improve.", "Hopeful it gets better next time."],
  2: ["Hoping it improves for future customers.", "Would think twice before returning.", "Please look into this."],
  1: ["Please take this feedback seriously.", "Hope the team fixes this.", "Expected much better."],
};

function pick<T>(list: T[], seed: number): T {
  return list[Math.abs(seed) % list.length];
}

/**
 * Deterministic-but-varied review draft. `variant` lets the customer
 * regenerate a different wording for the same rating.
 */
export function buildReview(
  rating: RatingValue,
  config: ReviewConfig,
  variant = 0
): string {
  const business = config.business.trim() || "this place";
  const items = config.items.trim();
  const itemLine = items ? ` Especially liked ${items}.` : "";
  const seed = variant + business.length + rating;

  const opener = pick(OPENERS[rating], seed).replace("{b}", business);
  const middle = pick(MIDDLES[rating], seed + 1);
  const closer = pick(CLOSERS[rating], seed + 2);

  return `${opener} ${middle}${itemLine} ${closer}`.replace(/\s+/g, " ").trim();
}

/** Shareable URL that the QR code points to. Always the real demo page so the
 * scan shows the current flow (including the 1-2 star feedback popup). */
export function buildReviewUrl(config: ReviewConfig): string {
  const params = new URLSearchParams();
  params.set("qr", "demo");
  if (config.business.trim()) params.set("b", config.business.trim());
  if (config.google.trim()) params.set("g", config.google.trim());
  if (config.items.trim()) params.set("i", config.items.trim());
  const origin =
    typeof window === "undefined" ? "https://silveri-connect.netlify.app" : window.location.origin;
  return `${origin}/review/silveri-demo?${params.toString()}`;
}

export function parseReviewConfig(hash: string): ReviewConfig {
  const raw = hash.replace(/^#/, "");
  const queryIndex = raw.indexOf("?");
  if (queryIndex === -1) return { ...EMPTY_CONFIG };
  const params = new URLSearchParams(raw.slice(queryIndex + 1));
  return {
    business: params.get("b") ?? "",
    google: params.get("g") ?? "",
    items: params.get("i") ?? "",
  };
}

export function isReviewRoute(hash: string): boolean {
  return hash === "#review" || hash.startsWith("#review?");
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "business";
}
