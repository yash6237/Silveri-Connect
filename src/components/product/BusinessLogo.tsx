import { useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";

/**
 * One business logo renderer for every admin, owner and public view.
 *
 * Uploads store the logo URL on the business record, so every view receives the
 * same value. A missing or broken URL falls back to initials (or a custom icon)
 * instead of showing a broken image.
 */
export function logoInitials(name?: string | null): string {
  const clean = String(name || "").trim();
  if (!clean) return "?";
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] || ""}${words[1][0] || ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function BusinessLogo({
  logo,
  name,
  className,
  imgClassName,
  fallback,
  fallbackClassName,
  alt,
  loading = "eager",
}: {
  logo?: string | null;
  name?: string | null;
  className?: string;
  imgClassName?: string;
  fallback?: ReactNode;
  fallbackClassName?: string;
  alt?: string;
  loading?: "eager" | "lazy";
}) {
  const src = String(logo || "").trim();
  const [failedSrc, setFailedSrc] = useState("");
  const label = String(name || "").trim() || "Business";

  // A new upload (new URL) must get a fresh chance even if the last URL failed.
  useEffect(() => {
    if (failedSrc && failedSrc !== src) setFailedSrc("");
  }, [failedSrc, src]);

  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <span
      className={clsx("grid shrink-0 place-items-center overflow-hidden", className)}
      data-business-logo={showImage ? "image" : "fallback"}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt ?? `${label} logo`}
          loading={loading}
          decoding="async"
          className={clsx("h-full w-full object-cover", imgClassName)}
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span
          aria-hidden="true"
          className={clsx("grid h-full w-full place-items-center", fallbackClassName)}
        >
          {fallback ?? logoInitials(label)}
        </span>
      )}
    </span>
  );
}
