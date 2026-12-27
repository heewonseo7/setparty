import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { lightGreen } from "@mui/material/colors";
import useMediaQuery from "@mui/material/useMediaQuery";
import { animated, useSprings } from "@react-spring/web";
import { memo, useCallback, useContext, useLayoutEffect, useRef } from "react";
import useSound from "use-sound";

import layoutSfx from "../assets/layoutChangeSound.mp3";
import ResponsiveSetCard from "../components/ResponsiveSetCard";
import { SettingsContext } from "../context";
import useDimensions from "../hooks/useDimensions";
import useKeydown from "../hooks/useKeydown";
import { generateCards, standardLayouts } from "../util";

const gamePadding = 8;
const cardArray = generateCards();
const snapTransform = (key) => key === "transform";

function Game({
  deck,
  boardSize,
  onClick,
  onClear,
  selected,
  gameMode,
  answer,
  lastSet,
  disabled = false,
  maxBoardHeight,
  boardHidden = false,
}) {
  const {
    keyboardLayout,
    volume,
    layoutOrientation,
    toggleLayoutOrientation,
    cardOrientation,
    toggleCardOrientation,
  } = useContext(SettingsContext);
  const keyboardLayoutDesc = standardLayouts[keyboardLayout];
  const isHorizontal = cardOrientation === "horizontal";
  const isLandscape = layoutOrientation === "landscape";
  const [gameDimensions, gameEl] = useDimensions();
  const [playLayout] = useSound(layoutSfx);
  const seenCards = useRef(new Set());
  const previousLayout = useRef(null);
  const hadBoard = useRef(false);

  let board = deck.slice(0, boardSize);
  const unplayed = deck.slice(boardSize);
  if (gameMode === "setchain") {
    board = [...lastSet, ...board];
  }

  const lineSpacing =
    gameMode === "setchain" && lastSet.length ? 2 * gamePadding : 0;

  // Calculate widths and heights in pixels to fit cards in the game container
  // (The default value for `gameWidth` is a hack since we don't know the
  //  actual dimensions of the game container on initial render)
  const versus = gameMode === "versus";
  const independent = gameMode === "party" || versus;
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const gameWidth = gameDimensions ? gameDimensions.width : 200;
  const numCards = board.length;

  const rows = isLandscape ? 3 : Math.max(Math.ceil(numCards / 3), 4);
  const cols = isLandscape ? Math.max(Math.ceil(numCards / 3), 4) : 3;

  // Cap the width by the height available for the current grid. The extra
  // pixels account for cell rounding and the border; keep very small screens
  // scrollable rather than squeezing the cards until they are unreadable.
  const gridAspect = (cols / rows) * (isHorizontal ? 1 / 1.6 : 1.6);
  const maxWidth = maxBoardHeight
    ? `max(160px, calc((${maxBoardHeight} - ${2 * gamePadding + rows + 2}px) * ${gridAspect} + ${2 * gamePadding}px))`
    : undefined;

  let cardWidth, cardHeight, gameHeight;
  if (!isHorizontal) {
    if (!isLandscape) {
      cardWidth = Math.floor((gameWidth - 2 * gamePadding) / cols);
      cardHeight = Math.round(cardWidth / 1.6);
      gameHeight = cardHeight * rows + 2 * gamePadding + lineSpacing;
    } else {
      cardWidth = Math.floor(
        (gameWidth - 2 * gamePadding - lineSpacing) / cols,
      );
      cardHeight = Math.round(cardWidth / 1.6);
      gameHeight = cardHeight * rows + 2 * gamePadding;
    }
  } else {
    if (!isLandscape) {
      cardHeight = Math.floor((gameWidth - 2 * gamePadding) / cols);
      cardWidth = Math.round(cardHeight * 1.6);
      gameHeight = cardWidth * rows + 2 * gamePadding + lineSpacing;
    } else {
      cardHeight = Math.floor(
        (gameWidth - 2 * gamePadding - lineSpacing) / cols,
      );
      cardWidth = Math.round(cardHeight * 1.6);
      gameHeight = cardWidth * rows + 2 * gamePadding;
    }
  }

  // Only snap positions when the fitted geometry changes. Ordinary deals and
  // replacements can use the same damped spring as the shared deck game.
  const layout = `${gameWidth}:${rows}:${cols}:${isHorizontal}:${isLandscape}`;
  const resizing = previousLayout.current !== layout;
  const firstBoard = independent && numCards > 0 && !hadBoard.current;
  useLayoutEffect(() => {
    previousLayout.current = layout;
    if (numCards > 0) hadBoard.current = true;
    if (versus) {
      for (const card of deck.slice(0, boardSize)) seenCards.current.add(card);
    }
  }, [layout, versus, deck, boardSize, numCards]);

  // Compute coordinate positions of each card, in and out of play
  const cards = {};
  for (const c of cardArray) {
    cards[c] = {
      // Versus does not receive the future deck. Park unseen cards at the
      // deal edge and previously shown cards at the discard edge instead.
      positionX: versus && !seenCards.current.has(c) ? -cardWidth : gameWidth,
      positionY: gameHeight / 2 - cardHeight / 2,
      opacity: 0,
      background: lightGreen[100],
      inplay: false,
    };
  }

  for (let i = 0; i < board.length; i++) {
    let positionX, positionY;
    let r, c;
    if (!isLandscape) {
      [r, c] = [Math.floor(i / 3), i % 3];
    } else {
      [r, c] = [i % 3, Math.floor(i / 3)];
    }
    if (!isHorizontal) {
      positionX = cardWidth * c + gamePadding;
      positionY = cardHeight * r + gamePadding;
    } else {
      const delta = (cardWidth - cardHeight) / 2; // accounting for rotation
      positionX = cardHeight * c + gamePadding - delta;
      positionY = cardWidth * r + gamePadding + delta;
    }
    if (!isLandscape) {
      positionY = positionY + (i >= 3 ? lineSpacing : 0);
    } else {
      positionX = positionX + (i >= 3 ? lineSpacing : 0);
    }
    cards[board[i]] = {
      positionX,
      positionY,
      background:
        answer && answer.includes(board[i])
          ? "rgba(0, 0, 255, 0.15)"
          : "initial",
      opacity: 1,
      inplay: true,
    };
  }
  for (const c of unplayed) {
    cards[c] = {
      positionX: -cardWidth,
      positionY: gameHeight / 2 - cardHeight / 2,
      opacity: 0,
      inplay: false,
    };
  }

  const rotateAmount = isHorizontal ? "90deg" : "0deg";
  // Prepare timed boards at their final positions before the timer starts.
  // Only ordinary replacements should spend time travelling across the board.
  const immediate =
    reduceMotion ||
    boardHidden ||
    firstBoard ||
    (independent && resizing && snapTransform);
  const handleCardClick = useCallback(
    (event) => onClick(event.currentTarget.dataset.card),
    [onClick],
  );

  const springProps = useSprings(
    cardArray.length,
    cardArray.map((c) => ({
      to: {
        transform: `translate(${cards[c].positionX}px, ${cards[c].positionY}px) rotate(${rotateAmount})`,
        opacity: cards[c].opacity,
      },
      immediate,
      config: { tension: 64, friction: 14 },
    })),
  );

  // Keyboard shortcuts
  const shortcuts = isLandscape
    ? keyboardLayoutDesc.horizontalLayout
    : keyboardLayoutDesc.verticalLayout;
  useKeydown((event) => {
    const { key, ctrlKey, metaKey } = event;
    if (!ctrlKey && !metaKey) {
      if (key === "Escape") {
        event.preventDefault();
        onClear();
      } else if (key.length === 1 && shortcuts.includes(key.toLowerCase())) {
        event.preventDefault();
        const index = shortcuts.indexOf(key.toLowerCase());
        if (index < board.length) {
          if (!disabled && !boardHidden && !(independent && event.repeat))
            onClick(board[index]);
        }
      } else if (
        key.toLowerCase() === keyboardLayoutDesc.orientationChangeKey
      ) {
        event.preventDefault();
        if (volume === "on") playLayout();
        toggleCardOrientation();
      } else if (key.toLowerCase() === keyboardLayoutDesc.layoutChangeKey) {
        event.preventDefault();
        if (volume === "on") playLayout();
        toggleLayoutOrientation();
      }
    }
  });

  const lastSetLineStyle = isLandscape
    ? {
        left: `${
          (isHorizontal ? cardHeight : cardWidth) +
          gamePadding +
          lineSpacing / 2
        }px`,
        borderLeftWidth: "1px",
      }
    : {
        top: `${
          (isHorizontal ? cardWidth : cardHeight) +
          gamePadding +
          lineSpacing / 2
        }px`,
        borderTopWidth: "1px",
      };

  return (
    <Paper
      style={{
        position: "relative",
        overflow: "hidden",
        width: "100%",
        maxWidth,
        marginInline: maxWidth ? "auto" : undefined,
        height: gameHeight + (independent ? 0 : 19),
        transition: independent || reduceMotion ? "none" : "height 0.75s",
      }}
      ref={gameEl}
    >
      {!independent && (
        <Typography
          variant="caption"
          align="center"
          style={{
            position: "absolute",
            left:
              isLandscape && lastSet.length
                ? `${gamePadding + (isHorizontal ? cardHeight : cardWidth) / 2}px`
                : 0,
            bottom: gamePadding,
            width: "100%",
          }}
        >
          <strong>{unplayed.length}</strong> cards remaining in the deck
        </Typography>
      )}
      {gameMode === "setchain" && lastSet.length ? (
        <Divider
          orientation={isLandscape ? "vertical" : "horizontal"}
          variant="fullWidth"
          absolute={true}
          style={lastSetLineStyle}
        />
      ) : null}
      {cardArray.map((card, idx) => (
        <animated.div
          key={card}
          style={{
            position: "absolute",
            ...springProps[idx],
            pointerEvents:
              cards[card].inplay && !disabled && !boardHidden ? "auto" : "none",
            zIndex: cards[card].inplay ? 1 : 0,
            visibility:
              boardHidden || !gameDimensions
                ? "hidden"
                : springProps[idx].opacity.to((x) =>
                    x > 0 ? "visible" : "hidden",
                  ),
          }}
        >
          <ResponsiveSetCard
            value={card}
            immediate={independent || reduceMotion}
            width={cardWidth}
            background={cards[card].background}
            active={selected.includes(card)}
            onClick={
              cards[card].inplay && !disabled && !boardHidden
                ? handleCardClick
                : null
            }
          />
        </animated.div>
      ))}
    </Paper>
  );
}

export default memo(Game);
