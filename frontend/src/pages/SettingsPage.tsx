import { useNavigate, Link } from "react-router-dom";
import { User, Lock, LogOut, ChevronRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

import { signOut, deleteUser } from "firebase/auth";
import { auth, db } from "@/firebase";
import { doc, deleteDoc } from "firebase/firestore";

const options = [
  { icon: User, label: "Edit Profile", to: "/settings/profile" },
  { icon: Lock, label: "Change Password", to: "/settings/password" },
];

export default function SettingsPage() {
  const navigate = useNavigate();

  // 🔵 LOGOUT
  const handleLogout = async () => {
    try {
      await signOut(auth);

      navigate("/login", { replace: true });
    } catch (error) {
      console.error(error);
      alert("Logout failed");
    }
  };

  // 🔴 DELETE ACCOUNT (FULL WORKING)
  const handleDeleteAccount = async () => {
    const user = auth.currentUser;

    if (!user) {
      alert("No user logged in");
      return;
    }

    const confirmDelete = window.confirm(
      "⚠️ This will permanently delete your account. This action cannot be undone."
    );

    if (!confirmDelete) return;

    try {
      // 1️⃣ Delete Firestore user data
      await deleteDoc(doc(db, "users", user.uid));

      // 2️⃣ Delete Firebase Auth account
      await deleteUser(user);

      alert("Account deleted successfully");

      navigate("/signup", { replace: true });

    } catch (error: any) {
      console.error("Delete error:", error.code);

      if (error.code === "auth/requires-recent-login") {
        alert("Please log out and log in again before deleting account.");
      } else {
        alert(error.message);
      }
    }
  };

  return (
    <div className="px-6 pt-8 pb-4">

      {/* HEADER */}
      <h1 className="text-xl font-bold text-foreground">Settings</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Manage your preferences
      </p>

      {/* SETTINGS OPTIONS */}
      <div className="mt-6 space-y-2">
        {options.map(({ icon: Icon, label, to }) => (
          <Link
            key={label}
            to={to}
            className="flex w-full items-center gap-3 rounded-lg bg-card p-4 shadow-sm transition-colors hover:bg-accent/50"
          >
            <Icon className="h-5 w-5 text-primary" />

            <span className="flex-1 text-sm font-medium text-foreground">
              {label}
            </span>

            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        ))}
      </div>

      {/* 🔵 LOGOUT BUTTON */}
      <div className="mt-8">
        <Button
          variant="outline"
          className="w-full rounded-full gap-2"
          onClick={handleLogout}
        >
          <LogOut className="h-4 w-4" /> Logout
        </Button>
      </div>

      {/* 🔴 DELETE ACCOUNT (DANGER ZONE BAR) */}
      <div className="mt-6 border-t pt-6">
        <p className="text-xs text-muted-foreground mb-3">
          Danger Zone
        </p>

        <Button
          onClick={handleDeleteAccount}
          className="w-full rounded-full gap-2 bg-red-500 hover:bg-red-600 text-white"
        >
          <Trash2 className="h-4 w-4" />
          Delete Account
        </Button>
      </div>

    </div>
  );
}