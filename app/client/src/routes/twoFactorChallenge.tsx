import { useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { TotpChallenge } from "@/components/auth/TotpChallenge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import logo from "/atacc_logo.png";

export function TwoFactorChallenge() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const from = (state as { from?: string } | null)?.from;

  // Si déjà authentifié (session cookie présent) ou arrivée sans passer par /login : rediriger
  useEffect(() => {
    if (isAuthenticated || !from) {
      navigate(isAuthenticated ? (from ?? "/admin") : "/login", {
        replace: true,
      });
    }
  }, [isAuthenticated, from, navigate]);

  if (!from) return null;

  return (
    <div className="bg-background flex min-h-svh flex-col items-center justify-center gap-6 p-6 md:p-10">
      <Card className="w-full max-w-sm shadow-xl">
        <CardHeader>
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex size-12 items-center justify-center rounded-md">
              <img src={logo} alt="atacc logo" />
            </div>
            <h1 className="text-xl font-bold">Vérification en deux étapes</h1>
          </div>
        </CardHeader>
        <CardContent>
          <TotpChallenge redirectTo={from} />
        </CardContent>
      </Card>
    </div>
  );
}
