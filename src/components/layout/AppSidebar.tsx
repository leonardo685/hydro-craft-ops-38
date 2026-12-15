import { companyUiText } from "@/components/CompanyText";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import fixzysLogo from "@/assets/fixzys-logo.png";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  Wrench, 
  ClipboardList, 
  Search, 
  Calculator, 
  CheckCircle, 
  Receipt,
  Building2,
  ChevronUp,
  Users,
  Settings,
  LogOut,
  ChartBar,
  FileText,
  TrendingUp,
  CreditCard,
  ChevronDown,
  Target,
  Shield,
  History,
  ShoppingCart
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { EmpresaSelector } from "@/components/EmpresaSelector";
import { hasFiscalBilling, supportsBankSync } from "@/lib/company-features";

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { hasPermission, signOut, userRole } = useAuth();
  const { t, language } = useLanguage();
  const { empresaAtual, empresas } = useEmpresa();

  const menuItems = [
    { title: language === 'en' ? 'Suppliers' : 'Fornecedores', url: '/suppliers', icon: Building2, permission: 'cadastros' },
    {
      title: language === 'en' ? 'Customers' : 'Clientes',
      url: '/customers',
      icon: Users,
      permission: 'cadastros',
    },
    {
      title: "Dashboard",
      url: "/dashboard-servicos",
      icon: ChartBar,
      permission: "aprovados",
    },
    {
      title: t('menu.recebimentos'),
      url: "/recebimentos",
      icon: ClipboardList,
      permission: "recebimentos",
    },
    {
      title: t('menu.analise'),
      url: "/analise",
      icon: Search,
      permission: "analise",
    },
    {
      title: t('menu.orcamentos'),
      url: "/orcamentos",
      icon: Calculator,
      permission: "orcamentos",
    },
    {
      title: t('menu.aprovados'),
      url: "/aprovados",
      icon: CheckCircle,
      permission: "aprovados",
    },
    {
      title: t('menu.compras'),
      url: "/compras",
      icon: ShoppingCart,
      permission: "compras",
    },
    {
      title: t('menu.faturamento'),
      url: "/faturamento",
      icon: Receipt,
      permission: "faturamento",
      submenu: [
        { title: "Dashboard", url: "/faturamento/dashboard", permission: "faturamento" },
        { title: language === 'en' ? "Billing" : "Faturamento", url: "/faturamento", permission: "faturamento" },
        { title: language === 'en' ? "Billed" : "Faturadas", url: "/faturamento/faturadas", permission: "faturamento" },
      ]
    },
    {
      title: t('menu.financeiro'),
      url: "/financeiro/dashboard",
      icon: CreditCard,
      permission: "financeiro",
      submenu: [
        { title: "Dashboard", url: "/financeiro/dashboard", permission: "financeiro_dashboard" },
        { title: t('menu.dre'), url: "/financeiro/dre", permission: "financeiro_dre" },
        { title: t('menu.dfc'), url: "/financeiro/dfc", permission: "financeiro_dfc" },
        { title: t('menu.metaGastos'), url: "/financeiro/meta-gastos", permission: "financeiro_metas" },
        ...(supportsBankSync(empresaAtual?.nome) ? [{ title: "Bank Feed", url: "/financeiro/bank-feed", permission: "financeiro_dfc" }] : []),
      ]
    },
  ];

  const filteredMenuItems = menuItems.filter(item => hasPermission(item.permission) && (item.permission !== 'faturamento' || hasFiscalBilling(empresaAtual?.nome)));

  return (
    <Sidebar className="border-r border-sidebar-border">
      <SidebarHeader className="p-6 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <img 
            src={fixzysLogo} 
            alt="FixZys Logo" 
            className="h-10 w-10 object-contain"
          />
          <div>
            <h2 className="text-lg font-semibold text-sidebar-foreground">FixZys</h2>
            <p className="text-sm text-sidebar-foreground/70">{t('menu.managementSystem')}</p>
          </div>
        </div>
      </SidebarHeader>
      
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{t('menu.managementSystem')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {filteredMenuItems.map((item) => {
                if (item.submenu) {
                  const basePath = item.submenu[0]?.url?.split('/')[1] || '';
                  const isGroupActive = location.pathname.startsWith(`/${basePath}`);
                  
                  return (
                    <Collapsible key={item.title} defaultOpen={isGroupActive}>
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <SidebarMenuButton isActive={isGroupActive}>
                            <item.icon className="h-4 w-4" />
                            <span>{item.title}</span>
                            <ChevronDown className="ml-auto h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                          </SidebarMenuButton>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {item.submenu
                              .filter((subItem: any) => hasPermission(subItem.permission))
                              .map((subItem: any) => (
                                <SidebarMenuSubItem key={subItem.url}>
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={location.pathname === subItem.url}
                                  >
                                    <button
                                      onClick={() => navigate(subItem.url)}
                                      className="w-full text-left"
                                    >
                                      {subItem.title}
                                    </button>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              ))}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                }

                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={location.pathname.startsWith(item.url)}
                      className="transition-smooth hover:bg-sidebar-accent"
                    >
                      <button
                        onClick={() => navigate(item.url)}
                        className="flex items-center gap-3 w-full text-left"
                      >
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </button>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {userRole === 'admin' && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname.startsWith('/admin/historico-acoes')}
                    className="transition-smooth hover:bg-sidebar-accent"
                  >
                    <button
                      onClick={() => navigate('/admin/historico-acoes')}
                      className="flex items-center gap-3 w-full text-left"
                    >
                      <History className="h-4 w-4" />
                      <span>{language === 'en' ? 'Action History' : companyUiText("Histórico de Ações")}</span>
                    </button>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      
      <SidebarFooter className="border-t border-sidebar-border">
        <div className="p-4">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-3 w-full p-2 rounded-lg hover:bg-sidebar-accent transition-smooth">
                <Building2 className="h-4 w-4 text-sidebar-foreground/70" />
                <div className="text-sm text-sidebar-foreground/70 flex-1 text-left">
                  <p className="font-medium truncate">{empresaAtual?.nome || (language === 'en' ? 'Your Company' : companyUiText("Sua Empresa"))}</p>
                  <p className="text-xs capitalize">{userRole || (language === 'en' ? 'ERP System' : companyUiText("Sistema ERP"))}</p>
                </div>
                <ChevronUp className="h-4 w-4 text-sidebar-foreground/70" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent 
              side="top" 
              align="start" 
              className="w-56 mb-2"
            >
              {hasPermission('cadastros') && (
                <DropdownMenuItem className="cursor-pointer" onClick={() => navigate('/cadastros')}>
                <Users className="mr-2 h-4 w-4" />
                <span>{t('menu.cadastros')}</span>
              </DropdownMenuItem>
              )}
              {hasPermission('admin_permissions') && (
                <DropdownMenuItem className="cursor-pointer" onClick={() => navigate('/admin/permissions')}>
                <Shield className="mr-2 h-4 w-4" />
                <span>{t('menu.permissoes')}</span>
              </DropdownMenuItem>
              )}
              <DropdownMenuItem className="cursor-pointer" onClick={() => navigate('/historico-lancamentos')}>
                <History className="mr-2 h-4 w-4" />
                <span>{language === 'en' ? 'Transaction History' : companyUiText("Histórico de Lançamentos")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem className="cursor-pointer" onClick={() => navigate('/configuracoes')}>
                <Settings className="mr-2 h-4 w-4" />
                <span>{t('menu.configuracoes')}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="cursor-pointer text-destructive" onClick={signOut}>
                <LogOut className="mr-2 h-4 w-4" />
                <span>{t('menu.sair')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}