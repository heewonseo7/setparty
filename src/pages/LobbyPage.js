import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import generate from "project-name-generator";
import { useRef, useState } from "react";
import { Navigate } from "react-router-dom";

import BrandIcon from "../components/BrandIcon";
import Chat from "../components/Chat";
import GameBrowserDialog from "../components/GameBrowserDialog";
import InternalLink from "../components/InternalLink";
import JoinRoomForm from "../components/JoinRoomForm";
import LobbyIllustration from "../components/LobbyIllustration";
import ModePicker from "../components/ModePicker";
import { createGame } from "../firebase";
import useKeydown from "../hooks/useKeydown";

const MODE_OPTIONS = [
  {
    value: "normal",
    label: "Classic",
    icon: "classic",
    description: "Find the most sets on a shared board.",
  },
  {
    value: "versus",
    label: "Versus",
    icon: "versus",
    description: "Race to finish your own deck.",
  },
  {
    value: "party",
    label: "Party",
    icon: "party",
    description: "Find sets before time runs out. Last player standing wins.",
  },
];

function LobbyPage() {
  const [redirect, setRedirect] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [creationError, setCreationError] = useState("");
  const [mode, setMode] = useState("normal");
  const [panel, setPanel] = useState(null);
  const creating = useRef(false);

  const busy = waiting || joining;
  useKeydown((event) => {
    if (
      panel ||
      event.target?.matches?.("input, textarea, [contenteditable=true]")
    )
      return;
    if (event.ctrlKey && !event.shiftKey && event.key === "Enter")
      newRoom("public");
    if (!event.ctrlKey && event.shiftKey && event.key === "Enter")
      newRoom("private");
  });

  if (redirect) return <Navigate push to={redirect} />;

  async function newRoom(access) {
    if (busy || creating.current) return;
    creating.current = true;
    setWaiting(true);
    setCreationError("");
    try {
      for (let i = 0; i < 5; i++) {
        const gameId = generate({ words: 3 }).dashed;
        try {
          await createGame({ gameId, access, mode });
          setRedirect(`/room/${gameId}`);
          return;
        } catch (error) {
          if (error.code !== "functions/already-exists") throw error;
        }
      }
      throw new Error("Could not find an available room. Try again.");
    } catch (error) {
      setCreationError(error.message || "Could not create a room.");
      setWaiting(false);
      creating.current = false;
    }
  }

  const utilityStyle = {
    justifyContent: "flex-start",
    textAlign: "left",
    minWidth: 0,
    p: 0.5,
    gap: 0.75,
    color: "text.primary",
    fontSize: "0.9rem",
    "&:hover": { color: "secondary.main" },
  };

  return (
    <Container maxWidth="lg" sx={{ pt: { xs: 3, sm: 5, md: 7 }, pb: 3 }}>
      <Box
        sx={{
          maxWidth: 1100,
          mx: "auto",
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr) 100px",
            sm: "minmax(0, 1fr) 200px",
            md: "minmax(0, 440px) minmax(0, 1fr)",
          },
          gridTemplateAreas: {
            xs: '"intro art" "menu menu"',
            md: '"intro art" "menu art"',
          },
          alignItems: "center",
          columnGap: { xs: 1, sm: 3, md: 5 },
          rowGap: { xs: 2.5, sm: 3 },
        }}
      >
        <Box sx={{ gridArea: "intro", minWidth: 0 }}>
          <Typography
            variant="h1"
            aria-label="setparty"
            sx={{
              fontSize: {
                xs: "clamp(2.8rem, 10vw, 4.2rem)",
                sm: "4.6rem",
                md: "5.6rem",
              },
              fontFamily: (theme) => theme.custom.typography.sans,
              fontWeight: 850,
              lineHeight: 0.98,
              letterSpacing: "-0.065em",
            }}
          >
            set
            <Box component="span" sx={{ color: "secondary.main" }}>
              party
            </Box>
          </Typography>
          <Typography
            sx={{
              mt: 1.5,
              maxWidth: 360,
              fontSize: { xs: "1rem", sm: "1.08rem" },
              lineHeight: 1.55,
            }}
          >
            Find three cards that fit. Play solo or race your friends.
          </Typography>
        </Box>

        <Box sx={{ gridArea: "art", minWidth: 0 }}>
          <LobbyIllustration />
        </Box>

        <Stack
          spacing={2.5}
          sx={{
            gridArea: "menu",
            minWidth: 0,
            maxWidth: { sm: 440, md: "none" },
          }}
        >
          <Box>
            <ModePicker
              label="Choose a game mode"
              options={MODE_OPTIONS}
              value={mode}
              disabled={busy}
              onChange={setMode}
            />
            <Typography variant="body2" sx={{ mt: 1.5, minHeight: 36 }}>
              {MODE_OPTIONS.find((option) => option.value === mode).description}
            </Typography>
          </Box>
          <Stack spacing={1.25}>
            <Button
              variant="contained"
              size="large"
              fullWidth
              onClick={() => newRoom("private")}
              disabled={busy}
              sx={(theme) => ({
                bgcolor: theme.custom.modeAccents[mode],
                color: theme.palette.getContrastText(
                  theme.custom.modeAccents[mode],
                ),
                "&:hover": { bgcolor: theme.custom.modeAccents[mode] },
              })}
            >
              New private game
            </Button>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => newRoom("public")}
              disabled={busy}
            >
              Create public game
            </Button>
            {creationError && (
              <Typography color="error" role="alert" variant="body2">
                {creationError}
              </Typography>
            )}
          </Stack>
          <JoinRoomForm
            disabled={waiting}
            onPendingChange={setJoining}
            onJoin={(gameId) => setRedirect(`/room/${gameId}`)}
          />
          <Box
            component="nav"
            aria-label="Game menu"
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 0.5,
              borderTop: "1px solid",
              borderColor: "divider",
              pt: 1,
            }}
          >
            <Button component={InternalLink} to="/help" sx={utilityStyle}>
              <BrandIcon name="help" size={30} />
              How to play
            </Button>
            <Button
              onClick={() => setPanel("public")}
              disabled={busy}
              sx={utilityStyle}
            >
              <BrandIcon name="rooms" size={30} />
              Public games
            </Button>
            <Button
              onClick={() => setPanel("history")}
              disabled={busy}
              sx={utilityStyle}
            >
              <BrandIcon name="history" size={30} />
              Your games
            </Button>
            <Button
              onClick={() => setPanel("chat")}
              disabled={busy}
              sx={utilityStyle}
            >
              <BrandIcon name="chat" size={30} />
              Lobby chat
            </Button>
          </Box>
        </Stack>
      </Box>
      <Stack
        component="footer"
        direction="row"
        gap={2}
        sx={{
          mt: { xs: 4, md: 6 },
          flexWrap: "wrap",
          justifyContent: "center",
          fontSize: "0.85rem",
          color: "text.secondary",
        }}
      >
        <InternalLink color="inherit" to="/about">
          About
        </InternalLink>
        <InternalLink color="inherit" to="/conduct">
          Conduct
        </InternalLink>
        <Link
          color="inherit"
          target="_blank"
          rel="noopener"
          href="https://github.com/heewonseo7/setparty"
          underline="hover"
        >
          GitHub
        </Link>
      </Stack>

      {(panel === "public" || panel === "history") && (
        <GameBrowserDialog
          tab={panel}
          onTabChange={setPanel}
          onClose={() => setPanel(null)}
          onGame={(gameId) => setRedirect(`/room/${gameId}`)}
        />
      )}
      {panel === "chat" && (
        <Dialog
          open
          fullWidth
          maxWidth="sm"
          onClose={() => setPanel(null)}
          aria-labelledby="lobby-chat-title"
          slotProps={{
            paper: { sx: { border: "2px solid", borderColor: "text.primary" } },
          }}
        >
          <DialogTitle
            id="lobby-chat-title"
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              fontWeight: 800,
            }}
          >
            <BrandIcon name="chat" size={36} />
            Lobby chat
          </DialogTitle>
          <DialogContent
            sx={{ height: 320, display: "flex", flexDirection: "column" }}
          >
            <Chat title="Messages" messageLimit={30} showMessageTimes />
          </DialogContent>
          <DialogActions sx={{ p: 2, pt: 0 }}>
            <Button variant="outlined" onClick={() => setPanel(null)}>
              Close
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Container>
  );
}

export default LobbyPage;
