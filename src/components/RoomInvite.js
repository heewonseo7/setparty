import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";

import SimpleInput from "./SimpleInput";

function RoomInvite({ code, expiresAt, link }) {
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const active = code && expiresAt > Date.now();

  async function copy(value, kind) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setError("");
    } catch {
      setError("Copy failed. Select the code or link to copy it manually.");
    }
  }

  return (
    <Box sx={{ display: "grid", gap: 1.5 }}>
      {active ? (
        <Stack
          direction={{ xs: "column", sm: "row" }}
          alignItems={{ xs: "stretch", sm: "center" }}
          justifyContent="space-between"
          gap={1.5}
        >
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
            }}
          >
            <Typography
              variant="caption"
              sx={{
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              Room code
            </Typography>
            <Typography
              variant="h3"
              data-testid="room-code"
              sx={(theme) => ({
                fontFamily: theme.custom.typography.mono,
                letterSpacing: "0.15em",
                fontWeight: 800,
                border: "1.4px solid",
                borderColor: theme.custom.controls.border,
                bgcolor: theme.custom.controls.background,
                borderRadius: "4px",
                p: 1,
                display: "inline-block",
                mt: 0.5,
                userSelect: "all",
              })}
            >
              {code}
            </Typography>
          </Box>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            <Button variant="outlined" onClick={() => copy(code, "code")}>
              {copied === "code" ? "Code copied" : "Copy code"}
            </Button>
            <Button onClick={() => copy(link, "link")}>
              {copied === "link" ? "Link copied" : "Copy invite link"}
            </Button>
          </Stack>
        </Stack>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">
            {code
              ? "Room code expired. Share the invite link instead."
              : "Share the invite link to join this room."}
          </Typography>
          <Button onClick={() => copy(link, "link")}>
            {copied === "link" ? "Link copied" : "Copy invite link"}
          </Button>
        </>
      )}
      {(!active || error) && (
        <SimpleInput
          aria-label="Invite link"
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
        />
      )}
      {error && (
        <Typography color="error" role="alert" variant="body2">
          {error}
        </Typography>
      )}
    </Box>
  );
}

export default RoomInvite;
