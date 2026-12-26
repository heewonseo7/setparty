import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Navigate } from "react-router-dom";

import Game from "../components/Game";
import GameChatPanel from "../components/GameChatPanel";
import User from "../components/User";
import { UserContext } from "../context";
import { createGame, playVersus } from "../firebase";
import useFirebaseRef from "../hooks/useFirebaseRef";
import useServerClock from "../hooks/useServerClock";
import { rematchId } from "../rematch";
import { formatTime } from "../util";
import { canPlayVersus, progressPercent, raceStandings } from "../versus";
import LoadingPage from "./LoadingPage";

const EMPTY = [];

const RaceLeaderboard = memo(function RaceLeaderboard({ race, uid }) {
  const standings = raceStandings(race.players);
  const active = standings.filter(([, p]) => p.status === "racing");
  const leadingSets = Math.max(0, ...active.map(([, p]) => p.setsFound));
  const tied = active.filter(([, p]) => p.setsFound === leadingSets).length > 1;

  return (
    <Paper sx={{ p: { xs: 1.5, sm: 2 } }} data-testid="versus-leaderboard">
      <Stack
        direction="row"
        alignItems="baseline"
        justifyContent="space-between"
        sx={{ mb: 1 }}
      >
        <Typography variant="subtitle1" fontWeight={700}>
          Race standings
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {
            standings.filter(([, player]) => player.status === "finished")
              .length
          }
          /{standings.length} finished
        </Typography>
      </Stack>
      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridTemplateColumns: {
            xs: "1fr",
            sm: standings.length > 2 ? "repeat(2, minmax(0, 1fr))" : "1fr",
          },
        }}
      >
        {standings.map(([id, player]) => {
          const gap = leadingSets - player.setsFound;
          const done = player.status === "finished";
          const forfeited = player.status === "forfeited";
          const progress = progressPercent(player);
          const label = done
            ? `#${player.place} · ${formatTime(player.finishedAt - race.startsAt)}`
            : forfeited
              ? "Forfeited"
              : player.setsFound === leadingSets
                ? race.winner
                  ? "Racing"
                  : tied
                    ? "Tied for lead"
                    : "Leading"
                : `${gap} ${gap === 1 ? "set" : "sets"} behind`;

          return (
            <Box
              key={id}
              data-testid="versus-racer"
              sx={{ minWidth: 0, opacity: forfeited ? 0.6 : 1 }}
            >
              <Stack
                direction="row"
                alignItems="baseline"
                justifyContent="space-between"
                gap={1}
              >
                <Typography
                  variant="body2"
                  fontWeight={id === uid ? 700 : 500}
                  noWrap
                >
                  <User id={id} /> {id === uid && "(You)"}
                </Typography>
                <Typography
                  variant="caption"
                  color={done ? "success.main" : "text.secondary"}
                  sx={{ flexShrink: 0, fontVariantNumeric: "tabular-nums" }}
                >
                  {label}
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                value={progress}
                color={done || id === uid ? "success" : "secondary"}
                aria-label={
                  id === uid ? "Your race progress" : "Opponent race progress"
                }
                sx={{
                  height: 12,
                  border: "1px solid",
                  borderColor: "text.primary",
                  borderRadius: 0,
                  mt: 0.5,
                  mb: 0.25,
                }}
              />
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontVariantNumeric: "tabular-nums" }}
              >
                {player.setsFound} {player.setsFound === 1 ? "set" : "sets"} ·{" "}
                {player.remaining} cards left
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
});

function VersusRace({ gameId, game, race }) {
  const { id: uid } = useContext(UserContext);
  const player = race.players[uid];
  const participant = !!player;
  const [board, loadingBoard] = useFirebaseRef(
    participant ? `versus/${gameId}/boards/${uid}` : null,
  );
  const { now, offset } = useServerClock();
  const [selected, setSelected] = useState(EMPTY);
  const selection = useRef(EMPTY);
  const pending = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [waitingRevision, setWaitingRevision] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const [rematching, setRematching] = useState(false);
  const [redirect, setRedirect] = useState(null);
  const rematchPending = useRef(false);

  const finished = player?.status === "finished";
  const forfeited = player?.status === "forfeited";
  const ended = race.phase === "done";
  const cards = board?.cards ?? EMPTY;
  const revision = board?.revision;
  const started = now !== null && now >= race.startsAt;
  const ready =
    !loadingBoard &&
    board?.revision >= waitingRevision &&
    canPlayVersus(race, player, board, now);

  useEffect(() => {
    if (!ended || !participant || game.status === "done" || offset === null)
      return;
    let cancelled = false;
    let retry;
    async function sync() {
      try {
        await playVersus({ gameId, action: "sync" });
      } catch {
        if (!cancelled) retry = window.setTimeout(sync, 1000);
      }
    }
    sync();
    return () => {
      cancelled = true;
      window.clearTimeout(retry);
    };
  }, [ended, participant, gameId, game.status, offset]);

  const clearSelection = useCallback(() => {
    selection.current = EMPTY;
    setSelected(EMPTY);
  }, []);

  const handleCard = useCallback(
    async (card) => {
      if (
        !ready ||
        pending.current ||
        offset === null ||
        Date.now() + offset < race.startsAt ||
        !cards.includes(card)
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
      setFeedback("");
      setError("");
      try {
        const { data } = await playVersus({
          gameId,
          action: "guess",
          cards: next,
          revision,
        });
        setWaitingRevision(data.revision);
        setFeedback(
          data.outcome === "correct"
            ? "Set found!"
            : data.outcome === "wrong"
              ? "Not a set. Try again."
              : "Board updated. Keep going.",
        );
      } catch (reason) {
        setError(reason.message || "Could not submit your guess. Try again.");
      } finally {
        setSubmitting(false);
        pending.current = false;
      }
    },
    [ready, offset, race.startsAt, cards, clearSelection, gameId, revision],
  );

  async function forfeit() {
    if (pending.current || player?.status !== "racing") return;
    setConfirmForfeit(false);
    pending.current = true;
    setSubmitting(true);
    setError("");
    try {
      const { data } = await playVersus({ gameId, action: "forfeit" });
      setWaitingRevision(data.revision);
      clearSelection();
    } catch (reason) {
      setError(reason.message || "Could not forfeit. Try again.");
    } finally {
      setSubmitting(false);
      pending.current = false;
    }
  }

  async function rematch() {
    if (!ended || !participant || rematchPending.current) return;
    rematchPending.current = true;
    setRematching(true);
    const nextId = rematchId(gameId);
    try {
      await createGame({ gameId: nextId, access: game.access, mode: "versus" });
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

  if (redirect) return <Navigate replace to={redirect} />;
  const elapsed = Math.max(
    0,
    (player?.finishedAt ?? race.endedAt ?? now ?? race.startsAt) -
      race.startsAt,
  );
  const status = finished
    ? player.place === 1
      ? "You won!"
      : `You finished in #${player.place}`
    : forfeited
      ? "You forfeited this race."
      : ended
        ? "Race complete"
        : !participant
          ? "Spectating"
          : now === null
            ? "Connecting to the server…"
            : !started
              ? `Get ready… ${Math.ceil((race.startsAt - now) / 1000)}`
              : loadingBoard
                ? "Restoring your board…"
                : submitting
                  ? "Submitting…"
                  : feedback || "Find sets to clear your deck.";

  return (
    <Container maxWidth="lg" sx={{ pb: 3 }}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1fr) 280px",
          },
          alignItems: "start",
          gap: 2,
        }}
      >
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Paper
            sx={{ p: 2, border: "2px solid", borderColor: "text.primary" }}
          >
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              gap={1}
            >
              <Box>
                <Typography variant="h5" fontWeight={700}>
                  Versus
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  data-testid="versus-status"
                  role="status"
                >
                  {status}
                </Typography>
              </Box>
              <Typography
                variant="h4"
                fontWeight={600}
                data-testid="versus-timer"
                sx={{
                  fontFamily: (theme) => theme.custom.typography.mono,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {now === null && !finished && !ended
                  ? "—"
                  : formatTime(elapsed)}
              </Typography>
            </Stack>
            {error && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                {error}
              </Alert>
            )}
          </Paper>
          <RaceLeaderboard race={race} uid={uid} />
          {participant && !finished && !forfeited && !ended ? (
            <>
              <Box
                data-testid="versus-board"
                data-revision={board?.revision}
                data-ready={ready && !submitting}
              >
                <Game
                  deck={started ? cards : EMPTY}
                  boardSize={started ? cards.length : 0}
                  gameMode="versus"
                  selected={selected}
                  onClick={handleCard}
                  onClear={clearSelection}
                  lastSet={EMPTY}
                  answer={null}
                  disabled={!ready || submitting}
                />
              </Box>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
              >
                <Typography variant="caption" color="text.secondary">
                  {player.wrongCount}{" "}
                  {player.wrongCount === 1 ? "wrong guess" : "wrong guesses"}
                </Typography>
                <Button
                  size="small"
                  color="inherit"
                  disabled={submitting}
                  onClick={() => setConfirmForfeit(true)}
                >
                  Forfeit
                </Button>
              </Stack>
            </>
          ) : (
            <Paper sx={{ p: 3, textAlign: "center" }}>
              {finished && (
                <Typography variant="h5">
                  Finished in {formatTime(player.finishedAt - race.startsAt)}
                </Typography>
              )}
              {race.winner && (
                <Typography sx={{ mt: 1 }}>
                  Winner: <User id={race.winner} />
                </Typography>
              )}
              {ended && !race.winner && (
                <Typography>No players finished.</Typography>
              )}
              {!ended && (
                <Typography color="text.secondary">
                  Waiting for the remaining racers.
                </Typography>
              )}
              {participant && ended && (
                <Button
                  sx={{ mt: 2 }}
                  variant="contained"
                  disabled={rematching}
                  onClick={rematch}
                >
                  {rematching ? "Creating rematch…" : "Play Again"}
                </Button>
              )}
            </Paper>
          )}
        </Stack>
        <GameChatPanel gameId={gameId} height={{ xs: 240, md: 480 }} />
      </Box>
      <Dialog open={confirmForfeit} onClose={() => setConfirmForfeit(false)}>
        <DialogTitle>Forfeit this race?</DialogTitle>
        <DialogContent>
          You will stop racing and can watch the other players finish.
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmForfeit(false)}>Keep playing</Button>
          <Button color="error" onClick={forfeit}>
            Forfeit
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

function VersusPage({ gameId, game }) {
  const [race, loading] = useFirebaseRef(`versus/${gameId}/race`);
  if (game.status === "waiting")
    return <Navigate replace to={`/room/${gameId}`} />;
  if (loading || !race) return <LoadingPage />;
  return <VersusRace gameId={gameId} game={game} race={race} />;
}

export default VersusPage;
