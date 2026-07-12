import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { db } from "@/firebase";

// 🔥 CREATE OR UPDATE USER (SAFE)
export const createOrUpdateUser = async (uid: string, data: any) => {
  const ref = doc(db, "users", uid);
  await setDoc(ref, data, { merge: true });
};

// 🔥 GET USER DATA
export const getUser = async (uid: string) => {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);

  if (snap.exists()) {
    return snap.data();
  }

  return null;
};

// 🔥 UPDATE USER ONLY FIELDS
export const updateUser = async (uid: string, data: any) => {
  const ref = doc(db, "users", uid);
  await updateDoc(ref, {
    ...data,
    updatedAt: new Date(),
  });
};