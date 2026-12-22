import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  ChevronDown,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import {
  getOwnerMenu,
  saveOwnerMenu,
  uploadMenuImage,
  type MenuSection,
} from "../../../lib/app-api";
import { compressImage } from "../../../lib/image";
import { useConfirm } from "../../ui/ConfirmDialog";

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/** Ready-made sections: pick one to add it, or type a custom name and press Add. */
const MENU_PRESETS = [
  "Indian",
  "South Indian",
  "North Indian",
  "Chinese",
  "Italian",
  "Continental",
  "Mexican",
  "Thai",
  "Pan-Asian",
  "Fast Food",
  "Snacks",
  "Starters",
  "Main Course",
  "Breads",
  "Rice & Biryani",
  "Desserts",
  "Beverages",
  "Bakery",
];

export function MenuManager({ credential }: { credential: string }) {
  const { confirm } = useConfirm();
  const [sections, setSections] = useState<MenuSection[]>([]);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [openSection, setOpenSection] = useState("");
  const [uploading, setUploading] = useState("");
  const [search, setSearch] = useState("");
  const [preset, setPreset] = useState(MENU_PRESETS[0]);
  const [customName, setCustomName] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const data = await getOwnerMenu(credential);
      setSections(data.sections ?? []);
      setOpenSection(data.sections?.[0]?.id ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the menu.");
    } finally {
      setBusy(false);
    }
  }, [credential]);

  useEffect(() => {
    void load();
  }, [load]);

  const addSection = (name = "New section") => {
    const section: MenuSection = { id: newId("sec"), name: name.trim().slice(0, 60) || "New section", items: [] };
    setSections((prev) => [...prev, section]);
    setOpenSection(section.id);
    setMessage("");
  };

  const addPreset = () => {
    if (!preset) return;
    addSection(preset);
  };

  const addCustom = () => {
    if (!customName.trim()) {
      setError("Type a category name first, then press Add.");
      return;
    }
    addSection(customName);
    setCustomName("");
  };

  const removeSection = async (id: string) => {
    const ok = await confirm({ title: "Remove this section?", message: "This section and all its items will be removed. Save menu to apply.", confirmLabel: "Remove section", danger: true });
    if (!ok) return;
    setSections((prev) => prev.filter((section) => section.id !== id));
    setMessage("");
  };

  const patchSection = (id: string, patch: Partial<MenuSection>) => {
    setSections((prev) =>
      prev.map((section) => (section.id === id ? { ...section, ...patch } : section))
    );
    setMessage("");
  };

  const addItem = (sectionId: string) => {
    setSections((prev) =>
      prev.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              items: [
                ...section.items,
                { id: newId("itm"), name: "", price: "", description: "", image: null, diet: "", active: true },
              ],
            }
          : section
      )
    );
    setMessage("");
  };

  const patchItem = (sectionId: string, itemId: string, patch: Record<string, unknown>) => {
    setSections((prev) =>
      prev.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              items: section.items.map((item) =>
                item.id === itemId ? { ...item, ...patch } : item
              ),
            }
          : section
      )
    );
    setMessage("");
  };

  const removeItem = (sectionId: string, itemId: string) => {
    setSections((prev) =>
      prev.map((section) =>
        section.id === sectionId
          ? { ...section, items: section.items.filter((item) => item.id !== itemId) }
          : section
      )
    );
    setMessage("");
  };

  const uploadPhoto = async (sectionId: string, itemId: string, file: File | null) => {
    if (!file) return;
    setUploading(itemId);
    setError("");
    try {
      const dataUrl = await compressImage(file);
      const { url } = await uploadMenuImage(credential, dataUrl);
      patchItem(sectionId, itemId, { image: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload that photo.");
    } finally {
      setUploading("");
    }
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const data = await saveOwnerMenu(credential, sections);
      setSections(data.sections ?? []);
      setMessage("Menu saved. The public page shows active items only.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the menu.");
    } finally {
      setSaving(false);
    }
  };

  if (busy) {
    return (
      <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400">
        <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
        Loading your menu…
      </div>
    );
  }

  const query = search.trim().toLowerCase();
  const visibleSections = query
    ? sections
        .map((section) => {
          const sectionMatch = section.name.toLowerCase().includes(query);
          const items = sectionMatch
            ? section.items
            : section.items.filter((item) =>
                [item.name, item.price, item.description]
                  .filter(Boolean)
                  .join(" ")
                  .toLowerCase()
                  .includes(query)
              );
          return { ...section, items };
        })
        .filter((section) => section.items.length > 0)
    : sections;

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">Tip — how to add a menu</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-silver-300">1) Pick a category below (for example, Indian) or type your own and press Add. 2) Open the category and use “Add item” to enter a name, price and photo. 3) Press “Save menu”. The same menu appears on the customer's phone. (Saves in sample accounts are not permanent.)</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11.5px] text-silver-500">
          Sections and items appear on the public menu page. Toggle an item off to hide it without
          deleting it.
        </p>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto">
          <label className="relative min-w-0 flex-1 sm:flex-none">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find an item"
              aria-label="Search menu items"
              className="min-h-[34px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-7 pr-2 text-[11px] text-white placeholder:text-silver-600 focus:border-amber-500/40 focus:outline-none sm:w-[180px]"
            />
          </label>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition-transform duration-150 hover:border-white/20 hover:text-amber-300 active:scale-90"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" /> Reload
          </button>
          <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-ink-950/70 pl-2 pr-1 text-[10.5px] font-semibold text-silver-300">
            <span className="sr-only">Choose a category</span>
            <select
              value={preset}
              onChange={(event) => setPreset(event.target.value)}
              className="max-w-[130px] truncate bg-transparent py-1 text-[10.5px] font-semibold text-silver-200 focus:outline-none"
              aria-label="Choose a category"
            >
              {MENU_PRESETS.map((name) => (
                <option key={name} value={name} className="bg-ink-900 text-white">
                  {name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={addPreset}
              className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/15"
            >
              <Plus className="h-3 w-3" aria-hidden="true" /> Add
            </button>
          </label>
          <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[10.5px] font-semibold text-silver-300">
            <span className="sr-only">Custom category name</span>
            <input
              value={customName}
              onChange={(event) => setCustomName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") addCustom();
              }}
              placeholder="Custom name"
              maxLength={60}
              className="w-[110px] bg-transparent py-1 text-[10.5px] text-white placeholder:text-silver-600 focus:outline-none"
              aria-label="Custom category name"
            />
            <button
              type="button"
              onClick={addCustom}
              className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-white/15 px-2 text-[10.5px] font-semibold text-silver-200 transition hover:border-white/25 hover:text-white"
            >
              <Plus className="h-3 w-3" aria-hidden="true" /> Add
            </button>
          </label>
        </div>
      </div>

      {sections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-center text-[12px] text-silver-500">
          No sections yet. Add one, then add items with a photo, name and price.
        </p>
      ) : null}

      {search.trim() && visibleSections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-center text-[12px] text-silver-500">
          No menu items match “{search.trim()}”.
        </p>
      ) : null}

      {visibleSections.map((section) => {
        const open = search.trim() ? true : openSection === section.id;
        return (
          <section key={section.id} className="rounded-2xl border border-white/10 bg-ink-900/60">
            <div className="flex items-center gap-2 p-2.5">
              <button
                type="button"
                onClick={() => setOpenSection(open ? "" : section.id)}
                aria-expanded={open}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-silver-400 hover:text-amber-300"
              >
                <ChevronDown
                  className={clsx("h-4 w-4 transition", open && "rotate-180")}
                  aria-hidden="true"
                />
              </button>
              <input
                value={section.name}
                onChange={(event) => patchSection(section.id, { name: event.target.value })}
                maxLength={60}
                aria-label="Section name"
                className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] font-semibold text-white focus:border-amber-500/50 focus:outline-none"
              />
              <span className="shrink-0 text-[10.5px] text-silver-500">{section.items.length} items</span>
              <button
                type="button"
                onClick={() => removeSection(section.id)}
                aria-label="Remove section"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-red-500/20 text-red-300/80 hover:border-red-500/40 hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {open ? (
              <div className="border-t border-white/[0.08] p-2.5">
                <ul className="space-y-2">
                  {section.items.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border border-white/[0.08] bg-ink-950/40 p-2"
                    >
                      <div className="flex items-start gap-2">
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-white/[0.03]">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name || "Item photo"}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="grid h-full w-full place-items-center text-silver-600">
                              <ImagePlus className="h-5 w-5" aria-hidden="true" />
                            </span>
                          )}
                          {uploading === item.id ? (
                            <span className="absolute inset-0 grid place-items-center bg-black/60">
                              <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
                            </span>
                          ) : null}
                          <label className="absolute inset-x-0 bottom-0 cursor-pointer bg-black/60 py-0.5 text-center text-[8.5px] font-semibold uppercase tracking-wide text-silver-200">
                            Photo
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(event) => {
                                void uploadPhoto(section.id, item.id, event.target.files?.[0] ?? null);
                                event.target.value = "";
                              }}
                            />
                          </label>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex gap-1.5">
                            <input
                              value={item.name}
                              onChange={(event) =>
                                patchItem(section.id, item.id, { name: event.target.value })
                              }
                              placeholder="Item name"
                              maxLength={90}
                              className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                            />
                            <input
                              value={item.price}
                              onChange={(event) =>
                                patchItem(section.id, item.id, { price: event.target.value })
                              }
                              placeholder="₹199"
                              maxLength={24}
                              className="min-h-[34px] w-20 shrink-0 rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                            />
                          </div>
                          <input
                            value={item.description ?? ""}
                            onChange={(event) =>
                              patchItem(section.id, item.id, { description: event.target.value })
                            }
                            placeholder="Short description (optional)"
                            maxLength={280}
                            className="min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[11.5px] text-silver-200 placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                          />
                          <input
                            value={typeof item.image === "string" ? item.image : ""}
                            onChange={(event) =>
                              patchItem(section.id, item.id, { image: event.target.value.trim() || null })
                            }
                            placeholder="Image link (https://…) — loads instantly"
                            maxLength={500}
                            inputMode="url"
                            className="min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[11.5px] text-silver-200 placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                            aria-label="Image link"
                          />
                          <div className="flex items-center gap-1.5">
                            {(
                              [
                                { id: "", label: "No tag" },
                                { id: "veg", label: "Veg" },
                                { id: "nonveg", label: "Non-veg" },
                              ] as const
                            ).map((option) => (
                              <button
                                key={option.id || "none"}
                                type="button"
                                onClick={() => patchItem(section.id, item.id, { diet: option.id })}
                                className={clsx(
                                  "inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 text-[9.5px] font-semibold transition",
                                  (item.diet || "") === option.id
                                    ? option.id === "nonveg"
                                      ? "border-red-500/40 bg-red-500/10 text-red-300"
                                      : option.id === "veg"
                                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                                        : "border-white/25 bg-white/[0.06] text-silver-200"
                                    : "border-white/10 text-silver-500 hover:border-white/25 hover:text-silver-300"
                                )}
                              >
                                {option.id ? (
                                  <span
                                    className={clsx(
                                      "h-2 w-2 rounded-full",
                                      option.id === "nonveg" ? "bg-red-400" : "bg-emerald-400"
                                    )}
                                    aria-hidden="true"
                                  />
                                ) : null}
                                {option.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-center gap-1.5">
                          <label className="flex cursor-pointer items-center gap-1 text-[9.5px] font-semibold text-silver-400">
                            <input
                              type="checkbox"
                              checked={item.active !== false}
                              onChange={(event) =>
                                patchItem(section.id, item.id, { active: event.target.checked })
                              }
                              className="h-3 w-3 accent-amber-500"
                            />
                            On
                          </label>
                          <button
                            type="button"
                            onClick={() => removeItem(section.id, item.id)}
                            aria-label="Remove item"
                            className="grid h-7 w-7 place-items-center rounded-md border border-red-500/20 text-red-300/80 hover:border-red-500/40 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => addItem(section.id)}
                  className="mt-2 inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" /> Add item
                </button>
              </div>
            ) : null}
          </section>
        );
      })}

      {error ? (
        <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
          {message}
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => void save()}
        disabled={saving}
        className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Save className="h-4 w-4" aria-hidden="true" />
        )}
        {saving ? "Saving…" : "Save menu"}
      </button>
    </div>
  );
}
