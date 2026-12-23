import {
  BadgeCheck,
  Bot,
  Briefcase,
  Gift,
  Globe,
  ListOrdered,
  Lock,
  MapPin,
  QrCode,
  Rocket,
  Scissors,
  Smartphone,
  Sprout,
  Star,
  Stethoscope,
  Store,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { PlanFeature } from "./lib/app-api";

/** What a single product, sold without a dashboard, leaves out. */
export const singleProductLimits = ["No dashboard", "You can't add or edit data yourself"];

export type Category = "QR Review" | "Digital Menu" | "Digital Reward" | "Waiting Queue";

export type Product = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  badge?: string;
  badgeTone?: "amber" | "green" | "silver";
  category: Category;
  icon: LucideIcon;
  /** Shown until the live points load. */
  features: string[];
  /** The matching product in the plan catalogue. */
  feature: PlanFeature;
  mockup: string;
};

export const categories: Category[] = [
  "QR Review",
  "Digital Menu",
  "Digital Reward",
  "Waiting Queue",
];

export const products: Product[] = [
  {
    id: "ai-review",
    feature: "review",
    name: "QR Review",
    tagline: "Turn a happy visit into a Google review before they leave.",
    description:
      "One scan opens a short, friendly flow: pick a rating, choose a draft that sounds human, and post it on Google. No typing, no app, no awkward ask.",
    badge: "Most popular",
    badgeTone: "amber",
    category: "QR Review",
    icon: Star,
    features: ["User page + QR", "Total, positive and negative reviews"],
    mockup: "review",
  },
  {
    id: "qr-menu",
    feature: "menu",
    name: "Digital Menu",
    tagline: "Your menu on every guest's phone.",
    description:
      "Guests scan the code on the table and get a clean mobile menu — no reprinting, no app, no waiting for a waiter.",
    category: "Digital Menu",
    icon: QrCode,
    features: ["User page + QR", "Menu scan numbers"],
    mockup: "menu",
  },
  {
    id: "loyalty",
    feature: "rewards",
    name: "Digital Reward",
    tagline: "Reward the people who keep coming back.",
    description:
      "Give regulars points for their visits and let them claim a reward in the browser. One simple loyalty loop, without cards to print or apps to install.",
    category: "Digital Reward",
    icon: Gift,
    features: ["User page + QR", "Reward request numbers"],
    mockup: "loyalty",
  },
  {
    id: "tapqueue",
    feature: "queue",
    name: "Waiting Queue",
    tagline: "Give every guest a token, not a crowded waiting area.",
    description:
      "Guests sign in, join from a QR code, follow their position live and get a message when their turn is close. Staff call the next token from one simple screen.",
    badge: "New",
    badgeTone: "amber",
    category: "Waiting Queue",
    icon: ListOrdered,
    features: ["User page + QR", "Today's token numbers"],
    mockup: "queue",
  },
];

export const coreProductIds = products.map((product) => product.id);

export const coreProducts: Product[] = products;

export type Goal = {
  id: string;
  title: string;
  description: string;
  productId: string;
  icon: LucideIcon;
  mockup: string;
};

export const goals: Goal[] = [
  {
    id: "more-reviews",
    title: "Collect more Google reviews",
    description: "Give happy guests a fast, friendly way to say what they liked.",
    productId: "ai-review",
    icon: Star,
    mockup: "review",
  },
  {
    id: "repeat-customers",
    title: "Bring regulars back",
    description: "Give points for visits and let customers claim a reward when they return.",
    productId: "loyalty",
    icon: Gift,
    mockup: "loyalty",
  },
  {
    id: "digital-menu",
    title: "Share a digital menu",
    description: "Publish your menu once and let customers browse it on their own phone.",
    productId: "qr-menu",
    icon: QrCode,
    mockup: "menu",
  },
  {
    id: "less-crowding",
    title: "Keep the waiting area calm",
    description: "Hand out digital tokens so guests can wait wherever they like.",
    productId: "tapqueue",
    icon: ListOrdered,
    mockup: "queue",
  },
];

export const stats = [
  { value: "0", label: "Apps for guests" },
  { value: "4", label: "Live modules" },
  { value: "1 tap", label: "To rate or join" },
  { value: "100%", label: "Links shareable" },
];

export type JourneyStep = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  icon: LucideIcon;
};

export const journey: JourneyStep[] = [
  {
    id: "discover",
    title: "Discover",
    subtitle: "QR Review",
    description: "A guest spots your QR stand or link and opens it in seconds.",
    icon: QrCode,
  },
  {
    id: "engage",
    title: "Browse",
    subtitle: "Digital Menu",
    description: "Your menu loads in the browser — no install, no sign-up.",
    icon: Smartphone,
  },
  {
    id: "review",
    title: "Review",
    subtitle: "QR Review",
    description: "Happy guests post publicly; unhappy ones tell you privately.",
    icon: Star,
  },
  {
    id: "return",
    title: "Return",
    subtitle: "Digital Reward",
    description: "Digital rewards give them a reason to come back.",
    icon: Gift,
  },
  {
    id: "grow",
    title: "Grow",
    subtitle: "Waiting Queue",
    description: "See what is working and switch on the next tool when you need it.",
    icon: TrendingUp,
  },
];

export type Industry = {
  id: string;
  name: string;
  icon: LucideIcon;
  summary: string;
  tools: string[];
  metric: { value: string; label: string };
  mockup: string;
};

export const industries: Industry[] = [
  {
    id: "restaurants",
    name: "Restaurants & Cafes",
    icon: UtensilsCrossed,
    summary:
      "Menus, reviews and queue tokens that keep tables moving and guests coming back.",
    tools: ["Digital Menu", "QR Review", "Waiting Queue", "Digital Reward"],
    metric: { value: "Token", label: "live queue" },
    mockup: "menu",
  },
  {
    id: "salons",
    name: "Salons & Barbers",
    icon: Scissors,
    summary:
      "Let clients join the queue, leave feedback and reward the ones who return.",
    tools: ["Waiting Queue", "Digital Reward", "QR Review"],
    metric: { value: "QR", label: "guest check-in" },
    mockup: "queue",
  },
  {
    id: "clinics",
    name: "Clinics & Hospitals",
    icon: Stethoscope,
    summary:
      "Digital tokens keep the waiting room calm, while reviews build trust.",
    tools: ["Waiting Queue", "QR Review", "Digital Menu"],
    metric: { value: "Live", label: "waiting count" },
    mockup: "queue",
  },
  {
    id: "retail",
    name: "Shops & Retail",
    icon: Store,
    summary:
      "Turn every counter and carry bag into a reason for the next visit.",
    tools: ["Digital Reward", "QR Review", "Digital Menu"],
    metric: { value: "1 link", label: "per outlet" },
    mockup: "loyalty",
  },
  {
    id: "professionals",
    name: "Professionals",
    icon: Briefcase,
    summary:
      "A clean digital presence that makes a first meeting feel premium.",
    tools: ["QR Review", "Digital Menu", "Digital Reward"],
    metric: { value: "1 scan", label: "to share everything" },
    mockup: "profile",
  },
];

export type Reason = {
  icon: LucideIcon;
  title: string;
  description: string;
};

export const reasons: Reason[] = [
  {
    icon: Smartphone,
    title: "No app required",
    description:
      "Everything opens in the phone browser after a scan. There is nothing for customers to download.",
  },
  {
    icon: Bot,
    title: "AI where it saves time",
    description:
      "AI handles the blank-page moments — review drafts and replies — while your voice stays yours.",
  },
  {
    icon: Rocket,
    title: "Easy to start",
    description:
      "Pick one product, finish setup in a few minutes and add more only when you need them.",
  },
  {
    icon: Sprout,
    title: "Built to grow",
    description:
      "Menus, queues and rewards can share one account as your business expands.",
  },
  {
    icon: MapPin,
    title: "Made for India",
    description:
      "Local pricing, Indian English and payments through Razorpay make it feel familiar from day one.",
  },
];

export const trustPoints = [
  { icon: Lock, label: "SSL secure payments" },
  { icon: Wallet, label: "Razorpay + PayPal" },
  { icon: BadgeCheck, label: "No lock-in" },
  { icon: Globe, label: "Made in India" },
];

export type FAQ = { question: string; answer: string };

export const faqs: FAQ[] = [
  {
    question: "What is Silveri Connect?",
    answer:
      "Silveri Connect is a set of browser-based tools for local businesses: QR Review, Digital Menu, Digital Reward and Waiting Queue. Each can run alone or together.",
  },
  {
    question: "Do my customers need to install an app?",
    answer:
      "Not at all. A QR scan opens the page in the phone's browser, so there is nothing to download or update.",
  },
  {
    question: "Can I start with only one tool?",
    answer:
      "Yes. You can begin with QR Review, Digital Menu, Digital Reward or Waiting Queue and add the rest later. No bundle is forced on you.",
  },
  {
    question: "Which businesses use Silveri Connect?",
    answer:
      "Cafes, restaurants, salons, clinics, shops and solo professionals — anyone who serves customers face to face.",
  },
  {
    question: "Is there a free plan?",
    answer:
      "You can start with one product and upgrade when you are ready. Contact us for the current Starter, Growth and Scale options.",
  },
  {
    question: "How do payments work?",
    answer:
      "Indian payments run through Razorpay. For international cards, PayPal can be arranged on request.",
  },
  {
    question: "How fast can I go live?",
    answer:
      "A review, menu or queue page usually takes a few minutes. You can start with one product and add more later.",
  },
];

export const marqueeTools = [
  "QR Review",
  "Digital Menu",
  "Digital Reward",
  "Waiting Queue",
];

export const navLinks = [
  { label: "Products", href: "#products" },
  { label: "How it works", href: "/company" },
  { label: "What we offer", href: "/industries" },
  { label: "About", href: "/about" },
];
