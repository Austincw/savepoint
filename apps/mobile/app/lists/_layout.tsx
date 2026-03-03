import { Stack } from "expo-router";

export default function ListsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: "#141418" },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "600" },
        contentStyle: { backgroundColor: "#0f0f10" },
      }}
    >
      <Stack.Screen name="[id]" options={{ title: "List" }} />
    </Stack>
  );
}
