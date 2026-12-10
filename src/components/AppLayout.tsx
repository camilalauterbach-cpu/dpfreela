import { BrandLogo } from "@/components/BrandLogo";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { SstExpiryAlert } from "@/components/sst/SstExpiryAlert";

export function AppLayout() {
  const { roles } = useAuth();
  const primaryRole = roles[0];
  const location = useLocation();
  const navigate = useNavigate();

  const roleLabels: Record<string, string> = {
    admin: "Admin",
    manager: "Gestor",
    operator: "Operador",
    viewer: "Visualizador",
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-12 flex items-center justify-between border-b px-4 bg-card">
            <div className="flex items-center gap-2">
              <SidebarTrigger className="sm:hidden h-9 w-auto px-2 gap-1.5 text-foreground hover:bg-accent">
                <span className="text-sm font-medium">Menu</span>
              </SidebarTrigger>
              <SidebarTrigger className="hidden sm:inline-flex" />
              <BrandLogo className="w-28 sm:hidden" />
            </div>
            <div className="flex items-center gap-2">
              {primaryRole && (
                <Badge variant="secondary" className="text-xs">
                  {roleLabels[primaryRole] || primaryRole}
                </Badge>
              )}
            </div>
          </header>
          <main className="flex-1 p-3 sm:p-4 md:p-6 overflow-auto">
            {/* Keying the boundary on pathname lets the user recover by
                navigating to another page after a component crash. */}
            <ErrorBoundary resetKey={location.pathname} onNavigateHome={() => navigate("/")}>
              <Outlet />
              <SstExpiryAlert />
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
