import logoAsset from "@/assets/brand/dpfreela-logo.svg.asset.json";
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
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-hairline bg-gradient-to-r from-lavanda via-card to-pessego px-3 sm:h-14 sm:from-lavanda/45 sm:via-background sm:to-pessego/35 sm:px-4 after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-gradient-to-r after:from-uva after:via-primary after:to-uva after:opacity-70 after:content-[''] sm:after:opacity-40">
            <div className="flex items-center gap-2">
              <SidebarTrigger className="sm:hidden h-9 w-auto px-2 gap-1.5 ">
                <span className="text-sm font-medium">Menu</span>
              </SidebarTrigger>
              <SidebarTrigger className="hidden sm:inline-flex" />
              <img src={logoAsset.url} alt="DPFreela" className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-auto -translate-x-1/2 -translate-y-1/2 sm:hidden" />
            </div>
            <div className="flex items-center gap-2">
              {primaryRole && (
                <Badge variant="secondary" className="rounded-full border border-uva/20 bg-card/80 px-2.5 text-xs font-semibold text-uva">
                  {roleLabels[primaryRole] || primaryRole}
                </Badge>
              )}
            </div>
          </header>
          <main className="flex-1 overflow-auto px-3 py-4 sm:px-6 sm:py-6 lg:px-10 lg:py-8">
            {/* Keying the boundary on pathname lets the user recover by
                navigating to another page after a component crash. */}
            <ErrorBoundary resetKey={location.pathname} onNavigateHome={() => navigate("/")}>
              <div className="mx-auto w-full max-w-[1320px]"><Outlet /></div>
              <SstExpiryAlert />
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
