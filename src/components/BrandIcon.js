import Box from "@mui/material/Box";

// These illustrated icons are decorative; their surrounding controls carry the
// accessible labels.
function BrandIcon({ name, size = 32, sx }) {
  return (
    <Box
      component="img"
      src={`/brand/${name}.svg`}
      alt=""
      aria-hidden="true"
      draggable={false}
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        objectFit: "contain",
        ...sx,
      }}
    />
  );
}

export default BrandIcon;
