import { useCallback, useEffect, useState } from "react";
import { LogOut, Monitor, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { ActionConfirmDialog } from "@/components/actionConfirmDialog";
import { Loading } from "@/components/loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { describeUserAgent, isMobileUserAgent } from "@/lib/userAgent";
import { apiRequest, getRequestMessage } from "@/services/api";

interface Session {
  id: string;
  userAgent: string;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}

const formatDate = (date: string) =>
  new Date(date).toLocaleString("fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
  });

export function Sessions() {
  const { logout } = useAuth();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [isClosingAll, setClosingAll] = useState(false);

  const refresh = useCallback(
    () =>
      apiRequest
        .get<Session[]>("/sessions")
        .then(({ data }) => setSessions(data))
        .catch((err) => {
          toast.error(`Erreur lors du chargement : ${getRequestMessage(err)}`);
        }),
    [],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const close = async (session: Session) => {
    if (session.current) return logout();
    try {
      await apiRequest.delete(`/sessions/${session.id}`);
      toast.success("Session déconnectée");
    } catch (err) {
      toast.error(getRequestMessage(err) || "Une erreur est survenue");
    }
    await refresh();
  };

  const closeAll = async () => {
    try {
      await apiRequest.delete("/sessions");
      await logout();
    } catch (err) {
      toast.error(getRequestMessage(err) || "Une erreur est survenue");
    }
  };

  if (!sessions) return <Loading />;

  return (
    <div className="mx-auto mt-2 max-w-3xl space-y-8 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Sessions</h1>
          <p className="text-muted-foreground mt-2">
            Les appareils connectés à votre compte.
          </p>
        </div>
        <Button variant="destructive" onClick={() => setClosingAll(true)}>
          <LogOut /> Tout déconnecter
        </Button>
      </div>

      <ItemGroup className="gap-2">
        {sessions.map((session) => (
          <Item key={session.id} variant="outline" role="listitem">
            <ItemMedia variant="icon">
              {isMobileUserAgent(session.userAgent) ? (
                <Smartphone />
              ) : (
                <Monitor />
              )}
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                {describeUserAgent(session.userAgent)}
                {session.current && <Badge>Cette session</Badge>}
              </ItemTitle>
              <ItemDescription>
                Connectée le {formatDate(session.createdAt)}, utilisée le{" "}
                {formatDate(session.lastUsedAt)}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button variant="outline" onClick={() => close(session)}>
                Déconnecter
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>

      <p className="text-sm text-muted-foreground">
        Une session se ferme seule après 2 heures sans activité. Si vous ne
        reconnaissez pas un appareil, déconnectez tout puis changez votre mot de
        passe.
      </p>

      <ActionConfirmDialog
        open={isClosingAll}
        onOpenChange={setClosingAll}
        onConfirm={closeAll}
        title="Déconnecter toutes les sessions ?"
        description="Tous vos appareils seront déconnectés, y compris celui-ci."
      />
    </div>
  );
}
