export const ASB_BASE_URL = "https://codex-cloud-backend.chatgpt.com";
export const ASB_GRPC_URL = `${ASB_BASE_URL}/grpc`;
export const READ_RATE_LIMITS_METHOD =
  "/oaiproto.codex_app_server_backend.DiscoveryService/ReadAccountRateLimits";

export function buildAsbAeonHeaders(cred, accept = "application/json") {
  const headers = {
    "Content-Type": "application/json",
    Accept: accept,
    Authorization: `Bearer ${cred.accessToken}`,
    "X-OpenAI-Product-Sku": "aeon",
    originator: "Codex Desktop",
    "User-Agent": "Codex Desktop/26.1201.41126 (Windows; x86_64)",
  };
  if (cred.accountId) {
    headers["ChatGPT-Account-Id"] = cred.accountId;
  }
  return headers;
}

/**
 * Queries exact 5h (`primary.usedPercent`) and 7d (`secondary.usedPercent`)
 * Codex account rate limits via `DiscoveryService/ReadAccountRateLimits`.
 */
export async function readAccountRateLimits(
  cred,
  { fetchImpl = fetch, signal, grpcUrl = ASB_GRPC_URL } = {},
) {
  const payloadBody = JSON.stringify({
    method: READ_RATE_LIMITS_METHOD,
    request: {},
  });
  const reqHeaders = buildAsbAeonHeaders(cred, "application/json");
  const maxAttempts = 2;
  let res = null;
  let rawText = "";

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      res = await fetchImpl(grpcUrl, {
        method: "POST",
        headers: reqHeaders,
        body: payloadBody,
        signal,
      });
      rawText = await res.text();
    } catch (err) {
      if (err?.name === "AbortError" || signal?.aborted || attempt === maxAttempts - 1) {
        throw err;
      }
      await new Promise((resolve) => {
        const tm = setTimeout(resolve, 150);
        signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(tm);
            resolve();
          },
          { once: true },
        );
      });
      continue;
    }

    if (res.ok) break;
    const isTransient = res.status === 502 || res.status === 503 || res.status === 504;
    if (isTransient && attempt < maxAttempts - 1) {
      await new Promise((resolve) => {
        const tm = setTimeout(resolve, 150);
        signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(tm);
            resolve();
          },
          { once: true },
        );
      });
      continue;
    }
    break;
  }
  let parsed = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const detail =
      parsed?.message || parsed?.detail || parsed?.error?.message || rawText.slice(0, 240);
    const err = new Error(`ReadAccountRateLimits failed (HTTP ${res.status}): ${detail}`);
    err.httpStatus = res.status;
    throw err;
  }

  const rl = parsed?.rateLimits || parsed?.rateLimitsByLimitId?.values?.codex || null;
  if (!rl) {
    throw new Error("ReadAccountRateLimits returned no rateLimits object");
  }

  const rawPlan = String(rl.planType || "").trim();
  const normalizedPlan = rawPlan.replace(/^PLAN_TYPE_/i, "").toLowerCase();
  const planLabel =
    normalizedPlan === "prolite" || normalizedPlan === "pro"
      ? "Pro"
      : normalizedPlan === "plus"
        ? "Plus"
        : normalizedPlan === "go"
          ? "Go"
          : normalizedPlan === "team"
            ? "Team"
            : normalizedPlan === "enterprise"
              ? "Enterprise"
              : normalizedPlan === "free"
                ? "Free"
                : rawPlan.replace(/^PLAN_TYPE_/i, "") || "Codex";

  const primary = {
    usedPercent: String(rl.primary?.usedPercent ?? "0"),
    usedPercentNumber: Number(rl.primary?.usedPercent ?? 0),
    windowDurationMins: Number(rl.primary?.windowDurationMins ?? 300),
    resetsAt: rl.primary?.resetsAt ? Number(rl.primary.resetsAt) : null,
    resetsAtIso: rl.primary?.resetsAt
      ? new Date(Number(rl.primary.resetsAt) * 1000).toISOString()
      : null,
  };
  const secondary = {
    usedPercent: String(rl.secondary?.usedPercent ?? "0"),
    usedPercentNumber: Number(rl.secondary?.usedPercent ?? 0),
    windowDurationMins: Number(rl.secondary?.windowDurationMins ?? 10080),
    resetsAt: rl.secondary?.resetsAt ? Number(rl.secondary.resetsAt) : null,
    resetsAtIso: rl.secondary?.resetsAt
      ? new Date(Number(rl.secondary.resetsAt) * 1000).toISOString()
      : null,
  };

  // Pro / ProLite exposes only the 7-day window in `primary` (`windowDurationMins === 10080`),
  // whereas Plus/Go exposes a 5-hour primary window (`windowDurationMins < 1440`) + 7-day secondary.
  const has5hWindow = Boolean(
    rl.primary && Number(primary.windowDurationMins) > 0 && Number(primary.windowDurationMins) < 1440,
  );
  const fiveHour = has5hWindow
    ? {
        ...primary,
        remainingPercent: Math.max(0, 100 - primary.usedPercentNumber),
      }
    : null;
  const weeklySource = has5hWindow ? secondary : primary;
  const weekly = {
    ...weeklySource,
    remainingPercent: Math.max(0, 100 - weeklySource.usedPercentNumber),
  };

  return {
    limitId: String(rl.limitId || "codex"),
    planType: rawPlan,
    planLabel,
    has5hWindow,
    fiveHour,
    weekly,
    creditsBalance: String(rl.credits?.balance ?? "0"),
    primary,
    secondary,
    credits: rl.credits || null,
  };
}
