import React, {
  createContext,
  useEffect,
  useState,
  useContext,
  useRef,
} from "react";
import {
  get,
  onValue,
  push,
  ref,
  remove,
  set,
  update,
} from "firebase/database";

import { AuthContext } from "../../Auth/AuthContext";
import { FIREBASE_REALTIME_DB } from "../../Firebase/firebase-config";
import CryptoJS from "crypto-js";
import {
  getCurrentFormattedDate,
  handleFirebaseTimestamp,
} from "../../global/utils/date.util";

interface IPasswordItemShape {
  id: string;
  title: string;
  username: string;
  password: string;
  createdAt: string;
  updatedAt: string;
  category: string;
}

interface IPasswordContextValue {
  passwords: IPasswordItemShape[];
  addPassword: (
    title: string,
    username: string,
    password: string,
    category?: string,
  ) => Promise<void>;
  editPassword: (
    id: string,
    title: string,
    username: string,
    password: string,
    category?: string,
  ) => Promise<void>;
  deletePassword: (id: string) => Promise<void>;
  loadPasswords: () => Promise<void>;
}

const PasswordContext = createContext<IPasswordContextValue>({
  passwords: [],
  addPassword: async () => {},
  editPassword: async () => {},
  deletePassword: async () => {},
  loadPasswords: async () => {},
});

export const PasswordProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [passwords, setPasswords] = useState<IPasswordItemShape[]>([]);
  const { user } = useContext(AuthContext);

  const userRef = useRef(user);
  const encryptionKeyCache = useRef<{ uid: string; key: string } | null>(null);

  useEffect(() => {
    userRef.current = user;
    if (!user) {
      encryptionKeyCache.current = null;
    }
  }, [user]);

  const getEncryptionKey = () => {
    const currentUser = userRef.current;
    if (!currentUser) return null;
    if (encryptionKeyCache.current?.uid === currentUser.uid) {
      return encryptionKeyCache.current.key;
    }
    const derivedKey = CryptoJS.SHA256(
      currentUser.uid + "6xDSGdNxFBP1ZMuuFdNQOFTrfVkmKF8i",
    ).toString();
    encryptionKeyCache.current = {
      uid: currentUser.uid,
      key: derivedKey,
    };
    return derivedKey;
  };

  const encryptData = (data: string): string => {
    const key = getEncryptionKey();
    if (!key) return data;
    return CryptoJS.AES.encrypt(data, key).toString();
  };

  const decryptData = (encryptedData: string): string => {
    const key = getEncryptionKey();
    if (!key) return encryptedData;
    try {
      const bytes = CryptoJS.AES.decrypt(encryptedData, key);
      return bytes.toString(CryptoJS.enc.Utf8);
    } catch (error) {
      console.error("Decryption error:", error);
      return encryptedData;
    }
  };

  const dedupeById = (items: IPasswordItemShape[]): IPasswordItemShape[] => {
    const seen = new Set<string>();
    return items.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  };

  useEffect(() => {
    if (!user) {
      return;
    }
    const listnerUid = user.uid;
    const passwordsRef = ref(FIREBASE_REALTIME_DB, `passwords/${listnerUid}`);
    const unsubscribe = onValue(passwordsRef, (snapshot: any) => {
      if (snapshot.exists()) {
        const passwordsData = snapshot.val();
        const passwordsArray = Object.keys(passwordsData).map((key: string) => {
          const passwordData = passwordsData[key];
          return {
            id: key,
            title: passwordData.title,
            username: decryptData(passwordData.username),
            password: decryptData(passwordData.password),
            createdAt: handleFirebaseTimestamp(passwordData.createdAt),
            updatedAt: handleFirebaseTimestamp(passwordData.updatedAt),
            category: passwordData.category || "General",
          };
        });
        setPasswords(dedupeById(passwordsArray));
      } else {
        setPasswords([]);
      }
    });
    return unsubscribe;
  }, [user]);

  const loadPasswords = async (): Promise<void> => {
    if (!user) return;

    try {
      const passwordsRef = ref(FIREBASE_REALTIME_DB, `passwords/${user.uid}`);
      const snapshot = await get(passwordsRef);

      if (snapshot.exists()) {
        const passwordsData = snapshot.val();
        const passwordsArray = Object.keys(passwordsData).map((key: string) => {
          const passwordData = passwordsData[key];
          return {
            id: key,
            title: passwordData.title,
            username: decryptData(passwordData.username),
            password: decryptData(passwordData.password),
            createdAt: handleFirebaseTimestamp(passwordData.createdAt),
            updatedAt: handleFirebaseTimestamp(passwordData.updatedAt),
            category: passwordData.category || "General",
          };
        });
        setPasswords(dedupeById(passwordsArray));
      } else {
        setPasswords([]);
      }
    } catch (error) {
      console.error("Error loading passwords from Realtime Database:", error);
    }
  };

  const addPassword = async (
    title: string,
    username: string,
    password: string,
    category?: string,
  ): Promise<void> => {
    if (!user) return;

    try {
      const passwordsRef = ref(FIREBASE_REALTIME_DB, `passwords/${user.uid}`);
      const newPasswordRef = push(passwordsRef);

      const newPassword = {
        title,
        username: encryptData(username),
        password: encryptData(password),
        createdAt: getCurrentFormattedDate(),
        updatedAt: getCurrentFormattedDate(),
        category: category || "General",
      };

      await set(newPasswordRef, newPassword);
    } catch (error) {
      console.error("Error adding password to Realtime Database:", error);
    }
  };

  const editPassword = async (
    id: string,
    title: string,
    username: string,
    password: string,
    category?: string,
  ): Promise<void> => {
    if (!user) return;

    try {
      const passwordRef = ref(
        FIREBASE_REALTIME_DB,
        `passwords/${user.uid}/${id}`,
      );

      const updatedPassword = {
        title,
        username: encryptData(username),
        password: encryptData(password),
        updatedAt: getCurrentFormattedDate(),
        category: category || "General",
      };

      await update(passwordRef, updatedPassword);

      setPasswords((prevPasswords) =>
        prevPasswords.map((item) =>
          item.id === id
            ? {
                ...item,
                title,
                username,
                password,
                updatedAt: getCurrentFormattedDate(),
                category: category || "General",
              }
            : item,
        ),
      );
    } catch (error) {
      console.error("Error updating password in Realtime Database:", error);
    }
  };

  const deletePassword = async (id: string): Promise<void> => {
    if (!user) return;

    try {
      const passwordRef = ref(
        FIREBASE_REALTIME_DB,
        `passwords/${user.uid}/${id}`,
      );
      await remove(passwordRef);

      setPasswords((prevPasswords) =>
        prevPasswords.filter((item) => item.id !== id),
      );
    } catch (error) {
      console.error("Error deleting password from Realtime Database:", error);
    }
  };

  return (
    <PasswordContext.Provider
      value={{
        passwords,
        addPassword,
        editPassword,
        deletePassword,
        loadPasswords,
      }}
    >
      {children}
    </PasswordContext.Provider>
  );
};

export default PasswordContext;
