import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";

import { auth, db, onAuthStateChanged } from "../lib/firebase";
import { handleFirestoreError, OperationType } from "../lib/error-handler";

const AuthContext = createContext({
  user: null,
  profile: null,
  loading: true,
  isAdmin: false,
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile = () => {};

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      unsubscribeProfile();
      setUser(firebaseUser);
      setLoading(true);

      if (!firebaseUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      const path = `users/${firebaseUser.uid}`;
      const userDocRef = doc(db, "users", firebaseUser.uid);

      unsubscribeProfile = onSnapshot(
        userDocRef,
        (docSnap) => {
          setProfile(docSnap.exists() ? docSnap.data() : null);
          setLoading(false);
        },
        (error) => {
          if (error instanceof Error && error.message.includes("permissions")) {
            handleFirestoreError(error, OperationType.GET, path);
          } else {
            console.error("Error fetching profile:", error);
          }
          setProfile(null);
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribeProfile();
      unsubscribeAuth();
    };
  }, []);

  const isAdmin = useMemo(
    () => profile?.role === "admin" || user?.email === "allapurchetan@gmail.com",
    [profile?.role, user?.email]
  );

  return <AuthContext.Provider value={{ user, profile, loading, isAdmin }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
