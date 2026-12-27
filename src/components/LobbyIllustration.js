import Box from "@mui/material/Box";

function LobbyIllustration() {
  return (
    <Box
      component="img"
      src="/brand/hero-cards.svg"
      alt="Twelve cards with a valid set of three highlighted"
      draggable={false}
      sx={{
        display: "block",
        width: { xs: "100%", md: "min(860px, 115%)" },
        maxWidth: { xs: 520, md: "none" },
        height: "auto",
        mx: { xs: "auto", md: 0 },
        position: { md: "absolute" },
        top: { md: "50%" },
        left: { md: 0 },
        transform: { md: "translateY(-50%)" },
        userSelect: "none",
        pointerEvents: "none",
      }}
    />
  );
}

export default LobbyIllustration;
