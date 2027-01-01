import { useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import { AlertCircleIcon, KeyRound } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest, getRequestMessage } from "@/services/api";

export const PASSKEY_NAME_MAX_LENGTH = 50;

const getErrorMessage = (error: unknown): string => {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError") {
    return "Enregistrement annulé ou non autorisé.";
  }
  if (name === "InvalidStateError") {
    return "Cet appareil ou cette clé est déjà enregistré pour votre compte.";
  }
  return getRequestMessage(error) || "Enregistrement échoué. Réessayez.";
};

/** Names and registers a passkey: device, phone, password manager, FIDO key. */
export function PasskeySetup({ onSuccess }: { onSuccess: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { data: optionsJSON } = await apiRequest.post(
        "/auth-methods/passkeys/options",
      );
      const response = await startRegistration({ optionsJSON });
      await apiRequest.post("/auth-methods/passkeys", { name, response });
      onSuccess();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertCircleIcon className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="passkey-name">Nom de la passkey</Label>
        <Input
          id="passkey-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="ex : YubiKey de secours"
          maxLength={PASSKEY_NAME_MAX_LENGTH}
          disabled={loading}
          autoFocus
        />
      </div>

      <Button
        type="submit"
        className="w-full"
        disabled={loading || !name.trim()}
      >
        <KeyRound />
        {loading
          ? "En attente de votre appareil ou de votre clé…"
          : "Enregistrer la passkey"}
      </Button>
    </form>
  );
}
