import FormControlLabel from "@mui/material/FormControlLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Switch from "@mui/material/Switch";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import firebase from "../firebase";
import { PARTY_CONFIG } from "../party";
import { hasHint, roomModes } from "../util";
import ModePicker from "./ModePicker";

const modeOrder = [
  "normal",
  "versus",
  "party",
  "setjr",
  "setchain",
  "ultraset",
];

const hintTip =
  "Practice mode where you can get hints to help you find Sets. " +
  "Only available in private games with a single player, and not counted in total stats.";

function GameSettings({ game, gameId, userId, onError }) {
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
    <div>
      <ModePicker
        label="Game mode"
        options={modeOrder.map((value) => ({
          value,
          label: value === "normal" ? "Classic" : roomModes[value].name,
        }))}
        value={gameMode}
        disabled={!editable}
        onChange={(value) => updateSetting("mode", value)}
      />
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mt: 2, mb: 1.5 }}
      >
        {roomModes[gameMode]?.description}
      </Typography>

      {gameMode === "party" ? (
        <>
          <Typography variant="body2" color="text.secondary" align="left">
            You have {PARTY_CONFIG.initialLives} lives, and each wrong guess
            costs {PARTY_CONFIG.wrongPenaltyMs / 1000} seconds.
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
      ) : gameMode === "versus" ? null : (
        <Tooltip arrow placement="left" title={hintTip}>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={!!hasHint(game)}
                onChange={() => updateSetting("enableHint", !game.enableHint)}
              />
            }
            label="Enable hints"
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
