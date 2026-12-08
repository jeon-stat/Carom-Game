function resolveDefaultBaseUrl() {
  if (typeof window === "undefined") return "http://127.0.0.1:8000";
  return String(window.__POOLTOOL_API_BASE__ || window.location.origin).replace(
    /\/+$/,
    "",
  );
}
export class PooltoolPhysicsClient {
  constructor({ baseUrl = resolveDefaultBaseUrl(), timeoutMs = 90000 } = {}) {
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
  }
  async health({ signal } = {}) {
    const response = await fetch(`${this.baseUrl}/health`, {
      signal: signal ?? AbortSignal.timeout(90000),
    });
    if (!response.ok)
      throw new Error("물리 서버를 시작한 주소로 게임을 열어 주세요.");
    const health = await response.json();
    if (!health.physicsReady)
      throw new Error(health.message ?? "물리 엔진을 시작하지 못했습니다.");
    return health;
  }
  async simulateShot(request, { signal } = {}) {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let response;
    try {
      response = await fetch(`${this.baseUrl}/simulate-shot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal: combined,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      if (timeout.aborted)
        throw new Error("계산 시간이 길어졌습니다. 다시 시도해 주세요.");
      throw new Error(
        "물리 서버에 연결할 수 없습니다. 서버 실행 상태를 확인해 주세요.",
      );
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(payload?.detail ?? "타구를 계산하지 못했습니다.");
    if (!payload?.frames?.length) throw new Error("타구 궤적이 비어 있습니다.");
    return payload;
  }
}
