import type { ActivityChange } from "../../lib/app-api";

/** "Before → After" cell shared by the admin activity logs and owner history. */
export function ActivityChanges({ changes }: { changes?: ActivityChange[] }) {
  if (!changes?.length) return <span className="text-[11px] text-silver-600">—</span>;
  const [first, second, ...rest] = changes;
  return (
    <div className="space-y-1 text-[11px] leading-relaxed">
      {[first, second].filter(Boolean).map((change, index) => (
        <ChangeLine key={index} change={change} />
      ))}
      {rest.length ? (
        <details>
          <summary className="cursor-pointer font-semibold text-amber-300">
            Show {rest.length} more
          </summary>
          <div className="mt-1 space-y-1">
            {rest.map((change, index) => (
              <ChangeLine key={index} change={change} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

function ChangeLine({ change }: { change: ActivityChange }) {
  // "Item deleted: Garlic Naan" reads better than "Garlic Naan → Empty".
  if (/ (deleted|removed)$/.test(change.field)) {
    return (
      <p className="break-words">
        <span className="text-silver-500">{change.field}: </span>
        <span className="font-semibold text-white">{change.before}</span>
      </p>
    );
  }
  return (
    <p className="relative break-words">
      <span className="text-silver-500">{change.field}: </span>
      {change.before ? <span className="text-silver-400">{change.before}</span> : null}
      {change.before || !change.after ? <span aria-hidden="true" className="text-silver-600"> → </span> : null}
      <span className="sr-only"> changed to </span>
      <span className="font-semibold text-white">{change.after || "Empty"}</span>
    </p>
  );
}

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super admin",
  admin: "Admin",
  owner: "Owner",
  assistant: "Assistant",
  customer: "Customer",
  system: "System",
};

export const ACTIVITY_ROLE_OPTIONS = [
  { value: "", label: "Everyone" },
  ...Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label })),
];

export function activityRoleLabel(role?: string): string {
  return ROLE_LABEL[role || ""] || "Admin";
}
