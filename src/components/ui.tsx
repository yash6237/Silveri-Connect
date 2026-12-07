import { motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";
import type { ReactNode } from "react";

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  as?: "div" | "li";
};

export function Reveal({
  children,
  className,
  delay = 0,
  y = 28,
  as = "div",
}: RevealProps) {
  const reduce = useReducedMotion();
  const MotionTag = (as === "li" ? motion.li : motion.div) as typeof motion.div;
  return (
    <MotionTag
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </MotionTag>
  );
}

type SectionHeadProps = {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  className?: string;
};

export function SectionHead({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: SectionHeadProps) {
  return (
    <div
      className={clsx(
        "max-w-2xl",
        align === "center" && "mx-auto text-center",
        className
      )}
    >
      {eyebrow ? (
        <span className="eyebrow">
          <span className="h-px w-7 bg-amber-500/80" aria-hidden="true" />
          {eyebrow}
        </span>
      ) : null}
      <h2 className="mt-3 text-3xl font-semibold leading-[1.08] text-white sm:text-4xl lg:text-[2.7rem]">
        {title}
      </h2>
      {description ? (
        <p className="mt-4 text-base leading-relaxed text-silver-400">{description}</p>
      ) : null}
    </div>
  );
}

type BtnProps = {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "amber" | "ghost" | "silver";
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
};

export function Btn({
  children,
  href,
  onClick,
  type = "button",
  variant = "amber",
  className,
  disabled,
  ariaLabel,
}: BtnProps) {
  const base =
    "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60";
  const tones = {
    amber:
      "bg-amber-500 text-ink-950 shadow-amber hover:-translate-y-0.5 hover:bg-amber-400",
    ghost:
      "border border-white/[0.12] bg-white/[0.03] text-silver-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.07]",
    silver:
      "bg-silver-200 text-ink-950 hover:-translate-y-0.5 hover:bg-white",
  };
  const cls = clsx(base, tones[variant], className);

  if (href) {
    return (
      <a href={href} className={cls} aria-label={ariaLabel} onClick={onClick}>
        {children}
      </a>
    );
  }

  return (
    <button
      type={type}
      className={cls}
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

type BadgeProps = {
  children: ReactNode;
  tone?: "amber" | "green" | "silver";
  className?: string;
};

export function Badge({ children, tone = "silver", className }: BadgeProps) {
  const tones = {
    amber: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    green: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
    silver: "border-white/[0.12] bg-white/[0.05] text-silver-300",
  };
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Section({
  id,
  children,
  className,
  ariaLabel,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <section
      id={id}
      aria-label={ariaLabel}
      className={clsx("relative py-16 sm:py-20 lg:py-24", className)}
    >
      {children}
    </section>
  );
}
