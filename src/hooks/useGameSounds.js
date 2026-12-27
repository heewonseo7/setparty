import { useCallback } from "react";
import useSound from "use-sound";

import failSfx from "../assets/failedSetSound.mp3";
import foundSfx from "../assets/successfulSetSound.mp3";

// Mount at the app level so both effects load before entering a game.
export default function useGameSounds(volume) {
  const [playSuccess] = useSound(foundSfx);
  const [playFail] = useSound(failSfx);
  return useCallback(
    (correct) => {
      if (volume === "on") (correct ? playSuccess : playFail)();
    },
    [volume, playSuccess, playFail],
  );
}
