import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import SnoozeIcon from "@mui/icons-material/Snooze";
import StarsIcon from "@mui/icons-material/Stars";
import Box from "@mui/material/Box";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import Typography from "@mui/material/Typography";
import { animated, useTransition } from "@react-spring/web";
import { useContext } from "react";
import { Link as RouterLink } from "react-router-dom";

import User from "../components/User";
import { UserContext } from "../context";

function RoomUserList({ game, gameId }) {
  const user = useContext(UserContext);
  const showRating = ["party", "versus"].includes(game.mode)
    ? undefined
    : game.mode || "normal";

  // Current list of players, sorted by when they joined.
  const users = Object.keys(game.users || {}).sort(
    (a, b) => game.users[a] - game.users[b],
  );
  const transition = useTransition(users, {
    from: { opacity: 0 },
    enter: { opacity: 1 },
    leave: { opacity: 0 },
  });

  return (
    <List
      aria-label="Players in room"
      disablePadding
      sx={{ display: "grid", gap: 1 }}
    >
      {transition((style, playerId) => (
        <animated.li style={{ ...style, listStyle: "none" }}>
          <User
            id={playerId}
            showRating={showRating}
            component={Typography}
            variant="body2"
            style={{ color: "inherit", fontWeight: 600 }}
            sx={{
              display: "flex",
              flexDirection: showRating ? "row-reverse" : "row",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 1,
              minWidth: 0,
              overflowWrap: "anywhere",
              "& > span:last-of-type": {
                flex: 1,
                minWidth: 0,
              },
              ...(showRating && {
                "& > span:first-of-type": {
                  width: "auto",
                  fontSize: "0.75rem",
                  fontWeight: 500,
                  lineHeight: 1.5,
                  color: "text.secondary",
                  bgcolor: "background.panel",
                  borderRadius: 1,
                  px: 0.75,
                  flexShrink: 0,
                  mr: 0,
                },
              }),
            }}
            render={(player, playerEl) => {
              const online = Object.values(player.connections || {}).includes(
                `/room/${gameId}`,
              );
              const host = playerId === game.host;
              const self = playerId === user.id;
              const role = [
                host ? "Host" : "Player",
                self && "You",
                !online && "Inactive",
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <ListItemButton
                  component={RouterLink}
                  to={`/profile/${playerId}`}
                  sx={{
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 1,
                    px: 1.5,
                    py: 1.25,
                    gap: 1.25,
                    minHeight: 72,
                    alignItems: "center",
                  }}
                >
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 38,
                      height: 38,
                      flexShrink: 0,
                      display: "grid",
                      placeItems: "center",
                      borderRadius: 1,
                      bgcolor: "background.panel",
                      color: "text.secondary",
                    }}
                  >
                    {!online ? (
                      <SnoozeIcon />
                    ) : host ? (
                      <StarsIcon />
                    ) : (
                      <PersonOutlineIcon />
                    )}
                  </Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    {playerEl}
                    <Typography variant="caption" color="text.secondary">
                      {role}
                    </Typography>
                  </Box>
                </ListItemButton>
              );
            }}
          />
        </animated.li>
      ))}
    </List>
  );
}

export default RoomUserList;
