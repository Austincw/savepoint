// Browser-side helpers shared by the small API clients. Every call resolves to a result
// (never throws), so components handle errors in one way.

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

export async function request<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, init);
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const error =
        body && typeof body.error === "string" ? body.error : "Something went wrong. Please try again.";
      return { ok: false, status: res.status, error };
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, status: 0, error: "Couldn't reach the server. Check your connection." };
  }
}

export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
