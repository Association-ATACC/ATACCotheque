import { Route, Routes, Navigate } from "react-router-dom";
import { LandingPage } from "./routes/landingPage.tsx";
import { Search } from "./routes/Search.tsx";
import { ExamDetail } from "./routes/examDetail.tsx";
import { SideBar } from "./components/admin/sideBar.tsx";
import { Login } from "./routes/login.tsx";
import { ProtectedRoute } from "./components/protectedRoute.tsx";
import { PermissionRoute } from "./components/permissionRoute.tsx";
import { GuestRoute } from "./components/guestRoute.tsx";
import { UserIndex } from "./routes/admin/user/userIndex.tsx";
import { ExamIndex } from "./routes/admin/exam/examIndex.tsx";
import { NotFound } from "./routes/notFound.tsx";
import { Unauthorized } from "./routes/unauthorized.tsx";
import { useAuth } from "./contexts/AuthContext.tsx";
import { Loading } from "./components/loading.tsx";
import { PERMISSIONS } from "./config/permissions.ts";
import OnboardingPage from "./routes/onboarding/onboardingPage.tsx";
import { TwoFactorChallenge } from "./routes/twoFactorChallenge.tsx";
import { Upload } from "./routes/upload.tsx";
import { ValidExam } from "./routes/admin/exam/validExam.tsx";
import { ManageExam } from "./routes/admin/exam/manageExam.tsx";
import { Pedago } from "./routes/admin/pedago/pedago.tsx";
import Dashboard from "./routes/admin/dashboard/dashboard.tsx";
import { NavbarLayout } from "./components/navbar.tsx";
import { Contact } from "./routes/contact.tsx";
import { Sessions } from "./routes/admin/sessions/sessions.tsx";
import { Security } from "./routes/admin/security/security.tsx";
import { ImportExport } from "./routes/admin/importExport/importExport.tsx";

function App() {
  const { isLoading } = useAuth();

  // Attendre que l'authentification soit vérifiée avant de rendre les routes
  // Évite les redirections indésirables et le flicker
  if (isLoading) {
    return <Loading />;
  }

  return (
    <Routes>
      {/* Routes publiques */}
      <Route path="exam/:examId" element={<ExamDetail />} />

      {/* Routes with Navbar Layout */}
      <Route element={<NavbarLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="search" element={<Search />} />
        <Route path="upload" element={<Upload />} />
        <Route path="contact" element={<Contact />} />
      </Route>

      {/* Routes pour invités uniquement (non connectés) */}
      <Route element={<GuestRoute />}>
        <Route path="login" element={<Login />} />
      </Route>

      {/* Route pour l'onboarding (vérifie l'authentification et la non réalisation de son onboarding pour y accéder) */}
      <Route path="onboarding" element={<OnboardingPage />} />

      {/* 2FA challenge route */}
      <Route path="2fa-challenge" element={<TwoFactorChallenge />} />

      <Route element={<ProtectedRoute />}>
        <Route path="admin" element={<SideBar />}>
          <Route index element={<Navigate to="dashboard" replace />} />

          <Route path="dashboard" element={<Dashboard />} />
          <Route path="security" element={<Security />} />
          <Route path="sessions" element={<Sessions />} />

          {/* Routes protégées par permissions */}
          <Route
            element={
              <PermissionRoute
                requiredPermissions={[PERMISSIONS.MANAGE_EXAMS]}
              />
            }
          >
            <Route path="exams" element={<ExamIndex />} />
            <Route path="validExam" element={<ValidExam />} />
            <Route path="manageExam" element={<ManageExam />} />
          </Route>
          <Route
            element={
              <PermissionRoute
                requiredPermissions={[PERMISSIONS.MANAGE_PEDAGO]}
              />
            }
          >
            <Route path="pedago" element={<Pedago />} />
          </Route>
          <Route
            element={
              <PermissionRoute
                requiredPermissions={[PERMISSIONS.MANAGE_USERS]}
              />
            }
          >
            <Route path="users" element={<UserIndex />} />
          </Route>
          <Route
            element={
              <PermissionRoute
                requiredPermissions={[PERMISSIONS.MANAGE_IMPORT_EXPORT]}
              />
            }
          >
            <Route path="import-export" element={<ImportExport />} />
          </Route>
        </Route>
      </Route>
      {/* Pages d'erreur */}
      <Route path="unauthorized" element={<Unauthorized />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default App;
