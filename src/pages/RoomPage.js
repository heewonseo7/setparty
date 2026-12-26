import DoneIcon from "@mui/icons-material/Done";
import LinkIcon from "@mui/icons-material/Link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import makeStyles from "@mui/styles/makeStyles";
import { useContext, useEffect, useRef, useState } from "react";
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import Chat from "../components/Chat";
import GameSettings from "../components/GameSettings";
import RoomUserList from "../components/RoomUserList";
import SimpleInput from "../components/SimpleInput";
import Subheading from "../components/Subheading";
import { UserContext } from "../context";
import firebase, { startParty } from "../firebase";
import useFirebaseRef from "../hooks/useFirebaseRef";
import useKeydown from "../hooks/useKeydown";
import { PARTY_CONFIG, partyCanStart } from "../party";
import LoadingPage from "./LoadingPage";
import NotFoundPage from "./NotFoundPage";

const useStyles = makeStyles((theme) => ({
  subpanel: {
    background: theme.palette.background.panel,
    padding: theme.spacing(1),
    borderRadius: 4,
  },
  shareLink: {
    display: "flex",
    alignItems: "center",
    "& > input": {
      flexGrow: 1,
      color: theme.palette.secondary.main,
    },
  },
  chatPanel: {
    display: "flex",
    flexDirection: "column",
    height: 400,
    padding: 8,
  },
  modeSelection: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-around",
  },
}));

function RoomPage() {
  const user = useContext(UserContext);
  const location = useLocation();
  const { id: gameId } = useParams();
  const classes = useStyles();
  const navigate = useNavigate();

  const [copiedLink, setCopiedLink] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [starting, setStarting] = useState(false);
  const startPending = useRef(false);
  const [error, setError] = useState("");
  const [game, loadingGame] = useFirebaseRef(`games/${gameId}`);

  const partyMode = game?.mode === "party";
  const playerCount = Object.keys(game?.users ?? {}).length;
  const joined = !!game?.users && Object.hasOwn(game.users, user.id);
  const full = partyMode && !joined && playerCount >= PARTY_CONFIG.maxPlayers;
  const canStart =
    game?.host === user.id &&
    game.status === "waiting" &&
    joined &&
    (!partyMode || partyCanStart(game, user.id));

  useEffect(() => {
    if (
      !leaving &&
      !full &&
      !game?.partyStarting &&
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
  }, [user.id, game, gameId, leaving, full]);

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

  function handleCopy() {
    navigator.clipboard.writeText(link).then(() => setCopiedLink(true));
  }

  async function startGame() {
    if (!canStart || startPending.current) return;
    startPending.current = true;
    setStarting(true);
    setError("");
    try {
      if (partyMode) {
        await startParty({ gameId });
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
    if (game.partyStarting) return;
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
    <Container sx={{ pb: 2 }}>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={4} md={3} order={{ xs: 2, sm: 1 }}>
          <Paper className={classes.chatPanel}>
            <Chat title="Game Chat" messageLimit={200} gameId={gameId} />
          </Paper>
        </Grid>
        <Grid item xs={12} sm={8} md={9} order={{ xs: 1, sm: 2 }}>
          <Paper style={{ padding: 16 }}>
            <Typography variant="h4" gutterBottom>
              Waiting Room{" "}
              <Tooltip
                placement="right"
                title={
                  game.access === "public"
                    ? "Anyone can join this game."
                    : "Only players with the link can join this game."
                }
              >
                <span style={{ opacity: 0.4 }}>
                  [{game.access === "public" ? "Public" : "Private"}]
                </span>
              </Tooltip>
            </Typography>
            <Grid container spacing={1}>
              <Grid item xs={12} md={6}>
                <div className={classes.subpanel}>
                  <Subheading>Players</Subheading>
                  <RoomUserList game={game} gameId={gameId} />
                  {partyMode && (
                    <Typography variant="caption" color="text.secondary">
                      {playerCount}/{PARTY_CONFIG.maxPlayers} players
                    </Typography>
                  )}
                </div>
              </Grid>
              <Grid item xs={12} md={6}>
                <Grid container spacing={1}>
                  <Grid item xs={12}>
                    <div className={classes.subpanel}>
                      <Subheading>Game Settings</Subheading>
                      <GameSettings
                        game={game}
                        gameId={gameId}
                        userId={user.id}
                        onError={setError}
                      />
                    </div>
                  </Grid>
                  <Grid item xs={12}>
                    <div className={classes.subpanel}>
                      <Subheading>Inviting Friends</Subheading>
                      <Typography variant="body1">
                        To invite someone to play, share this URL:
                        <span className={classes.shareLink}>
                          <SimpleInput
                            readOnly
                            value={link}
                            onFocus={(event) => event.target.select()}
                          />
                          <Tooltip
                            placement="top"
                            title={copiedLink ? "Link copied" : "Copy link"}
                          >
                            <IconButton onClick={handleCopy} size="large">
                              {copiedLink ? <DoneIcon /> : <LinkIcon />}
                            </IconButton>
                          </Tooltip>
                        </span>
                      </Typography>
                    </div>
                  </Grid>
                </Grid>
              </Grid>
            </Grid>
            <Box marginTop={2}>
              {error && (
                <Alert severity="error" sx={{ mb: 1 }}>
                  {error}
                </Alert>
              )}
              {partyMode &&
                (playerCount < PARTY_CONFIG.minPlayers ||
                  playerCount > PARTY_CONFIG.maxPlayers) && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mb: 1 }}
                  >
                    Party games require {PARTY_CONFIG.minPlayers}–
                    {PARTY_CONFIG.maxPlayers} players.
                  </Typography>
                )}
              {full && (
                <Alert severity="info" sx={{ mb: 1 }}>
                  Room full. You can spectate when the game starts.
                </Alert>
              )}
              {user.id === game.host ? (
                <Tooltip
                  arrow
                  describeChild
                  title="Make sure everyone is in the waiting room! Additional players won't be able to join after the game has started."
                >
                  <Button
                    size="large"
                    variant="contained"
                    color="primary"
                    fullWidth
                    onClick={startGame}
                    disabled={!canStart || starting}
                  >
                    {starting
                      ? "Starting…"
                      : game.partyStarting
                        ? "Retry start"
                        : "Start game"}
                  </Button>
                </Tooltip>
              ) : (
                <Tooltip
                  arrow
                  describeChild
                  title="Currently waiting for the host to start the game. You can leave by pressing this button."
                >
                  <Button
                    size="large"
                    variant="outlined"
                    fullWidth
                    disabled={leaving || (joined && game.partyStarting)}
                    onClick={leaveGame}
                  >
                    {joined ? "Leave game" : "Back to lobby"}
                  </Button>
                </Tooltip>
              )}
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Container>
  );
}

export default RoomPage;
