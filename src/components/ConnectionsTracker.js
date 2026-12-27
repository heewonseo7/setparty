import { useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

import { UserContext } from "../context";
import firebase from "../firebase";

function ConnectionsTracker() {
  const user = useContext(UserContext);
  const [connectionRef, setConnectionRef] = useState(null);
  const location = useLocation();

  useEffect(() => {
    const connectionsRef = firebase
      .database()
      .ref(`users/${user.id}/connections`);
    const lastOnlineRef = firebase
      .database()
      .ref(`users/${user.id}/lastOnline`);
    const connectedRef = firebase.database().ref(".info/connected");

    function onConnectedUpdate(snap) {
      if (snap.val() === true && firebase.auth().currentUser?.uid === user.id) {
        const con = connectionsRef.push();
        const report = (error) =>
          console.warn("Unable to register presence", error);
        con.onDisconnect().remove().catch(report);
        setConnectionRef(con);
        lastOnlineRef
          .onDisconnect()
          .set(firebase.database.ServerValue.TIMESTAMP)
          .catch(report);
      } else {
        setConnectionRef(null);
      }
    }

    connectedRef.on("value", onConnectedUpdate);
    return () => {
      connectedRef.off("value", onConnectedUpdate);
    };
  }, [user.id]);

  useEffect(() => {
    const con = connectionRef;
    if (con) {
      // A rejected speculative write must not trigger another write.
      if (firebase.auth().currentUser?.uid === user.id)
        con.set(location.pathname).catch((error) => {
          console.warn("Unable to update presence", error);
        });
    }
  }, [location.pathname, connectionRef, user.id]);

  return null;
}

export default ConnectionsTracker;
