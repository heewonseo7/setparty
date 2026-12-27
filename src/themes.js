import { grey, red } from "@mui/material/colors";
import { createTheme } from "@mui/material/styles";

export const typographyTokens = {
  display: 'Georgia, "Times New Roman", serif',
  sans: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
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
  shape: { borderRadius: 3 },
  breakpoints: {
    values: { xs: 0, sm: 600, md: 960, lg: 1280, xl: 1920 },
  },
  typography: {
    fontFamily: typographyTokens.sans,
    fontWeightRegular: 400,
    fontWeightMedium: 600,
    fontWeightBold: 700,
    h1: {
      fontFamily: typographyTokens.display,
      fontSize: "clamp(2.25rem, 4vw, 3.5rem)",
      fontWeight: 700,
      letterSpacing: "-0.045em",
      lineHeight: 1.12,
    },
    h2: { fontSize: "2rem", fontWeight: 700, letterSpacing: "-0.035em" },
    h3: { fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.03em" },
    h4: { fontSize: "1.5rem", fontWeight: 700, letterSpacing: "-0.025em" },
    h5: { fontSize: "1.25rem", fontWeight: 750, letterSpacing: "-0.02em" },
    h6: { fontSize: "1.125rem", fontWeight: 750, letterSpacing: "-0.02em" },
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
  const ink = dark ? "#f4f4f4" : "#202020";
  const muted = dark ? "#b5b5b5" : "#595959";
  const border = dark ? "#555555" : "#d4d4d4";
  const controls = dark
    ? {
        text: "#e5e5e5",
        border: "#a3a3a3",
        primary: "#383838",
        background: "#242424",
        hover: "#303030",
        primaryHover: "#454545",
      }
    : {
        text: "#454b55",
        border: "#69717c",
        primary: "#edf0f4",
        background: "#fcfcfc",
        hover: "#f3f5f7",
        primaryHover: "#e3e7ec",
      };
  const lobbyAction = dark
    ? { fill: "#bdd0ff", hover: "#d0ddff", border: "#7f9adb", text: "#263963" }
    : { fill: "#3b57a6", hover: "#344e98", border: "#293c72", text: "#fff" };
  const primary = dark ? "#f4f4f4" : controls.text;
  const secondary = dark ? "#b5b5b5" : controls.border;
  const modeAccents = dark
    ? { normal: "#80d79a", versus: "#ff9292", party: "#d5a7ee" }
    : { normal: "#32723e", versus: "#b43a35", party: "#843d9e" };
  const modeTints = dark
    ? { normal: "#253a2a", versus: "#442b2b", party: "#382c42" }
    : { normal: "#dfeedc", versus: "#f7dedb", party: "#ecdef3" };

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
      MuiButtonBase: {
        defaultProps: { disableRipple: true },
        styleOverrides: {
          root: {
            "&.Mui-focusVisible": {
              outline: `2px solid ${secondary}`,
              outlineOffset: 3,
            },
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            minHeight: 42,
            paddingInline: 14,
            borderRadius: 3,
            letterSpacing: "normal",
          },
          contained: {
            border: `1.4px solid ${controls.border}`,
            boxShadow: `0 2px 0 ${controls.border}`,
            "&:hover": { boxShadow: `0 2px 0 ${controls.border}` },
            "&.MuiButton-containedPrimary:not(.Mui-disabled)": {
              color: controls.text,
              backgroundColor: controls.primary,
              "&:hover": { backgroundColor: controls.primaryHover },
            },
            "&:active": { transform: "translateY(2px)", boxShadow: "none" },
            "&.Mui-disabled": { borderColor: border, boxShadow: "none" },
          },
          outlined: {
            border: `1.4px solid ${controls.border}`,
            boxShadow: `0 2px 0 ${controls.border}`,
            backgroundColor: controls.background,
            "&.MuiButton-outlinedPrimary:not(.Mui-disabled)": {
              color: controls.text,
            },
            "&:hover": {
              border: `1.4px solid ${controls.border}`,
              backgroundColor: controls.hover,
            },
            "&:active": { transform: "translateY(2px)", boxShadow: "none" },
            "&.Mui-disabled": {
              borderColor: border,
              boxShadow: "none",
            },
          },
          sizeSmall: { minHeight: 32, paddingInline: 10 },
          sizeLarge: { minHeight: 52, paddingInline: 18, fontSize: "1.05rem" },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { borderRadius: 3 } },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: "none", border: `1px solid ${border}` },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: { border: 0 },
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
          notchedOutline: { borderColor: controls.border, borderWidth: 1.4 },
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
      controls,
      lobbyAction,
      modeAccents,
      modeTints,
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
