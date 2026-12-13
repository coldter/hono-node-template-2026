import { withThemeByClassName } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";

import { ThemeProvider } from "../src/context/theme-provider";
import { TooltipProvider } from "../src/modules/ui/tooltip";

import "../src/index.css";

const preview: Preview = {
  decorators: [
    (Story) => (
      <ThemeProvider>
        <TooltipProvider delayDuration={0}>
          <Story />
        </TooltipProvider>
      </ThemeProvider>
    ),
    withThemeByClassName({
      defaultTheme: "light",
      themes: {
        dark: "dark",
        light: "",
      },
    }),
  ],
  initialGlobals: {
    backgrounds: { value: "app" },
  },
  parameters: {
    a11y: {
      config: {
        rules: [
          { enabled: true, id: "color-contrast" },
          { enabled: true, id: "label" },
        ],
      },
    },
    backgrounds: {
      options: {
        app: { name: "app", value: "var(--background)" },
        dark: { name: "dark", value: "#0a0a0a" },
        white: { name: "white", value: "#ffffff" },
      },
    },
    controls: {
      matchers: {
        color: /(?<property>background|color)$/iu,
        date: /Date$/iu,
      },
    },
    layout: "centered",
  },
};

export default preview;
