import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  type LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  PRODUCT_FOOTER_MARQUEE_GAP_PX,
  PRODUCT_FOOTER_MARQUEE_INITIAL_DELAY_MS,
  productFooterMarqueeDurationMs,
  shouldAnimateProductFooter,
} from "./product-footer-marquee";

type TextMeasurement = {
  text: string;
  width: number;
};

export function ProductFooterMarquee({
  color,
  text,
}: {
  color: string;
  text: string;
}) {
  const displayText = useMemo(() => text.replace(/\s+/g, " ").trim(), [text]);
  const translateX = useRef(new Animated.Value(0)).current;
  const [containerWidth, setContainerWidth] = useState(0);
  const [measurement, setMeasurement] = useState<TextMeasurement>({
    text: "",
    width: 0,
  });
  const textWidth = measurement.text === displayText ? measurement.width : 0;
  const animated = shouldAnimateProductFooter(textWidth, containerWidth);
  const loopDistance = textWidth + PRODUCT_FOOTER_MARQUEE_GAP_PX;

  useEffect(() => {
    translateX.stopAnimation();
    translateX.setValue(0);
    if (!animated) return;

    const loop = Animated.loop(
      Animated.timing(translateX, {
        toValue: -loopDistance,
        duration: productFooterMarqueeDurationMs(textWidth),
        easing: Easing.linear,
        useNativeDriver: true,
      }),
      { resetBeforeIteration: true },
    );
    const animation = Animated.sequence([
      Animated.delay(PRODUCT_FOOTER_MARQUEE_INITIAL_DELAY_MS),
      loop,
    ]);
    animation.start();

    return () => {
      animation.stop();
      translateX.stopAnimation();
      translateX.setValue(0);
    };
  }, [animated, displayText, loopDistance, textWidth, translateX]);

  const onContainerLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    setContainerWidth((current) => (current === width ? current : width));
  };

  const onTextContentSizeChange = (width: number) => {
    setMeasurement((current) =>
      current.text === displayText && current.width === width
        ? current
        : { text: displayText, width },
    );
  };

  return (
    <View style={styles.viewport} onLayout={onContainerLayout}>
      <ScrollView
        horizontal
        pointerEvents="none"
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        style={styles.measurementScroll}
        contentContainerStyle={styles.measurementRow}
        onContentSizeChange={onTextContentSizeChange}
      >
        <Text
          key={displayText}
          style={[styles.text, styles.unconstrainedText, { color }]}
        >
          {displayText}
        </Text>
      </ScrollView>

      {animated ? (
        <Animated.View
          style={[
            styles.track,
            { transform: [{ translateX }], width: loopDistance * 2 },
          ]}
        >
          <Text style={[styles.text, { color, width: textWidth }]}>
            {displayText}
          </Text>
          <View style={{ width: PRODUCT_FOOTER_MARQUEE_GAP_PX }} />
          <Text style={[styles.text, { color, width: textWidth }]}>
            {displayText}
          </Text>
        </Animated.View>
      ) : (
        <Text style={[styles.text, styles.staticText, { color }]}>
          {displayText}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    height: 21,
    justifyContent: "center",
    overflow: "hidden",
  },
  measurementScroll: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 21,
    opacity: 0,
  },
  measurementRow: {
    flexDirection: "row",
  },
  unconstrainedText: { flexShrink: 0 },
  staticText: { flexShrink: 0 },
  track: {
    position: "absolute",
    left: 0,
    top: 0,
    height: 21,
    flexDirection: "row",
    alignItems: "center",
  },
  text: {
    fontSize: 17,
    lineHeight: 21,
    fontWeight: "700",
    includeFontPadding: false,
  },
});
