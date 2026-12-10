import { json, request } from "./api-client";
import type { ReportInput } from "./safety";

// Browser-side wrapper around the block, mute and report routes.
const user = (username: string) => `/api/users/${encodeURIComponent(username)}`;

export const safetyApi = {
  block: (username: string) => request<{ blocked: true }>(`${user(username)}/block`, { method: "PUT" }),
  unblock: (username: string) => request<{ blocked: false }>(`${user(username)}/block`, { method: "DELETE" }),
  mute: (username: string) => request<{ muted: true }>(`${user(username)}/mute`, { method: "PUT" }),
  unmute: (username: string) => request<{ muted: false }>(`${user(username)}/mute`, { method: "DELETE" }),
  report: (input: ReportInput) => request<{ success: true }>("/api/reports", json("POST", input)),
};
