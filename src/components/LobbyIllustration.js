import Box from "@mui/material/Box";

function LobbyIllustration() {
  return (
    <Box
      component="img"
      src="/brand/hero-cards.svg"
      alt=""
      aria-hidden="true"
      draggable={false}
      sx={{
        display: "block",
        width: "100%",
        maxWidth: { xs: 260, sm: 350, md: 640 },
        height: "auto",
        minWidth: 0,
        mx: "auto",
        pointerEvents: "none",
        userSelect: "none",
      }}
    />
  );
}

export default LobbyIllustration;
