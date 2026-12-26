import FormControlLabel from "@mui/material/FormControlLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Switch from "@mui/material/Switch";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import makeStyles from "@mui/styles/makeStyles";

import firebase from "../firebase";
import { PARTY_CONFIG } from "../party";
import { hasHint, roomModes } from "../util";

const useStyles = makeStyles(() => ({
  settings: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
  },
}));

const hintTip =
  "Practice mode where you can get hints to help you find Sets. " +
  "Only available in private games with a single player, and not counted in total stats.";

function GameSettings({ game, gameId, userId, onError }) {
  const classes = useStyles();
  const editable =
    userId === game.host &&
    game.status === "waiting" &&
    !game.partyStarting &&
    !game.versusStarting;

  function updateSetting(key, value) {
    firebase
      .database()
      .ref(`games/${gameId}/${key}`)
      .set(value)
      .catch((error) => onError(error.message));
  }

  const gameMode = game.mode || "normal";

  return (
    <div className={classes.settings}>
      <RadioGroup
        row
        aria-label="Game mode"
        sx={{ justifyContent: "flex-start" }}
        value={gameMode}
        onChange={(event) => updateSetting("mode", event.target.value)}
      >
        {Object.keys(roomModes).map((mode) => (
          <Tooltip
            key={mode}
            describeChild
            arrow
            placement="left"
            title={roomModes[mode].description}
          >
            <FormControlLabel
              value={mode}
              control={
                <Radio
                  size="small"
                  inputProps={{
                    "aria-label":
                      mode === "normal" ? "Classic" : roomModes[mode].name,
                  }}
                  sx={(theme) => ({
                    width: 32,
                    height: 32,
                    "&.Mui-checked": {
                      color:
                        theme.custom.modeAccents[mode] ??
                        theme.palette.primary.main,
                    },
                  })}
                />
              }
              disabled={!editable}
              label={mode === "normal" ? "Classic" : roomModes[mode].name}
              slotProps={{ typography: { variant: "body2" } }}
            />
          </Tooltip>
        ))}
      </RadioGroup>

      {gameMode === "party" ? (
        <>
          <Typography variant="body2" color="text.secondary" align="left">
            Find any set before time runs out. You have{" "}
            {PARTY_CONFIG.initialLives} lives, and each wrong guess costs{" "}
            {PARTY_CONFIG.wrongPenaltyMs / 1000} seconds. The last player
            standing wins.
          </Typography>
          <RadioGroup
            row
            aria-label="Party speed"
            value={game.partySpeed ?? "normal"}
            onChange={(event) =>
              updateSetting("partySpeed", event.target.value)
            }
          >
            <FormControlLabel
              value="normal"
              control={<Radio size="small" />}
              disabled={!editable}
              label="Normal speed"
            />
            <FormControlLabel
              value="chill"
              control={<Radio size="small" />}
              disabled={!editable}
              label="Chill (2× time)"
            />
          </RadioGroup>
        </>
      ) : gameMode === "versus" ? (
        <Typography variant="body2" color="text.secondary" align="left">
          Race through identical starting decks independently. The first player
          to finish wins.
        </Typography>
      ) : (
        <Tooltip arrow placement="left" title={hintTip}>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={!!hasHint(game)}
                onChange={() => updateSetting("enableHint", !game.enableHint)}
              />
            }
            label="Enable Hints"
            disabled={
              !editable ||
              Object.keys(game.users || {}).length > 1 ||
              game.access !== "private"
            }
            slotProps={{ typography: { variant: "body2" } }}
            sx={{ my: 0.25 }}
          />
        </Tooltip>
      )}
    </div>
  );
}

export default GameSettings;
