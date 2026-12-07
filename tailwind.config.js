/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#080604",
          900: "#0B0805",
          850: "#100C08",
          800: "#15100B",
          700: "#1E1710",
          600: "#2A2017",
        },
        silver: {
          50: "#FCFAF6",
          100: "#F5F1E9",
          200: "#EAE4D8",
          300: "#D7D0C2",
          400: "#C1B8A8",
          500: "#A89F90",
          600: "#928878",
        },
        amber: {
          300: "#FFD27A",
          400: "#FFBC4B",
          500: "#F5A623",
          600: "#D98A0F",
        },
      },
      fontFamily: {
        display: ['"Space Grotesk Variable"', "Space Grotesk", "system-ui", "sans-serif"],
        sans: ['"Inter Variable"', "Inter", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(234,228,216,0.10), 0 20px 60px -20px rgba(0,0,0,0.8)",
        amber: "0 12px 34px -10px rgba(245,166,35,0.55)",
        card: "0 1px 0 0 rgba(255,255,255,0.05) inset, 0 24px 60px -30px rgba(0,0,0,0.9)",
      },
      backgroundImage: {
        "silver-sheen":
          "linear-gradient(100deg, #A89F90 0%, #FCFAF6 28%, #D7D0C2 52%, #FFFFFF 72%, #C1B8A8 100%)",
        "grid-fade":
          "linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px)",
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        floaty: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "0% 50%" },
          "100%": { backgroundPosition: "200% 50%" },
        },
        pulseRing: {
          "0%": { transform: "scale(0.85)", opacity: "0.7" },
          "100%": { transform: "scale(1.9)", opacity: "0" },
        },
      },
      animation: {
        marquee: "marquee 38s linear infinite",
        floaty: "floaty 7s ease-in-out infinite",
        shimmer: "shimmer 6s linear infinite",
        pulseRing: "pulseRing 2.4s ease-out infinite",
      },
    },
  },
  plugins: [],
};
