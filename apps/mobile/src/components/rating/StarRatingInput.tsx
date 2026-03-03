import React, { useCallback, useRef } from "react";
import { View, Text, StyleSheet, TouchableWithoutFeedback } from "react-native";
import * as Haptics from "expo-haptics";

interface Props {
  value: number; // 0.0 – 5.0, increments of 0.5
  onChange: (value: number) => void;
  size?: number;
}

export function StarRatingInput({ value, onChange, size = 32 }: Props) {
  const lastHapticValue = useRef<number | null>(null);

  const handlePress = useCallback(
    (starIndex: number, isHalf: boolean) => {
      const newValue = isHalf ? starIndex - 0.5 : starIndex;
      const clamped = Math.min(5, Math.max(0.5, newValue));
      if (clamped !== value) {
        if (lastHapticValue.current !== clamped) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          lastHapticValue.current = clamped;
        }
        onChange(clamped);
      }
    },
    [value, onChange]
  );

  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = value >= star;
        const half = !filled && value >= star - 0.5;
        return (
          <View key={star} style={{ flexDirection: "row" }}>
            {/* Left half = half star */}
            <TouchableWithoutFeedback onPress={() => handlePress(star, true)}>
              <View style={[styles.halfStar, { width: size / 2, height: size }]}>
                <Text style={[styles.star, { fontSize: size }, half || filled ? styles.filled : styles.empty]}>
                  {half ? "⭐" : filled ? "⭐" : "☆"}
                </Text>
              </View>
            </TouchableWithoutFeedback>
            {/* Right half = full star */}
            <TouchableWithoutFeedback onPress={() => handlePress(star, false)}>
              <View style={[styles.halfStar, { width: size / 2, height: size }]} />
            </TouchableWithoutFeedback>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  halfStar: {
    overflow: "hidden",
    justifyContent: "center",
  },
  star: {
    lineHeight: undefined,
  },
  filled: {
    color: "#f59e0b",
  },
  empty: {
    color: "#444",
  },
});
