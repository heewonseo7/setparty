import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useContext } from "react";

import BrandIcon from "../components/BrandIcon";
import CardSample from "../components/CardSample";
import InternalLink from "../components/InternalLink";
import { SettingsContext } from "../context";
import { PARTY_CONFIG } from "../party";
import { BASE_RATING, SCALING_FACTOR, standardLayouts } from "../util";

function CardExample({ cards, label, valid, children }) {
  return (
    <Box
      sx={{
        minWidth: 0,
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "1.15fr 1fr" },
        alignItems: "center",
        gap: { xs: 1.5, sm: 3 },
      }}
    >
      <Box
        role="img"
        aria-label={label}
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: 1,
        }}
      >
        {cards.map((card) => (
          <CardSample key={card} value={card} emphasized />
        ))}
      </Box>
      <Box>
        <Typography
          variant="subtitle1"
          sx={{ color: valid ? "success.main" : "error.main", fontWeight: 800 }}
        >
          {valid ? "✓ Valid set" : "× Not a set"}
        </Typography>
        <Typography variant="body2">{children}</Typography>
      </Box>
    </Box>
  );
}

const features = [
  {
    name: "Color",
    cards: ["0000", "1000", "2000"],
    values: "Purple, green, red",
  },
  {
    name: "Shape",
    cards: ["0100", "0000", "0200"],
    values: "Oval, squiggle, diamond",
  },
  {
    name: "Shading",
    cards: ["1000", "1010", "1020"],
    values: "Solid, outline, striped",
  },
  {
    name: "Number",
    cards: ["2100", "2101", "2102"],
    values: "One, two, three",
  },
];

function HelpPage() {
  const { keyboardLayout } = useContext(SettingsContext);

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, sm: 5 } }}>
      <Stack spacing={4}>
        <Box>
          <Typography
            variant="h1"
            gutterBottom
            sx={{ display: "flex", alignItems: "center", gap: 1.5 }}
          >
            <BrandIcon name="help" size={56} />
            How to play
          </Typography>
          <Typography sx={{ maxWidth: 620 }}>
            Find three cards that form a set. For each of the four features, the
            cards must be <strong>all the same or all different</strong>. If
            exactly two match in any feature, it is not a set.
          </Typography>
        </Box>

        <Box>
          <Typography variant="h5" component="h2" gutterBottom>
            Learn the four features
          </Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                sm: "repeat(2, minmax(0, 1fr))",
              },
              gap: 3,
            }}
          >
            {features.map(({ name, cards, values }) => (
              <Box key={name}>
                <Typography fontWeight={800}>{name}</Typography>
                <Box
                  role="img"
                  aria-label={`${name}: ${values}`}
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gap: 1,
                    my: 1,
                  }}
                >
                  {cards.map((value) => (
                    <CardSample key={value} value={value} />
                  ))}
                </Box>
                <Typography variant="body2" color="text.secondary">
                  {values}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
        <Divider />
        <Box>
          <Typography variant="h5" component="h2" gutterBottom>
            What makes a set?
          </Typography>
          <Stack spacing={3}>
            <CardExample
              cards={["0000", "1000", "2000"]}
              label="One solid squiggle in each of the three colors"
              valid
            >
              All different colors; the shape, shading and number match.
            </CardExample>
            <CardExample
              cards={["0000", "1111", "2222"]}
              label="One solid purple squiggle, two outlined green ovals, three striped red diamonds"
              valid
            >
              Every feature is different across all three cards.
            </CardExample>
            <CardExample
              cards={["0000", "1000", "1100"]}
              label="One purple squiggle, one green squiggle and one green oval"
            >
              Two cards are green and two have squiggles. Neither feature obeys
              the rule.
            </CardExample>
          </Stack>
        </Box>

        <Divider />
        <Box>
          <Typography variant="h5" component="h2" gutterBottom>
            Play your way
          </Typography>
          <Stack spacing={2.5}>
            <Box>
              <Typography
                fontWeight={800}
                sx={{
                  color: (theme) => theme.custom.modeAccents.normal,
                  display: "flex",
                  alignItems: "center",
                  gap: 0.75,
                }}
              >
                <BrandIcon name="classic" size={34} />
                Classic
              </Typography>
              <Typography>
                Everyone plays on a shared board. Select three cards to claim a
                set and replace them from the deck. Extra cards are dealt when
                no set is available. Find the most sets before the last set is
                gone.
              </Typography>
            </Box>
            <Box>
              <Typography
                fontWeight={800}
                sx={{
                  color: (theme) => theme.custom.modeAccents.versus,
                  display: "flex",
                  alignItems: "center",
                  gap: 0.75,
                }}
              >
                <BrandIcon name="versus" size={34} />
                Versus
              </Typography>
              <Typography>
                Players start with identical decks but solve on separate boards.
                Race to finish your deck before your opponents. Watch the race
                standings to see how far ahead you are.
              </Typography>
            </Box>
            <Box>
              <Typography
                fontWeight={800}
                sx={{
                  color: (theme) => theme.custom.modeAccents.party,
                  display: "flex",
                  alignItems: "center",
                  gap: 0.75,
                }}
              >
                <BrandIcon name="party" size={34} />
                Party
              </Typography>
              <Typography>
                Everyone gets the same board and {PARTY_CONFIG.initialLives}{" "}
                lives. Find a set before your deadline. A wrong guess costs you{" "}
                {PARTY_CONFIG.wrongPenaltyMs / 1000} seconds, and missing the
                deadline costs a life. In the final two, only the faster correct
                answer is safe, except for ties within{" "}
                {PARTY_CONFIG.tieWindowMs} ms. Last player standing wins.
              </Typography>
            </Box>
          </Stack>
        </Box>

        <Divider />
        <Box>
          <Typography variant="h5" component="h2" gutterBottom>
            Controls
          </Typography>
          <Typography gutterBottom>
            Click or tap three cards, or use your keyboard. Your current layout
            is {keyboardLayout}.
          </Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 0.75,
              maxWidth: 240,
              my: 2,
            }}
          >
            {standardLayouts[keyboardLayout].verticalLayout
              .slice(0, 12)
              .split("")
              .map((key) => (
                <Box
                  component="kbd"
                  key={key}
                  sx={{
                    border: "2px solid",
                    borderColor: "text.primary",
                    borderRadius: "3px",
                    boxShadow: "2px 2px 0 currentColor",
                    textAlign: "center",
                    p: 0.75,
                    fontFamily: (theme) => theme.custom.typography.mono,
                    fontWeight: 700,
                  }}
                >
                  {key.toUpperCase()}
                </Box>
              ))}
          </Box>
          <Typography variant="body2">
            Extra cards:{" "}
            <code>
              {standardLayouts[keyboardLayout].verticalLayout.slice(12)}
            </code>
            . Rotate cards with{" "}
            <code>{standardLayouts[keyboardLayout].orientationChangeKey}</code>;
            flip the layout with{" "}
            <code>{standardLayouts[keyboardLayout].layoutChangeKey}</code>.
            Change keyboard layout in Settings.
          </Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            Create a private room with <code>Shift + Enter</code>, a public room
            with <code>Ctrl + Enter</code>, or start a game from its waiting
            room with <code>Ctrl + Enter</code>.
          </Typography>
        </Box>
        <Button
          component={InternalLink}
          to="/"
          variant="contained"
          size="large"
          sx={{ alignSelf: "flex-start" }}
        >
          Play now
        </Button>
        <Divider />
        <Box component="details">
          <Typography
            component="summary"
            variant="h6"
            sx={{ cursor: "pointer" }}
          >
            Other modes and ratings
          </Typography>
          <Box
            sx={{
              mt: 2,
              "& .MuiTypography-root": { overflowWrap: "anywhere" },
              "& .MuiTypography-root > div": { maxWidth: "100%" },
            }}
          >
            <Typography variant="h5" gutterBottom>
              Game modes
            </Typography>
            <Typography variant="body1" gutterBottom>
              The waiting room also offers Junior (solid cards only), Set-Chain
              and UltraSet.
            </Typography>
            <Typography variant="h6" gutterBottom>
              Set-Chain
            </Typography>
            <Typography variant="body1" gutterBottom>
              Playing Set-Chain is almost the same as playing Set normally. The
              only difference is that after you pick the first set, every new
              set should include{" "}
              <strong>exactly one card from the previous set</strong>. For
              example, the first three sets of a game might look as follows:
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
                mb: 1.5,
              }}
            >
              <CardSample value="1210" />
              <CardSample value="0101" />
              <CardSample value="2022" />
            </Box>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
                mb: 1.5,
              }}
            >
              <CardSample value="2022" />
              <CardSample value="0011" />
              <CardSample value="1000" />
            </Box>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
                mb: 1.5,
              }}
            >
              <CardSample value="0011" />
              <CardSample value="0212" />
              <CardSample value="0110" />
            </Box>
            <Typography variant="body1" gutterBottom>
              In this case, the first card in the second set is the third card
              from the first set, and the first card in the third set is the
              second card from the second set.
            </Typography>
            <Typography variant="h6" gutterBottom>
              UltraSet
            </Typography>
            <Typography variant="body1" gutterBottom>
              In UltraSet, you should pick out four cards (instead of three) at
              a time. The first pair and the second pair of these four cards
              should form a set <strong>with the same additional card</strong>.
              For example, one valid choice of the four cards could be:
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
                mb: 1.5,
              }}
            >
              <CardSample value="1202" />
              <CardSample value="1122" />
            </Box>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
                mb: 1.5,
              }}
            >
              <CardSample value="0212" />
              <CardSample value="2112" />
            </Box>
            <Typography variant="body1" gutterBottom>
              The first pair consists of the two cards in the first row, and the
              second pair consists of the two cards in the second row. The
              "fifth" card, which does not need to be present on the board, is
              drawn below.
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
                mb: 1.5,
              }}
            >
              <CardSample value="1012" />
            </Box>
            <Typography variant="body1" gutterBottom>
              These four cards form an ultraset, because both of the following
              are valid regular sets.
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
                mb: 1.5,
              }}
            >
              <CardSample value="1202" />
              <CardSample value="1122" />
              <CardSample value="1012" />
            </Box>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
                mb: 1.5,
              }}
            >
              <CardSample value="0212" />
              <CardSample value="2112" />
              <CardSample value="1012" />
            </Box>
            <Typography variant="body1" gutterBottom>
              Note that you do not have to select the four cards in any
              particular order while playing.
            </Typography>

            <hr />

            <Typography variant="h5" gutterBottom>
              Rating system
            </Typography>
            <Typography variant="body1" gutterBottom>
              Classic-family modes use a rating system based on Elo. Versus and
              Party are not rated. The system assigns a number to every player,
              and updates its value based on your performance compared to your
              opponents. The ratings are tracked separately for each game mode.
            </Typography>
            <Typography variant="body1" gutterBottom>
              Like in chess, each player initially starts with a rating of{" "}
              {BASE_RATING}. The update to each player's rating is based on the
              fraction of the sets they obtain, and the ratings of the other
              players in the game. Let{" "}
              <em>
                R<sub>i</sub>
              </em>{" "}
              be the rating of player <em>i</em>. In the calculation of the
              expected ratio of sets obtained, we scale the ratings
              exponentially such that a player with a rating {SCALING_FACTOR}{" "}
              points higher is expected to obtain approximately 10 times as many
              sets.{" "}
              <em>
                Q<sub>i</sub>
              </em>
              , the exponentially scaled rating of player <em>i</em>, is
              computed using
            </Typography>
            <Typography variant="body1" align="center" gutterBottom>
              <em>
                Q<sub>i</sub> = 10
                <sup>
                  R<sub>i</sub> / {SCALING_FACTOR}
                </sup>
                .
              </em>
            </Typography>
            <Typography variant="body1" gutterBottom>
              For each player in a game, we then compute the expected ratio of
              sets for that player using the formula
            </Typography>
            <Typography variant="body1" align="center" gutterBottom>
              <em>
                E<sub>i</sub> = Q<sub>i</sub> / (Σ Q<sub>j</sub>){", "}
              </em>
            </Typography>
            <Typography variant="body1" gutterBottom>
              where{" "}
              <em>
                Σ Q<sub>j</sub>
              </em>{" "}
              is a sum over the exponentially scaled ratings of all players in
              the game.
            </Typography>
            <Typography variant="body1" gutterBottom>
              Finally, we compute the updated rating,{" "}
              <em>
                R<sub>i</sub>'
              </em>
              , for each player using the formula
            </Typography>
            <Typography variant="body1" align="center" gutterBottom>
              <em>
                R<sub>i</sub>' = R<sub>i</sub> + K·(S<sub>i</sub> - E
                <sub>i</sub>){", "}
              </em>
            </Typography>
            <Typography variant="body1" gutterBottom>
              where{" "}
              <em>
                S<sub>i</sub>
              </em>{" "}
              is the achieved ratio of sets obtained by player <em>i</em> and{" "}
              <em>K</em> is an additional factor based on your level of
              experience.
            </Typography>
            <Typography variant="body1" gutterBottom>
              Note that while the rating is displayed as an integer, it is
              stored and computed as a floating-point number.
            </Typography>
          </Box>
        </Box>
      </Stack>
    </Container>
  );
}

export default HelpPage;
