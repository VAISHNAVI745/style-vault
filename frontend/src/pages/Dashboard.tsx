import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Shirt, Sparkles, Plus, Watch, Footprints } from "lucide-react";
import { Button } from "@/components/ui/button";

import { auth, db } from "@/firebase";
import { doc, getDoc } from "firebase/firestore";

const totalStats = [
  { label: "Total Clothes", value: "47", icon: Shirt },
  { label: "Total Accessories", value: "26", icon: Watch },
  { label: "Total Footwear", value: "19", icon: Footprints },
];

export default function Dashboard() {
  const [name, setName] = useState("User");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUserData = async () => {
      setLoading(true);

      try {
        const user = auth.currentUser;

        if (!user) {
          setName("User");
          return;
        }

        // 🔥 ALWAYS READ FROM users/{uid}
        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
          const data = userSnap.data();

          setName(
            data?.name ||
            data?.displayName ||
            user.displayName ||
            "User"
          );
        } else {
          setName(user.displayName || "User");
        }

      } catch (err) {
        console.error("Dashboard fetch error:", err);
        setName(auth.currentUser?.displayName || "User");
      } finally {
        setLoading(false);
      }
    };

    fetchUserData();
  }, []);

  return (
    <div className="px-6 pt-8 pb-4">

      {/* 👋 GREETING */}
      <h1 className="text-2xl font-bold text-foreground">
        {loading ? "Loading..." : `Hey, ${name} 👋`}
      </h1>

      <p className="mt-1 text-sm text-muted-foreground">
        Here's your wardrobe at a glance
      </p>

      {/* STATS */}
      <div className="mt-6 grid grid-cols-3 gap-2">
        {totalStats.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex flex-col items-center gap-2 rounded-lg bg-card p-3 shadow-sm text-center"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent">
              <Icon className="h-4 w-4 text-accent-foreground" />
            </div>

            <p className="text-xs text-muted-foreground">
              {label}
            </p>

            <p className="text-sm font-bold text-foreground">
              {value}
            </p>
          </div>
        ))}
      </div>

      {/* ACTIONS */}
      <div className="mt-8 flex gap-3">
        <Button asChild className="flex-1 rounded-full gap-2">
          <Link to="/add-item">
            <Plus className="h-4 w-4" /> Add
          </Link>
        </Button>

        <Button asChild variant="outline" className="flex-1 rounded-full gap-2">
          <Link to="/outfit">
            <Sparkles className="h-4 w-4" /> Generate Outfit
          </Link>
        </Button>
      </div>

    </div>
  );
}