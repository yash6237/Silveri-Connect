import { useRef, useState } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";

type Option<T extends string> = { id: T; label: string };

type Props<T extends string> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Used by assistive tech for both the trigger and the revealed list. */
  label: string;
};

/**
 * In-page child tabs behave like the sidebar: they are hidden until the area is
 * hovered or focused, and close again as soon as the pointer/focus leaves.
 */
export function HoverTabs<T extends string>({ options, value, onChange, label }: Props<T>) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.id === value) ?? options[0];
  // Small open/close delays + a fade-slide transition so the child list
  // feels soft instead of popping in abruptly on every hover.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const scheduleOpen = () => {
    clearTimer();
    timer.current = setTimeout(() => setOpen(true), 120);
  };

  const scheduleClose = () => {
    clearTimer();
    timer.current = setTimeout(() => setOpen(false), 180);
  };

  return (
    <div
      className="relative inline-block"
      onMouseEnter={scheduleOpen}
      onMouseLeave={scheduleClose}
      onFocus={scheduleOpen}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleClose();
      }}
    >
      <button
        type="button"
        role="tab"
        aria-selected
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${label}: ${current.label}`}
        onClick={() => setOpen(true)}
        className={clsx(
          "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-[11.5px] font-semibold text-amber-200 transition",
          open && "border-amber-400/70"
        )}
      >
        {current.label}
        <ChevronDown
          className={clsx("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="tablist"
          aria-label={label}
          className="absolute left-0 top-full z-30 mt-1 flex min-w-[11rem] flex-col gap-0.5 rounded-xl border border-white/10 bg-ink-900 p-1 shadow-2xl"
          style={{ animation: "silveri-hover-tabs-in 150ms ease-out" }}
        >
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={value === option.id}
              onClick={() => {
                onChange(option.id);
                setOpen(false);
              }}
              className={clsx(
                "min-h-[32px] rounded-lg px-2.5 text-left text-[11.5px] font-semibold transition",
                value === option.id
                  ? "bg-white text-black"
                  : "text-silver-400 hover:bg-white/5 hover:text-white"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
