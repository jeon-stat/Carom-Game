function resolveDefaultBaseUrl() {
  if (typeof window === "undefined") {
    return "http://127.0.0.1:8000";
  }

  if (window.__POOLTOOL_API_BASE__) {
    return String(window.__POOLTOOL_API_BASE__).replace(/\/+$/, "");
  }

  return "http://127.0.0.1:8000";
}

export class PooltoolPhysicsClient {
  constructor({ baseUrl = resolveDefaultBaseUrl() } = {}) {
    this.baseUrl = String(baseUrl).replace(/\/+$/, "");
  }

  async simulateShot(request, { signal } = {}) {
    const response = await fetch(`${this.baseUrl}/simulate-shot`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(request),
      signal
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const message = payload?.detail || payload?.message || `pooltool backend request failed (${response.status})`;
      throw new Error(message);
    }

    if (!payload || !Array.isArray(payload.frames) || payload.frames.length === 0) {
      throw new Error("pooltool backend returned an empty trajectory.");
    }

    return payload;
  }
}
