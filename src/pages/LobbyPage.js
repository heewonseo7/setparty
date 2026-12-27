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
import { Navigate, useSearchParams } from "react-router-dom";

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
    description: "Find the most sets on a shared board.",
  },
  {
    value: "versus",
    label: "Versus",
    description: "Race to finish your own deck.",
  },
  {
    value: "party",
    label: "Party",
    description: "Find sets before time runs out. Last player standing wins.",
  },
];

function LobbyPage() {
  const [redirect, setRedirect] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [creationError, setCreationError] = useState("");
  const [mode, setMode] = useState("normal");
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPanel = searchParams.get("panel");
  const panel = ["public", "history", "chat"].includes(requestedPanel)
    ? requestedPanel
    : null;
  function setPanel(next) {
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next) params.set("panel", next);
        else params.delete("panel");
        return params;
      },
      { replace: true },
    );
  }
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

  const helpStyle = {
    alignSelf: "flex-start",
    justifyContent: "flex-start",
    textAlign: "left",
    minWidth: 0,
    p: 0.5,
    gap: 0.75,
    color: (theme) => theme.custom.controls.text,
    fontSize: "0.9rem",
    fontWeight: 500,
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    "&:hover": { bgcolor: "action.hover", textDecoration: "underline" },
  };

  return (
    <Container
      component="main"
      maxWidth={false}
      disableGutters
      sx={{ maxWidth: 1480, mx: "auto", pb: 3 }}
    >
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 480px)",
            md: "minmax(0, 440px) minmax(0, 1fr)",
          },
          alignItems: "center",
          justifyContent: "center",
          columnGap: { md: 4, lg: 6 },
          rowGap: 3,
          minHeight: { md: "max(620px, calc(100svh - 120px))" },
          pl: { xs: 3, sm: 5, md: "clamp(48px, 8vw, 116px)" },
          pr: { xs: 3, sm: 5, md: 0 },
          pt: { xs: 4, sm: 5, md: 0 },
        }}
      >
        <Stack spacing={3} sx={{ minWidth: 0, py: { md: 4 } }}>
          <Box>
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
                fontWeight: 700,
                lineHeight: 0.98,
                letterSpacing: "0.005em",
                whiteSpace: "nowrap",
              }}
            >
              set party
            </Typography>
            <Typography
              sx={{
                mt: 1.5,
                fontSize: { xs: "1rem", sm: "1.15rem" },
                color: "text.secondary",
              }}
            >
              Find three cards that fit.
            </Typography>
          </Box>

          <Box>
            <ModePicker
              label="Choose a game mode"
              options={MODE_OPTIONS}
              value={mode}
              disabled={busy}
              onChange={setMode}
            />
            <Typography variant="body2" sx={{ mt: 1.5, minHeight: 40 }}>
              {MODE_OPTIONS.find((option) => option.value === mode).description}
            </Typography>
          </Box>

          <Button
            variant="contained"
            size="large"
            fullWidth
            onClick={() => newRoom("private")}
            disabled={busy}
            sx={(theme) => {
              const { fill, hover, border, text } = theme.custom.lobbyAction;
              return {
                minHeight: 56,
                "&.MuiButton-containedPrimary:not(.Mui-disabled)": {
                  color: text,
                  backgroundColor: fill,
                  borderColor: border,
                  boxShadow: `0 3px 0 ${border}`,
                  "&:hover": { backgroundColor: hover },
                  "&:active": {
                    transform: "translateY(3px)",
                    boxShadow: "none",
                  },
                },
              };
            }}
          >
            Create room
          </Button>
          {creationError && !panel && (
            <Typography color="error" role="alert" variant="body2">
              {creationError}
            </Typography>
          )}
          <JoinRoomForm
            disabled={waiting}
            onPendingChange={setJoining}
            onJoin={(gameId) => setRedirect(`/room/${gameId}`)}
          />
          <Button component={InternalLink} to="/help" sx={helpStyle}>
            <BrandIcon name="help" size={22} />
            How to play
          </Button>
        </Stack>

        <Box
          sx={{
            position: "relative",
            minWidth: 0,
            alignSelf: "stretch",
            minHeight: { md: 620 },
            overflow: "hidden",
          }}
        >
          <LobbyIllustration />
        </Box>
      </Box>
      <Stack
        component="footer"
        direction="row"
        gap={2}
        sx={{
          mt: { xs: 2, md: 0 },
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
          onCreatePublic={() => newRoom("public")}
          creating={busy}
          creationError={creationError}
        />
      )}
      {panel === "chat" && (
        <Dialog
          open
          fullWidth
          maxWidth="sm"
          onClose={() => setPanel(null)}
          aria-labelledby="lobby-chat-title"
        >
          <DialogTitle
            id="lobby-chat-title"
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              fontWeight: 700,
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
