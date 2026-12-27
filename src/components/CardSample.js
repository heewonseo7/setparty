import Box from "@mui/material/Box";

import SetCard from "./SetCard";

// Scale the existing card renderer to the space available in illustrations.
function CardSample({ value, emphasized = false }) {
  return (
    <Box
      sx={{
        minWidth: 0,
        "& > div": {
          width: "100%",
          height: "auto",
          aspectRatio: "8 / 5",
          m: 0,
          border: "2px solid",
          borderColor: "text.primary",
          borderRadius: "4px",
          boxShadow: emphasized ? "3px 4px 0 currentColor" : "none",
          "&:hover": {
            boxShadow: emphasized ? "3px 4px 0 currentColor" : "none",
          },
          "& svg": {
            width: "21%",
            height: "auto",
            maxHeight: "72%",
            m: "0 1.5%",
          },
        },
      }}
    >
      <SetCard value={value} />
    </Box>
  );
}

export default CardSample;
