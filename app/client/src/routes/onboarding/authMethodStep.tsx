import { useState } from "react";
import { KeyRound, Smartphone } from "lucide-react";
import { PasskeySetup } from "@/components/auth/PasskeySetup";
import { TotpSetup } from "@/components/auth/TotpSetup";
import { Button } from "@/components/ui/button";

const METHODS = {
  passkey: {
    title: "Passkey",
    description:
      "Connexion sans mot de passe, avec votre téléphone, votre ordinateur ou une clé FIDO.",
    icon: KeyRound,
    Setup: PasskeySetup,
  },
  totp: {
    title: "Mot de passe et 2FA",
    description:
      "Connexion avec votre mot de passe, puis le code d'une application d'authentification (TOTP).",
    icon: Smartphone,
    Setup: TotpSetup,
  },
};

type Method = keyof typeof METHODS;

export default function AuthMethodStep({
  onSuccess,
}: {
  onSuccess: () => void;
}) {
  const [method, setMethod] = useState<Method | null>(null);

  if (method) {
    const { title, Setup } = METHODS[method];
    return (
      <>
        <h2 className="text-xl font-semibold mb-4">Étape 2 : {title}</h2>
        <Setup onSuccess={onSuccess} />
        <button
          type="button"
          className="mt-4 w-full text-center text-xs text-muted-foreground hover:underline"
          onClick={() => setMethod(null)}
        >
          ← Choisir une autre méthode
        </button>
      </>
    );
  }

  return (
    <>
      <h2 className="text-xl font-semibold mb-4">
        Étape 2 : Moyen de connexion
      </h2>
      <p className="mb-6 text-muted-foreground">
        Choisissez comment vous connecter. Vous pourrez ajouter l'autre moyen et
        d'autres passkeys ensuite, dans « Passkeys et 2FA ».
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(METHODS) as Method[]).map((key) => {
          const { title, description, icon: Icon } = METHODS[key];
          return (
            <Button
              key={key}
              variant="outline"
              className="h-auto flex-col items-start justify-start gap-2 p-4 text-left whitespace-normal"
              onClick={() => setMethod(key)}
            >
              <span className="flex items-center gap-2 font-semibold">
                <Icon /> {title}
              </span>
              <span className="text-sm font-normal text-muted-foreground">
                {description}
              </span>
            </Button>
          );
        })}
      </div>
    </>
  );
}
