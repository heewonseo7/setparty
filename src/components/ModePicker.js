import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";

import BrandIcon from "./BrandIcon";

function ModePicker({ label, options, value, onChange, disabled }) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      sx={{
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: 1,
        width: "100%",
      }}
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <FormControlLabel
            key={option.value}
            value={option.value}
            disabled={disabled}
            control={
              <Radio
                disableRipple
                inputProps={{ "aria-label": option.label }}
                sx={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: 0,
                  "& svg": { visibility: "hidden" },
                }}
              />
            }
            label={
              option.icon ? (
                <Box
                  component="span"
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  <BrandIcon name={option.icon} size={40} />
                  {option.label}
                </Box>
              ) : (
                option.label
              )
            }
            sx={(theme) => {
              const accent =
                theme.custom.modeAccents[option.value] ??
                theme.palette.text.primary;
              return {
                position: "relative",
                m: 0,
                minHeight: option.icon ? 78 : 46,
                justifyContent: "center",
                textAlign: "center",
                px: 0.5,
                border: "2px solid",
                borderColor: "text.primary",
                borderRadius: "3px",
                bgcolor: selected && !option.icon ? accent : "background.paper",
                color:
                  selected && !option.icon
                    ? theme.palette.getContrastText(accent)
                    : "text.primary",
                ...(selected &&
                  option.icon && {
                    borderColor: accent,
                    color: accent,
                  }),
                boxShadow: selected
                  ? option.icon
                    ? `inset 0 -4px 0 ${accent}`
                    : "none"
                  : "2px 3px 0 currentColor",
                transform: selected ? "translate(2px, 3px)" : "none",
                cursor: disabled ? "default" : "pointer",
                "& .MuiFormControlLabel-label": {
                  fontSize: "0.9rem",
                  fontWeight: 800,
                  color: "inherit",
                  overflowWrap: "anywhere",
                },
                "&:not(.Mui-disabled):hover": {
                  bgcolor: selected && !option.icon ? accent : "action.hover",
                },
                "&:has(input:focus-visible)": {
                  outline: "2px solid",
                  outlineColor: accent,
                  outlineOffset: 3,
                },
                "&.Mui-disabled": {
                  opacity: selected ? 1 : 0.55,
                },
                "& .MuiFormControlLabel-label.Mui-disabled": {
                  color: "inherit",
                },
              };
            }}
          />
        );
      })}
    </RadioGroup>
  );
}

export default ModePicker;
