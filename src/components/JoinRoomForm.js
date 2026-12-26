import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";

import { resolveRoomCode } from "../firebase";
import BrandIcon from "./BrandIcon";

const validCode = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

function JoinRoomForm({ disabled, onJoin, onPendingChange }) {
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (disabled || pending || !validCode.test(code)) return;
    setPending(true);
    onPendingChange?.(true);
    setError("");
    try {
      const { data } = await resolveRoomCode({ code });
      onJoin(data.gameId);
    } catch (reason) {
      setError(reason.message || "Could not join this room.");
      setPending(false);
      onPendingChange?.(false);
    }
  }

  return (
    <Box component="form" onSubmit={submit} sx={{ width: "100%" }}>
      <Typography
        variant="subtitle2"
        sx={{
          mb: 1,
          fontWeight: 800,
          display: "flex",
          alignItems: "center",
          gap: 0.75,
        }}
      >
        <BrandIcon name="join" size={28} />
        Join a room
      </Typography>
      <Box sx={{ display: "flex", gap: 1 }}>
        <TextField
          fullWidth
          size="small"
          label="Room code"
          placeholder="ABC234"
          value={code}
          disabled={disabled || pending}
          onChange={(event) => {
            setCode(
              event.target.value.toUpperCase().replace(/\s/g, "").slice(0, 6),
            );
            setError("");
          }}
          slotProps={{
            htmlInput: {
              autoComplete: "off",
              autoCapitalize: "characters",
              spellCheck: false,
              style: {
                textTransform: "uppercase",
                letterSpacing: "0.12em",
                fontFamily: "ui-monospace, monospace",
              },
            },
          }}
        />
        <Button
          type="submit"
          variant="outlined"
          disabled={disabled || pending || !validCode.test(code)}
        >
          {pending ? "Joining…" : "Join"}
        </Button>
      </Box>
      {error && (
        <Alert severity="error" sx={{ mt: 1 }}>
          {error}
        </Alert>
      )}
    </Box>
  );
}

export default JoinRoomForm;
