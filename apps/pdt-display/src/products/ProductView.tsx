import { Image, StyleSheet, Text, View } from "react-native";

import type {
  DisplayConfiguration,
  DisplayWeatherState,
} from "../display/types";
import { weatherSymbol } from "../weather/display-weather";
import { ProductFooterMarquee } from "./ProductFooterMarquee";
import {
  formatBrazilianPrice,
  highlightPresentation,
  productName,
  PRODUCT_PAGE_SIZE,
  tablePricePresentation,
  type DisplayProduct,
  type ProductPage,
} from "./product-view-domain";
import {
  buildProductViewPresentation,
  type ProductViewTheme,
} from "./product-theme";
import { productThemeHeaderImage } from "./product-theme-assets";
import type { useActiveProductView } from "./use-active-product-view";

type ActiveProductView = ReturnType<typeof useActiveProductView>;

export function ProductView({
  configuration,
  weather,
  products,
}: {
  configuration: DisplayConfiguration;
  weather: DisplayWeatherState;
  products: ActiveProductView;
}) {
  const presentation = buildProductViewPresentation(configuration);
  const { theme, verticalLayout: vertical } = presentation;

  return (
    <View
      testID="product-view"
      style={[styles.root, { backgroundColor: theme.background }]}
    >
      <ProductHeader
        locationCityName={configuration.locationCityName}
        weather={weather}
        showLogo={presentation.showLogo}
        theme={theme}
        vertical={vertical}
      />

      <View style={[styles.main, vertical && styles.mainVertical]}>
        {products.page ? (
          <>
            <ProductTable
              page={products.page}
              theme={theme}
              vertical={vertical}
            />
            {products.highlight ? (
              <HighlightCard
                key={`${products.listing?.id}:${products.highlight.idProduto}:${products.highlight.imghash}`}
                product={products.highlight}
                theme={theme}
                vertical={vertical}
                onImageError={() =>
                  products.rejectHighlightImage(products.highlight!)
                }
              />
            ) : null}
          </>
        ) : (
          <View
            style={[
              styles.emptyProducts,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text
              style={[styles.emptyProductsTitle, { color: theme.primaryText }]}
            >
              Nenhuma Listagem de Produtos disponível
            </Text>
            <Text
              style={[styles.emptyProductsText, { color: theme.secondaryText }]}
            >
              Aguardando uma Listagem ativa na programação deste Display.
            </Text>
          </View>
        )}
      </View>

      <View style={[styles.footer, { backgroundColor: theme.footer }]}>
        <View
          style={[styles.footerAccent, { backgroundColor: theme.headerAccent }]}
        />
        <ProductFooterMarquee
          color={theme.footerText}
          text={presentation.footerText}
        />
      </View>
    </View>
  );
}

function ProductHeader({
  locationCityName,
  weather,
  showLogo,
  theme,
  vertical,
}: {
  locationCityName: string | null;
  weather: DisplayWeatherState;
  showLogo: boolean;
  theme: ProductViewTheme;
  vertical: boolean;
}) {
  const location = locationCityName?.trim() || "Sua cidade";
  return (
    <View
      style={[
        styles.header,
        vertical && styles.headerVertical,
        { backgroundColor: theme.header },
      ]}
    >
      <Image
        source={productThemeHeaderImage(theme.headerImage)}
        style={styles.headerPhoto}
        resizeMode="cover"
      />
      <View
        pointerEvents="none"
        style={[styles.headerTone, { backgroundColor: theme.header }]}
      />
      <View
        pointerEvents="none"
        style={[styles.headerScrimStrong, { backgroundColor: theme.header }]}
      />
      <View
        pointerEvents="none"
        style={[styles.headerScrimMedium, { backgroundColor: theme.header }]}
      />
      <View
        pointerEvents="none"
        style={[styles.headerScrimSoft, { backgroundColor: theme.header }]}
      />
      <View
        pointerEvents="none"
        style={[styles.headerAccent, { backgroundColor: theme.headerAccent }]}
      />

      <View style={styles.headerCopy}>
        <Text
          style={[
            styles.headerTitle,
            vertical && styles.headerTitleVertical,
            { color: theme.headerText },
          ]}
        >
          {theme.title}
        </Text>
      </View>

      <View
        style={[styles.headerRight, vertical && styles.headerRightVertical]}
      >
        <View style={styles.weatherPanel}>
          {weather.weather ? (
            <View style={styles.weatherIconBox}>
              <Text style={[styles.weatherIcon, { color: theme.headerText }]}>
                {weatherSymbol(weather.weather)}
              </Text>
            </View>
          ) : null}
          {weather.weather ? (
            <Text
              style={[
                styles.weatherTemperature,
                vertical && styles.weatherTemperatureVertical,
                { color: theme.headerText },
              ]}
            >
              {Math.round(weather.weather.temperatureC)}°
            </Text>
          ) : null}
          <View style={styles.weatherCopy}>
            <Text
              style={[styles.weatherLocation, { color: theme.headerText }]}
              numberOfLines={1}
            >
              {weather.weather?.city || location}
            </Text>
            <Text
              style={[styles.weatherMeta, { color: theme.headerText }]}
              numberOfLines={1}
            >
              {weather.weather
                ? weather.weather.condition
                : "CLIMA INDISPONÍVEL"}
            </Text>
          </View>
        </View>

        {showLogo ? (
          <View style={styles.logoBox}>
            <Image
              source={require("../../assets/tv-icon.png")}
              style={[styles.logo, vertical && styles.logoVertical]}
              resizeMode="contain"
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ProductTable({
  page,
  theme,
  vertical,
}: {
  page: ProductPage;
  theme: ProductViewTheme;
  vertical: boolean;
}) {
  const slots = Array.from(
    { length: PRODUCT_PAGE_SIZE },
    (_, index) => page.products[index] ?? null,
  );
  return (
    <View
      style={[
        styles.productTable,
        vertical && styles.productTableVertical,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={[styles.tableHeader, { borderColor: theme.border }]}>
        <View style={styles.productColumn}>
          <Text
            style={[styles.listingTitle, { color: theme.primaryText }]}
            numberOfLines={2}
          >
            {page.listingDescription.toUpperCase()}
          </Text>
          <Text style={[styles.pageIndicator, { color: theme.secondaryText }]}>
            PÁGINA {page.pageNumber} DE {page.totalPages}
          </Text>
        </View>
        <Text
          style={[
            styles.priceColumn,
            styles.headerCell,
            { color: theme.secondaryText },
          ]}
        >
          PREÇO (R$)
        </Text>
        {page.showConnectColumn ? (
          <Text
            style={[
              styles.connectColumn,
              styles.headerCell,
              { color: theme.secondaryText },
            ]}
          >
            APP (R$)
          </Text>
        ) : null}
      </View>

      <View style={styles.productRows}>
        {slots.map((product, index) => (
          <View
            key={product?.idProduto ?? `empty-${index}`}
            style={[
              styles.productRow,
              {
                backgroundColor:
                  index % 2 === 0 ? theme.surfaceAlternate : theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            {product ? (
              <>
                <Text
                  style={[
                    styles.productColumn,
                    styles.productName,
                    { color: theme.primaryText },
                  ]}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {productName(product)}
                </Text>
                <ProductPrice product={product} theme={theme} />
                {page.showConnectColumn ? (
                  <ConnectPrice product={product} theme={theme} />
                ) : null}
              </>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function ProductPrice({
  product,
  theme,
}: {
  product: DisplayProduct;
  theme: ProductViewTheme;
}) {
  const presentation = tablePricePresentation(product);
  if (presentation.offer !== null) {
    return (
      <View style={[styles.priceColumn, styles.offerPrices]}>
        <Text style={[styles.originalPrice, { color: theme.secondaryText }]}>
          {formatBrazilianPrice(presentation.normal)}
        </Text>
        <Text style={[styles.offerPrice, { color: theme.accent }]}>
          {formatBrazilianPrice(presentation.offer)}
        </Text>
      </View>
    );
  }
  return (
    <Text
      style={[styles.priceColumn, styles.price, { color: theme.primaryText }]}
    >
      {formatBrazilianPrice(presentation.normal)}
    </Text>
  );
}

function ConnectPrice({
  product,
  theme,
}: {
  product: DisplayProduct;
  theme: ProductViewTheme;
}) {
  if (product.precoConnect === null) {
    return (
      <Text
        style={[
          styles.connectColumn,
          styles.noConnect,
          { color: theme.secondaryText },
        ]}
      >
        -
      </Text>
    );
  }
  return (
    <View style={[styles.connectColumn, styles.connectPriceRow]}>
      <View style={[styles.phoneIcon, { borderColor: theme.accent }]}>
        <Text style={[styles.phonePercent, { color: theme.accent }]}>%</Text>
        <View style={[styles.phoneButton, { backgroundColor: theme.accent }]} />
      </View>
      <Text style={[styles.connectPrice, { color: theme.accent }]}>
        {formatBrazilianPrice(product.precoConnect)}
      </Text>
    </View>
  );
}

function HighlightCard({
  product,
  theme,
  vertical,
  onImageError,
}: {
  product: DisplayProduct;
  theme: ProductViewTheme;
  vertical: boolean;
  onImageError: () => void;
}) {
  const presentation = highlightPresentation(product);
  return (
    <View
      style={[
        styles.highlight,
        vertical && styles.highlightVertical,
        { backgroundColor: theme.surface, borderColor: theme.accent },
      ]}
    >
      <View style={[styles.highlightBadge, { backgroundColor: theme.surface }]}>
        {presentation.lines.map((line) => (
          <Text
            key={line}
            style={[styles.highlightBadgeText, { color: theme.accent }]}
          >
            {line}
          </Text>
        ))}
      </View>
      <Text
        style={[styles.highlightName, { color: theme.primaryText }]}
        numberOfLines={3}
      >
        {productName(product)}
      </Text>
      <View style={styles.highlightImageBox}>
        <Image
          source={{ uri: product.localImagePath! }}
          style={styles.highlightImage}
          resizeMode="contain"
          onError={onImageError}
        />
      </View>
      <View style={[styles.highlightPrice, { backgroundColor: theme.accent }]}>
        <Text style={styles.highlightCurrency}>R$</Text>
        <Text style={styles.highlightPriceText}>
          {formatBrazilianPrice(presentation.price)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden" },
  header: {
    height: 96,
    minHeight: 96,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    overflow: "hidden",
    paddingHorizontal: 30,
    paddingVertical: 7,
  },
  headerVertical: {
    height: 132,
    minHeight: 132,
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  headerPhoto: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: "100%",
    height: "100%",
  },
  headerTone: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.14,
  },
  headerScrimStrong: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    width: "44%",
    opacity: 0.82,
  },
  headerScrimMedium: {
    position: "absolute",
    top: 0,
    left: "44%",
    bottom: 0,
    width: "12%",
    opacity: 0.55,
  },
  headerScrimSoft: {
    position: "absolute",
    top: 0,
    left: "56%",
    bottom: 0,
    width: "12%",
    opacity: 0.25,
  },
  headerAccent: { position: "absolute", left: 0, top: 0, bottom: 0, width: 10 },
  headerCopy: { flex: 1, zIndex: 1 },
  headerTitle: {
    fontSize: 43,
    lineHeight: 47,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  headerTitleVertical: { fontSize: 30, lineHeight: 33 },
  headerRight: {
    zIndex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginRight: "15%",
  },
  headerRightVertical: {
    width: "94%",
    justifyContent: "space-between",
    marginRight: "6%",
  },
  weatherPanel: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
    borderRadius: 15,
    backgroundColor: "rgba(5, 9, 8, 0.62)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 7,
    elevation: 4,
  },
  weatherIconBox: {
    width: 39,
    height: 39,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  weatherIcon: { fontSize: 25, lineHeight: 31, textAlign: "center" },
  weatherCopy: { minWidth: 92, maxWidth: 130, alignItems: "flex-start" },
  weatherLocation: { fontSize: 14, fontWeight: "800" },
  weatherMeta: {
    marginTop: 2,
    maxWidth: 120,
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 1.2,
    opacity: 0.78,
  },
  weatherTemperature: {
    minWidth: 52,
    fontSize: 36,
    lineHeight: 41,
    fontWeight: "900",
    textAlign: "center",
  },
  weatherTemperatureVertical: { fontSize: 28 },
  logoBox: {
    width: 70,
    height: 70,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    borderRadius: 15,
    backgroundColor: "rgba(5, 9, 8, 0.58)",
    padding: 6,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 7,
    elevation: 4,
  },
  logo: { width: 56, height: 54, borderRadius: 9 },
  logoVertical: { width: 48, height: 48, borderRadius: 8 },
  main: { flex: 1, flexDirection: "row", gap: 24, padding: 28 },
  mainVertical: { flexDirection: "column", gap: 18, padding: 20 },
  productTable: {
    flex: 2.2,
    overflow: "hidden",
    borderWidth: 1,
    borderRadius: 18,
  },
  productTableVertical: { flex: 1.5 },
  tableHeader: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
  listingTitle: { fontSize: 16, lineHeight: 18, fontWeight: "900" },
  pageIndicator: {
    marginTop: 2,
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  headerCell: { fontSize: 11, fontWeight: "900", letterSpacing: 0.5 },
  productRows: { flex: 1 },
  productRow: {
    flex: 1,
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
  },
  productColumn: { flex: 1 },
  priceColumn: { width: 142, textAlign: "right" },
  connectColumn: { width: 128, textAlign: "right" },
  productName: {
    paddingRight: 14,
    fontSize: 13,
    lineHeight: 15,
    fontWeight: "700",
  },
  price: { fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  offerPrices: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  originalPrice: {
    fontSize: 11,
    fontWeight: "700",
    textDecorationLine: "line-through",
    fontVariant: ["tabular-nums"],
  },
  offerPrice: {
    fontSize: 17,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  connectPriceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 7,
  },
  connectPrice: {
    fontSize: 17,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  noConnect: { fontSize: 16, fontWeight: "700" },
  phoneIcon: {
    width: 21,
    height: 29,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderRadius: 5,
  },
  phonePercent: { fontSize: 12, lineHeight: 14, fontWeight: "900" },
  phoneButton: {
    position: "absolute",
    bottom: 2,
    width: 5,
    height: 2,
    borderRadius: 2,
  },
  highlight: {
    flex: 0.9,
    minWidth: 275,
    alignItems: "center",
    overflow: "hidden",
    borderWidth: 3,
    borderRadius: 24,
    padding: 20,
  },
  highlightVertical: { flex: 0.8, minWidth: 0 },
  highlightBadge: {
    minWidth: "78%",
    marginTop: -2,
    borderWidth: 2,
    borderColor: "rgba(0,0,0,0.04)",
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  highlightBadgeText: {
    fontSize: 13,
    lineHeight: 15,
    fontWeight: "900",
    textAlign: "center",
    letterSpacing: 0.7,
  },
  highlightName: {
    marginTop: 10,
    minHeight: 48,
    fontSize: 20,
    lineHeight: 22,
    fontWeight: "900",
    textAlign: "center",
  },
  highlightImageBox: {
    flex: 1,
    width: "92%",
    minHeight: 100,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 8,
  },
  highlightImage: { width: "100%", height: "100%" },
  highlightPrice: {
    minWidth: 210,
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 9,
  },
  highlightCurrency: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "800",
    marginRight: 7,
  },
  highlightPriceText: {
    color: "#FFFFFF",
    fontSize: 38,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  emptyProducts: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 18,
    padding: 32,
  },
  emptyProductsTitle: { fontSize: 24, fontWeight: "900", textAlign: "center" },
  emptyProductsText: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  footer: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 30,
  },
  footerAccent: { width: 6, height: 21, borderRadius: 4, marginRight: 13 },
});
