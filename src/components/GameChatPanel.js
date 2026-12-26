import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";

import BrandIcon from "./BrandIcon";
import Chat from "./Chat";

function GameChatPanel({ height = { xs: 240, md: 420 }, ...chatProps }) {
  return (
    <Paper
      component="aside"
      aria-label="Game chat"
      data-testid="game-chat-panel"
      sx={{
        display: "flex",
        flexDirection: "column",
        height,
        minWidth: 0,
        p: 1.5,
      }}
    >
      <Chat
        title={
          <Box
            component="span"
            sx={{ display: "inline-flex", gap: 0.75, alignItems: "center" }}
          >
            <BrandIcon name="chat" size={26} />
            Game chat
          </Box>
        }
        messageLimit={200}
        {...chatProps}
      />
    </Paper>
  );
}

export default GameChatPanel;
