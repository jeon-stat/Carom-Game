function resolveDefaultBaseUrl() {
  if (typeof window === "undefined") {
    return "http://127.0.0.1:8000";
  }

  if (window.__POOLTOOL_API_BASE__) {
    return String(window.__POOLTOOL_API_BASE__).replace(/\/+$/, "");
  }

  if (window.location && window.location.origin && window.location.protocol !== "file:") {
    return window.location.origin.replace(/\/+$/, "");
  }

  return "http://127.0.0.1:8000";
}

export class PooltoolPhysicsClient {
  constructor({ baseUrl = resolveDefaultBaseUrl() } = {}) {
    this.baseUrl = String(baseUrl).replace(/\/+$/, "");
  }

  async simulateShot(request, { signal } = {}) {
    let response;
    try {
      response = await fetch(`${this.baseUrl}/simulate-shot`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(request),
        signal
      });
    } catch (error) {
      throw new Error(`Unable to reach the pooltool backend at ${this.baseUrl}. Start the local server first.`);
    }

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
