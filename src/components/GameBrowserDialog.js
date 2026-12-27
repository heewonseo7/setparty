import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { useContext, useMemo } from "react";

import { UserContext } from "../context";
import firebase from "../firebase";
import useFirebaseQuery from "../hooks/useFirebaseQuery";
import useFirebaseRef from "../hooks/useFirebaseRef";
import BrandIcon from "./BrandIcon";
import GameInfoRow from "./GameInfoRow";

function GameBrowserDialog({
  tab,
  onTabChange,
  onClose,
  onGame,
  onCreatePublic,
  creating,
  creationError,
}) {
  const user = useContext(UserContext);
  const query = useMemo(
    () =>
      firebase
        .database()
        .ref(tab === "public" ? "/publicGames" : `/userGames/${user.id}`)
        .orderByValue()
        .limitToLast(35),
    [tab, user.id],
  );
  const games = useFirebaseQuery(query);
  const [stats, loadingStats] = useFirebaseRef("/stats");
  const gameIds = Object.keys(games ?? {}).reverse();

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="game-browser-title"
    >
      <DialogTitle
        id="game-browser-title"
        sx={{ display: "flex", alignItems: "center", gap: 1, fontWeight: 700 }}
      >
        <BrandIcon name={tab === "public" ? "rooms" : "history"} size={36} />
        Games
      </DialogTitle>
      <DialogContent>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            flexWrap: "wrap",
          }}
        >
          <Tabs
            value={tab}
            onChange={(_, next) => onTabChange(next)}
            aria-label="Game lists"
          >
            <Tab label="Public games" value="public" />
            <Tab label="Your games" value="history" />
          </Tabs>
          <Typography variant="caption" color="text.secondary">
            {loadingStats ? "…" : (stats?.onlineUsers || 0).toLocaleString()}{" "}
            online
          </Typography>
        </Box>
        {creationError && <Alert severity="error">{creationError}</Alert>}
        {gameIds.length ? (
          <TableContainer sx={{ maxHeight: 350, mt: 1 }}>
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
                    onClick={() => onGame(gameId)}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ py: 4, textAlign: "center" }}
          >
            {tab === "public"
              ? "No public games yet."
              : "Your games will appear here."}
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2, pt: 0 }}>
        {tab === "public" && onCreatePublic && (
          <Button
            onClick={onCreatePublic}
            variant="contained"
            disabled={creating}
          >
            Create public game
          </Button>
        )}
        <Button onClick={onClose} variant="outlined">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default GameBrowserDialog;
