import { useCallback, useEffect, useState } from "react";
import {
  InfoIcon,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  PASSKEY_NAME_MAX_LENGTH,
  PasskeySetup,
} from "@/components/auth/PasskeySetup";
import { PasswordForm } from "@/components/auth/PasswordForm";
import { TotpSetup } from "@/components/auth/TotpSetup";
import { DeleteConfirmDialog } from "@/components/deleteConfirmDialog";
import { Loading } from "@/components/loading";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest, getRequestMessage } from "@/services/api";

interface Passkey {
  id: string;
  name: string;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

interface AuthMethods {
  passwordChangedAt: string | null;
  passkeys: Passkey[];
  totp: {
    enabled: boolean;
    enabledAt: string | null;
    backupCodesLeft: number;
  };
  recentLogin: boolean;
}

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("fr-FR", { dateStyle: "long" });

const plural = (count: number) => (count > 1 ? "s" : "");

export function Security() {
  const { logout } = useAuth();
  const [methods, setMethods] = useState<AuthMethods | null>(null);
  const [setup, setSetup] = useState<"passkey" | "totp" | null>(null);
  const [passkeyToRename, setPasskeyToRename] = useState<Passkey | null>(null);
  const [newName, setNewName] = useState("");
  const [passkeyToDelete, setPasskeyToDelete] = useState<Passkey | null>(null);
  const [isChangingPassword, setChangingPassword] = useState(false);
  const [isDisablingTotp, setDisablingTotp] = useState(false);

  const refresh = useCallback(
    () =>
      apiRequest
        .get<AuthMethods>("/auth-methods")
        .then(({ data }) => setMethods(data))
        .catch((err) => {
          toast.error(`Erreur lors du chargement : ${getRequestMessage(err)}`);
        }),
    [],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  /** Runs a change, tells how it went, and displays the new state. */
  const apply = async (change: () => Promise<unknown>, success: string) => {
    try {
      await change();
      toast.success(success);
    } catch (err) {
      toast.error(getRequestMessage(err) || "Une erreur est survenue");
    }
    await refresh();
  };

  const closeSetup = () => {
    setSetup(null);
    refresh();
  };

  const handleRename = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passkeyToRename) return;
    const { id } = passkeyToRename;
    setPasskeyToRename(null);
    await apply(
      () => apiRequest.patch(`/auth-methods/passkeys/${id}`, { name: newName }),
      "Passkey renommée",
    );
  };

  if (!methods) return <Loading />;

  const { passwordChangedAt, passkeys, totp, recentLogin } = methods;
  // The server refuses to remove the last way to log in.
  const isLastPasskey = passkeys.length === 1 && !totp.enabled;

  return (
    <div className="mx-auto mt-2 max-w-3xl space-y-8 pb-8">
      <div>
        <h1 className="text-3xl font-bold">Passkeys et 2FA</h1>
        <p className="text-muted-foreground mt-2">
          Deux moyens de vous connecter, que vous pouvez utiliser ensemble : une
          passkey, qui suffit à elle seule, ou votre mot de passe suivi d'un
          code.
        </p>
      </div>

      {!recentLogin && (
        <Alert>
          <InfoIcon />
          <AlertTitle>Reconnectez-vous pour faire des changements</AlertTitle>
          <AlertDescription>
            <p>
              Par sécurité, l'ajout et la suppression de passkeys ou de la 2FA
              sont possibles pendant les 15 minutes qui suivent une connexion.
            </p>
            <Button size="sm" className="mt-2" onClick={logout}>
              Se reconnecter
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <section className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Passkeys</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Téléphone, ordinateur, gestionnaire de mots de passe ou clé FIDO.
              Ajoutez-en autant que vous voulez, dont une de secours.
            </p>
          </div>
          <Button onClick={() => setSetup("passkey")} disabled={!recentLogin}>
            <Plus /> Ajouter
          </Button>
        </div>

        {passkeys.length === 0 && (
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            Aucune passkey enregistrée.
          </p>
        )}
        <ItemGroup className="gap-2">
          {passkeys.map((passkey) => (
            <Item key={passkey.id} variant="outline" role="listitem">
              <ItemMedia variant="icon">
                <KeyRound />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {passkey.name}
                  {passkey.backedUp && (
                    <Badge variant="secondary">Synchronisée</Badge>
                  )}
                </ItemTitle>
                <ItemDescription>
                  Ajoutée le {formatDate(passkey.createdAt)},{" "}
                  {passkey.lastUsedAt
                    ? `utilisée le ${formatDate(passkey.lastUsedAt)}`
                    : "jamais utilisée"}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Renommer ${passkey.name}`}
                  onClick={() => {
                    setNewName(passkey.name);
                    setPasskeyToRename(passkey);
                  }}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Supprimer ${passkey.name}`}
                  disabled={!recentLogin || isLastPasskey}
                  onClick={() => setPasskeyToDelete(passkey)}
                >
                  <Trash2 />
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
        {isLastPasskey && (
          <p className="text-sm text-muted-foreground">
            C'est votre seul moyen de connexion : ajoutez une autre passkey ou
            la 2FA pour ne pas perdre l'accès à votre compte.
          </p>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Mot de passe et 2FA</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Après votre mot de passe, un code de votre application
            d'authentification (TOTP) est demandé. Sans 2FA, le mot de passe ne
            permet pas de se connecter.
          </p>
        </div>
        <ItemGroup className="gap-2">
          <Item variant="outline" role="listitem">
            <ItemMedia variant="icon">
              <Lock />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Mot de passe</ItemTitle>
              {passwordChangedAt && (
                <ItemDescription>
                  Modifié le {formatDate(passwordChangedAt)}
                </ItemDescription>
              )}
            </ItemContent>
            <ItemActions>
              <Button
                variant="outline"
                onClick={() => setChangingPassword(true)}
              >
                Modifier
              </Button>
            </ItemActions>
          </Item>
          <Item variant="outline" role="listitem">
            <ItemMedia variant="icon">
              <Smartphone />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                Application d'authentification
                <Badge variant={totp.enabled ? "default" : "secondary"}>
                  {totp.enabled ? "Activée" : "Désactivée"}
                </Badge>
              </ItemTitle>
              {totp.enabled && (
                <ItemDescription>
                  {totp.enabledAt &&
                    `Depuis le ${formatDate(totp.enabledAt)}, avec `}
                  {totp.backupCodesLeft} code{plural(totp.backupCodesLeft)} de
                  secours restant{plural(totp.backupCodesLeft)}
                </ItemDescription>
              )}
            </ItemContent>
            <ItemActions>
              <Button
                variant="outline"
                disabled={!recentLogin}
                onClick={() => setSetup("totp")}
              >
                {totp.enabled ? "Reconfigurer" : "Activer"}
              </Button>
              {totp.enabled && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Désactiver la 2FA"
                  disabled={!recentLogin || passkeys.length === 0}
                  onClick={() => setDisablingTotp(true)}
                >
                  <Trash2 />
                </Button>
              )}
            </ItemActions>
          </Item>
        </ItemGroup>
      </section>

      <Dialog open={isChangingPassword} onOpenChange={setChangingPassword}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier le mot de passe</DialogTitle>
            <DialogDescription>
              Vos autres sessions seront déconnectées. Vos passkeys et votre 2FA
              ne changent pas.
            </DialogDescription>
          </DialogHeader>
          <PasswordForm
            onSuccess={() => {
              setChangingPassword(false);
              toast.success("Mot de passe modifié");
              refresh();
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={setup !== null}
        onOpenChange={(open) => !open && closeSetup()}
      >
        {/* A click outside must not hide the backup codes. */}
        <DialogContent onInteractOutside={(event) => event.preventDefault()}>
          <DialogHeader>
            <DialogTitle>
              {setup === "passkey"
                ? "Ajouter une passkey"
                : "Configurer l'application d'authentification"}
            </DialogTitle>
            <DialogDescription>
              {setup === "passkey"
                ? "Donnez-lui un nom pour la reconnaître, puis suivez les instructions du navigateur."
                : totp.enabled
                  ? "L'application et les codes de secours actuels seront remplacés une fois le nouveau code vérifié."
                  : "Elle permet de vous connecter avec votre mot de passe."}
            </DialogDescription>
          </DialogHeader>
          {setup === "passkey" && (
            <PasskeySetup
              onSuccess={() => {
                toast.success("Passkey enregistrée");
                closeSetup();
              }}
            />
          )}
          {setup === "totp" && <TotpSetup onSuccess={closeSetup} />}
        </DialogContent>
      </Dialog>

      <Dialog
        open={passkeyToRename !== null}
        onOpenChange={(open) => !open && setPasskeyToRename(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Renommer la passkey</DialogTitle>
            <DialogDescription>
              Ce nom n'est utilisé que sur cette page.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRename} className="flex gap-2">
            <Input
              aria-label="Nouveau nom"
              value={newName}
              maxLength={PASSKEY_NAME_MAX_LENGTH}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Button type="submit" disabled={!newName.trim()}>
              Renommer
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={passkeyToDelete !== null}
        onOpenChange={(open) => !open && setPasskeyToDelete(null)}
        onConfirm={() =>
          passkeyToDelete &&
          apply(
            () =>
              apiRequest.delete(`/auth-methods/passkeys/${passkeyToDelete.id}`),
            "Passkey supprimée",
          )
        }
        title="Supprimer cette passkey ?"
        description={`« ${passkeyToDelete?.name ?? ""} » ne permettra plus de vous connecter.`}
      />

      <DeleteConfirmDialog
        open={isDisablingTotp}
        onOpenChange={setDisablingTotp}
        onConfirm={() =>
          apply(() => apiRequest.delete("/auth-methods/totp"), "2FA désactivée")
        }
        title="Désactiver la 2FA ?"
        description="Vous ne pourrez plus vous connecter avec votre mot de passe, seulement avec une passkey."
      />
    </div>
  );
}
