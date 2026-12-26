import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import LinkIcon from "@mui/icons-material/Link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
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
    <Box sx={{ display: "grid", gap: 1 }}>
      {active ? (
        <>
          <Typography variant="caption" color="text.secondary">
            Room code
          </Typography>
          <Typography
            variant="h4"
            data-testid="room-code"
            sx={{
              fontFamily: "monospace",
              letterSpacing: "0.15em",
              fontWeight: 700,
              userSelect: "all",
            }}
          >
            {code}
          </Typography>
          <Button
            startIcon={<ContentCopyIcon />}
            variant="outlined"
            onClick={() => copy(code, "code")}
          >
            {copied === "code" ? "Code copied" : "Copy code"}
          </Button>
        </>
      ) : (
        <Typography variant="body2" color="text.secondary">
          {code
            ? "Room code expired. Share the invite link instead."
            : "Share the invite link to join this room."}
        </Typography>
      )}
      <SimpleInput
        aria-label="Invite link"
        readOnly
        value={link}
        onFocus={(event) => event.target.select()}
      />
      <Button startIcon={<LinkIcon />} onClick={() => copy(link, "link")}>
        {copied === "link" ? "Link copied" : "Copy invite link"}
      </Button>
      {error && (
        <Typography color="error" role="alert" variant="body2">
          {error}
        </Typography>
      )}
    </Box>
  );
}

export default RoomInvite;
