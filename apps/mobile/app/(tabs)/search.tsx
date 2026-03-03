import {
  View,
  Text,
  TextInput,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState, useCallback, useRef } from "react";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { searchGames } from "@/api/games";
import type { GameSummary } from "@/types/api";

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const update = useCallback(
    (v: T) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setDebounced(v), delay);
    },
    [delay]
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (update as any).current = debounced;

  return debounced;
}

export default function SearchScreen() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleChangeText(text: string) {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(text.trim());
    }, 300);
  }

  const { data, isLoading } = useQuery({
    queryKey: ["search", debouncedQuery],
    queryFn: () => searchGames(debouncedQuery),
    enabled: debouncedQuery.length >= 2,
    staleTime: 1000 * 60,
  });

  function renderGame({ item }: { item: GameSummary }) {
    return (
      <TouchableOpacity
        style={styles.result}
        onPress={() => router.push(`/(tabs)/games/${item.slug}`)}
        activeOpacity={0.8}
      >
        <Image
          source={{ uri: item.coverUrl ?? undefined }}
          style={styles.cover}
          contentFit="cover"
          
        />
        <View style={styles.resultMeta}>
          <Text style={styles.resultTitle}>{item.title}</Text>
          {item.releaseDate && (
            <Text style={styles.resultYear}>
              {new Date(item.releaseDate).getFullYear()}
            </Text>
          )}
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.searchBar}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          style={styles.input}
          placeholder="Search games…"
          placeholderTextColor="#666"
          value={query}
          onChangeText={handleChangeText}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      </View>

      {isLoading && debouncedQuery.length >= 2 && (
        <ActivityIndicator
          color="#3b82f6"
          style={{ marginTop: 32 }}
        />
      )}

      <FlatList
        data={data?.games ?? []}
        renderItem={renderGame}
        keyExtractor={(g) => g.id}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListEmptyComponent={
          debouncedQuery.length >= 2 && !isLoading ? (
            <Text style={styles.empty}>No games found for "{debouncedQuery}"</Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f0f10",
    paddingTop: 8,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1a1a1e",
    borderRadius: 10,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 12,
  },
  searchIcon: {
    color: "#666",
    fontSize: 18,
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: "#fff",
    fontSize: 16,
    paddingVertical: 12,
  },
  result: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a1e",
  },
  cover: {
    width: 44,
    height: 62,
    borderRadius: 4,
    backgroundColor: "#1a1a1e",
  },
  resultMeta: {
    flex: 1,
    justifyContent: "center",
    gap: 4,
  },
  resultTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "500",
  },
  resultYear: {
    color: "#666",
    fontSize: 13,
  },
  empty: {
    color: "#666",
    textAlign: "center",
    marginTop: 32,
    fontSize: 14,
  },
});
