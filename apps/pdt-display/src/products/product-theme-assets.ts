import type { ImageSourcePropType } from "react-native";

import type { ProductHeaderImage } from "./product-theme";

const HEADER_IMAGES: Record<ProductHeaderImage, ImageSourcePropType> = {
  default: require("../../assets/theme-headers/default.jpg"),
  bakery: require("../../assets/theme-headers/bakery.jpg"),
  rotisserie: require("../../assets/theme-headers/rotisserie.jpg"),
  produce: require("../../assets/theme-headers/produce.jpg"),
  butchery: require("../../assets/theme-headers/butchery.jpg"),
};

export function productThemeHeaderImage(
  image: ProductHeaderImage,
): ImageSourcePropType {
  return HEADER_IMAGES[image];
}
