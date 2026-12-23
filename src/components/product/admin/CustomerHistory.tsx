import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import type { CustomerHistoryRow } from "../../../lib/app-api";
import { downloadCsv } from "../../../lib/csv";
import { FILTER_CONTROL } from "../../ui/ListLayout";

const PRODUCTS = ["Review", "Menu", "Queue", "Reward"];

/** One customer's full history with business and product filters and export. */
export function CustomerHistory({ rows, name }: { rows: CustomerHistoryRow[]; name: string }) {
  const [business, setBusiness] = useState("");
  const [product, setProduct] = useState("");
  const businesses = useMemo(() => [...new Set(rows.map((row) => row.businessName))].sort(), [rows]);
  const shown = rows.filter(
    (row) => (!business || row.businessName === business) && (!product || row.product === product)
  );

  return (
    <section className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3" aria-label="Customer history">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
          History ({shown.length})
        </h3>
        <select
          aria-label="Business"
          value={business}
          onChange={(event) => setBusiness(event.target.value)}
          className={`${FILTER_CONTROL} sm:w-44`}
        >
          <option value="">All businesses</option>
          {businesses.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          aria-label="Product"
          value={product}
          onChange={(event) => setProduct(event.target.value)}
          className={`${FILTER_CONTROL} sm:w-36`}
        >
          <option value="">All products</option>
          {PRODUCTS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!shown.length}
          onClick={() =>
            downloadCsv(`history-${name.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase() || "customer"}`, shown, [
              { header: "Date & time", value: (row) => new Date(row.at).toLocaleString() },
              { header: "Business", value: (row) => row.businessName },
              { header: "Product", value: (row) => row.product },
              { header: "Action", value: (row) => row.action },
              { header: "Result", value: (row) => row.result },
            ])
          }
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[11px] font-semibold text-silver-200 transition hover:border-white/30 hover:text-white disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export history
        </button>
      </div>
      {shown.length ? (
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full min-w-[560px] text-left text-[11px]">
            <thead className="sticky top-0 bg-[#0d0d0d] text-[9.5px] uppercase tracking-[0.12em] text-silver-500">
              <tr>
                {["Date & time", "Business", "Product", "Action", "Result"].map((label) => (
                  <th key={label} className="px-2 py-1.5">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {shown.map((row, index) => (
                <tr key={`${row.at}-${index}`} className="align-top text-silver-300">
                  <td className="whitespace-nowrap px-2 py-1.5 text-silver-400">
                    {new Date(row.at).toLocaleString()}
                  </td>
                  <td className="px-2 py-1.5">{row.businessName}</td>
                  <td className="px-2 py-1.5">{row.product}</td>
                  <td className="px-2 py-1.5">{row.action}</td>
                  <td className="px-2 py-1.5 text-silver-400">{row.result || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 text-[11.5px] text-silver-500">No history for this view.</p>
      )}
    </section>
  );
}
