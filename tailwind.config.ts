import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        burgundy: { 950: "#32101c", 900: "#3f1224", 700: "#691d36", 500: "#9d4960" },
        cream: "#fcf8f4"
      }
    }
  },
  plugins: []
};

export default config;
