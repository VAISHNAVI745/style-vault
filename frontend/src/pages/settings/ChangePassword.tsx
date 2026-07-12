import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";

import { auth } from "@/firebase";

export default function ChangePassword() {
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    const user = auth.currentUser;

    if (!user || !user.email) {
      alert("No user logged in");
      return;
    }

    // 🔵 GOOGLE USERS BLOCK
    if (user.providerData[0]?.providerId === "google.com") {
      alert("You signed in with Google. Password change is not available.");
      return;
    }

    if (!currentPassword || !newPassword || !confirmPassword) {
      alert("Please fill all fields");
      return;
    }

    if (newPassword !== confirmPassword) {
      alert("New passwords do not match");
      return;
    }

    try {
      setLoading(true);

      // 🔐 STEP 1: RE-AUTHENTICATE USER
      const credential = EmailAuthProvider.credential(
        user.email,
        currentPassword
      );

      await reauthenticateWithCredential(user, credential);

      // 🔐 STEP 2: UPDATE PASSWORD
      await updatePassword(user, newPassword);

      alert("Password updated successfully!");

      navigate("/settings", { replace: true });

    } catch (error: any) {
      console.error("Change password error:", error.code);

      let message = "Failed to update password";

      switch (error.code) {
        case "auth/wrong-password":
          message = "Current password is incorrect";
          break;
        case "auth/weak-password":
          message = "New password is too weak";
          break;
        case "auth/requires-recent-login":
          message = "Please log out and log in again before changing password";
          break;
        default:
          message = error.message;
      }

      alert(message);

    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-6 pt-8 pb-4">
      {/* HEADER */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center justify-center h-8 w-8 rounded-full bg-muted hover:bg-accent/50 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-foreground" />
        </button>

        <h1 className="text-xl font-bold text-foreground">
          Change Password
        </h1>
      </div>

      {/* FORM */}
      <form className="space-y-4" onSubmit={handleChangePassword}>

        {/* CURRENT PASSWORD */}
        <div className="space-y-1.5">
          <Label>Current Password</Label>
          <Input
            type="password"
            className="rounded-lg"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>

        {/* NEW PASSWORD */}
        <div className="space-y-1.5">
          <Label>New Password</Label>
          <Input
            type="password"
            className="rounded-lg"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>

        {/* CONFIRM PASSWORD */}
        <div className="space-y-1.5">
          <Label>Confirm New Password</Label>
          <Input
            type="password"
            className="rounded-lg"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        {/* SUBMIT */}
        <Button
          type="submit"
          className="w-full rounded-full"
          disabled={loading}
        >
          {loading ? "Updating..." : "Update Password"}
        </Button>

      </form>
    </div>
  );
}