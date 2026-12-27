import { useLayoutEffect, useRef, useState } from "react";

function useDimensions() {
  const ref = useRef();
  const [dimensions, setDimensions] = useState(null);

  useLayoutEffect(() => {
    const element = ref.current;
    let lastWidth;
    function update() {
      const next = element.getBoundingClientRect();
      lastWidth = next.width;
      setDimensions((current) =>
        current?.width === next.width && current?.height === next.height
          ? current
          : next,
      );
    }
    update();
    // A board can change width when its card count or orientation changes,
    // without a window resize. Ignore height-only changes from card animation.
    const observer = new ResizeObserver(() => {
      if (element.getBoundingClientRect().width !== lastWidth) update();
    });
    observer.observe(element);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  return [dimensions, ref];
}

export default useDimensions;
