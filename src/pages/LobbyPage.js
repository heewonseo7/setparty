import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import generate from "project-name-generator";
import { useContext, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";

import Chat from "../components/Chat";
import GameInfoRow from "../components/GameInfoRow";
import InternalLink from "../components/InternalLink";
import JoinRoomForm from "../components/JoinRoomForm";
import { UserContext } from "../context";
import firebase, { createGame } from "../firebase";
import useFirebaseQuery from "../hooks/useFirebaseQuery";
import useFirebaseRef from "../hooks/useFirebaseRef";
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
  const user = useContext(UserContext);
  const [redirect, setRedirect] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [creationError, setCreationError] = useState("");
  const [mode, setMode] = useState("normal");
  const [tabValue, setTabValue] = useState(0);
  const [showChat, setShowChat] = useState(false);
  const creating = useRef(false);

  const gamesQuery = useMemo(
    () =>
      firebase.database().ref("/publicGames").orderByValue().limitToLast(35),
    [],
  );
  const games = useFirebaseQuery(gamesQuery);
  const myGamesQuery = useMemo(
    () =>
      firebase
        .database()
        .ref(`/userGames/${user.id}`)
        .orderByValue()
        .limitToLast(35),
    [user.id],
  );
  const myGames = useFirebaseQuery(myGamesQuery);
  const [stats, loadingStats] = useFirebaseRef("/stats");

  const busy = waiting || joining;
  useKeydown((event) => {
    if (event.target?.matches?.("input, textarea, [contenteditable=true]"))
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

  const gameIds = Object.keys(
    (tabValue === 0 ? games : myGames) ?? {},
  ).reverse();

  return (
    <Container maxWidth="md" sx={{ pt: { xs: 4, sm: 7 }, pb: 4 }}>
      <Box sx={{ maxWidth: 720, mx: "auto" }}>
        <Typography variant="h1" sx={{ mb: 3 }}>
          Play Set with friends.
        </Typography>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            gap: { xs: 3, sm: 4 },
            alignItems: "start",
          }}
        >
          <Stack spacing={1.5}>
            <Typography variant="subtitle2">Create a room</Typography>
            <RadioGroup
              row
              aria-label="Choose a game mode"
              value={mode}
              onChange={(event) => setMode(event.target.value)}
            >
              {MODE_OPTIONS.map((option) => (
                <FormControlLabel
                  key={option.value}
                  value={option.value}
                  disabled={busy}
                  label={option.label}
                  control={
                    <Radio
                      size="small"
                      sx={(theme) => ({
                        "&.Mui-checked": {
                          color: theme.custom.modeAccents[option.value],
                        },
                      })}
                    />
                  }
                />
              ))}
            </RadioGroup>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ minHeight: 42 }}
            >
              {MODE_OPTIONS.find((option) => option.value === mode).description}
            </Typography>
            <Button
              variant="contained"
              fullWidth
              onClick={() => newRoom("private")}
              disabled={busy}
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
          <Stack
            spacing={2}
            sx={{
              borderLeft: { sm: "1px solid" },
              borderColor: { sm: "divider" },
              pl: { sm: 4 },
            }}
          >
            <JoinRoomForm
              disabled={waiting}
              onPendingChange={setJoining}
              onJoin={(gameId) => setRedirect(`/room/${gameId}`)}
            />
            <Typography variant="body2" color="text.secondary">
              New to Set? <InternalLink to="/help">How to play</InternalLink>
            </Typography>
          </Stack>
        </Box>
        <Divider sx={{ my: 4 }} />
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          flexWrap="wrap"
          gap={1}
        >
          <Tabs
            value={tabValue}
            onChange={(_, next) => setTabValue(next)}
            aria-label="Game lists"
          >
            <Tab label="Public games" />
            <Tab label="Your games" />
          </Tabs>
          <Typography variant="caption" color="text.secondary">
            {loadingStats ? "…" : (stats?.onlineUsers || 0).toLocaleString()}{" "}
            online
          </Typography>
        </Stack>
        <TableContainer component={Paper} sx={{ maxHeight: 340, mt: 1 }}>
          <Table
            size="small"
            stickyHeader
            sx={{
              whiteSpace: "nowrap",
              "& tbody tr": { cursor: "pointer" },
              "& tbody tr:hover": { bgcolor: "action.hover" },
            }}
          >
            <TableHead>
              <TableRow>
                <TableCell>Host</TableCell>
                <TableCell>Players</TableCell>
                <TableCell>Mode</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Created</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {gameIds.map((gameId) => (
                <GameInfoRow
                  key={gameId}
                  gameId={gameId}
                  onClick={() => {
                    if (!busy) setRedirect(`/room/${gameId}`);
                  }}
                />
              ))}
              {gameIds.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    sx={{ py: 3, textAlign: "center", color: "text.secondary" }}
                  >
                    {tabValue === 0
                      ? "No public games yet."
                      : "Your games will appear here."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <Box sx={{ mt: 2 }}>
          <Button
            size="small"
            onClick={() => setShowChat(!showChat)}
            aria-expanded={showChat}
          >
            {showChat ? "Hide lobby chat" : "Show lobby chat"}
          </Button>
          {showChat && (
            <Paper
              sx={{
                height: 280,
                display: "flex",
                flexDirection: "column",
                p: 1,
                mt: 1,
              }}
            >
              <Chat title="Lobby Chat" messageLimit={30} showMessageTimes />
            </Paper>
          )}
        </Box>
        <Stack direction="row" gap={2} sx={{ mt: 3, flexWrap: "wrap" }}>
          <InternalLink to="/help">Help</InternalLink>
          <InternalLink to="/about">About</InternalLink>
          <InternalLink to="/conduct">Conduct</InternalLink>
          <Link
            target="_blank"
            rel="noopener"
            href="https://github.com/heewonseo7/setparty"
            underline="hover"
          >
            GitHub
          </Link>
        </Stack>
      </Box>
    </Container>
  );
}

export default LobbyPage;
