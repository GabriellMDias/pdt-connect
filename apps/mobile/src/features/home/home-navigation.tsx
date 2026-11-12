import {
  AntDesign,
  Entypo,
  Feather,
  FontAwesome,
  FontAwesome5,
  FontAwesome6,
  MaterialCommunityIcons,
  MaterialIcons,
} from "@expo/vector-icons";
import type { Href } from "expo-router";
import type {
  HomeFavoriteShortcut,
  HomeNavigationGroup,
  HomeNavigationItem,
} from "@/src/features/home/types";
import { STOCK_WRITE_OFFS } from "@/src/features/shared/stock-write-off/constants";

function createPlaceholderItem(
  key: string,
  legacyId: number,
  label: string,
  legacyRoute: string,
  legacyTable: string | null,
  renderIcon: HomeNavigationItem["renderIcon"],
): HomeNavigationItem {
  return {
    key,
    legacyId,
    label,
    description: "",
    legacyRoute,
    legacyTable,
    status: "placeholder",
    renderIcon,
    target: {
      type: "placeholder",
      title: label,
      description: "",
    },
  };
}

export const homeNavigationGroups: HomeNavigationGroup[] = [
  {
    id: 1,
    label: "Menu principal",
    renderIcon: (size, color) => (
      <Entypo color={color} name="home" size={size} />
    ),
    items: [],
  },
  {
    id: 2,
    label: "Administrativo",
    renderIcon: (size, color) => (
      <AntDesign color={color} name="folder-open" size={size} />
    ),
    items: [
      createPlaceholderItem(
        "cotacao-fornecedor",
        1,
        "Cotação fornecedor",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome color={color} name="industry" size={size} />
        ),
      ),
      createPlaceholderItem(
        "cotacao-cliente",
        2,
        "Cotação cliente",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome6 color={color} name="person" size={size} />
        ),
      ),
      createPlaceholderItem(
        "pedido",
        3,
        "Pedido",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome color={color} name="shopping-basket" size={size} />
        ),
      ),
      {
        key: "ruptura",
        legacyId: 5,
        label: "Ruptura",
        description:
          "Primeira feature operacional migrada para a arquitetura nova.",
        legacyRoute: "/administrativo/ruptura/transmissionScreen",
        legacyTable: "logruptura",
        status: "available",
        permissionCode: "ruptura:atualizar-prateleira",
        renderIcon: (size, color) => (
          <FontAwesome6 color={color} name="boxes-stacked" size={size} />
        ),
        target: {
          type: "route",
          href: "/rupture",
        },
      },
      createPlaceholderItem(
        "venda-pdv",
        6,
        "Venda PDV",
        "/developing",
        null,
        (size, color) => (
          <MaterialIcons color={color} name="local-grocery-store" size={size} />
        ),
      ),
      createPlaceholderItem(
        "venda-periodo",
        7,
        "Venda Período",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome6 color={color} name="calendar-check" size={size} />
        ),
      ),
      createPlaceholderItem(
        "analise-oferta",
        8,
        "Análise de oferta",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome5 color={color} name="search-dollar" size={size} />
        ),
      ),
      createPlaceholderItem(
        "administracao-preco",
        9,
        "Administração de preço",
        "/developing",
        null,
        (size, color) => (
          <MaterialIcons color={color} name="price-check" size={size} />
        ),
      ),
      createPlaceholderItem(
        "agenda-fornecedor",
        11,
        "Agenda fornecedor",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome6 color={color} name="calendar-alt" size={size} />
        ),
      ),
      createPlaceholderItem(
        "pedido-compras",
        12,
        "Pedido de compras",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome5 color={color} name="shopping-basket" size={size} />
        ),
      ),
    ],
  },
  {
    id: 3,
    label: "Estoque",
    renderIcon: (size, color) => (
      <FontAwesome5 color={color} name="boxes" size={size} />
    ),
    items: [
      {
        key: "balanco",
        legacyId: 13,
        label: "Balanço",
        description:
          "Rotina de balanço migrada com agrupamento por número, itens coletados e coleta dedicada.",
        legacyRoute: "/estoque/balanco/transmissionScreen",
        legacyTable: "logbalancoitem",
        status: "available",
        renderIcon: (size, color) => (
          <FontAwesome5 color={color} name="clipboard-list" size={size} />
        ),
        target: {
          type: "route",
          href: "/balanco" as Href,
        },
      },
      createPlaceholderItem(
        "cesta-basica",
        14,
        "Cesta básica",
        "/developing",
        null,
        (size, color) => <FontAwesome5 color={color} name="box" size={size} />,
      ),
      {
        key: "consumo",
        legacyId: 15,
        label: "Consumo",
        description:
          "Rotina de consumo migrada para a arquitetura offline-first do app novo.",
        legacyRoute: "/estoque/consumo/transmissionScreen",
        legacyTable: "logconsumo",
        status: "available",
        permissionCode: "stock-consumption:consultar",
        renderIcon: (size, color) => (
          <FontAwesome5 color={color} name="coffee" size={size} />
        ),
        target: {
          type: "route",
          href: "/consumo" as Href,
        },
      },
      {
        key: "perda",
        legacyId: 16,
        label: "Perda",
        description: "Coleta e transmissão de lançamentos de perda por loja.",
        legacyRoute: "/developing",
        legacyTable: null,
        status: "available",
        permissionCode: STOCK_WRITE_OFFS.loss.permission,
        renderIcon: (size, color) => (
          <FontAwesome6 color={color} name="arrow-trend-down" size={size} />
        ),
        target: { type: "route", href: "/perda" as Href },
      },
      {
        key: "producao",
        legacyId: 17,
        label: "Produção",
        description:
          "Rotina de produção migrada para a arquitetura offline-first do app novo.",
        legacyRoute: "/estoque/producao/transmissionScreen",
        legacyTable: "logproducao",
        status: "available",
        renderIcon: (size, color) => (
          <MaterialCommunityIcons color={color} name="blender" size={size} />
        ),
        target: {
          type: "route",
          href: "/producao" as Href,
        },
      },
      {
        key: "quebra",
        legacyId: 18,
        label: "Quebra",
        description: "Coleta e transmissão de lançamentos de quebra por loja.",
        legacyRoute: "/developing",
        legacyTable: null,
        status: "available",
        permissionCode: STOCK_WRITE_OFFS.breakage.permission,
        renderIcon: (size, color) => (
          <FontAwesome6 color={color} name="trash-can" size={size} />
        ),
        target: { type: "route", href: "/quebra" as Href },
      },
      createPlaceholderItem(
        "transferencia-interna",
        19,
        "Transferência interna",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome6 color={color} name="money-bill-transfer" size={size} />
        ),
      ),
      {
        key: "troca",
        legacyId: 20,
        label: "Troca",
        description:
          "Rotina de troca migrada para a arquitetura offline-first do app novo.",
        legacyRoute: "/estoque/troca/transmissionScreen",
        legacyTable: "logtroca",
        status: "available",
        renderIcon: (size, color) => (
          <Entypo color={color} name="cycle" size={size} />
        ),
        target: {
          type: "route",
          href: "/troca" as Href,
        },
      },
      createPlaceholderItem(
        "estoque-loja",
        21,
        "Estoque da loja",
        "/developing",
        null,
        (size, color) => (
          <MaterialIcons color={color} name="forklift" size={size} />
        ),
      ),
      createPlaceholderItem(
        "validade",
        22,
        "Validade",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons
            color={color}
            name="calendar-clock"
            size={size}
          />
        ),
      ),
    ],
  },
  {
    id: 4,
    label: "Financeiro",
    renderIcon: (size, color) => (
      <MaterialIcons color={color} name="attach-money" size={size} />
    ),
    items: [
      createPlaceholderItem(
        "contas-pagar",
        23,
        "Contas a pagar",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons
            color={color}
            name="trending-down"
            size={size}
          />
        ),
      ),
      createPlaceholderItem(
        "contas-receber",
        24,
        "Contas a receber",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons
            color={color}
            name="trending-up"
            size={size}
          />
        ),
      ),
    ],
  },
  {
    id: 5,
    label: "Nota Fiscal",
    renderIcon: (size, color) => (
      <MaterialCommunityIcons
        color={color}
        name="newspaper-variant-outline"
        size={size}
      />
    ),
    items: [
      {
        key: "conferencia-nf",
        legacyId: 25,
        label: "Conferência NF Entrada",
        description:
          "Estrutura inicial local da conferência de notas fiscais de entrada.",
        legacyRoute: "/developing",
        legacyTable: null,
        status: "available",
        renderIcon: (size, color) => (
          <MaterialIcons color={color} name="input" size={size} />
        ),
        target: {
          type: "route",
          href: "/entrada" as Href,
        },
      },
      {
        key: "saida",
        legacyId: 26,
        label: "Saída",
        description:
          "Estrutura inicial da conferência de notas fiscais de saída.",
        legacyRoute: "/developing",
        legacyTable: null,
        status: "available",
        renderIcon: (size, color) => (
          <AntDesign color={color} name="export" size={size} />
        ),
        target: {
          type: "route",
          href: "/saida" as Href,
        },
      },
      createPlaceholderItem(
        "despesa",
        27,
        "Despesa",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons color={color} name="cash-minus" size={size} />
        ),
      ),
      createPlaceholderItem(
        "bonificacao",
        28,
        "Bonificação",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons color={color} name="cash-plus" size={size} />
        ),
      ),
    ],
  },
  {
    id: 6,
    label: "Logística",
    renderIcon: (size, color) => (
      <FontAwesome6 color={color} name="truck-ramp-box" size={size} />
    ),
    items: [
      createPlaceholderItem(
        "reposicao",
        29,
        "Reposição",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons
            color={color}
            name="file-cabinet"
            size={size}
          />
        ),
      ),
      createPlaceholderItem(
        "controle-cargas",
        30,
        "Controle de cargas",
        "/developing",
        null,
        (size, color) => (
          <MaterialIcons color={color} name="pallet" size={size} />
        ),
      ),
    ],
  },
  {
    id: 7,
    label: "Utilitário",
    renderIcon: (size, color) => (
      <FontAwesome5 color={color} name="calculator" size={size} />
    ),
    items: [
      createPlaceholderItem(
        "emissor-etiqueta",
        31,
        "Emissor de etiqueta",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons color={color} name="printer" size={size} />
        ),
      ),
      createPlaceholderItem(
        "estoque-online",
        32,
        "Estoque online",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome6 color={color} name="boxes-stacked" size={size} />
        ),
      ),
      createPlaceholderItem(
        "consultar-preco",
        33,
        "Consultar preço",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome5 color={color} name="dollar-sign" size={size} />
        ),
      ),
      createPlaceholderItem(
        "ddv-minimo",
        34,
        "DDV Mínimo",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons
            color={color}
            name="calendar-today"
            size={size}
          />
        ),
      ),
      createPlaceholderItem(
        "vr-task",
        35,
        "VR Task",
        "/developing",
        null,
        (size, color) => (
          <FontAwesome5 color={color} name="tasks" size={size} />
        ),
      ),
    ],
  },
  {
    id: 8,
    label: "PDV",
    renderIcon: (size, color) => (
      <Feather color={color} name="monitor" size={size} />
    ),
    items: [
      createPlaceholderItem(
        "consistencia",
        36,
        "Consistência",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons
            color={color}
            name="basket-check"
            size={size}
          />
        ),
      ),
      createPlaceholderItem(
        "motivo-cancelamento",
        37,
        "Motivo de cancelamento",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons color={color} name="cancel" size={size} />
        ),
      ),
      createPlaceholderItem(
        "motivo-desconto",
        38,
        "Motivo de desconto",
        "/developing",
        null,
        (size, color) => (
          <MaterialCommunityIcons
            color={color}
            name="brightness-percent"
            size={size}
          />
        ),
      ),
    ],
  },
];

export const defaultFavoriteShortcuts: HomeFavoriteShortcut[] = [
  { key: "favorite-ruptura", label: "Ruptura", itemKey: "ruptura" },
  { key: "favorite-balanco", label: "Balanço", itemKey: "balanco" },
  { key: "favorite-consumo", label: "Consumo", itemKey: "consumo" },
  { key: "favorite-producao", label: "Produção", itemKey: "producao" },
  { key: "favorite-troca", label: "Troca", itemKey: "troca" },
];

export function getHomeNavigationGroupById(groupId: number) {
  return homeNavigationGroups.find((group) => group.id === groupId) ?? null;
}

export function getHomeNavigationItemByKey(itemKey: string) {
  for (const group of homeNavigationGroups) {
    const item = group.items.find((candidate) => candidate.key === itemKey);
    if (item) {
      return { group, item };
    }
  }

  return null;
}
