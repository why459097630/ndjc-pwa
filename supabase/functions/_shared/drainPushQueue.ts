// Limit fan-out and work per invocation. The existing cron recovers remaining leases.
export async function drainPushQueue<T>(options: {
  batchSize: number;
  claim: () => Promise<{ leases: T[]; error?: { code?: string } | null }>;
  process: (lease: T) => Promise<string>;
  now?: () => number;
}): Promise<{ claimed: number; sent: number; failed: number; claimError?: { code?: string } }> {
  const now = options.now ?? Date.now;
  const started = now();
  let claimed = 0, sent = 0, failed = 0;
  for (let batch = 0; batch < 4 && now() - started < 25000; batch++) {
    const { leases, error } = await options.claim();
    if (error) return { claimed, sent, failed, claimError: error };
    claimed += leases.length;
    // Four concurrent sends avoid a large burst against a single push provider.
    for (let i = 0; i < leases.length; i += 4) {
      const results = await Promise.all(leases.slice(i, i + 4).map(async lease => {
        try { return await options.process(lease); } catch { return "retry"; }
      }));
      sent += results.filter(result => result === "sent").length;
      failed += results.filter(result => result === "retry").length;
    }
    if (leases.length < options.batchSize) break;
  }
  return { claimed, sent, failed };
}
