import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      boxShadow: {
        "stop-glow": "0 0 30px rgba(244, 63, 94, 0.45), inset 0 0 28px rgba(255, 255, 255, 0.13)",
        "cyan-glow": "0 0 30px rgba(34, 211, 238, 0.22)",
        "lime-glow": "0 0 22px rgba(163, 230, 53, 0.28)"
      },
      keyframes: {
        pulseStop: {
          "0%, 100%": { transform: "scale(1)", boxShadow: "0 0 32px rgba(244, 63, 94, 0.45)" },
          "50%": { transform: "scale(1.035)", boxShadow: "0 0 54px rgba(244, 63, 94, 0.68)" }
        },
        popIn: {
          "0%": { opacity: "0", transform: "translateY(12px) scale(0.96)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" }
        },
        scan: {
          "0%": { transform: "translateX(-110%)" },
          "100%": { transform: "translateX(110%)" }
        }
      },
      animation: {
        "pulse-stop": "pulseStop 1.55s ease-in-out infinite",
        "pop-in": "popIn 360ms ease-out both",
        scan: "scan 2.8s linear infinite"
      }
    }
  },
  plugins: []
};

export default config;
