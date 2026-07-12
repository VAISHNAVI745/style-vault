import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";

import {
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from "firebase/auth";

import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/firebase";

import { Eye, EyeOff } from "lucide-react";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // 🔐 EMAIL LOGIN
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanEmail = email.trim();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanPassword) {
      alert("Please fill all fields");
      return;
    }

    try {
      setLoading(true);

      const userCredential = await signInWithEmailAndPassword(
        auth,
        cleanEmail,
        cleanPassword
      );

      if (!userCredential.user) {
        throw new Error("Login failed");
      }

      alert("Login successful!");
      navigate("/dashboard", { replace: true });

    } catch (error: any) {
      console.error("Email login error:", error.code);

      let message = "Login failed";

      switch (error.code) {
        case "auth/user-not-found":
          message = "No account found with this email";
          break;
        case "auth/wrong-password":
          message = "Incorrect password";
          break;
        case "auth/invalid-credential":
          message = "Invalid email or password";
          break;
        case "auth/too-many-requests":
          message = "Too many attempts. Try again later";
          break;
        default:
          message = error.message;
      }

      alert(message);

    } finally {
      setLoading(false);
    }
  };

  // 🔵 GOOGLE LOGIN (STRICT EXISTING USERS ONLY)
  const handleGoogleLogin = async () => {
    try {
      setLoading(true);

      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);

      const user = result.user;

      if (!user?.uid) {
        throw new Error("Google login failed");
      }

      // 🔥 CHECK FIRESTORE USER EXISTS
      const userRef = doc(db, "users", user.uid);
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        await signOut(auth);
        alert("No account found. Please sign up first.");
        return;
      }

      alert("Login successful!");
      navigate("/dashboard", { replace: true });

    } catch (error: any) {
      console.error("Google login error:", error.code);
      alert(error.message || "Google login failed");

    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-sm space-y-6 rounded-lg bg-card p-8 shadow-sm">

        {/* HEADER */}
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground">
            Welcome Back
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Log in to StyleVault
          </p>
        </div>

        {/* EMAIL LOGIN */}
        <form className="space-y-4" onSubmit={handleLogin}>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input
              type="email"
              placeholder="you@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>

          {/* PASSWORD */}
          <div className="space-y-1.5 relative">
            <div className="flex justify-between items-center">
              <Label>Password</Label>
              <button
                type="button"
                className="text-xs text-primary hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <Input
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="pr-10"
            />

            <div
              className="absolute right-3 top-9 cursor-pointer"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </div>
          </div>

          {/* LOGIN BUTTON */}
          <Button
            type="submit"
            className="w-full rounded-full"
            disabled={loading}
          >
            {loading ? "Logging in..." : "Login"}
          </Button>
        </form>

        {/* DIVIDER */}
        <div className="text-center text-sm text-muted-foreground">
          OR
        </div>

        {/* GOOGLE LOGIN */}
        <Button
          type="button"
          className="w-full rounded-full bg-white text-black border"
          onClick={handleGoogleLogin}
          disabled={loading}
        >
          Continue with Google
        </Button>

        {/* SIGNUP */}
        <p className="text-center text-sm text-muted-foreground">
          Don't have an account?{" "}
          <Link to="/signup" className="text-primary font-medium hover:underline">
            Sign Up
          </Link>
        </p>

      </div>
    </div>
  );
}