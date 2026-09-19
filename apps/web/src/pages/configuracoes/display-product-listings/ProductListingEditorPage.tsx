import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import PlaylistAddCheckIcon from "@mui/icons-material/PlaylistAddCheck";
import RefreshIcon from "@mui/icons-material/Refresh";
import SaveIcon from "@mui/icons-material/Save";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import Tag from "../../../components/Tag";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultCheckbox from "../../../components/inputs/DefaultCheckbox";
import DefaultInput from "../../../components/inputs/DefaultInput";
import StoreSelect from "../../../components/inputs/StoreSelect";
import { fieldLabelClass } from "../../../components/inputs/styles";
import ContentLoader from "../../../components/loading/ContentLoader";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import PaginationBar from "../../../components/table/PaginationBar";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../services/permission";
import { ValueEditor } from "../parameters/components/ValueEditors";
import { displayProductListingsApi } from "./api";
import MerchandisingTreeSelect from "./MerchandisingTreeSelect";
import ProductImageThumbnail from "./ProductImageThumbnail";
import type {
  ProductFilters,
  ProductListingStatus,
  ProductListingSummary,
  ProductSearchItem,
} from "./types";

const VIEW_PERMISSION = "display-product-listings:consultar";
const VIEW_PERMISSIONS = ["display-product-listings:consultar", "displays:consultar"];
const MANAGE_PERMISSION = "display-product-listings:gerenciar";
const MANAGE_PERMISSIONS = ["display-product-listings:gerenciar", "displays:editar"];
const LARGE_SELECTION_THRESHOLD = 100;

type GeneralForm = {
  storeId: number | null;
  description: string;
  status: ProductListingStatus;
};

type FilterForm = {
  productId: string;
  barcode: string;
  description: string;
  merchandisingPaths: string[];
};

const EMPTY_FILTERS: FilterForm = {
  productId: "",
  barcode: "",
  description: "",
  merchandisingPaths: [],
};

function formatCurrency(value: string | null) {
  if (value === null || value === "") return "—";
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(parsed);
}

function filtersForApi(
  form: FilterForm,
  listingId: string,
  storeId: number,
  page: number,
  pageSize: number,
  selectedOnly: boolean,
): ProductFilters {
  return {
    storeId,
    listingId,
    ...(form.productId ? { productId: Number(form.productId) } : {}),
    ...(form.barcode.trim() ? { barcode: form.barcode.trim() } : {}),
    ...(form.description.trim()
      ? { description: form.description.trim() }
      : {}),
    ...(form.merchandisingPaths.length
      ? { merchandisingPaths: form.merchandisingPaths }
      : {}),
    selectedOnly,
    page,
    pageSize,
  };
}

export default function ProductListingEditorPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { token, permissions, userId } = useAuth();
  const [listing, setListing] = useState<ProductListingSummary | null>(null);
  const [form, setForm] = useState<GeneralForm>({
    storeId: null,
    description: "",
    status: "ACTIVE",
  });
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [clearProductsOnStoreChange, setClearProductsOnStoreChange] =
    useState(false);
  const [pendingStoreId, setPendingStoreId] = useState<number | null>(null);

  const [draftFilters, setDraftFilters] = useState<FilterForm>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] =
    useState<FilterForm>(EMPTY_FILTERS);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [products, setProducts] = useState<ProductSearchItem[]>([]);
  const [productTotal, setProductTotal] = useState(0);
  const [productPage, setProductPage] = useState(1);
  const [productPageSize, setProductPageSize] = useState(20);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [mutationLoading, setMutationLoading] = useState(false);
  const [busyProductIds, setBusyProductIds] = useState<Set<number>>(new Set());
  const [confirmSelectAll, setConfirmSelectAll] = useState(false);
  const [imageAvailability, setImageAvailability] = useState<
    Record<number, boolean | undefined>
  >({});
  const searchControllerRef = useRef<AbortController | null>(null);
  const listingId = listing?.id;
  const listingStoreId = listing?.storeId;

  const permissionBag = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const canManage =
    userId === 0 || MANAGE_PERMISSIONS.some((code) => hasPermission(permissionBag, code));
  const storePermissionCode = hasPermission(permissionBag, MANAGE_PERMISSION)
    ? MANAGE_PERMISSION
    : hasPermission(permissionBag, "displays:editar")
      ? "displays:editar"
      : hasPermission(permissionBag, VIEW_PERMISSION)
        ? VIEW_PERMISSION
        : "displays:consultar";

  const loadSummary = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const response = await displayProductListingsApi.get(id, token, false);
      setListing(response);
      setForm({
        storeId: response.storeId,
        description: response.description,
        status: response.status,
      });
    } catch (loadError) {
      toast.error(
        loadError instanceof Error
          ? loadError.message
          : "Não foi possível carregar a listagem.",
      );
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const loadProducts = useCallback(async () => {
    if (!listingId || listingStoreId === undefined) return;
    searchControllerRef.current?.abort();
    const controller = new AbortController();
    searchControllerRef.current = controller;
    setProductsLoading(true);
    setProductsError(null);
    try {
      const response = await displayProductListingsApi.searchProducts(
        filtersForApi(
          appliedFilters,
          listingId,
          listingStoreId,
          productPage,
          productPageSize,
          selectedOnly,
        ),
        token,
        controller.signal,
      );
      setProducts(response.items);
      setProductTotal(response.total);
      const totalPages = Math.max(
        1,
        Math.ceil(response.total / response.pageSize),
      );
      if (productPage > totalPages) setProductPage(totalPages);
    } catch (loadError) {
      const current = loadError as { name?: string; message?: string };
      if (current.name !== "AbortError") {
        const message =
          current.message ?? "Não foi possível pesquisar os produtos.";
        setProductsError(message);
        setProducts([]);
        setProductTotal(0);
      }
    } finally {
      if (searchControllerRef.current === controller) setProductsLoading(false);
    }
  }, [
    appliedFilters,
    listingId,
    listingStoreId,
    productPage,
    productPageSize,
    selectedOnly,
    token,
  ]);

  useEffect(() => {
    void loadProducts();
    return () => searchControllerRef.current?.abort();
  }, [loadProducts]);

  function updateSelectedCount(delta: number) {
    setListing((current) =>
      current
        ? {
            ...current,
            productCount: Math.max(0, current.productCount + delta),
          }
        : current,
    );
  }

  async function save() {
    if (!form.storeId) {
      toast.error("Selecione uma loja.");
      return;
    }
    const description = form.description.trim();
    if (!description) {
      toast.error("Informe a descrição da listagem.");
      return;
    }
    setSaving(true);
    try {
      if (isNew) {
        const created = await displayProductListingsApi.create(
          { storeId: form.storeId, description, status: form.status },
          token,
        );
        toast.success("Listagem criada. Agora selecione os produtos.");
        navigate(`/configuracoes/display-product-listings/${created.id}`, {
          replace: true,
        });
        return;
      }
      if (!listing) return;
      const updated = await displayProductListingsApi.update(
        listing.id,
        {
          storeId: form.storeId,
          description,
          status: form.status,
          ...(form.storeId !== listing.storeId
            ? { clearProductsOnStoreChange }
            : {}),
        },
        token,
      );
      const storeChanged = updated.storeId !== listing.storeId;
      setListing(updated);
      setForm({
        storeId: updated.storeId,
        description: updated.description,
        status: updated.status,
      });
      setClearProductsOnStoreChange(false);
      if (storeChanged) {
        setDraftFilters(EMPTY_FILTERS);
        setAppliedFilters(EMPTY_FILTERS);
        setProductPage(1);
        setSelectedOnly(false);
      }
      toast.success(
        storeChanged
          ? "Listagem salva na nova loja; as seleções anteriores foram removidas."
          : "Listagem salva.",
      );
    } catch (saveError) {
      toast.error(
        saveError instanceof Error
          ? saveError.message
          : "Não foi possível salvar a listagem.",
      );
    } finally {
      setSaving(false);
    }
  }

  function requestStoreChange(storeId: number | null) {
    if (
      listing &&
      storeId !== null &&
      storeId !== listing.storeId &&
      listing.productCount > 0
    ) {
      setPendingStoreId(storeId);
      return;
    }
    setForm((current) => ({ ...current, storeId }));
    setClearProductsOnStoreChange(false);
    setDraftFilters((current) => ({ ...current, merchandisingPaths: [] }));
  }

  function applyFilters() {
    if (draftFilters.productId && !/^[1-9]\d*$/.test(draftFilters.productId)) {
      toast.error("O ID do produto deve ser um número inteiro positivo.");
      return;
    }
    if (draftFilters.barcode && !/^\d+$/.test(draftFilters.barcode.trim())) {
      toast.error("O código de barras deve conter somente números.");
      return;
    }
    setAppliedFilters({
      productId: draftFilters.productId.trim(),
      barcode: draftFilters.barcode.trim(),
      description: draftFilters.description.trim(),
      merchandisingPaths: [...draftFilters.merchandisingPaths],
    });
    setProductPage(1);
  }

  function clearFilters() {
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setProductPage(1);
  }

  async function toggleProduct(product: ProductSearchItem) {
    if (!listing || !canManage) return;
    setBusyProductIds((current) => new Set(current).add(product.idProduto));
    try {
      if (product.selected) {
        const response = await displayProductListingsApi.removeProducts(
          listing.id,
          [product.idProduto],
          token,
        );
        updateSelectedCount(-response.removed);
        setProducts((current) =>
          current.map((item) =>
            item.idProduto === product.idProduto
              ? { ...item, selected: false, highlight: false }
              : item,
          ),
        );
        if (selectedOnly) await loadProducts();
      } else {
        const response = await displayProductListingsApi.addProducts(
          listing.id,
          [product.idProduto],
          token,
        );
        updateSelectedCount(response.added);
        setProducts((current) =>
          current.map((item) =>
            item.idProduto === product.idProduto
              ? { ...item, selected: true }
              : item,
          ),
        );
      }
    } catch (mutationError) {
      toast.error(
        mutationError instanceof Error
          ? mutationError.message
          : "Não foi possível alterar a seleção.",
      );
    } finally {
      setBusyProductIds((current) => {
        const next = new Set(current);
        next.delete(product.idProduto);
        return next;
      });
    }
  }

  async function selectCurrentPage(selected: boolean) {
    if (!listing) return;
    const productIds = products
      .filter((product) => product.selected !== selected)
      .map((product) => product.idProduto);
    if (productIds.length === 0) {
      toast.info(
        selected
          ? "A página já está selecionada."
          : "A página não possui seleções.",
      );
      return;
    }
    setMutationLoading(true);
    try {
      if (selected) {
        const response = await displayProductListingsApi.addProducts(
          listing.id,
          productIds,
          token,
        );
        updateSelectedCount(response.added);
        toast.success(
          `${response.added} produto(s) selecionado(s) nesta página.`,
        );
      } else {
        const response = await displayProductListingsApi.removeProducts(
          listing.id,
          productIds,
          token,
        );
        updateSelectedCount(-response.removed);
        toast.success(
          `${response.removed} produto(s) removido(s) desta página.`,
        );
      }
      await loadProducts();
    } catch (mutationError) {
      toast.error(
        mutationError instanceof Error
          ? mutationError.message
          : "Não foi possível atualizar a página.",
      );
    } finally {
      setMutationLoading(false);
    }
  }

  async function selectAllFiltered() {
    if (!listing) return;
    setMutationLoading(true);
    try {
      const filters = filtersForApi(
        appliedFilters,
        listing.id,
        listing.storeId,
        1,
        productPageSize,
        false,
      );
      const response = await displayProductListingsApi.selectFiltered(
        listing.id,
        {
          storeId: filters.storeId,
          ...(filters.productId !== undefined
            ? { productId: filters.productId }
            : {}),
          ...(filters.barcode ? { barcode: filters.barcode } : {}),
          ...(filters.description ? { description: filters.description } : {}),
          ...(filters.merchandisingPaths
            ? { merchandisingPaths: filters.merchandisingPaths }
            : {}),
        },
        token,
      );
      updateSelectedCount(response.added);
      toast.success(
        `${response.added} produto(s) adicionado(s); ${response.alreadySelected} já estavam selecionados.`,
      );
      setConfirmSelectAll(false);
      await loadProducts();
    } catch (mutationError) {
      toast.error(
        mutationError instanceof Error
          ? mutationError.message
          : "Não foi possível selecionar todos os resultados.",
      );
    } finally {
      setMutationLoading(false);
    }
  }

  async function toggleHighlight(
    product: ProductSearchItem,
    highlight: boolean,
  ) {
    if (!listing || !product.selected) return;
    setBusyProductIds((current) => new Set(current).add(product.idProduto));
    try {
      await displayProductListingsApi.updateHighlight(
        listing.id,
        product.idProduto,
        highlight,
        token,
      );
      setProducts((current) =>
        current.map((item) =>
          item.idProduto === product.idProduto ? { ...item, highlight } : item,
        ),
      );
    } catch (mutationError) {
      toast.error(
        mutationError instanceof Error
          ? mutationError.message
          : "Não foi possível alterar o destaque.",
      );
    } finally {
      setBusyProductIds((current) => {
        const next = new Set(current);
        next.delete(product.idProduto);
        return next;
      });
    }
  }

  const handleImageAvailability = useCallback(
    (productId: number, available: boolean | null) => {
      setImageAvailability((current) => {
        const nextValue = available === null ? undefined : available;
        if (current[productId] === nextValue) return current;
        return { ...current, [productId]: nextValue };
      });
    },
    [],
  );

  const storeChangePending = Boolean(
    listing && form.storeId !== null && form.storeId !== listing.storeId,
  );

  const columns: Column<ProductSearchItem>[] = [
    {
      key: "selected",
      header: "Selecionado",
      width: 115,
      align: "center",
      cell: (row) => (
        <DefaultCheckbox
          aria-label={`${row.selected ? "Remover" : "Selecionar"} produto ${row.idProduto}`}
          checked={row.selected}
          disabled={
            !canManage ||
            storeChangePending ||
            mutationLoading ||
            productsLoading ||
            busyProductIds.has(row.idProduto)
          }
          onChange={() => void toggleProduct(row)}
        />
      ),
    },
    {
      key: "idProduto",
      header: "ID",
      width: 95,
      field: "idProduto",
      cell: (row) => <span className="font-mono">{row.idProduto}</span>,
    },
    {
      key: "description",
      header: "Descrição Loja Virtual",
      width: 330,
      overflow: "wrap",
      cell: (row) => (
        <div>
          <p className="font-semibold">
            {row.descricaoLojaVirtual || row.descricaoCompleta}
          </p>
        </div>
      ),
    },
    {
      key: "codigoBarras",
      header: "Código de Barras",
      width: 175,
      cell: (row) => (
        <span className="font-mono text-xs">{row.codigoBarras}</span>
      ),
    },
    {
      key: "precoNormal",
      header: "Preço Normal",
      width: 135,
      align: "right",
      cell: (row) => formatCurrency(row.precoNormal),
    },
    {
      key: "precoOferta",
      header: "Preço Oferta",
      width: 135,
      align: "right",
      cell: (row) => formatCurrency(row.precoOferta),
    },
    {
      key: "precoConnect",
      header: "Preço Connect",
      width: 140,
      align: "right",
      cell: (row) => formatCurrency(row.precoConnect),
    },
    {
      key: "highlight",
      header: "Destaque",
      width: 170,
      cell: (row) => {
        const imageState = imageAvailability[row.idProduto];
        return (
          <div
            className="flex flex-col items-start gap-1"
            title={imageState === false ? "Produto sem imagem" : undefined}
          >
            <ValueEditor
              type="BOOL"
              value={imageState === false ? false : row.highlight}
              ariaLabel={`Destaque do produto ${row.idProduto}`}
              disabled={
                !canManage ||
                storeChangePending ||
                !row.selected ||
                imageState !== true ||
                mutationLoading ||
                productsLoading ||
                busyProductIds.has(row.idProduto)
              }
              onChange={(value) => void toggleHighlight(row, Boolean(value))}
            />
            {imageState === false ? (
              <span className="text-xs text-amber-700 dark:text-amber-300">
                Produto sem imagem
              </span>
            ) : imageState === undefined && row.selected ? (
              <span className="text-xs text-neutral-400">
                Verificando imagem...
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "image",
      header: "Imagem",
      width: 120,
      align: "center",
      cell: (row) =>
        listing ? (
          <ProductImageThumbnail
            listingId={listing.id}
            productId={row.idProduto}
            productName={row.descricaoLojaVirtual || row.descricaoCompleta}
            onAvailabilityChange={(available) =>
              handleImageAvailability(row.idProduto, available)
            }
          />
        ) : null,
    },
  ];

  const content = (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <ContentLoader open={loading} label="Carregando listagem..." />

      <section className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white/95 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
            onClick={() => navigate("/configuracoes/display-product-listings")}
            aria-label="Voltar para Listagens de Produtos"
          >
            <ArrowBackIcon fontSize="small" />
          </button>
          <div>
            <h1 className="text-lg font-semibold">
              {isNew
                ? "Nova Listagem de Produtos"
                : listing?.description || "Listagem de Produtos"}
            </h1>
            {!isNew && (
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                Produtos selecionados: {listing?.productCount ?? 0}
              </p>
            )}
          </div>
        </div>
        {canManage ? (
          <DefaultButton
            type="button"
            iconLeft={<SaveIcon fontSize="small" />}
            disabled={saving || loading}
            onClick={() => void save()}
          >
            {saving ? "Salvando..." : "Salvar"}
          </DefaultButton>
        ) : null}
      </section>

      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <div className="mb-5 border-b border-neutral-200 pb-3 dark:border-neutral-700">
          <h2 className="font-semibold">Informações gerais</h2>
        </div>
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr_auto] lg:items-end">
          <div>
            <label className={fieldLabelClass}>Loja *</label>
            <StoreSelect
              value={form.storeId}
              onChange={requestStoreChange}
              permissionCode={canManage ? storePermissionCode : VIEW_PERMISSION}
              onlyActive
              autoSelectIfSingle
              syncUrl={false}
              disabled={!canManage}
            />
          </div>
          <DefaultInput
            label="Descrição *"
            value={form.description}
            maxLength={200}
            disabled={!canManage}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />
          <div>
            <label className={fieldLabelClass}>Situação</label>
            <ValueEditor
              type="BOOL"
              value={form.status === "ACTIVE"}
              disabled={!canManage}
              ariaLabel="Situação da listagem"
              onChange={(value) =>
                setForm((current) => ({
                  ...current,
                  status: value ? "ACTIVE" : "INACTIVE",
                }))
              }
            />
          </div>
        </div>
        {storeChangePending ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            A troca de loja está pendente. Ao salvar, todos os produtos
            selecionados na loja anterior serão removidos.
          </div>
        ) : null}
      </section>

      {listing ? (
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
          <div className="mb-5 flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700">
            <div>
              <h2 className="font-semibold">Seleção de produtos</h2>
            </div>
            <Tag className="border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              Produtos selecionados: {listing.productCount}
            </Tag>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <DefaultInput
              label="ID do produto"
              inputMode="numeric"
              value={draftFilters.productId}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  productId: event.target.value,
                }))
              }
            />
            <DefaultInput
              label="Código de barras"
              inputMode="numeric"
              value={draftFilters.barcode}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  barcode: event.target.value,
                }))
              }
            />
            <DefaultInput
              label="Descrição"
              value={draftFilters.description}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
            <div>
              <label className={fieldLabelClass}>Mercadológico</label>
              <MerchandisingTreeSelect
                storeId={listing.storeId}
                value={draftFilters.merchandisingPaths}
                onChange={(merchandisingPaths) =>
                  setDraftFilters((current) => ({
                    ...current,
                    merchandisingPaths,
                  }))
                }
                disabled={storeChangePending}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <DefaultButton
              type="button"
              iconLeft={<FilterAltIcon fontSize="small" />}
              disabled={productsLoading || storeChangePending}
              onClick={applyFilters}
            >
              Filtrar
            </DefaultButton>
            <DefaultButton
              type="button"
              variant="secondary"
              className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
              disabled={productsLoading}
              onClick={clearFilters}
            >
              Limpar filtros
            </DefaultButton>
            <DefaultButton
              type="button"
              variant="secondary"
              className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
              iconLeft={<RefreshIcon fontSize="small" />}
              disabled={productsLoading}
              onClick={() => void loadProducts()}
            >
              Atualizar
            </DefaultButton>
            <button
              type="button"
              className={`ml-auto cursor-pointer rounded-lg border px-3 py-2 text-sm font-semibold ${
                selectedOnly
                  ? "border-pilar-green bg-pilar-green/10 text-pilar-green"
                  : "border-neutral-300 text-neutral-700 dark:border-neutral-600 dark:text-neutral-200"
              }`}
              onClick={() => {
                setSelectedOnly((current) => !current);
                setProductPage(1);
              }}
            >
              {selectedOnly ? "Exibindo selecionados" : "Produtos selecionados"}
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-700 dark:bg-neutral-900/35">
            <DefaultButton
              type="button"
              variant="secondary"
              className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
              disabled={
                !canManage ||
                storeChangePending ||
                mutationLoading ||
                productsLoading ||
                products.length === 0
              }
              onClick={() => void selectCurrentPage(true)}
            >
              Selecionar página atual
            </DefaultButton>
            <DefaultButton
              type="button"
              variant="secondary"
              className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
              disabled={
                !canManage ||
                storeChangePending ||
                mutationLoading ||
                productsLoading ||
                products.length === 0
              }
              onClick={() => void selectCurrentPage(false)}
            >
              Desmarcar página atual
            </DefaultButton>
            {!selectedOnly ? (
              <DefaultButton
                type="button"
                iconLeft={<PlaylistAddCheckIcon fontSize="small" />}
                disabled={
                  !canManage ||
                  storeChangePending ||
                  mutationLoading ||
                  productsLoading ||
                  productTotal === 0
                }
                onClick={() => setConfirmSelectAll(true)}
              >
                Selecionar todos os {productTotal} resultados filtrados
              </DefaultButton>
            ) : null}
          </div>

          <div className="relative mt-4 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-700">
            <SimpleTable
              columns={columns}
              data={products}
              loading={productsLoading && products.length === 0}
              emptyMessage={
                productsError ??
                (selectedOnly
                  ? "Nenhum produto selecionado encontrado."
                  : "Nenhum produto encontrado.")
              }
              getRowKey={(row) => row.idProduto}
              stickyHeader
              wrapperClassName="h-[clamp(360px,60vh,620px)] overflow-auto bg-white dark:bg-pilar-default-bg-dark"
              tableClassName="min-w-[1500px] w-full border-collapse text-left text-sm"
              headerWrapperClassName="bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
              rowClassName={(row) =>
                row.selected
                  ? "bg-emerald-50/40 text-neutral-700 dark:bg-emerald-500/5 dark:text-neutral-100"
                  : "text-neutral-700 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800/60"
              }
            />
            {productsLoading && products.length > 0 ? (
              <div
                className="pointer-events-none absolute right-3 top-3 z-30 rounded-full border border-neutral-200 bg-white/90 px-3 py-1 text-xs font-medium text-neutral-600 shadow-sm backdrop-blur-sm dark:border-neutral-700 dark:bg-neutral-900/90 dark:text-neutral-300"
                role="status"
                aria-live="polite"
              >
                Atualizando...
              </div>
            ) : null}
          </div>

          <PaginationBar
            className="mt-2"
            total={productTotal}
            page={productPage}
            pageSize={productPageSize}
            loading={productsLoading}
            pageSizeOptions={[10, 20, 50, 100]}
            onPageChange={setProductPage}
            onPageSizeChange={(nextSize) => {
              setProductPageSize(nextSize);
              setProductPage(1);
            }}
          />
        </section>
      ) : null}

      <ConfirmModal
        open={pendingStoreId !== null}
        title="Trocar a loja da listagem?"
        message={`Esta listagem possui ${listing?.productCount ?? 0} produto(s). Ao salvar a nova loja, todas as seleções atuais serão removidas porque disponibilidade e preços dependem da loja.`}
        confirmLabel="Trocar e limpar ao salvar"
        confirmTone="danger"
        onCancel={() => setPendingStoreId(null)}
        onConfirm={() => {
          setForm((current) => ({ ...current, storeId: pendingStoreId }));
          setClearProductsOnStoreChange(true);
          setDraftFilters(EMPTY_FILTERS);
          setPendingStoreId(null);
        }}
      />

      <ConfirmModal
        open={confirmSelectAll}
        title="Selecionar todos os resultados filtrados?"
        message={`Esta ação selecionará os ${productTotal} produtos que correspondem aos filtros atuais, em todas as páginas.${
          productTotal >= LARGE_SELECTION_THRESHOLD
            ? " Esta é uma seleção grande e pode levar alguns instantes."
            : ""
        }\n\nIsso é diferente de selecionar somente a página atual.`}
        confirmLabel={`Selecionar ${productTotal} produtos`}
        loading={mutationLoading}
        onCancel={() => setConfirmSelectAll(false)}
        onConfirm={() => void selectAllFiltered()}
      />
    </div>
  );

  return (
    <Layout
      title={isNew ? "Nova Listagem de Produtos" : "Listagem de Produtos"}
    >
      {userId === 0 ? (
        content
      ) : (
        <PermissionGate required={isNew ? MANAGE_PERMISSIONS : VIEW_PERMISSIONS}>
          {content}
        </PermissionGate>
      )}
    </Layout>
  );
}
