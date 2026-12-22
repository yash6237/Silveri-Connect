import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  ChevronRight,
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

/** Ready-made categories: pick one to create it, or type a custom name. */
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

/**
 * Category-first menu manager (two-pane):
 * left = every category + Add category; right = selected category items + Add item.
 * Categories always stay visible so switching never loses context.
 */
export function MenuManager({ credential }: { credential: string }) {
  const { confirm } = useConfirm();
  const editorRef = useRef<HTMLElement | null>(null);
  const [sections, setSections] = useState<MenuSection[]>([]);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [activeSectionId, setActiveSectionId] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [customName, setCustomName] = useState("");
  const [uploading, setUploading] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [itemSearch, setItemSearch] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const data = await getOwnerMenu(credential);
      const next = data.sections ?? [];
      setSections(next);
      setActiveSectionId((current) => (next.some((section) => section.id === current) ? current : ""));
      setAddingCategory(false);
      setCustomName("");
      setCategorySearch("");
      setItemSearch("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the menu.");
    } finally {
      setBusy(false);
    }
  }, [credential]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeSection = sections.find((section) => section.id === activeSectionId) ?? null;

  const openCategory = (id: string) => {
    setActiveSectionId(id);
    setItemSearch("");
    setAddingCategory(false);
    setError("");
    setMessage("");
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      window.setTimeout(() => {
        editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  };

  const createOrOpenCategory = (rawName: string) => {
    const name = rawName.trim().slice(0, 60);
    if (!name) {
      setError("Type a category name first, then press Add category.");
      return;
    }
    const existing = sections.find(
      (section) => section.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      setActiveSectionId(existing.id);
      setAddingCategory(false);
      setCustomName("");
      setCategorySearch("");
      setItemSearch("");
      setError("");
      setMessage(`“${existing.name}” already exists — opened it.`);
      return;
    }
    const section: MenuSection = { id: newId("sec"), name, items: [] };
    setSections((prev) => [...prev, section]);
    setActiveSectionId(section.id);
    setAddingCategory(false);
    setCustomName("");
    setItemSearch("");
    setCategorySearch("");
    setError("");
    setMessage("");
  };

  const addCustomCategory = () => {
    if (!customName.trim()) {
      setError("Type a category name first, then press Add category.");
      return;
    }
    createOrOpenCategory(customName);
  };

  const removeSection = async (id: string) => {
    const target = sections.find((section) => section.id === id);
    const ok = await confirm({
      title: "Remove this category?",
      message: `“${target?.name || "This category"}” and all its items will be removed. Save menu to apply.`,
      confirmLabel: "Remove category",
      danger: true,
    });
    if (!ok) return;
    setSections((prev) => prev.filter((section) => section.id !== id));
    if (activeSectionId === id) setActiveSectionId("");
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
    setItemSearch("");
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
      setMessage("Photo uploaded. Press Save menu to publish it.");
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

  const categoryQuery = categorySearch.trim().toLowerCase();
  const visibleSections = categoryQuery
    ? sections.filter((section) => section.name.toLowerCase().includes(categoryQuery))
    : sections;
  const savedNames = new Set(sections.map((section) => section.name.trim().toLowerCase()));
  const suggestedPresets = MENU_PRESETS.filter(
    (name) =>
      !savedNames.has(name.toLowerCase()) &&
      (!categoryQuery || name.toLowerCase().includes(categoryQuery))
  );
  const noCategoryMatches =
    categoryQuery.length > 0 && visibleSections.length === 0 && suggestedPresets.length === 0;

  const itemQuery = itemSearch.trim().toLowerCase();
  const visibleItems = activeSection
    ? itemQuery
      ? activeSection.items.filter((item) =>
          [item.name, item.price, item.description]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(itemQuery)
        )
      : activeSection.items
    : [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11.5px] leading-relaxed text-silver-500">
          Saved categories are on the left, with ready-made suggestions below and{" "}
          <span className="font-semibold text-silver-300">Add category</span> at the end. Search works on all
          of them. Click a category to open its items and use{" "}
          <span className="font-semibold text-silver-300">Add item</span>.
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition-transform duration-150 hover:border-white/20 hover:text-amber-300 active:scale-90"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" /> Reload
        </button>
      </div>

      <div
        data-menu-layout
        className="grid gap-3 sm:grid-cols-[minmax(230px,290px)_minmax(0,1fr)] sm:items-start"
      >
        {/* ---------------- Categories sidebar ---------------- */}
        <aside
          className="min-w-0 rounded-2xl border border-white/10 bg-ink-900/60 p-2.5"
          aria-label="Menu categories"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Categories
            </h3>
            <span className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9.5px] font-semibold text-silver-400">
              {sections.length}
            </span>
          </div>

          <label className="relative mt-2 block">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
              aria-hidden="true"
            />
            <input
              value={categorySearch}
              onChange={(event) => setCategorySearch(event.target.value)}
              placeholder="Find a category"
              aria-label="Search menu categories"
              className="min-h-[34px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-7 pr-2 text-[11px] text-white placeholder:text-silver-600 focus:border-amber-500/40 focus:outline-none"
            />
          </label>

          <ul className="mt-2 space-y-1.5" data-menu-categories aria-label="Menu categories">
            {visibleSections.map((section) => {
              const live = section.items.filter((item) => item.active !== false).length;
              const selected = section.id === activeSection?.id;
              return (
                <li key={section.id}>
                  <button
                    type="button"
                    onClick={() => openCategory(section.id)}
                    aria-pressed={selected}
                    className={clsx(
                      "flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition",
                      selected
                        ? "border-amber-500/45 bg-amber-500/[0.10]"
                        : "border-white/10 bg-ink-950/40 hover:border-amber-500/30 hover:bg-amber-500/[0.04]"
                    )}
                  >
                    <span className="min-w-0">
                      <span
                        className={clsx(
                          "block truncate text-[12px] font-semibold",
                          selected ? "text-amber-200" : "text-white"
                        )}
                      >
                        {section.name || "Untitled category"}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-silver-500">
                        {section.items.length} item{section.items.length === 1 ? "" : "s"} · {live} live
                      </span>
                    </span>
                    <ChevronRight
                      className={clsx(
                        "h-3.5 w-3.5 shrink-0",
                        selected ? "text-amber-300" : "text-silver-600"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}

            {sections.length === 0 && !categoryQuery && !addingCategory ? (
              <li>
                <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-2.5 py-2.5 text-center text-[10.5px] text-silver-500">
                  No saved categories yet. Pick a suggested category below or press “Add category”.
                </p>
              </li>
            ) : null}
            {noCategoryMatches ? (
              <li>
                <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-2.5 py-3 text-center text-[10.5px] text-silver-500">
                  No categories match “{categorySearch.trim()}”.
                </p>
              </li>
            ) : null}

            {suggestedPresets.length > 0 ? (
              <li data-menu-suggestions>
                <p className="px-1 pb-1 pt-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-silver-600">
                  Suggested categories
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedPresets.map((name) => (
                    <button
                      key={name}
                      type="button"
                      data-preset-category={name}
                      onClick={() => createOrOpenCategory(name)}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 text-[10px] font-medium text-silver-300 transition hover:border-amber-500/40 hover:text-amber-200"
                    >
                      <Plus className="h-2.5 w-2.5" aria-hidden="true" /> {name}
                    </button>
                  ))}
                </div>
              </li>
            ) : null}

            <li>
              {addingCategory ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.05] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-white">Add a category</p>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCategory(false);
                        setCustomName("");
                        setError("");
                      }}
                      className="text-[10px] font-semibold text-silver-400 transition hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="mt-0.5 text-[10px] text-silver-500">
                    Pick a ready-made category or type your own.
                  </p>
                  <div className="mt-2 flex max-h-[148px] flex-wrap gap-1 overflow-y-auto pr-0.5">
                    {MENU_PRESETS.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => createOrOpenCategory(name)}
                        className="inline-flex min-h-[26px] items-center rounded-full border border-white/10 bg-white/[0.03] px-2 text-[10px] font-medium text-silver-300 transition hover:border-amber-500/40 hover:text-amber-200"
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      value={customName}
                      onChange={(event) => setCustomName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") addCustomCategory();
                      }}
                      placeholder="Custom name"
                      maxLength={60}
                      aria-label="Custom category name"
                      className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[11px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addCustomCategory}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2 text-[10.5px] font-bold text-ink-950 transition hover:bg-amber-400"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" /> Add
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-add-category
                  onClick={() => {
                    setAddingCategory(true);
                    setError("");
                    setMessage("");
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-amber-500/35 bg-amber-500/[0.03] px-2 text-[11.5px] font-semibold text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/[0.08]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add category
                </button>
              )}
            </li>
          </ul>
        </aside>

        {/* ---------------- Selected category items ---------------- */}
        <section
          ref={editorRef}
          className="min-w-0 rounded-2xl border border-white/10 bg-ink-900/60"
          data-menu-category-editor
          aria-label="Category items"
        >
          {activeSection ? (
            <>
              <div className="flex flex-wrap items-center gap-2 p-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                  Category
                </span>
                <input
                  value={activeSection.name}
                  onChange={(event) => patchSection(activeSection.id, { name: event.target.value })}
                  maxLength={60}
                  aria-label="Category name"
                  className="min-h-[36px] min-w-[140px] flex-1 rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] font-semibold text-white focus:border-amber-500/50 focus:outline-none"
                />
                <span className="shrink-0 text-[10.5px] text-silver-500">
                  {activeSection.items.length} item{activeSection.items.length === 1 ? "" : "s"}
                </span>
                <button
                  type="button"
                  onClick={() => void removeSection(activeSection.id)}
                  aria-label="Remove category"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-red-500/20 text-red-300/80 hover:border-red-500/40 hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] px-2.5 py-2">
                <p className="text-[10.5px] text-silver-500">
                  Toggle an item off to hide it from the public menu without deleting it.
                </p>
                <label className="relative block w-full sm:w-auto">
                  <Search
                    className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
                    aria-hidden="true"
                  />
                  <input
                    value={itemSearch}
                    onChange={(event) => setItemSearch(event.target.value)}
                    placeholder="Find an item"
                    aria-label="Search menu items"
                    className="min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-7 pr-2 text-[11px] text-white placeholder:text-silver-600 focus:border-amber-500/40 focus:outline-none sm:w-[180px]"
                  />
                </label>
              </div>

              <div className="border-t border-white/[0.08] p-2.5">
                {activeSection.items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-center text-[11.5px] text-silver-500">
                    No items in “{activeSection.name || "this category"}” yet. Press “Add item” to add the
                    first dish.
                  </p>
                ) : itemQuery && visibleItems.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-center text-[11.5px] text-silver-500">
                    No items match “{itemSearch.trim()}” in this category.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {visibleItems.map((item) => (
                      <li key={item.id} className="rounded-xl border border-white/[0.08] bg-ink-950/40 p-2">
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
                                  void uploadPhoto(activeSection.id, item.id, event.target.files?.[0] ?? null);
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
                                  patchItem(activeSection.id, item.id, { name: event.target.value })
                                }
                                placeholder="Item name"
                                maxLength={90}
                                className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                              />
                              <input
                                value={item.price}
                                onChange={(event) =>
                                  patchItem(activeSection.id, item.id, { price: event.target.value })
                                }
                                placeholder="₹199"
                                maxLength={24}
                                className="min-h-[34px] w-20 shrink-0 rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                              />
                            </div>
                            <input
                              value={item.description ?? ""}
                              onChange={(event) =>
                                patchItem(activeSection.id, item.id, { description: event.target.value })
                              }
                              placeholder="Short description (optional)"
                              maxLength={280}
                              className="min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[11.5px] text-silver-200 placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                            />
                            <input
                              value={typeof item.image === "string" ? item.image : ""}
                              onChange={(event) =>
                                patchItem(activeSection.id, item.id, {
                                  image: event.target.value.trim() || null,
                                })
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
                                  onClick={() => patchItem(activeSection.id, item.id, { diet: option.id })}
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
                                  patchItem(activeSection.id, item.id, { active: event.target.checked })
                                }
                                className="h-3 w-3 accent-amber-500"
                              />
                              On
                            </label>
                            <button
                              type="button"
                              onClick={() => removeItem(activeSection.id, item.id)}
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
                )}

                <button
                  type="button"
                  data-add-item
                  onClick={() => addItem(activeSection.id)}
                  className="mt-2 inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/[0.08] px-3 text-[11.5px] font-semibold text-amber-200 transition hover:bg-amber-500/15 sm:w-auto"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add item
                </button>
              </div>
            </>
          ) : (
            <div className="grid min-h-[260px] place-items-center p-6 text-center">
              <div>
                <p className="text-[13px] font-semibold text-white">Choose a category to see its items</p>
                <p className="mx-auto mt-1 max-w-[360px] text-[11.5px] leading-relaxed text-silver-500">
                  Click any category on the left, or press “Add category” to create a new one. After
                  that, use “Add item” inside the category.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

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
