import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";

import { checkSet, findSet, generateCards } from "../util";
import SetCard from "./SetCard";

// Same layout and highlighted set as the illustrated hero.
const INITIAL_BOARD = [
  "2101",
  "1002",
  "0120",
  "0000",
  "2010",
  "1021",
  "1200",
  "1111",
  "0221",
  "2112",
  "0012",
  "2222",
];
const INITIAL_HINT = ["0000", "1111", "2222"];

function describeCard(card) {
  const [color, shape, shade, number] = [...card].map(Number);
  const name = ["squiggle", "oval", "diamond"][shape];
  return `${number + 1} ${["solid", "outline", "striped"][shade]} ${["purple", "green", "red"][color]} ${name}${number ? "s" : ""}`;
}

function replaceSet(board, found) {
  const pool = generateCards().filter((card) => !board.includes(card));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  function replace(cards) {
    let i = 0;
    return board.map((card) => (found.includes(card) ? cards[i++] : card));
  }
  const next = replace(pool.slice(0, 3));
  // A fresh set from the remaining deck guarantees the demo stays playable.
  return findSet(next) ? next : replace(findSet(pool));
}

function LobbyIllustration() {
  const [board, setBoard] = useState(INITIAL_BOARD);
  const [selected, setSelected] = useState([]);
  const [showHint, setShowHint] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [setsFound, setSetsFound] = useState(0);

  function selectCard(card) {
    if (feedback) return;
    setShowHint(false);
    const next = selected.includes(card)
      ? selected.filter((value) => value !== card)
      : [...selected, card];
    setSelected(next);
    if (next.length === 3) setFeedback(checkSet(...next) ? "correct" : "wrong");
  }

  useEffect(() => {
    if (!feedback) return;
    const timeout = setTimeout(
      () => {
        if (feedback === "correct") {
          setBoard(replaceSet(board, selected));
          setSetsFound((count) => count + 1);
        }
        setSelected([]);
        setFeedback(null);
      },
      feedback === "correct" ? 420 : 750,
    );
    return () => clearTimeout(timeout);
  }, [board, feedback, selected]);

  const message =
    feedback === "correct"
      ? "Set found!"
      : feedback === "wrong"
        ? "Not a set. Try again."
        : showHint
          ? "Try the highlighted set, or find your own."
          : selected.length
            ? `${selected.length} of 3 cards selected`
            : setsFound
              ? `${setsFound} ${setsFound === 1 ? "set" : "sets"} found. Find another!`
              : "Select three cards that form a set.";

  return (
    <Box
      component="section"
      aria-label="Practice set"
      data-testid="practice-board"
      sx={{
        width: "100%",
        maxWidth: { xs: 420, md: 640 },
        mx: "auto",
        px: { xs: 2.5, md: 4.5 },
        pt: { xs: 2, md: 3 },
      }}
    >
      <Box
        role="group"
        aria-label="Practice cards"
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: { xs: 0.8, sm: 1.2, md: 1.5 },
          transform: { xs: "rotate(-3deg)", md: "rotate(-6deg)" },
          "@keyframes practiceDeal": {
            from: { transform: "translateY(7px) scale(0.97)" },
            to: { transform: "translateY(0) scale(1)" },
          },
        }}
      >
        {board.map((card) => {
          const pressed = selected.includes(card);
          const hinted = showHint && INITIAL_HINT.includes(card);
          const highlighted = pressed || hinted;
          return (
            <Box
              key={card}
              component="button"
              type="button"
              data-practice-card={card}
              aria-label={describeCard(card) + (hinted ? ", suggested" : "")}
              aria-pressed={pressed}
              aria-disabled={!!feedback}
              onClick={() => selectCard(card)}
              sx={(theme) => {
                const border =
                  pressed && feedback
                    ? theme.palette[
                        feedback === "correct" ? "success" : "error"
                      ].main
                    : theme.palette.text.primary;
                return {
                  display: "flex",
                  width: "100%",
                  minWidth: 0,
                  p: 0,
                  border: 0,
                  borderRadius: "7px",
                  background: "none",
                  color: "inherit",
                  cursor: feedback ? "default" : "pointer",
                  opacity: showHint && !hinted ? 0.42 : 1,
                  animation: "practiceDeal 180ms ease-out",
                  transition: "opacity 160ms ease",
                  "&:hover, &:focus-visible": { opacity: 1 },
                  "&:focus-visible": {
                    outline: `2px solid ${theme.custom.controls.border}`,
                    outlineOffset: 4,
                  },
                  "& > span": {
                    width: "100%",
                    height: "auto",
                    aspectRatio: "8 / 5",
                    boxSizing: "border-box",
                    m: 0,
                    border: `2px solid ${border}`,
                    borderRadius: "7px",
                    boxShadow: highlighted ? `3px 4px 0 ${border}` : "none",
                    "&:hover": {
                      boxShadow: highlighted
                        ? `3px 4px 0 ${border}`
                        : "0 2px 0 currentColor",
                    },
                    "& svg": {
                      width: "21%",
                      height: "auto",
                      maxHeight: "72%",
                      m: "0 1.5%",
                    },
                  },
                  "@media (prefers-reduced-motion: reduce)": {
                    animation: "none",
                    transition: "none",
                    "& > span": { transition: "none" },
                  },
                };
              }}
            >
              <SetCard value={card} component="span" />
            </Box>
          );
        })}
      </Box>
      <Typography
        role="status"
        aria-live="polite"
        variant="body2"
        align="center"
        sx={{
          mt: { xs: 3, md: 5 },
          minHeight: "2.5em",
          color:
            feedback === "correct"
              ? "success.main"
              : feedback === "wrong"
                ? "error.main"
                : "text.secondary",
        }}
      >
        {message}
      </Typography>
    </Box>
  );
}

export default LobbyIllustration;
