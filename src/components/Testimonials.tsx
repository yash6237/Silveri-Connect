import { ArrowRight, Mail, Quote, Star } from "lucide-react";
import { Reveal, Section, SectionHead } from "./ui";

const stories = [
  {
    initials: "CO",
    role: "Café owner",
    city: "Pune",
    tone: "from-amber-300 to-amber-600",
    quote:
      "Pehle customers ko review ke liye awkward lagta tha. Ab QR scan karte hain, AI draft 30 second me ready hota hai, aur post karna easy hai.",
    tools: ["AI Review Assistant", "QR Menu"],
  },
  {
    initials: "SO",
    role: "Salon owner",
    city: "Mumbai",
    tone: "from-silver-200 to-silver-500",
    quote:
      "Appointment booking se empty slots bharne lage, aur loyalty stamps ne regulars ko wapas laana simple bana diya.",
    tools: ["Appointment Booking", "Loyalty"],
  },
  {
    initials: "CM",
    role: "Clinic manager",
    city: "Nagpur",
    tone: "from-[#d9b06a] to-[#8a5525]",
    quote:
      "Waiting area ab calm rehta hai. Patients token leke bahar wait karte hain, SMS aata hai, phir andar aate hain.",
    tools: ["TapQueue", "NFC Profile"],
  },
];

const proofPoints = ["No app required", "Free to start", "Made for India"];

export function Testimonials() {
  return (
    <Section id="stories" ariaLabel="Owner stories and contact">
      <div className="container-x">
        <Reveal>
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <SectionHead
              eyebrow="Owner stories"
              title={
                <>
                  Less chaos. More <span className="text-silver-400">repeat customers.</span>
                </>
              }
              description="How different businesses use Silveri in their daily workflow — from the first QR scan to the next repeat visit."
            />
            <div className="flex flex-wrap gap-2">
              {proofPoints.map((point) => (
                <span
                  key={point}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-silver-400"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  {point}
                </span>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {stories.map((story, index) => (
            <Reveal key={story.role} delay={index * 0.05} className="h-full">
              <figure className="group flex h-full flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.045] to-white/[0.015] p-5 transition duration-300 hover:-translate-y-1 hover:border-amber-500/25">
                <div className="flex items-center justify-between">
                  <div
                    role="img"
                    aria-label="5 out of 5 stars"
                    className="flex text-amber-400"
                  >
                    {Array.from({ length: 5 }).map((_, star) => (
                      <Star key={star} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    ))}
                  </div>
                  <Quote className="h-5 w-5 text-white/15" aria-hidden="true" />
                </div>

                <blockquote className="mt-4 flex-1 text-[13.5px] leading-relaxed text-silver-300">
                  “{story.quote}”
                </blockquote>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {story.tools.map((tool) => (
                    <span
                      key={tool}
                      className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-silver-400"
                    >
                      {tool}
                    </span>
                  ))}
                </div>

                <figcaption className="mt-5 flex items-center gap-3 border-t border-white/[0.07] pt-4">
                  <span
                    className={`grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br ${story.tone} text-[10px] font-bold text-ink-950`}
                    aria-hidden="true"
                  >
                    {story.initials}
                  </span>
                  <div>
                    <div className="text-[12.5px] font-semibold text-white">{story.role}</div>
                    <div className="text-[10.5px] text-silver-500">{story.city}</div>
                  </div>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.08}>
          <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-amber-500/[0.1] via-ink-800/60 to-ink-900/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <h3 className="text-lg font-semibold text-white">
                Apne business ka workflow discuss karna hai?
              </h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-silver-400">
                Hum batayenge kaunsa first tool sabse zyada difference layega.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <a
                href="mailto:hello@silvericonnect.in?subject=Silveri%20Connect%20enquiry"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.08]"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                Email us
              </a>
              <a
                href="#start"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-bold text-ink-950 shadow-amber transition hover:bg-amber-400"
              >
                Start free
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
