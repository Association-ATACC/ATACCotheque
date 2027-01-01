import { Link, Outlet, useLocation } from "react-router-dom";
import {
  EllipsisVertical,
  GraduationCap,
  Home,
  Inbox,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  Monitor,
  Moon,
  Archive,
  Sun,
  User,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";

import logo from "/atacc_logo.png";
import { Separator } from "../ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "../theme-provider";
import type { Theme } from "../theme-provider";
import { Toaster } from "../ui/sonner";

import { PERMISSIONS } from "@/config/permissions";

const accountItems = [
  { title: "Passkeys et 2FA", url: "security", icon: KeyRound },
  { title: "Sessions", url: "sessions", icon: MonitorSmartphone },
];

const items = [
  {
    title: "Tableau de bord",
    url: "dashboard",
    icon: Home,
  },
  {
    title: "Annales",
    url: "exams",
    icon: Monitor,
    permission: PERMISSIONS.MANAGE_EXAMS,
  },
  {
    title: "Annale en attente",
    url: "validExam",
    icon: Inbox,
    permission: PERMISSIONS.MANAGE_EXAMS,
  },
  {
    title: "Utilisateurs",
    url: "users",
    icon: User,
    permission: PERMISSIONS.MANAGE_USERS,
  },
  {
    title: "Maquette pédagogique",
    url: "pedago",
    icon: GraduationCap,
    permission: PERMISSIONS.MANAGE_PEDAGO,
  },
  {
    title: "Import / Export",
    url: "import-export",
    icon: Archive,
    permission: PERMISSIONS.MANAGE_IMPORT_EXPORT,
  },
];

export function SideBar() {
  const isMobile = useIsMobile();
  const { logout, user, perms } = useAuth();
  const { theme, setTheme } = useTheme();

  // Déduire le titre de la section depuis l'URL courante
  const location = useLocation();
  const pathSegments = location.pathname.split("/").filter(Boolean);
  const lastSegment = pathSegments[pathSegments.length - 1] ?? "";
  const currentItem = [...items, ...accountItems].find(
    (i) => i.url === lastSegment || location.pathname.endsWith(`/${i.url}`),
  );
  const sectionTitle = currentItem ? currentItem.title : "Admin";

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <Sidebar collapsible="offcanvas" variant="inset">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                className="data-[slot=sidebar-menu-button]:p-1.5!"
              >
                <Link to="/">
                  <img src={logo} alt="logo" width={25} />
                  <span className="text-base font-semibold">Attacothèque.</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Application</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {items
                  .filter(
                    (item) =>
                      !item.permission || perms.includes(item.permission),
                  )
                  .map((item) => (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton asChild>
                        <Link to={item.url}>
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <Avatar className="h-8 w-8 rounded-lg">
                      <AvatarFallback className="h-8 w-8 rounded-lg">
                        {user?.username?.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <p>{user?.username}</p>
                    </div>
                    <EllipsisVertical />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
                  side={isMobile ? "bottom" : "right"}
                  align="end"
                  sideOffset={4}
                >
                  {accountItems.map((item) => (
                    <DropdownMenuItem key={item.url} asChild>
                      <Link to={item.url}>
                        <item.icon />
                        {item.title}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>Thème</DropdownMenuSubTrigger>
                    <DropdownMenuPortal>
                      <DropdownMenuSubContent>
                        <DropdownMenuGroup>
                          <DropdownMenuRadioGroup
                            value={theme}
                            onValueChange={(value) => setTheme(value as Theme)}
                          >
                            <DropdownMenuRadioItem value="light">
                              <Sun /> Claire
                            </DropdownMenuRadioItem>
                            <DropdownMenuRadioItem value="dark">
                              <Moon /> Sombre
                            </DropdownMenuRadioItem>
                            <DropdownMenuRadioItem value="system">
                              <Monitor /> Système
                            </DropdownMenuRadioItem>
                          </DropdownMenuRadioGroup>
                        </DropdownMenuGroup>
                      </DropdownMenuSubContent>
                    </DropdownMenuPortal>
                  </DropdownMenuSub>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={logout}>
                    <LogOut />
                    Se déconnecter
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="px-2">
        <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height) bg-background">
          <div className="flex w-full items-center gap-1 lg:gap-2 px-2">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mx-2 data-[orientation=vertical]:h-4"
            />
            <h1 className="text-base font-medium">{sectionTitle}</h1>
          </div>
        </header>
        <div>
          <Toaster />
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
