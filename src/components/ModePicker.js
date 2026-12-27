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
              const { controls, modeAccents, modeTints } = theme.custom;
              const accent = modeAccents[option.value] ?? controls.border;
              const fill = modeTints[option.value] ?? controls.primary;
              const outline = selected ? accent : controls.border;
              return {
                position: "relative",
                m: 0,
                minHeight: 46,
                justifyContent: "center",
                textAlign: "center",
                px: 0.5,
                border: "1.4px solid",
                borderColor: outline,
                borderRadius: "3px",
                bgcolor: selected ? fill : controls.background,
                color: selected ? accent : controls.text,
                boxShadow: `0 2px 0 ${outline}`,
                cursor: disabled ? "default" : "pointer",
                "& .MuiFormControlLabel-label": {
                  fontSize: "0.95rem",
                  fontWeight: 600,
                  color: "inherit",
                  overflowWrap: "anywhere",
                },
                "&:not(.Mui-disabled):hover": {
                  bgcolor: selected ? fill : controls.hover,
                },
                "&:not(.Mui-disabled):active": {
                  transform: "translateY(2px)",
                  boxShadow: "none",
                },
                "&:has(input:focus-visible)": {
                  outline: "2px solid",
                  outlineColor: outline,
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
