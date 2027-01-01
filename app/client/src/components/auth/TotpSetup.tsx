import { useState } from "react";
import { AlertCircleIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Separator } from "@/components/ui/separator";
import { apiRequest, getRequestMessage } from "@/services/api";

/** Sets up an authenticator app, then shows the backup codes. */
export function TotpSetup({ onSuccess }: { onSuccess: () => void }) {
  const [setup, setSetup] = useState<{ qrCode: string; secret: string }>();
  const [backupCodes, setBackupCodes] = useState<string[]>();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setLoading(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setCode("");
      setError(getRequestMessage(err) || "Une erreur est survenue. Réessayez.");
    } finally {
      setLoading(false);
    }
  };

  const handleStart = () =>
    run(async () => {
      const { data } = await apiRequest.post("/auth-methods/totp/init");
      setSetup(data);
    });

  const handleVerify = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    run(async () => {
      const { data } = await apiRequest.post("/auth-methods/totp/verify", {
        code,
      });
      setBackupCodes(data.backupCodes);
    });
  };

  const errorAlert = error && (
    <Alert variant="destructive">
      <AlertCircleIcon className="h-4 w-4" />
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  );

  if (backupCodes) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          La 2FA est activée. Voici vos codes de secours : chacun remplace une
          fois le code de l'application, si vous la perdez.{" "}
          <strong>Ils ne seront plus affichés</strong>, gardez-les en lieu sûr.
        </p>
        <div className="bg-muted p-4 rounded font-mono text-sm grid grid-cols-2 gap-2">
          {backupCodes.map((backupCode) => (
            <div key={backupCode}>{backupCode}</div>
          ))}
        </div>
        <Button onClick={onSuccess} className="w-full">
          J'ai sauvegardé mes codes
        </Button>
      </div>
    );
  }

  if (!setup) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Il vous faut une application d'authentification, comme Google
          Authenticator, Aegis ou 1Password.
        </p>
        {errorAlert}
        <Button onClick={handleStart} disabled={loading} className="w-full">
          Afficher le QR code
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleVerify} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Scannez ce QR code avec votre application, puis entrez le code affiché.
      </p>
      <div className="text-center">
        <img src={setup.qrCode} alt="QR Code" className="mx-auto rounded" />
        <p className="text-sm text-muted-foreground mt-2 break-all">
          Ou entrez manuellement : {setup.secret}
        </p>
      </div>
      <Separator />
      {errorAlert}
      <FieldGroup>
        <Field>
          <FieldLabel>Code de vérification</FieldLabel>
          <div className="flex justify-center">
            <InputOTP maxLength={6} value={code} onChange={setCode}>
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
              </InputOTPGroup>
              <InputOTPSeparator />
              <InputOTPGroup>
                <InputOTPSlot index={3} />
                <InputOTPSlot index={4} />
                <InputOTPSlot index={5} />
              </InputOTPGroup>
            </InputOTP>
          </div>
        </Field>
        <Button type="submit" disabled={loading || code.length !== 6}>
          {loading ? "Vérification..." : "Vérifier"}
        </Button>
      </FieldGroup>
    </form>
  );
}
