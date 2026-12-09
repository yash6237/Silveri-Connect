import { MinusCircle, RefreshCw, Sparkles, ListTodo } from "lucide-react";
import { ProductShell } from "./product/ProductShell";

type Entry = {
  title: string;
  body: string;
};

const ADDED: Entry[] = [
  {
    title: "Teen products, ek hi business record",
    body: "Pehle review, menu aur queue alag-alag cheezein thi. Ab teeno ek hi business doc (schemaVersion 2) se chalte hain — ek jagah naam, Google link, owner aur modules set karo, baaki sab khud adjust ho jaata hai.",
  },
  {
    title: "Review page jo 1–2★ pe feedback bachata hai",
    body: "Customer 1 ya 2 star deta hai to seedha Google pe nahi jaata. Ek private popup khulta hai — «kya galat hua» wale options plus apna text likhne ki jagah. Wo feedback sirf owner ko dikhta hai. 3–5★ pe hi editable draft aur Google review wala button aata hai.",
  },
  {
    title: "Digital menu — customer page + owner editor",
    body: "/menu/<slug> pe clean mobile menu, aur owner dashboard me sections/items add-edit-delete plus photo upload. Menu khaali ho to customer ko «menu update ho raha hai» wala polite message dikhta hai.",
  },
  {
    title: "Queue with OTP verification",
    body: "Customer number verify karke join karta hai, token aur live position dekhta hai. Owner console se next / done / skip / recall / reset chalta hai. OTP 6 digit ka hai, 5 minute me expire, 5 attempts, 30 second resend cooldown, aur ek baar hi use hota hai.",
  },
  {
    title: "Notifications pluggable — SMS, WhatsApp, webhook, Telegram",
    body: "SMS ke liye Fast2SMS, Twilio ya generic webhook. WhatsApp ke liye Meta ya webhook. Turn alert kis channel pe jaaye wo QUEUE_NOTIFY_CHANNEL decide karta hai. Default me sirf webhook/Telegram chalta hai — keys daalne se SMS ka kharcha apne aap shuru nahi hota.",
  },
  {
    title: "Admin aur owner console",
    body: "Admin: sab businesses, analytics events, entries, review-text editor aur har purpose ka QR. Owner: email+password login ke baad scoped dashboard — overview, texts, menu, queue. Tokens signed hain, public writes rate limited.",
  },
  {
    title: "Demo business jo kuch save nahi karta",
    body: "silveri-demo ek built-in business hai. Uska review/menu/queue asli flow chalata hai, par events aur feedback discard ho jaate hain. Isliye tum ya koi bhi bina data ganda kiye pura flow try kar sakta hai.",
  },
  {
    title: "Health endpoint aur khud ka deploy script",
    body: "/api/health batata hai storage, admin, AI, OTP mode aur notification channels. scripts/deploy.mjs production deploy → draft → promote ka fallback karta hai, taaki credits khatam hone par bhi site update ho jaaye.",
  },
];

const REMOVED: Entry[] = [
  {
    title: "Purane hash links hata diye (par tode nahi)",
    body: "Naye routes /admin, /owner/login, /review/<slug>, /menu/<slug>, /queue/<slug> hain. Purane #admin, #rest/<id>, #menu/<id>, #queue/<id> wale links abhi bhi resolve hote hain — kyunki purane QR print ho chuke hain, unhe todna galat hota.",
  },
  {
    title: "Website ka purana demo QR link replace kiya",
    body: "QR studio pehle #review?b=Silveri+Demo... wala legacy preview banata tha, jisme 1–2★ popup hi nahi tha. Ab wahi QR /review/silveri-demo?qr=demo pe jaata hai. Purane scan kiye hue demo links bhi khud isi page pe redirect ho jaate hain.",
  },
  {
    title: "3★ ko «low» list se hata diya",
    body: "Pehle 3 star tak private feedback khulta tha. Ab sirf 1–2★. 3★ wale customer ko bhi Google pe jaane ka option milta hai, kyunki wo neutral hai — na khush, na naraz.",
  },
  {
    title: "Landing page ki purani copy hata di",
    body: "Hero, products, goals, journey, industries, reasons aur FAQs — sab kuch apne words me dobara likha. Kisi reference site se copy nahi. Prices, ids, categories aur mockup keys waise hi rakhe taaki kaam na toote.",
  },
  {
    title: "Phone pe purana cache dikhne wala masla hata diya",
    body: "SPA entry routes (/, /review/*, /menu/*, /queue/*, /admin, /owner/*) ab no-store headers ke saath aate hain. Sirf hashed /assets/* immutable hain. Matlab naya build aate hi phone bhi fresh file leta hai.",
  },
];

const CHANGED: Entry[] = [
  {
    title: "Review flow ka behaviour",
    body: "Draft pehle jaisa editable hai — customer apne words me badal sakta hai. Kuch bhi auto-post nahi hota. Farq sirf ye hai ki ab low rating pe pehle feedback poocha jaata hai, aur submit ke baad thank-you popup aata hai.",
  },
  {
    title: "Queue OTP mode-driven hai",
    body: "QUEUE_OTP_MODE=auto rakha hai, to jis din SMS/WhatsApp provider milega us din verification apne aap on. off, dev (code response me dikhta hai), sms, whatsapp, any — sab supported. Production me abhi SMS provider active hai.",
  },
  {
    title: "Deploy ka tarika",
    body: "Netlify ke production deploy credits khatam ho gaye the. Isliye deploy.mjs ab production deploy try karta hai, fail hone pe draft banata hai aur usse promote karta hai. Site live rehti hai, bas pipeline alag hai.",
  },
  {
    title: "Demo page preview params",
    body: "/review/silveri-demo?b=<naam>&g=<google-link> se koi bhi apna business naam aur Google link demo me dekh sakta hai. Page pe «Demo preview · nothing is saved» likha aata hai, taaki koi confuse na ho.",
  },
  {
    title: "Chhoti cheezein",
    body: "Purane demo QR ka redirect, QR me cache-buster (?qr=demo), mobile me in-app browser ke liye no-store, aur demo event/feedback ka {ok:true,demo:true} response — sab isi cycle me theek hua.",
  },
];

const PENDING: Entry[] = [
  {
    title: "GitHub push",
    body: "main branch origin/main se 5 commits aage hai. Push tumhare kehne pe hi hoga — abhi tak nahi kiya.",
  },
  {
    title: "Phone pe final QR test",
    body: "Naya QR scan karke 1★ dabana hai. Popup aaya to confirm, nahi aaya to browser/webview ka case dekhna padega.",
  },
  {
    title: "Turn alerts ka channel",
    body: "Abhi koi turn alert kisi channel pe nahi ja raha, kyunki QUEUE_NOTIFY_CHANNEL khaali hai. Telegram free hai, usse start karna sabse sasta option hoga.",
  },
  {
    title: "Owner ke liye password reset / invite",
    body: "Login hai, par bhoola hua password ya naya owner invite karne ka flow abhi nahi hai.",
  },
  {
    title: "Billing / payments",
    body: "Pricing page sirf marketing copy hai. Razorpay ya Stripe wala actual subscription system baaki hai.",
  },
  {
    title: "Baki kaam",
    body: "WhatsApp provider configure karna, automated tests, analytics CSV export, custom domain, per-business sitemap, aur ek Lighthouse/accessibility audit — ye sab list me pending hain.",
  },
];

function Section({
  icon,
  eyebrow,
  title,
  tint,
  items,
}: {
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  tint: string;
  items: Entry[];
}) {
  return (
    <section className="mt-10 first:mt-0">
      <div className="flex items-center gap-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${tint}`}>
          {icon}
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-silver-500">
            {eyebrow}
          </p>
          <h2 className="text-[19px] font-semibold tracking-tight text-white">{title}</h2>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <article
            key={item.title}
            className="rounded-2xl border border-white/[0.08] bg-ink-900/70 p-4 transition hover:border-white/[0.16]"
          >
            <h3 className="text-[13.5px] font-semibold text-white">{item.title}</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-silver-400">{item.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function ChangelogPage() {
  return (
    <ProductShell maxWidth="max-w-2xl" label="Changelog">
      <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-6">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300">
          <Sparkles className="h-3 w-3" aria-hidden="true" /> Changelog
        </p>
        <h1 className="mt-3 text-[24px] font-semibold leading-tight tracking-tight text-white sm:text-[28px]">
          Kya kya badla, seedhe shabdon me.
        </h1>
        <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-silver-400">
          Ye koi corporate release note nahi hai — jo actually add hua, jo hata ya replace kiya, aur
          jo abhi baki hai, sab ek jagah. 5 commits, ek hi cycle.
        </p>
        <div className="mt-4 flex flex-wrap gap-1.5 text-[10.5px] font-medium text-silver-500">
          {["b5c9448", "70da4b0", "de559ae", "0f27b5e", "83af9d9"].map((hash) => (
            <code
              key={hash}
              className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-1 text-silver-400"
            >
              {hash}
            </code>
          ))}
        </div>
      </div>

      <Section
        icon={<Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />}
        eyebrow="Add kiya"
        title="Jo naya hai"
        tint="border-emerald-500/25 bg-emerald-500/[0.08]"
        items={ADDED}
      />
      <Section
        icon={<MinusCircle className="h-4 w-4 text-rose-300" aria-hidden="true" />}
        eyebrow="Remove / replace kiya"
        title="Jo hata diya"
        tint="border-rose-500/25 bg-rose-500/[0.08]"
        items={REMOVED}
      />
      <Section
        icon={<RefreshCw className="h-4 w-4 text-sky-300" aria-hidden="true" />}
        eyebrow="Change kiya"
        title="Jo pehle se alag chalta hai"
        tint="border-sky-500/25 bg-sky-500/[0.08]"
        items={CHANGED}
      />
      <Section
        icon={<ListTodo className="h-4 w-4 text-amber-300" aria-hidden="true" />}
        eyebrow="Abhi baki"
        title="Jo pending hai"
        tint="border-amber-500/25 bg-amber-500/[0.08]"
        items={PENDING}
      />

      <p className="mt-8 text-center text-[11px] leading-relaxed text-silver-600">
        Kuch atka hai ya koi cheez missing lag rahi hai? Usi cheez ka naam le ke bata do, main
        seedha uspe kaam karunga.
      </p>
    </ProductShell>
  );
}
