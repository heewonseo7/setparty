import FavoriteIcon from "@mui/icons-material/Favorite";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Divider from "@mui/material/Divider";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useCallback, useContext, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";

import Chat from "../components/Chat";
import Game from "../components/Game";
import ResponsiveSetCard from "../components/ResponsiveSetCard";
import User from "../components/User";
import { UserContext } from "../context";
import firebase, { createGame } from "../firebase";
import useFirebaseRef from "../hooks/useFirebaseRef";
import useKeydown from "../hooks/useKeydown";
import usePartyAdvance from "../hooks/usePartyAdvance";
import useServerClock from "../hooks/useServerClock";
import {
  PARTY_CONFIG,
  canSubmitPartyGuess,
  partyProgress,
  partyRematchId,
} from "../party";
import LoadingPage from "./LoadingPage";

const EMPTY = [];

function Lives({ lives }) {
  return (
    <Stack direction="row" spacing={0.25} aria-label={`${lives} lives`}>
      {Array.from({ length: PARTY_CONFIG.initialLives }, (_, i) =>
        i < lives ? (
          <FavoriteIcon key={i} color="error" fontSize="small" />
        ) : (
          <FavoriteBorderIcon key={i} color="disabled" fontSize="small" />
        ),
      )}
    </Stack>
  );
}

function Players({ party, uid }) {
  const players = Object.entries(party.players).sort(
    ([a, first], [b, second]) =>
      second.lives - first.lives || (a === uid ? -1 : b === uid ? 1 : 0),
  );

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        Players
      </Typography>
      <Stack divider={<Divider />} spacing={1}>
        {players.map(([id, player]) => {
          const result =
            party.phase !== "live" ? party.lastResult?.players?.[id] : null;
          return (
            <Box key={id} sx={{ opacity: player.lives ? 1 : 0.65 }}>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                gap={1}
              >
                <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                  <User id={id} /> {id === uid && "(You)"}
                </Typography>
                <Lives lives={player.lives} />
              </Stack>
              <Typography variant="caption" color="text.secondary">
                {party.winner === id
                  ? "Winner"
                  : player.lives === 0
                    ? "Eliminated · spectating"
                    : result
                      ? result.safe
                        ? "Safe"
                        : "Lost a life"
                      : "In play"}
                {result?.timeMs !== undefined &&
                  ` · ${(result.timeMs / 1000).toFixed(2)}s`}
              </Typography>
            </Box>
          );
        })}
      </Stack>
    </Paper>
  );
}

function RoundReveal({ party }) {
  const sets = party.lastResult?.sets ?? [];
  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        Sets on the board ({sets.length})
      </Typography>
      <Stack direction="row" flexWrap="wrap" gap={1.5}>
        {sets.map((cards) => (
          <Box
            key={cards.join("-")}
            sx={{
              display: "flex",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            {cards.map((card) => (
              <ResponsiveSetCard key={card} value={card} width={70} />
            ))}
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}

function PartyRound({ gameId, game, party }) {
  const user = useContext(UserContext);
  const player = party.players[user.id];
  const participant = !!player;
  const { now, offset } = useServerClock();
  const live = party.phase === "live";
  const ended = party.phase === "done";
  const [attempts, loadingAttempts] = useFirebaseRef(
    participant ? `partyAnswers/${gameId}/${party.round}/${user.id}` : null,
  );
  const progress = useMemo(
    () => partyProgress(party, attempts),
    [party, attempts],
  );

  const [selected, setSelected] = useState([]);
  const selection = useRef([]);
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  const [rematching, setRematching] = useState(false);
  const rematchPending = useRef(false);
  const [redirect, setRedirect] = useState(null);

  const ready = participant && !loadingAttempts;
  const earlyReady = ready && progress.found && !submitting;
  usePartyAdvance(
    gameId,
    party,
    offset,
    participant,
    earlyReady,
    game.status === "done",
  );

  const clearSelection = useCallback(() => {
    selection.current = [];
    setSelected([]);
  }, []);

  const handleCard = useCallback(
    async (card) => {
      const serverNow = offset === null ? null : Date.now() + offset;
      if (
        !ready ||
        pending.current ||
        !party.board.includes(card) ||
        !canSubmitPartyGuess(party, progress, serverNow, player?.lives ?? 0)
      )
        return;

      const current = selection.current;
      const next = current.includes(card)
        ? current.filter((value) => value !== card)
        : [...current, card];
      if (next.length !== 3) {
        selection.current = next;
        setSelected(next);
        return;
      }

      clearSelection();
      pending.current = true;
      setSubmitting(true);
      setError("");
      const [c1, c2, c3] = next;
      try {
        // Every completed guess goes directly to RTDB, including wrong ones.
        await firebase
          .database()
          .ref(`partyAnswers/${gameId}/${party.round}/${user.id}`)
          .push({ c1, c2, c3, time: firebase.database.ServerValue.TIMESTAMP });
      } catch {
        setError(
          "Your guess was not accepted. Check the timer and connection.",
        );
      } finally {
        pending.current = false;
        setSubmitting(false);
      }
    },
    [
      clearSelection,
      gameId,
      offset,
      party,
      player?.lives,
      progress,
      ready,
      user.id,
    ],
  );

  async function rematch() {
    if (!ended || !participant || rematchPending.current) return;
    rematchPending.current = true;
    setRematching(true);
    setError("");
    const nextId = partyRematchId(gameId);
    try {
      await createGame({
        gameId: nextId,
        access: game.access,
        mode: "party",
        partySpeed: party.speed,
      });
      setRedirect(`/room/${nextId}`);
    } catch (reason) {
      if (reason.code === "functions/already-exists") {
        setRedirect(`/room/${nextId}`);
      } else {
        setError(reason.message || "Could not create the rematch.");
        rematchPending.current = false;
        setRematching(false);
      }
    }
  }

  useKeydown((event) => {
    if (ended && event.ctrlKey && event.key === "Enter") rematch();
  });

  if (redirect) return <Navigate replace to={redirect} />;

  const started = !live || (now !== null && now >= party.startsAt);
  const interactive =
    ready &&
    !submitting &&
    canSubmitPartyGuess(party, progress, now, player?.lives ?? 0);
  const livingCount = Object.values(party.players).filter(
    (p) => p.lives > 0,
  ).length;
  const deadline = player?.lives ? progress.deadline : party.endsAt;
  const remaining =
    now === null ? null : Math.max(0, deadline - Math.max(now, party.startsAt));
  const fraction =
    remaining === null
      ? 100
      : Math.min(100, (remaining / (party.endsAt - party.startsAt)) * 100);
  const result = party.lastResult?.players?.[user.id];
  let status;
  if (ended) {
    status = party.winner === user.id ? "You won!" : "Game over";
  } else if (!live) {
    status = party.lastResult?.voided
      ? "Everyone would have been eliminated. No lives lost."
      : result
        ? result.safe
          ? "You're safe!"
          : player?.lives
            ? "You lost a life."
            : "You're eliminated. Keep watching!"
        : "Round finished";
  } else if (now === null) {
    status = "Connecting to the server…";
  } else if (!participant) {
    status = "Spectating";
  } else if (!player.lives) {
    status = "Eliminated · spectating";
  } else if (!started) {
    status = "Get ready…";
  } else if (loadingAttempts) {
    status = "Restoring your round…";
  } else if (submitting) {
    status = "Submitting guess…";
  } else if (progress.found) {
    status = "Set submitted! Waiting for the result.";
  } else if (remaining === 0) {
    status = "Time's up. Waiting for the result.";
  } else {
    status = progress.wrongCount
      ? `Wrong guesses: ${progress.wrongCount} (−${(progress.wrongCount * PARTY_CONFIG.wrongPenaltyMs) / 1000}s)`
      : "Find any set before the timer ends.";
  }

  return (
    <Container sx={{ pb: 3, maxWidth: "lg" }}>
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) 280px" },
        }}
      >
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Paper
            sx={{ p: 2, border: "2px solid", borderColor: "text.primary" }}
          >
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
            >
              <Box>
                <Typography variant="h5" fontWeight={700}>
                  Round {party.round}
                  {livingCount === 2 && live ? " · Final two" : ""}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {party.speed === "chill" ? "Chill speed" : "Normal speed"}
                </Typography>
              </Box>
              {participant && <Lives lives={player.lives} />}
            </Stack>
            {live && (
              <>
                <Typography
                  variant="h3"
                  align="center"
                  sx={{
                    fontFamily: (theme) => theme.custom.typography.mono,
                    fontVariantNumeric: "tabular-nums",
                    mt: 1,
                  }}
                  data-testid="party-timer"
                >
                  {remaining === null ? "—" : (remaining / 1000).toFixed(1)}
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={fraction}
                  sx={{
                    my: 1,
                    height: 12,
                    border: "1px solid",
                    borderColor: "text.primary",
                    borderRadius: 0,
                  }}
                  color={
                    remaining !== null && remaining <= 3000
                      ? "error"
                      : "secondary"
                  }
                />
              </>
            )}
            <Typography
              data-testid="party-status"
              role="status"
              align="center"
              variant="body1"
              sx={{ minHeight: 24 }}
            >
              {status}
            </Typography>
            {ended && (
              <Stack alignItems="center" spacing={1.5} sx={{ mt: 1 }}>
                <Typography>
                  Winner: <User id={party.winner} />
                </Typography>
                {participant && (
                  <Button
                    variant="contained"
                    disabled={rematching}
                    onClick={rematch}
                  >
                    {rematching ? "Creating rematch…" : "Play Again"}
                  </Button>
                )}
              </Stack>
            )}
            {error && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                {error}
              </Alert>
            )}
            {live && livingCount === 2 && (
              <Typography
                variant="caption"
                display="block"
                align="center"
                color="text.secondary"
              >
                Only the faster correct answer is safe; a tie within{" "}
                {PARTY_CONFIG.tieWindowMs} ms protects both.
              </Typography>
            )}
          </Paper>

          <Box data-testid="party-board">
            <Game
              deck={started ? party.board : EMPTY}
              boardSize={PARTY_CONFIG.boardSize}
              selected={live ? selected : EMPTY}
              onClick={handleCard}
              onClear={clearSelection}
              gameMode="party"
              answer={null}
              lastSet={EMPTY}
              disabled={!interactive}
            />
          </Box>

          {!live && <RoundReveal party={party} />}
        </Stack>

        <Stack spacing={2}>
          <Players party={party} uid={user.id} />
          <Paper sx={{ p: 1, height: 260, display: "flex" }}>
            <Chat title="Game Chat" messageLimit={200} gameId={gameId} />
          </Paper>
        </Stack>
      </Box>
    </Container>
  );
}

function PartyPage({ gameId, game }) {
  const [party, loading] = useFirebaseRef(`parties/${gameId}`);
  if (game.status === "waiting")
    return <Navigate replace to={`/room/${gameId}`} />;
  if (loading || !party) return <LoadingPage />;
  return (
    <PartyRound key={party.round} gameId={gameId} game={game} party={party} />
  );
}

export default PartyPage;
