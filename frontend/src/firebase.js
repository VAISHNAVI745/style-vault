import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyD2-tq5G8L5VXv-VGBBMcPZmRxQe1k0vEY",
  authDomain: "style-vault-66625.firebaseapp.com",
  projectId: "style-vault-66625",
  storageBucket: "style-vault-66625.firebasestorage.app",
  messagingSenderId: "1016991503110",
  appId: "1:1016991503110:web:4d91586b758191aeb88487"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export default app;