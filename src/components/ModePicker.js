import FormControlLabel from "@mui/material/FormControlLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";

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
            label={option.label}
            sx={(theme) => {
              const accent =
                theme.custom.modeAccents[option.value] ??
                theme.palette.text.primary;
              return {
                position: "relative",
                m: 0,
                minHeight: 46,
                justifyContent: "center",
                textAlign: "center",
                px: 0.5,
                border: "2px solid",
                borderColor: "text.primary",
                borderRadius: "3px",
                bgcolor: selected ? accent : "background.paper",
                color: selected
                  ? theme.palette.getContrastText(accent)
                  : "text.primary",
                boxShadow: selected ? "none" : "2px 3px 0 currentColor",
                transform: selected ? "translate(2px, 3px)" : "none",
                cursor: disabled ? "default" : "pointer",
                "& .MuiFormControlLabel-label": {
                  fontSize: "0.9rem",
                  fontWeight: 800,
                  color: "inherit",
                  overflowWrap: "anywhere",
                },
                "&:not(.Mui-disabled):hover": {
                  bgcolor: selected ? accent : "action.hover",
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
