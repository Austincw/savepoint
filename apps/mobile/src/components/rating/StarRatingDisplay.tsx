import React from "react";
import { View, Text, StyleSheet } from "react-native";

interface Props {
  value: number | null;
  size?: number;
}

export function StarRatingDisplay({ value, size = 14 }: Props) {
  if (!value) return null;

  const stars = Array.from({ length: 5 }, (_, i) => {
    const starNum = i + 1;
    if (value >= starNum) return "full";
    if (value >= starNum - 0.5) return "half";
    return "empty";
  });

  return (
    <View style={styles.row}>
      {stars.map((type, i) => (
        <Text
          key={i}
          style={[
            styles.star,
            { fontSize: size },
            type === "empty" ? styles.empty : styles.filled,
          ]}
        >
          {type === "full" ? "★" : type === "half" ? "⯨" : "☆"}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
  },
  star: {
    lineHeight: 20,
  },
  filled: {
    color: "#f59e0b",
  },
  empty: {
    color: "#444",
  },
});
