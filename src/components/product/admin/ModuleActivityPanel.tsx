import { useCallback, useEffect, useState } from "react";
import { listActivity } from "../../../lib/app-api";
import { ActivityFeed } from "./AdminReports";

type ActivityRow = Record<string, unknown> & { type?: string };

/**
 * Activity child tab for QR Review, Digital Menu and Waiting Queue. It reads
 * the same admin activity endpoint as the dashboard and filters by event
 * prefix, so no extra API or extra data exposure is introduced.
 */
export function ModuleActivityPanel({
  token,
  module,
}: {
  token: string;
  module: "menu" | "queue" | "review";
}) {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listActivity(token, 200);
      const prefix = `${module}_`;
      setRows(
        (Array.isArray(data.activity) ? data.activity : []).filter((row) =>
          typeof row?.type === "string" && row.type.startsWith(prefix)
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load activity.");
    } finally {
      setLoading(false);
    }
  }, [token, module]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mt-5 space-y-3">
      <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
        <p className="text-[11.5px] leading-relaxed text-silver-400">
          {module === "menu"
            ? "Menu publishes and image uploads, newest first. Recorded from now on; older events are not reconstructed."
            : module === "review"
              ? "Review pool refreshes, saved review texts and category changes, newest first. Recorded from now on; older events are not reconstructed."
              : "Queue joins, token calls, resets and open/pause changes, newest first. Recorded from now on; older events are not reconstructed."}
        </p>
      </div>
      <ActivityFeed rows={rows} loading={loading} error={error} />
    </div>
  );
}
