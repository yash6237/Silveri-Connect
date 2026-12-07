import {
  BadgeCheck,
  Bot,
  Briefcase,
  CalendarCheck,
  Facebook,
  Gift,
  Globe,
  Instagram,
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
  Youtube,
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
    tagline: "More 5-star Google reviews, without the awkward ask.",
    description:
      "Customer scans your QR, answers two quick taps, and AI writes a natural review they can post in seconds.",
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
    name: "Smart Review Filter",
    tagline: "Send happy customers to Google. Catch unhappy ones privately.",
    description:
      "Route feedback by sentiment: positive reviews go public, negative feedback lands in your inbox before it hurts you.",
    price: "₹699 one-time",
    badge: "Rating shield",
    badgeTone: "green",
    category: "Reviews",
    icon: ShieldCheck,
    features: ["Sentiment routing", "Private feedback inbox", "Protects your rating"],
    mockup: "filter",
  },
  {
    id: "qr-menu",
    name: "QR Digital Menu",
    tagline: "Contactless menus with WhatsApp ordering built in.",
    description:
      "Give every table a scannable menu with combos, live availability, table ordering, takeaway and delivery options.",
    price: "From ₹49/mo",
    category: "Menu & Orders",
    icon: QrCode,
    features: ["No app needed", "WhatsApp orders", "Table + takeaway"],
    mockup: "menu",
  },
  {
    id: "loyalty",
    name: "Digital Loyalty Cards",
    tagline: "Replace paper stamp cards with digital rewards.",
    description:
      "Customers collect stamps on their phone and come back for rewards. You see who returns, how often, and why.",
    price: "From ₹99/mo",
    category: "Loyalty",
    icon: Gift,
    features: ["Digital stamp cards", "Repeat-visit rewards", "Customer insights"],
    mockup: "loyalty",
  },
  {
    id: "tapqueue",
    name: "TapQueue",
    tagline: "Digital waiting tokens with SMS alerts and live analytics.",
    description:
      "Customers join the queue from a QR code, wait anywhere, and get an SMS when their turn is close. No crowded waiting areas.",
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
    tagline: "Let customers book a service and a time slot online.",
    description:
      "Show your services, available slots and staff. Customers book in under a minute and get SMS confirmation automatically.",
    price: "Free trial · ₹199/mo",
    category: "Queue & Booking",
    icon: CalendarCheck,
    features: ["Service + slot picker", "SMS confirmation", "Staff calendar"],
    mockup: "appointment",
  },
  {
    id: "reply-gen",
    name: "AI Review Reply",
    tagline: "Reply to Google reviews in your own voice, faster.",
    description:
      "Paste a review and get a natural, polite reply with sentiment read-out. Edit, copy, post. Free to start.",
    price: "Free to start",
    category: "Reviews",
    icon: MessageSquareReply,
    features: ["Natural replies", "Sentiment detection", "Copy and post"],
    mockup: "reply",
  },
  {
    id: "nfc-profile",
    name: "NFC Digital Profile",
    tagline: "One tap shares your phone, links, location and business.",
    description:
      "A digital visiting card that lives on your phone, QR code or NFC card. Update it once, share it forever.",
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
    tagline: "Create QR codes for anything. No signup required.",
    description:
      "Generate QR codes for URLs, WhatsApp, text, email, location or UPI. Download instantly and use anywhere.",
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
    tagline: "Premium hardware that connects your counter to digital.",
    description:
      "NFC business cards, review cards, table tents and QR stands that look good on your counter and work every time.",
    price: "Shop online",
    category: "Hardware",
    icon: Nfc,
    features: ["NFC business cards", "Table + counter stands", "Made for daily use"],
    mockup: "nfc",
  },
];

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
    title: "Get more Google reviews",
    description: "Make it easy for happy customers to share their experience.",
    productId: "ai-review",
    icon: Star,
    mockup: "review",
  },
  {
    id: "repeat-customers",
    title: "Get more repeat customers",
    description: "Reward visits and give people a reason to come back.",
    productId: "loyalty",
    icon: Gift,
    mockup: "loyalty",
  },
  {
    id: "digital-orders",
    title: "Take digital orders",
    description: "Put your menu online and accept orders on WhatsApp.",
    productId: "qr-menu",
    icon: QrCode,
    mockup: "menu",
  },
  {
    id: "less-crowding",
    title: "Reduce waiting crowds",
    description: "Let customers wait anywhere with a digital token.",
    productId: "tapqueue",
    icon: ListOrdered,
    mockup: "queue",
  },
  {
    id: "more-appointments",
    title: "Get more appointments",
    description: "Let customers pick a service and book a slot online.",
    productId: "appointment-booking",
    icon: CalendarCheck,
    mockup: "appointment",
  },
  {
    id: "digital-presence",
    title: "Build digital presence",
    description: "Share your business with one tap or scan.",
    productId: "nfc-profile",
    icon: IdCard,
    mockup: "profile",
  },
  {
    id: "reply-faster",
    title: "Reply to reviews faster",
    description: "Use AI to write natural replies and read sentiment.",
    productId: "reply-gen",
    icon: MessageSquareReply,
    mockup: "reply",
  },
];

export const stats = [
  { value: "500+", label: "Businesses connected" },
  { value: "10K+", label: "Customer interactions" },
  { value: "4.8★", label: "Average rating" },
  { value: "24/7", label: "Digital presence" },
  { value: "10+", label: "Digital tools" },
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
    description: "A customer sees your stand, card or link and taps in.",
    icon: QrCode,
  },
  {
    id: "engage",
    title: "Engage",
    subtitle: "Menu & Profile",
    description: "They browse your menu or profile right in the browser.",
    icon: Smartphone,
  },
  {
    id: "review",
    title: "Review",
    subtitle: "Smart & AI",
    description: "Happy customers post a review. Unhappy ones reach you privately.",
    icon: Star,
  },
  {
    id: "return",
    title: "Return",
    subtitle: "Loyalty & Rewards",
    description: "Stamps and rewards bring them back without discounts.",
    icon: Gift,
  },
  {
    id: "grow",
    title: "Grow",
    subtitle: "AI & Insights",
    description: "See what works and add the next tool when you are ready.",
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
      "Menus, WhatsApp orders, reviews and queues working together so your tables turn faster.",
    tools: ["QR Menu", "Reviews", "TapQueue", "Loyalty"],
    metric: { value: "+23%", label: "repeat visits" },
    mockup: "menu",
  },
  {
    id: "salons",
    name: "Salons & Barbers",
    icon: Scissors,
    summary:
      "Fill empty slots with online booking and keep clients coming back with digital rewards.",
    tools: ["Appointments", "Loyalty", "Reviews"],
    metric: { value: "-34%", label: "no-shows" },
    mockup: "appointment",
  },
  {
    id: "clinics",
    name: "Clinics & Hospitals",
    icon: Stethoscope,
    summary:
      "A calmer waiting room with digital tokens, plus a profile patients can trust and share.",
    tools: ["TapQueue", "Profile", "Reviews"],
    metric: { value: "2.1x", label: "quieter waiting room" },
    mockup: "queue",
  },
  {
    id: "retail",
    name: "Shops & Retail",
    icon: Store,
    summary:
      "Turn every counter and bag into a repeat-visit engine with loyalty and review cards.",
    tools: ["Loyalty", "Reviews", "NFC Cards"],
    metric: { value: "+18%", label: "repeat customers" },
    mockup: "loyalty",
  },
  {
    id: "professionals",
    name: "Professionals",
    icon: Briefcase,
    summary:
      "A sharp digital profile and NFC card that makes a first impression feel premium.",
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
      "Customers open everything in their phone browser through a QR code or NFC tap. Nothing to install.",
  },
  {
    icon: Nfc,
    title: "QR + NFC together",
    description:
      "Connect your counter, table, bag and business card to the same digital experience.",
  },
  {
    icon: Bot,
    title: "AI where it saves time",
    description:
      "Reviews, replies and sentiment read-outs use AI to remove the busywork, not to replace your voice.",
  },
  {
    icon: Rocket,
    title: "Easy to start",
    description:
      "Start with the one tool you need today. No tech skills, no long setup, no forced bundle.",
  },
  {
    icon: Sprout,
    title: "Built to grow",
    description:
      "Add menus, loyalty, queues and booking as your business grows, all on one account.",
  },
  {
    icon: MapPin,
    title: "Made for India",
    description:
      "Indian English, Razorpay payments, Indian pricing and support that understands local businesses.",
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
      "Silveri Connect is a digital business platform for Indian local businesses. It brings QR menus, Google review tools, digital loyalty, digital queues, appointment booking and NFC cards into one place.",
  },
  {
    question: "Do my customers need to install an app?",
    answer:
      "No. Customers open your menu, review page, queue token or profile directly in their phone browser by scanning a QR code or tapping an NFC card.",
  },
  {
    question: "Can I start with only one tool?",
    answer:
      "Yes. Start with the one tool your business needs today, then add more as you grow. There is no need to buy the whole suite upfront.",
  },
  {
    question: "Which businesses use Silveri Connect?",
    answer:
      "Restaurants, cafes, salons, clinics, retail shops and independent professionals use Silveri Connect to improve reviews, repeat visits and customer flow.",
  },
  {
    question: "Do you provide NFC cards and QR stands?",
    answer:
      "Yes. Silveri Connect provides NFC business cards, NFC review cards, table stands and QR stands that connect your physical counter to your digital tools.",
  },
  {
    question: "Is there a free plan?",
    answer:
      "Yes. The QR generator and digital profile are free to start, AI Review Reply has a free tier, and TapQueue and Appointment Booking include a free trial.",
  },
  {
    question: "How do payments work?",
    answer:
      "Payments are handled securely through Razorpay for Indian businesses, with international payments supported through PayPal on request.",
  },
  {
    question: "How fast can I go live?",
    answer:
      "Most businesses can create their menu, review link or profile in a few minutes. Physical NFC cards and stands are shipped after the order is confirmed.",
  },
];

export const marqueeTools = [
  "AI Review Assistant",
  "Smart Review Filter",
  "QR Digital Menu",
  "Digital Loyalty",
  "TapQueue",
  "Appointment Booking",
  "NFC Digital Profile",
  "AI Review Reply",
  "Free QR Generator",
  "NFC Cards & QR Stands",
];

export const navLinks = [
  { label: "Products", href: "#products" },
  { label: "Solutions", href: "#solutions" },
  { label: "Journey", href: "#journey" },
  { label: "Review QR", href: "#review-studio" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
];

export const socialLinks = [
  { label: "Instagram", href: "https://instagram.com", icon: Instagram },
  { label: "Facebook", href: "https://facebook.com", icon: Facebook },
  { label: "YouTube", href: "https://youtube.com", icon: Youtube },
];
