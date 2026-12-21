import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useContext,
  useRef,
} from 'react';
import {
  get,
  onValue,
  push,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';

import { AuthContext } from '../../Auth/AuthContext';
import { FIREBASE_REALTIME_DB } from '../../Firebase/firebase-config';
import CryptoJS from 'crypto-js';
import {
  getCurrentFormattedDate,
  handleFirebaseTimestamp,
} from '../../global/utils/date.util';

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
      currentUser.uid + '6xDSGdNxFBP1ZMuuFdNQOFTrfVkmKF8i',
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
      console.error('Decryption error:', error);
      return encryptedData;
    }
  };

  const dedupeById = (items: IPasswordItemShape[]): IPasswordItemShape[] => {
    const seen = new Set<string>();
    return items.filter(item => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  };

  const reconcileItems = (
    prev: IPasswordItemShape[],
    next: IPasswordItemShape[],
  ): IPasswordItemShape[] => {
    if (prev.length === 0) {
      return next;
    }
    const prevById = new Map(prev.map(item => [item.id, item]));
    let allSameOrderAndRef = prev.length === next.length;
    const reconciled = next.map((item, index) => {
      const existing = prevById.get(item.id);
      if (
        existing &&
        existing.title === item.title &&
        existing.username === item.username &&
        existing.password === item.password &&
        existing.createdAt === item.createdAt &&
        existing.updatedAt === item.updatedAt &&
        existing.category === item.category
      ) {
        if (existing !== prev[index]) {
          allSameOrderAndRef = false;
        }
        return existing;
      }
      allSameOrderAndRef = false;
      return item;
    });
    return allSameOrderAndRef ? prev : reconciled;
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
            category: passwordData.category || 'General',
          };
        });
        setPasswords(prev => reconcileItems(prev, dedupeById(passwordsArray)));
      } else {
        setPasswords([]);
      }
    });
    return unsubscribe;
  }, [user]);

  const loadPasswords = useCallback(async (): Promise<void> => {
    const currentUser = userRef.current;
    if (!currentUser) return;

    try {
      const passwordsRef = ref(
        FIREBASE_REALTIME_DB,
        `passwords/${currentUser.uid}`,
      );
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
            category: passwordData.category || 'General',
          };
        });
        setPasswords(prev => reconcileItems(prev, dedupeById(passwordsArray)));
      } else {
        setPasswords([]);
      }
    } catch (error) {
      console.error('Error loading passwords from Realtime Database:', error);
    }
  }, []);

  const addPassword = useCallback(
    async (
      title: string,
      username: string,
      password: string,
      category?: string,
    ): Promise<void> => {
      const currentUser = userRef.current;
      if (!currentUser) return;

      try {
        const passwordsRef = ref(
          FIREBASE_REALTIME_DB,
          `passwords/${currentUser.uid}`,
        );
        const newPasswordRef = push(passwordsRef);

        const newPassword = {
          title,
          username: encryptData(username),
          password: encryptData(password),
          createdAt: getCurrentFormattedDate(),
          updatedAt: getCurrentFormattedDate(),
          category: category || 'General',
        };

        await set(newPasswordRef, newPassword);
      } catch (error) {
        console.error('Error adding password to Realtime Database:', error);
      }
    },
    [],
  );

  const editPassword = useCallback(
    async (
      id: string,
      title: string,
      username: string,
      password: string,
      category?: string,
    ): Promise<void> => {
      const currentUser = userRef.current;
      if (!currentUser) return;

      try {
        const passwordRef = ref(
          FIREBASE_REALTIME_DB,
          `passwords/${currentUser.uid}/${id}`,
        );

        const updatedPassword = {
          title,
          username: encryptData(username),
          password: encryptData(password),
          updatedAt: getCurrentFormattedDate(),
          category: category || 'General',
        };

        await update(passwordRef, updatedPassword);

        setPasswords(prevPasswords =>
          prevPasswords.map(item =>
            item.id === id
              ? {
                  ...item,
                  title,
                  username,
                  password,
                  updatedAt: getCurrentFormattedDate(),
                  category: category || 'General',
                }
              : item,
          ),
        );
      } catch (error) {
        console.error('Error updating password in Realtime Database:', error);
      }
    },
    [],
  );

  const deletePassword = useCallback(async (id: string): Promise<void> => {
    const currentUser = userRef.current;
    if (!currentUser) return;

    try {
      const passwordRef = ref(
        FIREBASE_REALTIME_DB,
        `passwords/${currentUser.uid}/${id}`,
      );
      await remove(passwordRef);

      setPasswords(prevPasswords =>
        prevPasswords.filter(item => item.id !== id),
      );
    } catch (error) {
      console.error('Error deleting password from Realtime Database:', error);
    }
  }, []);

  const contextValue = useMemo(
    () => ({
      passwords,
      addPassword,
      editPassword,
      deletePassword,
      loadPasswords,
    }),
    [passwords, addPassword, editPassword, deletePassword, loadPasswords],
  );

  return (
    <PasswordContext.Provider value={contextValue}>
      {children}
    </PasswordContext.Provider>
  );
};

export default PasswordContext;
