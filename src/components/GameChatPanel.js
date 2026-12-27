import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import { useId, useState } from "react";

import BrandIcon from "./BrandIcon";
import Chat from "./Chat";

const title = (
  <Box
    component="span"
    sx={{ display: "inline-flex", gap: 0.75, alignItems: "center" }}
  >
    <BrandIcon name="chat" size={26} />
    Game chat
  </Box>
);

function GameChatPanel({
  height = { xs: 240, md: 420 },
  playing = false,
  ...chatProps
}) {
  const [openDuringPlay, setOpenDuringPlay] = useState(false);
  const contentId = useId();
  const expanded = !playing || openDuringPlay;
  return (
    <Paper
      component="aside"
      aria-label="Game chat"
      data-testid="game-chat-panel"
      sx={{
        display: "flex",
        flexDirection: "column",
        height: expanded ? height : "auto",
        minWidth: 0,
        p: 1.5,
      }}
    >
      {playing && (
        <Button
          fullWidth
          color="inherit"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setOpenDuringPlay((open) => !open)}
          endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          sx={{
            justifyContent: "space-between",
            py: 0,
            px: 0,
            minHeight: 32,
            mb: expanded ? 1 : 0,
            "&:hover": { bgcolor: "transparent" },
          }}
        >
          {title}
        </Button>
      )}
      <Box
        id={contentId}
        hidden={!expanded}
        sx={{
          display: expanded ? "flex" : "none",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
        }}
      >
        <Chat
          title={title}
          messageLimit={200}
          {...chatProps}
          showHeader={!playing}
          visible={expanded}
        />
      </Box>
    </Paper>
  );
}

export default GameChatPanel;
