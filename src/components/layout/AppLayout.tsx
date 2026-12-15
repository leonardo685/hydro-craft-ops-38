import { companyUiText } from "@/components/CompanyText";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./AppSidebar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ReactNode, useState } from "react";
import fixzysLogo from "@/assets/fixzys-logo.png";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { QrCode } from "lucide-react";
import { ScanQRCodeModal } from "@/components/ScanQRCodeModal";

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const { t, language } = useLanguage();
  const [scanOpen, setScanOpen] = useState(false);

  return (
    <SidebarProvider defaultOpen={false}>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        <main className="flex-1 flex flex-col">
          <header className="border-b border-border bg-card shadow-soft">
            <div className="flex items-center gap-2 sm:gap-4 p-3 sm:p-4">
              <SidebarTrigger className="hover:bg-secondary transition-fast shrink-0" />
              <div className="flex items-center gap-2 sm:gap-4 flex-1 min-w-0">
                <img
                  src={fixzysLogo}
                  alt="FixZys Logo"
                  className="h-8 sm:h-10 w-auto shrink-0"
                />
                <div className="min-w-0 hidden sm:block">
                  <h1 className="text-xl font-semibold text-foreground truncate">
                    FixZys
                  </h1>
                  <p className="text-sm text-muted-foreground truncate">
                    {t('dashboard.subtitle')}
                  </p>
                </div>
                <h1 className="text-base font-semibold text-foreground truncate sm:hidden">
                  FixZys
                </h1>
              </div>
              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setScanOpen(true)}
                  title={language === 'en' ? 'Scan QR Code' : companyUiText("Ler QR Code")}
                  className="rounded-full h-9 w-9"
                >
                  <QrCode className="w-4 h-4" />
                </Button>
                <ThemeToggle />
              </div>
            </div>
          </header>
          <div className="flex-1 p-6 overflow-auto bg-muted/30">
            {children}
          </div>
        </main>
      </div>

      <ScanQRCodeModal open={scanOpen} onOpenChange={setScanOpen} />
    </SidebarProvider>
  );
}