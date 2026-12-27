import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useContext, useEffect, useRef, useState } from "react";
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import GameChatPanel from "../components/GameChatPanel";
import GameSettings from "../components/GameSettings";
import RoomInvite from "../components/RoomInvite";
import RoomUserList from "../components/RoomUserList";
import { UserContext } from "../context";
import firebase, { startParty, startVersus } from "../firebase";
import useFirebaseRef from "../hooks/useFirebaseRef";
import useKeydown from "../hooks/useKeydown";
import { PARTY_CONFIG, partyCanStart } from "../party";
import { VERSUS_CONFIG, versusCanStart } from "../versus";
import LoadingPage from "./LoadingPage";
import NotFoundPage from "./NotFoundPage";

function RoomPage() {
  const user = useContext(UserContext);
  const location = useLocation();
  const { id: gameId } = useParams();
  const navigate = useNavigate();

  const [leaving, setLeaving] = useState(false);
  const [starting, setStarting] = useState(false);
  const startPending = useRef(false);
  const [error, setError] = useState("");
  const [game, loadingGame] = useFirebaseRef(`games/${gameId}`);

  const partyMode = game?.mode === "party";
  const versusMode = game?.mode === "versus";
  const limits = versusMode ? VERSUS_CONFIG : partyMode ? PARTY_CONFIG : null;
  const locked = game?.partyStarting || game?.versusStarting;
  const modeName = versusMode ? "Versus" : "Party";
  const playerCount = Object.keys(game?.users ?? {}).length;
  const joined = !!game?.users && Object.hasOwn(game.users, user.id);
  const full = !!limits && !joined && playerCount >= limits.maxPlayers;
  const canStart =
    game?.host === user.id &&
    game.status === "waiting" &&
    joined &&
    (!partyMode || partyCanStart(game, user.id)) &&
    (!versusMode || versusCanStart(game, user.id));

  useEffect(() => {
    if (
      !leaving &&
      !full &&
      !locked &&
      game &&
      game.status === "waiting" &&
      (!game.users || !(user.id in game.users))
    ) {
      const updates = {
        [`games/${gameId}/users/${user.id}`]:
          firebase.database.ServerValue.TIMESTAMP,
        [`userGames/${user.id}/${gameId}`]: game.createdAt,
      };
      firebase
        .database()
        .ref()
        .update(updates)
        .catch((reason) => {
          console.warn(`Failed to join game (${reason})`);
        });
    }
  }, [user.id, game, gameId, leaving, full, locked]);

  useKeydown((event) => {
    if (event.ctrlKey === true && event.keyCode === 13) {
      startGame();
    }
  });

  if (loadingGame) {
    return <LoadingPage />;
  }

  if (!game) {
    return <NotFoundPage />;
  }

  if (game.status !== "waiting" && !leaving) {
    return <Navigate replace to={`/game/${gameId}`} />;
  }

  // Current href, without the query string or hash
  const link = window.location.origin + location.pathname;

  async function startGame() {
    if (!canStart || startPending.current) return;
    startPending.current = true;
    setStarting(true);
    setError("");
    try {
      if (partyMode) {
        await startParty({ gameId });
      } else if (versusMode) {
        await startVersus({ gameId });
      } else {
        await firebase.database().ref(`games/${gameId}`).update({
          status: "ingame",
          startedAt: firebase.database.ServerValue.TIMESTAMP,
        });
      }
    } catch (reason) {
      setError(reason.message || "Could not start the game.");
      startPending.current = false;
      setStarting(false);
    }
  }

  function leaveGame() {
    if (!joined) {
      navigate("/");
      return;
    }
    if (locked) return;
    setLeaving(true);
    const updates = {
      [`games/${gameId}/users/${user.id}`]: null,
      [`userGames/${user.id}/${gameId}`]: null,
    };
    firebase
      .database()
      .ref()
      .update(updates)
      .then(() => navigate("/"))
      .catch((reason) => {
        console.warn(`Failed to leave game (${reason})`);
        setLeaving(false);
      });
  }
  return (
    <Container
      component="main"
      maxWidth="lg"
      sx={{ py: { xs: 3, sm: 5 }, maxWidth: 1140 }}
    >
      <Stack gap={0.5} sx={{ mb: 3.5 }}>
        <Typography
          component="h1"
          variant="h3"
          sx={{ fontSize: { xs: "1.75rem", sm: "2rem" } }}
        >
          Waiting room
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {game.access === "public" ? "Public room" : "Private room"}
        </Typography>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1fr) minmax(280px, 340px)",
          },
          alignItems: "start",
          gap: { xs: 3, md: 4 },
        }}
      >
        <Box
          sx={{
            display: { xs: "contents", md: "flex" },
            flexDirection: "column",
            gap: 3,
            minWidth: 0,
          }}
        >
          <Paper
            component="section"
            aria-label="Room invite"
            sx={{ p: { xs: 2, sm: 2.5 }, order: 0 }}
          >
            <RoomInvite
              code={game.roomCode}
              expiresAt={game.roomCodeExpiresAt}
              link={link}
            />
          </Paper>

          <Box
            component="section"
            aria-labelledby="game-mode-heading"
            sx={{ minWidth: 0, order: 2 }}
          >
            <Stack spacing={2}>
              <Typography component="h2" id="game-mode-heading" variant="h5">
                Game mode
              </Typography>
              <GameSettings
                game={game}
                gameId={gameId}
                userId={user.id}
                onError={setError}
              />

              <Stack
                gap={1.5}
                sx={{ borderTop: "1px solid", borderColor: "divider", pt: 2.5 }}
              >
                {error && <Alert severity="error">{error}</Alert>}
                {limits &&
                  (playerCount < limits.minPlayers ||
                    playerCount > limits.maxPlayers) && (
                    <Typography variant="body2" color="text.secondary">
                      {modeName} games require {limits.minPlayers}–
                      {limits.maxPlayers} players.
                    </Typography>
                  )}
                {full && (
                  <Alert severity="info">
                    Room full. You can spectate when the game starts.
                  </Alert>
                )}
                {user.id === game.host ? (
                  <Button
                    size="large"
                    variant="contained"
                    fullWidth
                    onClick={startGame}
                    disabled={!canStart || starting}
                    sx={(theme) => {
                      const { fill, hover, border, text } =
                        theme.custom.lobbyAction;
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
                    {starting
                      ? "Starting…"
                      : locked
                        ? "Retry start"
                        : "Start game"}
                  </Button>
                ) : (
                  <>
                    <Typography variant="body2" color="text.secondary">
                      Waiting for the host to start.
                    </Typography>
                    <Button
                      size="large"
                      variant="outlined"
                      fullWidth
                      disabled={leaving || (joined && locked)}
                      onClick={leaveGame}
                    >
                      {joined ? "Leave game" : "Back to lobby"}
                    </Button>
                  </>
                )}
              </Stack>
            </Stack>
          </Box>
        </Box>

        <Box
          sx={{
            display: { xs: "contents", md: "flex" },
            flexDirection: "column",
            gap: 3,
            minWidth: 0,
          }}
        >
          <Box
            component="section"
            aria-labelledby="room-players-heading"
            sx={{ minWidth: 0, order: 1 }}
          >
            <Stack
              direction="row"
              alignItems="baseline"
              justifyContent="space-between"
              gap={1}
              sx={{ mb: 1.5 }}
            >
              <Typography component="h2" id="room-players-heading" variant="h5">
                Players
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {limits
                  ? `${playerCount}/${limits.maxPlayers}`
                  : `${playerCount} ${playerCount === 1 ? "player" : "players"}`}
              </Typography>
            </Stack>
            <RoomUserList game={game} gameId={gameId} />
          </Box>
          <Box sx={{ minWidth: 0, order: 3 }}>
            <GameChatPanel
              gameId={gameId}
              height={{ xs: 240, md: 300 }}
              waitingRoom
            />
          </Box>
        </Box>
      </Box>
    </Container>
  );
}

export default RoomPage;
