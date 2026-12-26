import SettingsIcon from "@mui/icons-material/Settings";
import GroupIcon from "@mui/icons-material/Group";
import StorefrontIcon from "@mui/icons-material/Storefront";
import SummarizeIcon from "@mui/icons-material/Summarize";
import HomeIcon from "@mui/icons-material/Home";
import KeyIcon from "@mui/icons-material/Key";
import InventoryIcon from "@mui/icons-material/Inventory";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import SsidChartIcon from "@mui/icons-material/SsidChart";
import ManageHistoryIcon from "@mui/icons-material/ManageHistory";
import WorkHistoryIcon from "@mui/icons-material/WorkHistory";
import BuildIcon from "@mui/icons-material/Build";
import CasesIcon from "@mui/icons-material/Cases";
import BackupTableIcon from "@mui/icons-material/BackupTable";
import CalculateIcon from "@mui/icons-material/Calculate";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import BlockIcon from "@mui/icons-material/Block";
import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import HomePage from "../pages/HomePage";
import UsersPage from "../pages/configuracoes/cadastro/users/UsersPage";
import PermissionsPage from "../pages/configuracoes/permissions/PermissionsPage";
import type { JSX } from "react";
import RelatorioICMS from "../pages/fiscal/obrigacoes/RelatorioSPEDUpload";
import RelatorioSPEDAnalises from "../pages/fiscal/obrigacoes/RelatorioSPEDAnalises";
import SpedRulesConfigPage from "../pages/fiscal/obrigacoes/SpedRulesConfigPage";
import AnaliseEstoquePage from "../pages/estoque/analise/AnaliseEstoquePage";
import AnaliseEstoqueDiaPage from "../pages/estoque/analise/AnaliseEstoqueDiaPage";
import AnaliseEstoqueCustoMedioPage from "../pages/estoque/analise/AnaliseEstoqueCustoMedioPage";
import AnaliseEstoqueCustoMedioDiaPage from "../pages/estoque/analise/AnaliseEstoqueCustoMedioDiaPage";
import ConsumoPage from "../pages/estoque/consumo/ConsumoPage";
import DbScriptsPage from "../pages/configuracoes/acoes-agendadas/db-scripts/DbScriptsPage";
import DbScriptRunsPage from "../pages/configuracoes/acoes-agendadas/db-scripts/DbScriptRunsPage";
import ParametersPage from "../pages/configuracoes/parameters/ParametersPage";
import JobsPage from "../pages/configuracoes/acoes-agendadas/jobs/JobsPage";
import JobRunsPage from "../pages/configuracoes/acoes-agendadas/jobs/JobRunsPage";
import BackupGoogleDrivePage from "../pages/configuracoes/acoes-agendadas/backup-google-drive/BackupGoogleDrivePage";
import StorageFilesPage from "../pages/configuracoes/arquivos/StorageFilesPage";
import ResultadoDiarioPage from "../pages/administrativo/resultado-diario/ResultadoDiarioPage";
import GestaoaVistaPage from "../pages/administrativo/gestao-a-vista/GestaoaVistaPage";
import ConcContabPage from "../pages/contabil/conc-contab/ConcContabPage";
import RestriExcTop from "../pages/fiscal/restricoes-excecoes-top/RestriExcTop";
import ShelvesIcon from "@mui/icons-material/Shelves";
import AtualPratPage from "../pages/administrativo/rupturainterna/atualizarprateleiras/AtualPratPage";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import CostCenterTypesPage from "../pages/configuracoes/cadastro/cost-center-types/CostCenterTypesPage";
import StoresPage from "../pages/configuracoes/cadastro/stores/StoresPage";
import NotificationsIcon from "@mui/icons-material/Notifications";
import NotificationsPage from "../pages/configuracoes/notifications/NotificationsPage";
import VendaDiaDPage from "../pages/administrativo/venda-dia-d/VendaDiaDPage";
import CurvaAbcPage from "../pages/administrativo/curva-abc/CurvaAbcPage";
import OkrCompradoresPage from "../pages/administrativo/okr-compradores/OkrCompradoresPage";
import VendaDiariaCentroCustoPage from "../pages/administrativo/venda-diaria-centro-custo/VendaDiariaCentroCustoPage";
import ControleQuebrasPage from "../pages/administrativo/controle-quebras/ControleQuebrasPage";
import AndroidIcon from "@mui/icons-material/Android";
import DevicesIcon from "@mui/icons-material/Devices";
import TvIcon from "@mui/icons-material/Tv";
import PermMediaIcon from "@mui/icons-material/PermMedia";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import MobileReleasesPage from "../pages/configuracoes/mobile-releases/MobileReleasesPage";
import DisplayReleasesPage from "../pages/configuracoes/mobile-releases/DisplayReleasesPage";
import MobileSyncLogsPage from "../pages/configuracoes/mobile-sync-logs/MobileSyncLogsPage";
import MobileDevicesPage from "../pages/configuracoes/mobile-devices/MobileDevicesPage";
import MobileDeviceDetailsPage from "../pages/configuracoes/mobile-devices/MobileDeviceDetailsPage";
import DailyResultLineConfigPage from "../pages/configuracoes/cadastro/resultado-diario/DailyResultLineConfigPage";
import SpedAnalysisGroupsPage from "../pages/configuracoes/fiscal/sped-analysis-groups/SpedAnalysisGroupsPage";
import FluxoMensalPage from "../pages/financeiro/fluxo-mensal/FluxoMensalPage";
import FluxoRealPage from "../pages/financeiro/fluxo-real/FluxoRealPage";
import DisplaysPage from "../pages/configuracoes/displays/DisplaysPage";
import DisplayDetailsPage from "../pages/configuracoes/displays/DisplayDetailsPage";
import MediaPlaylistsPage from "../pages/configuracoes/display-media/MediaPlaylistsPage";
import MediaPlaylistEditorPage from "../pages/configuracoes/display-media/MediaPlaylistEditorPage";
import ProductListingsPage from "../pages/configuracoes/display-product-listings/ProductListingsPage";
import ProductListingEditorPage from "../pages/configuracoes/display-product-listings/ProductListingEditorPage";
import StorageIcon from "@mui/icons-material/Storage";
import DataDictionaryPage from "../pages/configuracoes/data-dictionary/DataDictionaryPage";
import AssessmentIcon from "@mui/icons-material/Assessment";
import ReportCatalogPage from "../features/report-builder/ReportCatalogPage";
import DashboardCatalogPage from "../features/dashboard-builder/DashboardCatalogPage";
import DashboardEditorPage from "../features/dashboard-builder/DashboardEditorPage";
import DashboardLauncherPage from "../features/dashboard-builder/DashboardView";
import ReportDesignerPage from "../features/report-builder/ReportDesignerPage";
import ReportLauncherPage from "../features/report-builder/ReportLauncherPage";
import ReportEmailSchedulesPage from "../features/report-builder/ReportEmailSchedulesPage";
import ForwardToInboxIcon from "@mui/icons-material/ForwardToInbox";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import IaMnsPage from "../pages/ia-mns/IaMnsPage";

export interface ProtectedRoute {
  menuKey?: string;
  path?: string;
  label: string;
  icon?: JSX.Element;
  element?: JSX.Element;
  keywords?: string[];
  requiredPermissions?: string[];
  showInSidebar?: boolean;
  children?: ProtectedRoute[];
}

export const protectedRoutes: ProtectedRoute[] = [
  {
    menuKey: "home",
    path: "/home",
    label: "Home",
    icon: <HomeIcon />,
    element: <HomePage />,
    showInSidebar: true,
  },
  {
    menuKey: "ia-mns",
    path: "/ia-mns",
    label: "IA-MNS",
    icon: <SmartToyIcon />,
    element: <IaMnsPage />,
    keywords: ["ia", "agente", "assistente", "inteligência artificial"],
    showInSidebar: true,
    requiredPermissions: ["ia-mns:acessar"],
  },
  {
    menuKey: "administrative",
    label: "Administrativo",
    icon: <CasesIcon />,
    showInSidebar: true,
    children: [
      {
        path: "/adm/resultadodiario",
        label: "Resultado Diário",
        icon: <BackupTableIcon />,
        element: <ResultadoDiarioPage />,
        showInSidebar: true,
        requiredPermissions: ["dre:consultar"],
      },
      {
        path: "/adm/gestaoavista",
        label: "Gestão a Vista",
        icon: <BackupTableIcon />,
        element: <GestaoaVistaPage />,
        showInSidebar: true,
        requiredPermissions: ["cost-center-comparative:consultar"],
      },
      {
        path: "/adm/venda-dia-d",
        label: "Venda Dia D",
        icon: <BackupTableIcon />,
        element: <VendaDiaDPage />,
        showInSidebar: true,
        requiredPermissions: ["venda-dia-d:consultar"],
      },
      {
        path: "/adm/curva-abc",
        label: "Curva ABC",
        icon: <BackupTableIcon />,
        element: <CurvaAbcPage />,
        showInSidebar: true,
        requiredPermissions: ["curva-abc:consultar"],
      },
      {
        path: "/adm/okr-compradores",
        label: "OKR de Compras",
        icon: <SsidChartIcon />,
        element: <OkrCompradoresPage />,
        showInSidebar: true,
        requiredPermissions: ["okr-compradores:consultar"],
        keywords: ["okr", "compras", "margem", "ruptura", "estoque"],
      },
      {
        path: "/adm/controle-quebras",
        label: "Controle de Quebras",
        icon: <BackupTableIcon />,
        element: <ControleQuebrasPage />,
        showInSidebar: true,
        requiredPermissions: ["controle-quebras:consultar"],
      },
      {
        path: "/adm/venda-diaria-centro-custo",
        label: "Venda diária por centro de custo",
        icon: <BackupTableIcon />,
        element: <VendaDiariaCentroCustoPage />,
        showInSidebar: true,
        requiredPermissions: ["venda-diaria-centro-custo:consultar"],
      },
      {
        menuKey: "administrative.rupture",
        label: "Ruptura Interna",
        showInSidebar: true,
        children: [
          {
            path: "/adm/rupturainterna/atualizarprateleiras",
            label: "Atualizar Prateleiras",
            icon: <ShelvesIcon />,
            showInSidebar: true,
            requiredPermissions: ["ruptura:atualizar-prateleira"],
            element: <AtualPratPage />,
          },
        ],
      },
    ],
  },
  {
    menuKey: "stock",
    label: "Estoque",
    icon: <InventoryIcon />,
    showInSidebar: true,
    children: [
      {
        path: "/estoque/consumo",
        label: "Consumo",
        icon: <RestaurantIcon />,
        showInSidebar: true,
        requiredPermissions: ["stock-consumption:consultar"],
        element: <ConsumoPage />,
      },
      {
        path: "/estoque/analises/mes",
        label: "Análises",
        icon: <SsidChartIcon />,
        showInSidebar: true,
        requiredPermissions: ["stock-analysis:consultar"],
        element: <AnaliseEstoquePage />,
      },
      {
        path: "/estoque/analises/dia",
        label: "Análise por dia",
        requiredPermissions: ["stock-analysis:consultar"],
        element: <AnaliseEstoqueDiaPage />,
        showInSidebar: false,
      },
      {
        path: "/estoque/analises/custo-medioxultimo/mes",
        label: "Dif. Custo Medio x Ultimo",
        icon: <SsidChartIcon />,
        showInSidebar: true,
        requiredPermissions: ["stock-analysis:consultar"],
        element: <AnaliseEstoqueCustoMedioPage />,
      },
      {
        path: "/estoque/analises/custo-medioxultimo/dia",
        label: "Dif. Custo Medio x Ultimo por dia",
        requiredPermissions: ["stock-analysis:consultar"],
        element: <AnaliseEstoqueCustoMedioDiaPage />,
        showInSidebar: false,
      },
    ],
  },
  {
    menuKey: "accounting",
    label: "Contábil",
    icon: <CalculateIcon />,
    showInSidebar: true,
    children: [
      {
        path: "/contabil/conc_contab",
        label: "Conciliações Contábeis",
        icon: <CompareArrowsIcon />,
        showInSidebar: true,
        element: <ConcContabPage />,
        requiredPermissions: ["accounting-reconc:consultar"],
      },
    ],
  },
  {
    menuKey: "financial",
    label: "Financeiro",
    icon: <AccountBalanceWalletIcon />,
    showInSidebar: true,
    children: [
      {
        path: "/financeiro/fluxo-mensal",
        label: "Fluxo Mensal",
        icon: <BackupTableIcon />,
        element: <FluxoMensalPage />,
        showInSidebar: true,
        requiredPermissions: ["fluxo-mensal:consultar"],
        keywords: ["fluxo de caixa", "financeiro", "mensal"],
      },
      {
        path: "/financeiro/fluxo-real",
        label: "Fluxo de Caixa Real",
        icon: <AccountBalanceWalletIcon />,
        element: <FluxoRealPage />,
        showInSidebar: true,
        requiredPermissions: ["fluxo-real:consultar"],
        keywords: ["financeiro", "realizado", "pagamentos", "recebimentos", "adiantamentos"],
      },
    ],
  },
  {
    menuKey: "fiscal",
    label: "Fiscal",
    icon: <SummarizeIcon />,
    showInSidebar: true,
    children: [
      {
        menuKey: "fiscal.obligations",
        label: "Obrigações Fiscais",
        showInSidebar: true,
        children: [
          {
            path: "/relatorio_sped/upload",
            label: "Rel. SPED",
            icon: <SummarizeIcon />,
            element: <RelatorioICMS />,
            requiredPermissions: ["sped:consultarRelatorioSPED"],
            showInSidebar: true,
          },
          {
            path: "/relatorio_sped/analises/:id",
            label: "Analises SPED",
            element: <RelatorioSPEDAnalises />,
            requiredPermissions: ["sped:consultarRelatorioSPED"],
            showInSidebar: false,
          },
        ],
      },
      {
        path: "/restricoesescecoestop",
        label: "Restrições/Exceções da TOP",
        showInSidebar: true,
        icon: <BlockIcon />,
        element: <RestriExcTop />,
        requiredPermissions: [
          "top-restrictions:consultar",
          "top-restrictions:editar",
        ],
      },
    ],
  },
  {
    menuKey: "settings",
    label: "Configurações",
    icon: <SettingsIcon />,
    showInSidebar: true,
    children: [
      {
        menuKey: "settings.registration",
        label: "Cadastro",
        showInSidebar: true,
        children: [
          {
            path: "/configuracoes/cadastro/usuarios",
            label: "Usuários",
            icon: <GroupIcon />,
            element: <UsersPage />,
            requiredPermissions: [
              "users:consultar",
              "users:incluir",
              "users:editar",
              "users:excluir",
            ],
            showInSidebar: true,
          },
          {
            path: "/configuracoes/cadastro/lojas",
            label: "Lojas",
            icon: <StorefrontIcon />,
            element: <StoresPage />,
            requiredPermissions: [
              "stores:consultar",
              "stores:incluir",
              "stores:editar",
              "stores:excluir",
            ],
            showInSidebar: true,
          },
          {
            path: "/configuracoes/cadastro/tipos-centro-custo",
            label: "Tipos de Centro de Custo",
            icon: <AccountTreeIcon />,
            element: <CostCenterTypesPage />,
            requiredPermissions: [
              "cost-center-types:consultar",
              "cost-center-types:incluir",
              "cost-center-types:editar",
              "cost-center-types:excluir",
            ],
            showInSidebar: true,
          },
          {
            path: "/configuracoes/cadastro/resultado-diario",
            label: "Parâmetros DRE",
            icon: <BackupTableIcon />,
            element: <DailyResultLineConfigPage />,
            requiredPermissions: ["dre:configurar-dre"],
            showInSidebar: true,
          },
        ],
      },
      {
        menuKey: "settings.fiscal",
        label: "Fiscal",
        showInSidebar: true,
        children: [
          {
            path: "/configuracoes/fiscal/grupos-analises-sped",
            label: "Grupos Análises SPED",
            icon: <SettingsIcon />,
            element: <SpedAnalysisGroupsPage />,
            requiredPermissions: ["sped:consultarRegras"],
            showInSidebar: true,
          },
          {
            path: "/relatorio_sped/configuracoes",
            label: "Config. SPED",
            icon: <SettingsIcon />,
            element: <SpedRulesConfigPage />,
            requiredPermissions: ["sped:consultarRegras"],
            showInSidebar: true,
          },
        ],
      },
      {
        menuKey: "settings.scheduled",
        label: "Ações Agendadas",
        showInSidebar: true,
        children: [
          {
            path: "/configuracoes/acoesagendadas/db-scripts",
            label: "Scripts BD",
            showInSidebar: true,
            icon: <ManageHistoryIcon />,
            element: <DbScriptsPage />,
            requiredPermissions: ["dbScripts:consultar"],
          },
          {
            path: "/configuracoes/acoesagendadas/db-scripts/:id/runs",
            label: "Log de Execuções Scripts de Banco de Dados",
            showInSidebar: false,
            element: <DbScriptRunsPage />,
            requiredPermissions: ["dbScripts:consultar"],
          },
          {
            path: "/configuracoes/acoesagendadas/jobs",
            label: "Jobs",
            showInSidebar: true,
            icon: <WorkHistoryIcon />,
            element: <JobsPage />,
            requiredPermissions: ["codeJobs:consultar"],
          },
          {
            path: "/configuracoes/acoesagendadas/relatorios-email",
            label: "Relatórios por e-mail",
            showInSidebar: true,
            icon: <ForwardToInboxIcon />,
            element: <ReportEmailSchedulesPage />,
            requiredPermissions: ["codeJobs:consultar"],
            keywords: ["relatorio", "email", "pdf", "agendamento"],
          },
          {
            path: "/configuracoes/acoesagendadas/backup-google-drive",
            label: "Backup Google Drive",
            showInSidebar: true,
            icon: <BackupTableIcon />,
            element: <BackupGoogleDrivePage />,
            requiredPermissions: ["dbScripts:consultar"],
          },
          {
            path: "/configuracoes/acoesagendadas/jobs/:id/runs",
            label: "Log de Execuções Jobs",
            showInSidebar: false,
            element: <JobRunsPage />,
            requiredPermissions: ["codeJobs:consultar"],
          },
        ],
      },
      {
        path: "/configuracoes/arquivos",
        label: "Arquivos",
        icon: <InventoryIcon />,
        element: <StorageFilesPage />,
        requiredPermissions: ["storage:consultar"],
        showInSidebar: true,
        keywords: ["arquivos", "upload", "download", "armazenamento", "espaco", "backup"],
      },
      {
        menuKey: "settings.mobile",
        label: "Mobile",
        showInSidebar: true,
        children: [
          {
            path: "/configuracoes/mobile/dispositivos",
            label: "Dispositivos Mobile",
            showInSidebar: true,
            icon: <DevicesIcon />,
            element: <MobileDevicesPage />,
            requiredPermissions: ["mobile-devices:consultar"],
            keywords: ["aparelhos", "instalacoes", "dispositivos mobile"],
          },
          {
            path: "/configuracoes/mobile/dispositivos/:id",
            label: "Detalhes do Dispositivo Mobile",
            showInSidebar: false,
            element: <MobileDeviceDetailsPage />,
            requiredPermissions: ["mobile-devices:consultar"],
          },
          {
            path: "/configuracoes/mobile/logs",
            label: "Logs Transmissao Mobile",
            showInSidebar: true,
            icon: <ManageHistoryIcon />,
            element: <MobileSyncLogsPage />,
            requiredPermissions: ["mobile-sync-logs:consultar"],
          },
          {
            path: "/configuracoes/mobile/releases",
            label: "Versoes Mobile",
            showInSidebar: true,
            icon: <AndroidIcon />,
            element: <MobileReleasesPage />,
            requiredPermissions: [
              "mobile-releases:consultar",
              "mobile-releases:publicar",
              "mobile-releases:baixar",
            ],
          },
        ],
      },
      {
        menuKey: "settings.displays",
        label: "Displays",
        showInSidebar: true,
        children: [
          {
            path: "/configuracoes/displays",
            label: "Dispositivos",
            showInSidebar: true,
            icon: <TvIcon />,
            element: <DisplaysPage />,
            requiredPermissions: ["displays:consultar"],
            keywords: ["televisao", "android tv", "google tv", "display"],
          },
          {
            path: "/configuracoes/displays/:id",
            label: "Configuração do Display",
            showInSidebar: false,
            element: <DisplayDetailsPage />,
            requiredPermissions: ["displays:consultar"],
          },
          {
            path: "/configuracoes/display-media/playlists",
            label: "Playlists de Mídia",
            showInSidebar: true,
            icon: <PermMediaIcon />,
            element: <MediaPlaylistsPage />,
            requiredPermissions: ["display-media:consultar"],
            keywords: ["playlist", "imagem", "video", "midia", "display"],
          },
          {
            path: "/configuracoes/display-media/playlists/nova",
            label: "Criar Playlist de Mídia",
            showInSidebar: false,
            element: <MediaPlaylistEditorPage />,
            requiredPermissions: ["display-media:gerenciar"],
          },
          {
            path: "/configuracoes/display-media/playlists/:id",
            label: "Editar Playlist de Mídia",
            showInSidebar: false,
            element: <MediaPlaylistEditorPage />,
            requiredPermissions: ["display-media:consultar"],
          },
          {
            path: "/configuracoes/display-product-listings",
            label: "Listagens de Produtos",
            showInSidebar: true,
            icon: <FormatListBulletedIcon />,
            element: <ProductListingsPage />,
            // A listagem faz parte do módulo Displays. Usuários que receberam
            // a permissão-base de consulta de Displays também devem enxergar
            // esta entrada; a permissão específica continua sendo aceita.
            requiredPermissions: [
              "display-product-listings:consultar",
              "displays:consultar",
            ],
            keywords: ["produtos", "listagem", "precos", "display"],
          },
          {
            path: "/configuracoes/display-product-listings/nova",
            label: "Criar Listagem de Produtos",
            showInSidebar: false,
            element: <ProductListingEditorPage />,
            requiredPermissions: [
              "display-product-listings:gerenciar",
              "displays:editar",
            ],
          },
          {
            path: "/configuracoes/display-product-listings/:id",
            label: "Editar Listagem de Produtos",
            showInSidebar: false,
            element: <ProductListingEditorPage />,
            requiredPermissions: [
              "display-product-listings:consultar",
              "displays:consultar",
            ],
          },
          {
            path: "/configuracoes/display/releases",
            label: "Versões do PDT Display",
            showInSidebar: true,
            icon: <AndroidIcon />,
            element: <DisplayReleasesPage />,
            requiredPermissions: [
              "display-releases:consultar",
              "display-releases:publicar",
              "display-releases:baixar",
            ],
            keywords: ["apk", "versao", "release", "display", "android tv"],
          },
        ],
      },
      {
        path: "/configuracoes/dicionario-de-dados",
        label: "Dicionário de Dados",
        showInSidebar: true,
        icon: <StorageIcon />,
        element: <DataDictionaryPage />,
        requiredPermissions: [
          "data-dictionary:consultar",
          "data-dictionary:manter",
        ],
        keywords: ["dicionario", "metadados", "tabelas", "views", "campos"],
      },
      {
        path: "/configuracoes/dashboards",
        label: "Construtor de Dashboards",
        showInSidebar: true,
        icon: <AssessmentIcon />,
        element: <DashboardCatalogPage />,
        requiredPermissions: ["dashboards:consultar", "dashboards:manter"],
        keywords: ["dashboard", "bi", "painel"],
      },
      {
        path: "/configuracoes/dashboards/:id/editor",
        label: "Editor de Dashboard",
        showInSidebar: false,
        element: <DashboardEditorPage />,
        requiredPermissions: ["dashboards:manter"],
      },
      {
        path: "/dashboards/run/:launcherId",
        label: "Executar Dashboard",
        showInSidebar: false,
        element: <DashboardLauncherPage />,
      },
      {
        menuKey: "settings.reports",
        label: "Relatórios",
        showInSidebar: true,
        icon: <AssessmentIcon />,
        keywords: ["report builder", "designer", "relatorios"],
        children: [
          {
            path: "/configuracoes/relatorios",
            label: "Gerenciar Relatórios",
            showInSidebar: true,
            icon: <AssessmentIcon />,
            element: <ReportCatalogPage />,
            requiredPermissions: ["reports:consultar", "reports:manter"],
          },
          {
            path: "/configuracoes/relatorios/:id/designer",
            label: "Designer de Relatório",
            showInSidebar: false,
            element: <ReportDesignerPage />,
            requiredPermissions: ["reports:manter"],
          },
          {
            path: "/reports/run/:launcherId",
            label: "Executar Relatório",
            showInSidebar: false,
            element: <ReportLauncherPage />,
          },
        ],
      },
      {
        path: "/configuracoes/permissoes",
        label: "Permissões",
        showInSidebar: true,
        icon: <KeyIcon />,
        element: <PermissionsPage />,
        requiredPermissions: ["permissions:consultar", "permissions:editar"],
      },
      {
        path: "/configuracoes/parametros",
        label: "Parâmetros",
        showInSidebar: true,
        icon: <BuildIcon />,
        element: <ParametersPage />,
        requiredPermissions: ["parameters:consultar", "parameters:editar"],
      },
      {
        path: "/configuracoes/notificacoes",
        label: "Notificações",
        showInSidebar: true,
        icon: <NotificationsIcon />,
        element: <NotificationsPage />,
      },
    ],
  },
];
