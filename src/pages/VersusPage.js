import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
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
import { SettingsContext, UserContext } from "../context";
import { createGame, playVersus } from "../firebase";
import useFirebaseRef from "../hooks/useFirebaseRef";
import useServerClock from "../hooks/useServerClock";
import { rematchId } from "../rematch";
import { checkSet, formatTime } from "../util";
import { canPlayVersus, isSubmissionPending, raceStandings } from "../versus";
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
      <Table
        size="small"
        aria-label="Race standings"
        sx={{
          tableLayout: "fixed",
          "& .MuiTableCell-root": { px: 0.75, py: 1 },
          "& .MuiTableRow-root:last-child > .MuiTableCell-body": {
            borderBottom: 0,
          },
        }}
      >
        <TableHead>
          <TableRow>
            <TableCell>Player</TableCell>
            <TableCell align="right" sx={{ width: 44 }}>
              Sets
            </TableCell>
            <TableCell align="right" sx={{ width: 66 }}>
              Cards left
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {standings.map(([id, player]) => {
            const gap = leadingSets - player.setsFound;
            const done = player.status === "finished";
            const forfeited = player.status === "forfeited";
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
              <TableRow
                key={id}
                data-testid="versus-racer"
                sx={{ opacity: forfeited ? 0.6 : 1 }}
              >
                <TableCell component="th" scope="row">
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                    <User id={id} /> {id === uid && "(You)"}
                  </Typography>
                  <Typography
                    variant="caption"
                    color={done ? "success.main" : "text.secondary"}
                  >
                    {label}
                  </Typography>
                </TableCell>
                <TableCell
                  align="right"
                  data-testid="versus-sets-found"
                  sx={{ fontWeight: 700, fontSize: "1rem" }}
                >
                  {player.setsFound}
                </TableCell>
                <TableCell
                  align="right"
                  data-testid="versus-cards-left"
                  sx={{ fontWeight: 600, fontSize: "1rem" }}
                >
                  {player.remaining}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Paper>
  );
});

function VersusRace({ gameId, game, race }) {
  const { id: uid } = useContext(UserContext);
  const { playGuessSound } = useContext(SettingsContext);
  const desktop = useMediaQuery((theme) => theme.breakpoints.up("md"));
  const player = race.players[uid];
  const participant = !!player;
  const [board, loadingBoard] = useFirebaseRef(
    participant ? `versus/${gameId}/boards/${uid}` : null,
  );
  const { now, offset } = useServerClock();
  const [selected, setSelected] = useState(EMPTY);
  const selection = useRef(EMPTY);
  const pending = useRef(null);
  const [pendingRevision, setPendingRevision] = useState(null);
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
  const submitting = isSubmissionPending(pendingRevision, ready, revision);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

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
        isSubmissionPending(
          pending.current?.revision ?? null,
          ready,
          revision,
        ) ||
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
      const request = { revision };
      pending.current = request;
      setPendingRevision(revision);
      const correct = checkSet(...next);
      playGuessSound(correct);
      setFeedback(correct ? "Set found!" : "Not a set. Try again.");
      setError("");
      try {
        const { data } = await playVersus({
          gameId,
          action: "guess",
          cards: next,
          revision,
        });
        if (pending.current !== request) return;
        setWaitingRevision(data.revision);
        setFeedback(
          data.outcome === "correct"
            ? "Set found!"
            : data.outcome === "wrong"
              ? "Not a set. Try again."
              : "Board updated. Keep going.",
        );
      } catch (reason) {
        if (pending.current === request)
          setError(reason.message || "Could not submit your guess. Try again.");
      } finally {
        if (pending.current === request) {
          pending.current = null;
          setPendingRevision(null);
        }
      }
    },
    [
      ready,
      offset,
      race.startsAt,
      cards,
      clearSelection,
      gameId,
      revision,
      playGuessSound,
    ],
  );

  async function forfeit() {
    if (
      isSubmissionPending(pending.current?.revision ?? null, ready, revision) ||
      player?.status !== "racing" ||
      !ready
    )
      return;
    setConfirmForfeit(false);
    const request = { revision };
    pending.current = request;
    setPendingRevision(revision);
    setError("");
    try {
      const { data } = await playVersus({ gameId, action: "forfeit" });
      if (pending.current !== request) return;
      setWaitingRevision(data.revision);
      clearSelection();
    } catch (reason) {
      if (pending.current === request)
        setError(reason.message || "Could not forfeit. Try again.");
    } finally {
      if (pending.current === request) {
        pending.current = null;
        setPendingRevision(null);
      }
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

  const racing = participant && !finished && !forfeited && !ended;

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
        <Box sx={{ minWidth: 0, order: { xs: 1, md: 0 } }}>
          {racing ? (
            <Box
              data-testid="versus-board"
              data-revision={board?.revision}
              data-ready={ready && !submitting}
            >
              <Game
                deck={cards}
                boardSize={cards.length}
                boardHidden={!started}
                gameMode="versus"
                maxBoardHeight={
                  desktop ? "calc(100dvh - 96px)" : "calc(100dvh - 200px)"
                }
                selected={selected}
                onClick={handleCard}
                onClear={clearSelection}
                lastSet={EMPTY}
                answer={null}
                disabled={!ready || submitting}
              />
            </Box>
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
        </Box>

        <Box
          component="aside"
          aria-label="Race information"
          sx={{
            display: { xs: "contents", md: "flex" },
            flexDirection: "column",
            gap: 2,
            minWidth: 0,
            order: 1,
          }}
        >
          <Paper sx={{ p: { xs: 1.5, md: 2 }, order: 0 }}>
            <Stack
              direction="row"
              alignItems="baseline"
              justifyContent="space-between"
              gap={1}
            >
              <Typography variant="h6">Versus</Typography>
              <Typography
                variant="h4"
                fontWeight={600}
                data-testid="versus-timer"
                aria-label="Elapsed time"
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
            <Typography
              variant="body2"
              color="text.secondary"
              data-testid="versus-status"
              role="status"
              sx={{ mt: 0.5 }}
            >
              {status}
            </Typography>
            {error && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                {error}
              </Alert>
            )}
          </Paper>
          <Stack spacing={0.75} sx={{ order: 2, minWidth: 0 }}>
            <RaceLeaderboard race={race} uid={uid} />
            {racing && (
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
                  disabled={!ready || submitting}
                  onClick={() => setConfirmForfeit(true)}
                >
                  Forfeit
                </Button>
              </Stack>
            )}
          </Stack>
          <Box sx={{ order: 3, minWidth: 0 }}>
            <GameChatPanel
              gameId={gameId}
              playing={racing}
              height={{ xs: 240, md: 280, lg: 320 }}
            />
          </Box>
        </Box>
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
