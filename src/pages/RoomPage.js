import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Divider from "@mui/material/Divider";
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
    <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 5 } }}>
      <Box
        sx={{
          maxWidth: 1040,
          mx: "auto",
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 720px)",
            md: "minmax(0, 720px) 280px",
          },
          justifyContent: "center",
          alignItems: "start",
          gap: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack
            direction="row"
            alignItems="baseline"
            justifyContent="space-between"
            sx={{ mb: 2 }}
          >
            <Typography variant="h3" component="h1">
              Waiting room
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {game.access === "public" ? "Public room" : "Private room"}
            </Typography>
          </Stack>
          <Paper
            sx={{
              p: { xs: 2, sm: 3 },
              border: "2px solid",
              borderColor: "text.primary",
            }}
          >
            <RoomInvite
              code={game.roomCode}
              expiresAt={game.roomCodeExpiresAt}
              link={link}
            />
            <Divider sx={{ my: 3 }} />
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1.4fr" },
                gap: { xs: 3, sm: 4 },
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Stack
                  direction="row"
                  alignItems="baseline"
                  justifyContent="space-between"
                  gap={1}
                >
                  <Typography variant="subtitle1" fontWeight={800}>
                    Players
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {limits
                      ? `${playerCount}/${limits.maxPlayers}`
                      : playerCount}
                  </Typography>
                </Stack>
                <RoomUserList game={game} gameId={gameId} />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 800 }}>
                  Game settings
                </Typography>
                <GameSettings
                  game={game}
                  gameId={gameId}
                  userId={user.id}
                  onError={setError}
                />
              </Box>
            </Box>
            <Divider sx={{ my: 3 }} />
            <Stack gap={1}>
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
          </Paper>
        </Box>
        <GameChatPanel gameId={gameId} height={{ xs: 240, md: 400 }} />
      </Box>
    </Container>
  );
}

export default RoomPage;
