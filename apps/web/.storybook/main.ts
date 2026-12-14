import type { StorybookConfig } from "@storybook/nextjs-vite";

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  staticDirs: [
    { from: "../public/images/academy", to: "/images/academy" },
    { from: "../public/images/brand", to: "/images/brand" },
  ],
  // Generated HTML from parallel builds must not reload the active story or reset focus.
  viteFinal(config) {
    const watch = config.server?.watch;
    if (watch === null) return config;
    const ignored = watch?.ignored;
    const existing = Array.isArray(ignored) ? ignored : ignored ? [ignored] : [];
    return {
      ...config,
      server: { ...config.server, watch: { ...watch, ignored: [...existing, "**/.next/**", "**/storybook-static/**"] } },
    };
  },
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  framework: {
    name: "@storybook/nextjs-vite",
    options: {},
  },
};

export default config;
