import { grey, red } from "@mui/material/colors";
import { createTheme } from "@mui/material/styles";

export const typographyTokens = {
  sans: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};

// Preserve the original card palette and the user's saved card-color overrides.
const cardColors = {
  light: {
    purple: "#800080",
    green: "#008002",
    red: "#ff0101",
    background: "#fff",
  },
  dark: {
    purple: "#ff47ff",
    green: "#00b803",
    red: "#ffb047",
    background: "#404040",
  },
};

const common = {
  shape: { borderRadius: 5 },
  breakpoints: {
    values: { xs: 0, sm: 600, md: 960, lg: 1280, xl: 1920 },
  },
  typography: {
    fontFamily: typographyTokens.sans,
    fontWeightRegular: 400,
    fontWeightMedium: 600,
    fontWeightBold: 700,
    h1: {
      fontSize: "clamp(2rem, 4vw, 3rem)",
      fontWeight: 750,
      letterSpacing: "-0.045em",
      lineHeight: 1.12,
    },
    h2: { fontSize: "2rem", fontWeight: 700, letterSpacing: "-0.035em" },
    h3: { fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.03em" },
    h4: { fontSize: "1.5rem", fontWeight: 700, letterSpacing: "-0.025em" },
    h5: { fontSize: "1.25rem", fontWeight: 650, letterSpacing: "-0.02em" },
    h6: { fontSize: "1.125rem", fontWeight: 650, letterSpacing: "-0.02em" },
    subtitle1: { fontWeight: 600 },
    subtitle2: { fontWeight: 600 },
    button: { textTransform: "none", fontWeight: 600 },
    caption: { lineHeight: 1.5 },
  },
};

function makeTheme(mode) {
  const dark = mode === "dark";
  const background = dark ? "#161616" : "#ffffff";
  const panel = dark ? "#202020" : "#f7f7f7";
  const paper = dark ? "#1c1c1c" : "#ffffff";
  const ink = dark ? "#f4f4f4" : "#171717";
  const muted = dark ? "#b5b5b5" : "#595959";
  const border = dark ? "#383838" : "#e3e3e3";
  const primary = dark ? "#f4f4f4" : "#171717";
  const secondary = dark ? "#d5a7ee" : "#800080";
  const modeAccents = dark
    ? { normal: "#ff9292", versus: "#80d79a", party: "#d5a7ee" }
    : { normal: "#bd2525", versus: "#146d35", party: "#800080" };

  return createTheme({
    ...common,
    palette: {
      mode,
      primary: { main: primary, contrastText: background },
      secondary: {
        main: secondary,
        contrastText: dark ? "#171717" : "#ffffff",
      },
      grey: { main: grey[300], dark: grey[400], contrastText: "#171717" },
      background: { default: background, paper, panel },
      text: { primary: ink, secondary: muted },
      divider: border,
      action: { hover: dark ? "#292929" : "#f1f1f1" },
      success: { main: dark ? "#80d79a" : "#146d35" },
      error: { main: dark ? "#ff9292" : "#bd2525" },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { minHeight: 40, paddingInline: 14 },
          sizeSmall: { minHeight: 32, paddingInline: 10 },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { borderRadius: 5 } },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: "none", border: `1px solid ${border}` },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: { border: 0, borderBottom: `1px solid ${border}` },
        },
      },
      MuiInput: {
        styleOverrides: {
          root: { color: ink, caretColor: ink, backgroundColor: paper },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: { backgroundColor: paper },
          notchedOutline: { borderColor: border },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            padding: "8px 12px",
            minHeight: 40,
            minWidth: 0,
            lineHeight: "24px",
            textTransform: "none",
          },
        },
      },
      MuiTableCell: {
        styleOverrides: { head: { fontWeight: 600, color: muted } },
      },
      MuiCssBaseline: {
        styleOverrides: {
          body: { fontVariantNumeric: "tabular-nums" },
          ":focus-visible": {
            outline: `2px solid ${secondary}`,
            outlineOffset: 3,
          },
        },
      },
    },
    custom: {
      typography: typographyTokens,
      modeAccents,
      pie: {
        noGames: dark ? "rgba(255, 255, 255, 0.12)" : "rgba(0, 0, 0, 0.12)",
      },
      setCard: cardColors[mode],
      alarm: red[700],
      profileTable: { row: paper },
      setFoundEntry: "rgba(130, 170, 100, 0.15)",
    },
  });
}

export const lightTheme = makeTheme("light");
export const darkTheme = makeTheme("dark");
