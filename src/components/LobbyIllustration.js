import Box from "@mui/material/Box";

import CardSample from "./CardSample";

const cards = [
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
const set = new Set(["0000", "1111", "2222"]);

function LobbyIllustration() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        display: { xs: "none", md: "grid" },
        placeItems: "center",
        minWidth: 0,
        pointerEvents: "none",
        userSelect: "none",
        py: 5,
      }}
    >
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: 1.5,
          width: "88%",
          maxWidth: 520,
          transform: "rotate(-7deg)",
        }}
      >
        {cards.map((value) => (
          <Box
            key={value}
            sx={{
              opacity: set.has(value) ? 1 : 0.32,
              transform: set.has(value)
                ? "translateY(-5px) rotate(4deg)"
                : "none",
            }}
          >
            <CardSample value={value} emphasized={set.has(value)} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default LobbyIllustration;
