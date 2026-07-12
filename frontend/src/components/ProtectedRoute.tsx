import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import useAuthUser from "@/hooks/useAuthUser";

type Props = {
  children: ReactNode;
};

export default function ProtectedRoute({ children }: Props) {
  const { user, loading } = useAuthUser();

  // ⏳ AUTH CHECK IN PROGRESS
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Checking authentication...
      </div>
    );
  }

  // ❌ NOT LOGGED IN → REDIRECT
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // ✅ ALLOW ACCESS
  return <>{children}</>;
}