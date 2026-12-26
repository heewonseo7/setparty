import { useEffect, useState } from "react";

import useFirebaseRef from "./useFirebaseRef";

// Firebase supplies the offset from the local clock to the database clock.
// Never begin a game or submit an answer while disconnected.
function useServerClock() {
  const [offset, loadingOffset] = useFirebaseRef(".info/serverTimeOffset");
  const [connected] = useFirebaseRef(".info/connected");
  const [localNow, setLocalNow] = useState(Date.now);

  useEffect(() => {
    const tick = () => setLocalNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 50);
    return () => window.clearInterval(timer);
  }, []);

  const ready = connected === true && !loadingOffset && Number.isFinite(offset);
  return {
    offset: ready ? offset : null,
    now: ready ? localNow + offset : null,
  };
}

export default useServerClock;
