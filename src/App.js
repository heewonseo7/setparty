import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import CssBaseline from "@mui/material/CssBaseline";
import { StyledEngineProvider, ThemeProvider } from "@mui/material/styles";
import { useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import ConnectionsTracker from "./components/ConnectionsTracker";
import Navbar from "./components/Navbar";
import { SettingsContext, UserContext } from "./context";
import firebase from "./firebase";
import useGameSounds from "./hooks/useGameSounds";
import useStorage from "./hooks/useStorage";
import AboutPage from "./pages/AboutPage";
import BannedPage from "./pages/BannedPage";
import ConductPage from "./pages/ConductPage";
import GamePage from "./pages/GamePage";
import HelpPage from "./pages/HelpPage";
import LoadingPage from "./pages/LoadingPage";
import LobbyPage from "./pages/LobbyPage";
import NotFoundPage from "./pages/NotFoundPage";
import ProfilePage from "./pages/ProfilePage";
import RoomPage from "./pages/RoomPage";
import { authUserSnapshot, ensureProfile } from "./profile";
import "./styles.css";
import { darkTheme, lightTheme } from "./themes";
import { generateColor, generateName } from "./util";

function App() {
  const [authUser, setAuthUser] = useState(null);
  const [user, setUser] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [themeType, setThemeType] = useStorage("theme", "light");
  const [customLightTheme, setCustomLightTheme] = useState(lightTheme);
  const [customDarkTheme, setCustomDarkTheme] = useState(darkTheme);
  const [customColors, setCustomColors] = useStorage("customColors", "{}");
  const [keyboardLayout, setKeyboardLayout] = useStorage(
    "keyboardLayout",
    "QWERTY",
  );
  const [layoutOrientation, setLayoutOrientation] = useStorage(
    "layout",
    "portrait",
  );
  const [cardOrientation, setCardOrientation] = useStorage(
    "orientation",
    "vertical",
  );

  const toggleLayoutOrientation = () => {
    setLayoutOrientation((x) => (x === "portrait" ? "landscape" : "portrait"));
  };
  const toggleCardOrientation = () => {
    setCardOrientation((x) => (x === "vertical" ? "horizontal" : "vertical"));
  };

  const [volume, setVolume] = useStorage("volume", "on");
  const playGuessSound = useGameSounds(volume);

  useEffect(() => {
    return firebase.auth().onAuthStateChanged((user) => {
      if (user) {
        // User is signed in.
        setAuthUser(authUserSnapshot(user));
      } else {
        // User is signed out.
        setAuthUser(null);
        firebase
          .auth()
          .signInAnonymously()
          .catch(() => {
            alert("Unable to connect to the server. Please try again later.");
          });
      }
    });
  }, []);

  useEffect(() => {
    setProfileError(null);
    if (!authUser) {
      setUser(null);
      return;
    }
    let cancelled = false;
    const userRef = firebase.database().ref(`/users/${authUser.uid}`);
    const current = () =>
      !cancelled && firebase.auth().currentUser?.uid === authUser.uid;
    function fail(reason) {
      if (!current()) return;
      console.error("Unable to initialize profile", reason);
      setProfileError(authUser.uid);
    }
    function update(snapshot) {
      if (!current()) return;
      if (
        !snapshot.child("name").exists() ||
        !snapshot.child("color").exists()
      ) {
        fail(new Error("Profile missing"));
        return;
      }
      setProfileError(null);
      setUser({
        ...snapshot.val(),
        id: authUser.uid,
        authUser,
        setAuthUser,
      });
    }
    ensureProfile(userRef, () => ({
      color: generateColor(),
      name: generateName(),
    }))
      .then((snapshot) => {
        if (!current()) return;
        update(snapshot);
        userRef.on("value", update, fail);
      })
      .catch(fail);
    return () => {
      cancelled = true;
      userRef.off("value", update);
    };
  }, [authUser]);

  useEffect(() => {
    const parsedCustoms = JSON.parse(customColors);
    if (parsedCustoms.light) {
      setCustomLightTheme({
        ...lightTheme,
        custom: {
          ...lightTheme.custom,
          setCard: { ...lightTheme.custom.setCard, ...parsedCustoms.light },
        },
      });
    }
    if (parsedCustoms.dark) {
      setCustomDarkTheme({
        ...darkTheme,
        custom: {
          ...darkTheme.custom,
          setCard: { ...darkTheme.custom.setCard, ...parsedCustoms.dark },
        },
      });
    }
  }, [customColors]);

  const handleChangeTheme = () => {
    setThemeType(themeType === "light" ? "dark" : "light");
  };

  const handleCustomColors = (custom) => {
    setCustomColors(JSON.stringify(custom));
  };

  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider
        theme={themeType === "light" ? customLightTheme : customDarkTheme}
      >
        <BrowserRouter>
          <CssBaseline />
          {profileError && profileError === authUser?.uid ? (
            <Container maxWidth="sm" sx={{ pt: 4 }}>
              <Alert
                severity="error"
                action={
                  <Button
                    color="inherit"
                    onClick={() => window.location.reload()}
                  >
                    Retry
                  </Button>
                }
              >
                Your profile could not be loaded. Please try again.
              </Alert>
            </Container>
          ) : !user || user.id !== authUser?.uid ? (
            <LoadingPage />
          ) : user.banned && Date.now() < user.banned ? (
            <BannedPage time={user.banned} />
          ) : (
            <UserContext.Provider value={user}>
              <SettingsContext.Provider
                value={{
                  keyboardLayout,
                  setKeyboardLayout,
                  volume,
                  setVolume,
                  playGuessSound,
                  layoutOrientation,
                  toggleLayoutOrientation,
                  cardOrientation,
                  toggleCardOrientation,
                }}
              >
                <ConnectionsTracker key={user.id} />
                <Navbar
                  themeType={themeType}
                  handleChangeTheme={handleChangeTheme}
                  customColors={JSON.parse(customColors)}
                  handleCustomColors={handleCustomColors}
                />
                <Routes>
                  <Route path="/help" element={<HelpPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/conduct" element={<ConductPage />} />
                  <Route path="/" element={<LobbyPage />} />
                  <Route path="/room/:id" element={<RoomPage />} />
                  <Route path="/game/:id" element={<GamePage />} />
                  <Route path="/profile/:id" element={<ProfilePage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </SettingsContext.Provider>
            </UserContext.Provider>
          )}
        </BrowserRouter>
      </ThemeProvider>
    </StyledEngineProvider>
  );
}

export default App;
