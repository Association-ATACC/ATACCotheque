import { useState } from "react";
import { AlertCircleIcon, Eye, EyeClosed } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { apiRequest, getRequestMessage } from "@/services/api";

const MIN_LENGTH = 8;

interface PasswordInputProps {
  id: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  value: string;
  onChange: (value: string) => void;
}

function PasswordInput({
  id,
  label,
  autoComplete,
  value,
  onChange,
}: PasswordInputProps) {
  const [isVisible, setVisible] = useState(false);

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <ButtonGroup>
        <Input
          id={id}
          type={isVisible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
        />
        <Button
          variant="outline"
          type="button"
          aria-label={isVisible ? "Masquer" : "Afficher"}
          onClick={() => setVisible(!isVisible)}
        >
          {isVisible ? <Eye /> : <EyeClosed />}
        </Button>
      </ButtonGroup>
    </Field>
  );
}

/** Changes the password of the current user, who must know the current one. */
export function PasswordForm({ onSuccess }: { onSuccess: () => void }) {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (newPassword !== confirmPassword) {
      setError("Les mots de passe ne correspondent pas");
      return;
    }
    if (newPassword.trim().length < MIN_LENGTH) {
      setError(
        `Le mot de passe doit contenir au moins ${MIN_LENGTH} caractères`,
      );
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await apiRequest.put("/auth-methods/password", {
        oldPassword,
        newPassword,
      });
      onSuccess();
    } catch (err) {
      setError(getRequestMessage(err) || "Une erreur est survenue. Réessayez.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <FieldGroup>
        {error && (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <PasswordInput
          id="oldPassword"
          label="Mot de passe actuel"
          autoComplete="current-password"
          value={oldPassword}
          onChange={setOldPassword}
        />
        <PasswordInput
          id="newPassword"
          label="Nouveau mot de passe"
          autoComplete="new-password"
          value={newPassword}
          onChange={setNewPassword}
        />
        <PasswordInput
          id="confirmPassword"
          label="Confirmer le mot de passe"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={setConfirmPassword}
        />
        <Button type="submit" disabled={loading}>
          {loading ? <Spinner /> : "Changer le mot de passe"}
        </Button>
      </FieldGroup>
    </form>
  );
}
