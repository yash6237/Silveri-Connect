import {
  BadgeCheck,
  Bot,
  Briefcase,
  CalendarCheck,
  Gift,
  Globe,
  IdCard,
  ListOrdered,
  Lock,
  MapPin,
  MessageSquareReply,
  Nfc,
  QrCode,
  Rocket,
  Scissors,
  ShieldCheck,
  Smartphone,
  Sprout,
  Star,
  Stethoscope,
  Store,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

export type Category =
  | "Reviews"
  | "Menu & Orders"
  | "Loyalty"
  | "Queue & Booking"
  | "Presence"
  | "Hardware"
  | "Free";

export type Product = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  price: string;
  badge?: string;
  badgeTone?: "amber" | "green" | "silver";
  category: Category;
  icon: LucideIcon;
  features: string[];
  mockup: string;
};

export const categories: Category[] = [
  "Reviews",
  "Menu & Orders",
  "Loyalty",
  "Queue & Booking",
  "Presence",
  "Hardware",
  "Free",
];

export const products: Product[] = [
  {
    id: "ai-review",
    name: "AI Review Assistant",
    tagline: "Turn a happy visit into a Google review before they leave.",
    description:
      "One scan opens a short, friendly flow: pick a rating, choose a draft that sounds human, and post it on Google. No typing, no app, no awkward ask.",
    price: "From ₹58.25/mo",
    badge: "Most popular",
    badgeTone: "amber",
    category: "Reviews",
    icon: Star,
    features: ["QR to review", "AI-written drafts", "Works on any phone"],
    mockup: "review",
  },
  {
    id: "smart-review",
    name: "Private Feedback Inbox",
    tagline: "A rough visit can reach you quietly — without blocking anyone's review.",
    description:
      "Every rating can still be posted wherever the guest wants. If they would rather tell you directly, they can send a private note that only you see. No review gating, no hidden stars.",
    price: "Included",
    badge: "Owner inbox",
    badgeTone: "green",
    category: "Reviews",
    icon: ShieldCheck,
    features: ["Optional private note", "Owner-only inbox", "No gated reviews"],
    mockup: "filter",
  },
  {
    id: "qr-menu",
    name: "QR Digital Menu",
    tagline: "A menu you can update from your phone, any time.",
    description:
      "Add sections, photos and prices in minutes. Guests scan the code on the table and get a clean mobile menu — no reprinting, no app, no waiting for a waiter.",
    price: "From ₹49/mo",
    category: "Menu & Orders",
    icon: QrCode,
    features: ["No app needed", "Mobile-friendly menu", "Table + takeaway"],
    mockup: "menu",
  },
  {
    id: "loyalty",
    name: "Digital Rewards",
    tagline: "Reward the people who keep coming back.",
    description:
      "Digital stamp cards live in the customer's browser. Set the reward, watch visits add up, and see which regulars are due for a nudge.",
    price: "From ₹99/mo",
    category: "Loyalty",
    icon: Gift,
    features: ["Digital stamp cards", "Repeat-visit rewards", "Customer insights"],
    mockup: "loyalty",
  },
  {
    id: "tapqueue",
    name: "Waiting Queue",
    tagline: "Give every guest a token, not a crowded waiting area.",
    description:
      "Guests join from a QR code, follow their position live and get a message when their turn is close. Staff call the next token from one simple screen.",
    price: "Free trial · ₹299/mo",
    badge: "New",
    badgeTone: "amber",
    category: "Queue & Booking",
    icon: ListOrdered,
    features: ["QR registration", "SMS tokens", "Live dashboard"],
    mockup: "queue",
  },
  {
    id: "appointment-booking",
    name: "Appointment Booking",
    tagline: "Let clients pick a service and a slot without calling.",
    description:
      "Show your services, team and open times. Bookings land on your calendar with a confirmation message, and reminders cut down on no-shows.",
    price: "Free trial · ₹199/mo",
    category: "Queue & Booking",
    icon: CalendarCheck,
    features: ["Service + slot picker", "SMS confirmation", "Staff calendar"],
    mockup: "appointment",
  },
  {
    id: "reply-gen",
    name: "AI Review Reply",
    tagline: "Answer every Google review in minutes, in your own voice.",
    description:
      "Paste a review and get a polite draft that matches the tone. Tweak a line if you want, then copy and post. Sentiment tags show what needs attention first.",
    price: "Free to start",
    category: "Reviews",
    icon: MessageSquareReply,
    features: ["Natural replies", "Sentiment detection", "Copy and post"],
    mockup: "reply",
  },
  {
    id: "nfc-profile",
    name: "NFC Digital Profile",
    tagline: "Your whole business card, one tap away.",
    description:
      "Share contact details, location, menu and social links from a single link, QR code or NFC card. Change anything later without reprinting.",
    price: "Free to create",
    badge: "Free",
    badgeTone: "green",
    category: "Presence",
    icon: IdCard,
    features: ["Tap or scan", "All links in one place", "Always up to date"],
    mockup: "profile",
  },
  {
    id: "qr-generator",
    name: "Free QR Generator",
    tagline: "Any link, any message, one clean QR code.",
    description:
      "Make codes for a URL, WhatsApp chat, UPI payment, email or plain text. Preview it, download it and start using it — no account needed.",
    price: "100% free",
    badge: "Free",
    badgeTone: "green",
    category: "Free",
    icon: Zap,
    features: ["No signup", "UPI and WhatsApp presets", "Instant download"],
    mockup: "qr",
  },
  {
    id: "nfc-cards",
    name: "NFC Cards & QR Stands",
    tagline: "Physical pieces that make the digital handoff effortless.",
    description:
      "Durable NFC cards, review cards, table tents and counter stands. Tap or scan works every time, and the design fits a busy Indian counter.",
    price: "Shop online",
    category: "Hardware",
    icon: Nfc,
    features: ["NFC business cards", "Table + counter stands", "Made for daily use"],
    mockup: "nfc",
  },
];

/**
 * The four products the client wants on the public site: AI review, digital
 * QR (menu), digital rewards and waiting queue. Everything else still exists in
 * `products` for the footer/goals, but the landing grid shows these four.
 */
export const coreProductIds = ["ai-review", "qr-menu", "loyalty", "tapqueue"];

export const coreProducts: Product[] = products.filter((product) =>
  coreProductIds.includes(product.id)
);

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
    description: "Reward visits automatically and give people a reason to return.",
    productId: "loyalty",
    icon: Gift,
    mockup: "loyalty",
  },
  {
    id: "digital-orders",
    title: "Take orders online",
    description: "Publish your menu and let customers order without downloading anything.",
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
  {
    id: "more-appointments",
    title: "Fill your appointment book",
    description: "Let clients choose a service and a time that suits them.",
    productId: "appointment-booking",
    icon: CalendarCheck,
    mockup: "appointment",
  },
  {
    id: "digital-presence",
    title: "Look professional online",
    description: "Share your details, menu and links with a single tap or scan.",
    productId: "nfc-profile",
    icon: IdCard,
    mockup: "profile",
  },
  {
    id: "reply-faster",
    title: "Stay on top of reviews",
    description: "Draft thoughtful replies quickly and spot the feedback that needs action.",
    productId: "reply-gen",
    icon: MessageSquareReply,
    mockup: "reply",
  },
];

export const stats = [
  { value: "0", label: "Apps for guests" },
  { value: "3", label: "Live modules" },
  { value: "1 tap", label: "To rate or join" },
  { value: "100%", label: "Links shareable" },
  { value: "Demo", label: "Try before you buy" },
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
    subtitle: "QR & NFC",
    description: "A guest spots your stand, card or link and opens it in seconds.",
    icon: QrCode,
  },
  {
    id: "engage",
    title: "Engage",
    subtitle: "Menu & Profile",
    description: "Your menu or profile loads in the browser — no install, no sign-up.",
    icon: Smartphone,
  },
  {
    id: "review",
    title: "Review",
    subtitle: "Smart & AI",
    description: "Happy guests post publicly; unhappy ones tell you privately.",
    icon: Star,
  },
  {
    id: "return",
    title: "Return",
    subtitle: "Loyalty & Rewards",
    description: "Digital rewards give them a reason to come back.",
    icon: Gift,
  },
  {
    id: "grow",
    title: "Grow",
    subtitle: "AI & Insights",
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
    name: "Restaurants & Cafés",
    icon: UtensilsCrossed,
    summary:
      "Menus, reviews and queue tokens that keep tables moving and guests coming back.",
    tools: ["QR Menu", "Reviews", "TapQueue", "Loyalty"],
    metric: { value: "Token", label: "live queue" },
    mockup: "menu",
  },
  {
    id: "salons",
    name: "Salons & Barbers",
    icon: Scissors,
    summary:
      "Let clients book their own slot and reward the ones who return.",
    tools: ["Appointments", "Loyalty", "Reviews"],
    metric: { value: "QR", label: "guest check-in" },
    mockup: "appointment",
  },
  {
    id: "clinics",
    name: "Clinics & Hospitals",
    icon: Stethoscope,
    summary:
      "Digital tokens keep the waiting room calm, while your profile builds trust.",
    tools: ["TapQueue", "Profile", "Reviews"],
    metric: { value: "Live", label: "waiting count" },
    mockup: "queue",
  },
  {
    id: "retail",
    name: "Shops & Retail",
    icon: Store,
    summary:
      "Turn every counter and carry bag into a reason for the next visit.",
    tools: ["Loyalty", "Reviews", "NFC Cards"],
    metric: { value: "1 link", label: "per outlet" },
    mockup: "loyalty",
  },
  {
    id: "professionals",
    name: "Professionals",
    icon: Briefcase,
    summary:
      "A polished profile and NFC card that make a first meeting feel premium.",
    tools: ["NFC Profile", "Reviews", "QR"],
    metric: { value: "1 tap", label: "to share everything" },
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
      "Everything opens in the phone browser after a scan or tap. There is nothing for customers to download.",
  },
  {
    icon: Nfc,
    title: "QR + NFC together",
    description:
      "Your counter, table, bag and business card all point to the same live page.",
  },
  {
    icon: Bot,
    title: "AI where it saves time",
    description:
      "AI handles the blank-page moments — review drafts, replies and sentiment — while your voice stays yours.",
  },
  {
    icon: Rocket,
    title: "Easy to start",
    description:
      "Pick one tool, finish setup in a few minutes and add more only when you need them.",
  },
  {
    icon: Sprout,
    title: "Built to grow",
    description:
      "Menus, queues, loyalty and bookings can share one account as your business expands.",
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
      "Silveri Connect is a set of browser-based tools for local businesses: QR reviews, a digital menu, rewards, and waiting queues. Each tool can run on its own or together.",
  },
  {
    question: "Do my customers need to install an app?",
    answer:
      "Not at all. A QR scan opens the page in the phone's browser, so there is nothing to download or update.",
  },
  {
    question: "Can I start with only one tool?",
    answer:
      "Yes. You can begin with reviews, a menu or a queue and add the rest later. No bundle is forced on you.",
  },
  {
    question: "Which businesses use Silveri Connect?",
    answer:
      "Cafés, restaurants, salons, clinics, shops and solo professionals — anyone who serves customers face to face.",
  },
  // REMOVED per client 13-Dec: NFC/hardware FAQ hidden.
  // {
  //   question: "Do you provide NFC cards and QR stands?",
  //   answer:
  //     "We supply NFC cards, review cards, table tents and QR stands. They are optional; the digital tools work without them.",
  // },
  {
    question: "Is there a free plan?",
    answer:
      "The QR generator and digital profile cost nothing to start. Review replies have a free tier, and the queue and booking tools include a trial.",
  },
  {
    question: "How do payments work?",
    answer:
      "Indian payments run through Razorpay. For international cards, PayPal can be arranged on request.",
  },
  {
    question: "How fast can I go live?",
    answer:
      "A menu, review link or profile usually takes a few minutes. Physical cards and stands are dispatched after the order is confirmed.",
  },
];

export const marqueeTools = [
  "AI Review Assistant",
  // REMOVED per client 13-Dec: private feedback product removed from marketing.
  // "Private Feedback Inbox",
  "QR Digital Menu",
  "Digital Loyalty",
  "Waiting Queue",
  // REMOVED per client 13-Dec
  // "Appointment Booking",
  // REMOVED per client 13-Dec
  // "NFC Digital Profile",
  "AI Review Reply",
  "Free QR Generator",
  // REMOVED per client 13-Dec
  // "NFC Cards & QR Stands",
];

export const navLinks = [
  { label: "Products", href: "#products" },
  { label: "Company", href: "/company" },
  { label: "Industries", href: "/industries" },
  { label: "About", href: "/about" },
];
