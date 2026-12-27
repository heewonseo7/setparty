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
import useMediaQuery from "@mui/material/useMediaQuery";
import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Navigate } from "react-router-dom";

import Game from "../components/Game";
import GameChatPanel from "../components/GameChatPanel";
import ResponsiveSetCard from "../components/ResponsiveSetCard";
import User from "../components/User";
import { SettingsContext, UserContext } from "../context";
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
import { checkSet } from "../util";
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

const Players = memo(function Players({ party, uid }) {
  const players = Object.entries(party.players).sort(
    ([a, first], [b, second]) =>
      second.lives - first.lives || (a === uid ? -1 : b === uid ? 1 : 0),
  );

  return (
    <Paper sx={{ p: 2 }} data-testid="party-players">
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
});

const RoundReveal = memo(function RoundReveal({ party }) {
  const sets = party.lastResult?.sets ?? [];
  return (
    <Paper sx={{ p: 2 }} data-testid="party-reveal">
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
});

function PartyRound({ gameId, game, party, clock }) {
  const user = useContext(UserContext);
  const { playGuessSound } = useContext(SettingsContext);
  const desktop = useMediaQuery((theme) => theme.breakpoints.up("md"));
  const player = party.players[user.id];
  const participant = !!player;
  const { now, offset } = clock;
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

  // A new round should bring the player back to the board, including on
  // phones where they may have scrolled down to chat during the reveal.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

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
      // Local feedback only; the database timestamp decides whether it counts.
      playGuessSound(checkSet(c1, c2, c3));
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
      playGuessSound,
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

  const maxBoardHeight = desktop
    ? "calc(100dvh - 96px)"
    : "calc(100dvh - 240px)";
  const urgent = remaining !== null && remaining <= 3000;

  return (
    <Container maxWidth="lg" sx={{ pt: 1, pb: 2 }}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1fr) 320px",
          },
          alignItems: "start",
          gap: { xs: 1.5, md: 2 },
        }}
      >
        <Box
          data-testid="party-board"
          sx={{ minWidth: 0, order: { xs: 1, md: 0 } }}
        >
          <Game
            deck={party.board}
            boardHidden={!started}
            boardSize={PARTY_CONFIG.boardSize}
            selected={live ? selected : EMPTY}
            onClick={handleCard}
            onClear={clearSelection}
            gameMode="party"
            maxBoardHeight={maxBoardHeight}
            answer={null}
            lastSet={EMPTY}
            disabled={!interactive}
          />
        </Box>

        <Box
          component="aside"
          aria-label="Round information"
          data-testid="party-sidebar"
          sx={{
            display: { xs: "contents", md: "flex" },
            flexDirection: "column",
            gap: { xs: 1.5, md: 2 },
            minWidth: 0,
            order: 1,
            maxHeight: { md: maxBoardHeight },
            overflowY: { md: "auto" },
            "& > *": { flexShrink: 0 },
          }}
        >
          <Paper
            sx={{
              p: { xs: 1.5, md: 2 },
              order: 0,
              position: { md: "sticky" },
              top: { md: 0 },
              zIndex: 2,
            }}
          >
            <Stack
              direction="row"
              alignItems="baseline"
              justifyContent="space-between"
              gap={1}
            >
              <Typography variant="h6">
                Round {party.round}
                {livingCount === 2 && live ? " · Final two" : ""}
              </Typography>
              {live && (
                <Typography
                  variant="h4"
                  fontWeight={600}
                  color={urgent ? "error.main" : "text.primary"}
                  data-testid="party-timer"
                  sx={{
                    flexShrink: 0,
                    fontFamily: (theme) => theme.custom.typography.mono,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {remaining === null
                    ? "—"
                    : `${(remaining / 1000).toFixed(1)}s`}
                </Typography>
              )}
            </Stack>
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              sx={{ mt: 0.5 }}
            >
              <Typography variant="caption" color="text.secondary">
                {party.speed === "chill" ? "Chill speed" : "Normal speed"}
              </Typography>
              {participant && <Lives lives={player.lives} />}
            </Stack>
            {live && (
              <LinearProgress
                variant="determinate"
                value={fraction}
                aria-label="Round time remaining"
                color={urgent ? "error" : "secondary"}
                sx={{ my: 1, height: 6, borderRadius: 0 }}
              />
            )}
            <Typography
              data-testid="party-status"
              role="status"
              variant="body2"
              color="text.secondary"
              sx={{ mt: 0.5 }}
            >
              {status}
            </Typography>
            {ended && (
              <Stack spacing={1.5} sx={{ mt: 1 }}>
                <Typography>
                  Winner: <User id={party.winner} />
                </Typography>
                {participant && (
                  <Button
                    fullWidth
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
                color="text.secondary"
                sx={{ mt: 0.5 }}
              >
                Only the faster correct answer is safe; a tie within{" "}
                {PARTY_CONFIG.tieWindowMs} ms protects both.
              </Typography>
            )}
          </Paper>
          {!live && (
            <Box sx={{ order: 2, minWidth: 0 }}>
              <RoundReveal party={party} />
            </Box>
          )}
          <Box sx={{ order: 3, minWidth: 0 }}>
            <Players party={party} uid={user.id} />
          </Box>
          <Box sx={{ order: 4, minWidth: 0 }}>
            <GameChatPanel
              gameId={gameId}
              playing={!ended && !!player?.lives}
              height={{ xs: 240, md: 280, lg: 320 }}
            />
          </Box>
        </Box>
      </Box>
    </Container>
  );
}

function PartyPage({ gameId, game }) {
  const [party, loading] = useFirebaseRef(`parties/${gameId}`);
  const clock = useServerClock();
  if (game.status === "waiting")
    return <Navigate replace to={`/room/${gameId}`} />;
  if (loading || !party) return <LoadingPage />;
  return (
    <PartyRound
      key={party.round}
      gameId={gameId}
      game={game}
      party={party}
      clock={clock}
    />
  );
}

export default PartyPage;
