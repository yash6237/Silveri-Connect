import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ImagePlus, LayoutList, Loader2, PackageX, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { getOwnerMenu, saveOwnerMenu, uploadMenuImage, type MenuItem, type MenuSection } from "../../../lib/app-api";
import { compressImage } from "../../../lib/image";
import { useConfirm } from "../../ui/ConfirmDialog";
import { DataTable } from "../../ui/DataTable";
import { Dialog, DialogField, DialogForm, PRIMARY_ACTION, RowAction } from "../../ui/Dialog";
import { FILTER_CONTROL, FilterSelect, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";

const PAGE_SIZE = 25;
const MAX_CATEGORIES = 25;
const MAX_ITEMS = 100;
const NO_FILTERS = { search: "", category: "", status: "" };

/** Suggestions while typing a category name; any other name works too. */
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

type Row = MenuItem & { sectionId: string; category: string; categoryActive: boolean };
type ItemStatus = "active" | "disabled" | "out";
type Open =
  | { kind: "category"; id: string; name: string }
  | { kind: "item"; row: Row | null }
  | { kind: "view"; row: Row };

const STATUS: Record<ItemStatus, { label: string; tone: string }> = {
  active: { label: "Active", tone: "text-emerald-300" },
  disabled: { label: "Disabled", tone: "text-silver-500" },
  out: { label: "Out of stock", tone: "text-amber-300" },
};
const STATUS_OPTIONS = Object.entries(STATUS).map(([value, { label }]) => ({ value, label }));

const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
const statusOf = (item: MenuItem): ItemStatus => (item.active === false ? "disabled" : item.outOfStock ? "out" : "active");
const statusFields = (status: ItemStatus) => ({ active: status !== "disabled", outOfStock: status === "out" });

/** Digital Menu: the Category list and the Menu items list share one saved menu. */
export function MenuManager({
  credential,
  view,
  onView,
  readOnly = false,
}: {
  credential: string;
  view: "categories" | "items";
  onView?: (view: "categories" | "items") => void;
  /** Single product plan: the same list without any edit control. */
  readOnly?: boolean;
}) {
  const { confirm } = useConfirm();
  const [sections, setSections] = useState<MenuSection[] | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<Open | null>(null);
  const [draft, setDraft] = useState(NO_FILTERS);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setError("");
    try {
      setSections((await getOwnerMenu(credential)).sections ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the menu.");
    }
  }, [credential]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Every change starts from the saved menu, so another open screen is not overwritten. */
  const update = async (change: (current: MenuSection[]) => MenuSection[]) => {
    const latest = (await getOwnerMenu(credential)).sections ?? [];
    setSections((await saveOwnerMenu(credential, change(latest))).sections ?? []);
  };

  const quick = async (change: (current: MenuSection[]) => MenuSection[]) => {
    setSaving(true);
    setError("");
    try {
      await update(change);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the menu.");
    } finally {
      setSaving(false);
    }
  };

  const list = sections ?? [];
  const loading = sections === null && !error;
  const rows: Row[] = list.flatMap((section) =>
    section.items.map((item) => ({
      ...item,
      sectionId: section.id,
      category: section.name,
      categoryActive: section.active !== false,
    }))
  );

  const showFiltered = (next: typeof NO_FILTERS) => {
    setDraft(next);
    setFilters(next);
    setPage(1);
  };

  const patchItem = (row: Row, patch: Partial<MenuItem>) =>
    quick((current) =>
      current.map((section) =>
        section.id === row.sectionId
          ? { ...section, items: section.items.map((item) => (item.id === row.id ? { ...item, ...patch } : item)) }
          : section
      )
    );

  const deleteCategory = async (section: MenuSection) => {
    const count = section.items.length;
    const ok = await confirm({
      title: `Delete ${section.name}?`,
      message: count
        ? `This category has ${count} menu ${count === 1 ? "item" : "items"}. The category and ${count === 1 ? "this item" : `all ${count} items`} will be deleted. This can't be undone.`
        : "This category is empty. This can't be undone.",
      confirmLabel: count ? `Delete category and ${count} ${count === 1 ? "item" : "items"}` : "Delete category",
      danger: true,
    });
    if (ok) await quick((current) => current.filter((item) => item.id !== section.id));
  };

  const deleteItem = async (row: Row) => {
    const ok = await confirm({
      title: `Delete ${row.name}?`,
      message: "It will be removed from the menu. This can't be undone.",
      confirmLabel: "Delete item",
      danger: true,
    });
    if (ok) {
      await quick((current) =>
        current.map((section) => ({ ...section, items: section.items.filter((item) => item.id !== row.id) }))
      );
    }
  };

  const saveCategory = (id: string, rawName: string) => {
    const name = rawName.trim();
    return update((current) => {
      if (current.some((section) => section.id !== id && section.name.trim().toLowerCase() === name.toLowerCase())) {
        throw new Error("This category already exists.");
      }
      if (id) return current.map((section) => (section.id === id ? { ...section, name } : section));
      if (current.length >= MAX_CATEGORIES) throw new Error(`A menu can have up to ${MAX_CATEGORIES} categories.`);
      return [...current, { id: newId("sec"), name, active: true, items: [] }];
    });
  };

  const saveItem = (previous: Row | null, item: MenuItem, sectionId: string) =>
    update((current) => {
      const target = current.find((section) => section.id === sectionId);
      if (!target) throw new Error("This category was deleted. Choose another one.");
      const stays = previous?.sectionId === sectionId;
      if (!stays && target.items.length >= MAX_ITEMS) {
        throw new Error(`A category can have up to ${MAX_ITEMS} items.`);
      }
      return current.map((section) => {
        if (stays && section.id === sectionId) {
          return { ...section, items: section.items.map((old) => (old.id === item.id ? item : old)) };
        }
        const items = section.items.filter((old) => old.id !== item.id);
        return { ...section, items: section.id === sectionId ? [...items, item] : items };
      });
    });

  const cards = (
    <>
      <StatCard label="Categories" value={list.length} icon={LayoutList} loading={loading} error={error} />
      <StatCard label="Menu items" value={rows.length} icon={UtensilsCrossed} loading={loading} error={error} />
      <StatCard label="Out of stock" value={rows.filter((row) => statusOf(row) === "out").length} icon={PackageX} loading={loading} error={error} />
      <StatCard label="Disabled items" value={rows.filter((row) => statusOf(row) === "disabled").length} icon={PackageX} tone="text-silver-500" loading={loading} error={error} />
    </>
  );
  const search = filters.search.trim().toLowerCase();
  const searchBox = (placeholder: string) => (
    <input
      value={draft.search}
      onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))}
      placeholder={placeholder}
      aria-label={placeholder}
      className={`${FILTER_CONTROL} sm:w-52`}
    />
  );

  const categories = list.filter(
    (section) =>
      (!search || section.name.toLowerCase().includes(search)) &&
      (!filters.status || (filters.status === "disabled") === (section.active === false))
  );
  const items = rows.filter(
    (row) =>
      (!search || `${row.name} ${row.description || ""}`.toLowerCase().includes(search)) &&
      (!filters.category || row.sectionId === filters.category) &&
      (!filters.status || statusOf(row) === filters.status)
  );

  return (
    <>
      {view === "categories" ? (
        <ListLayout
          title="Category"
          summary={loading ? "Loading…" : `${categories.length} ${categories.length === 1 ? "category" : "categories"}`}
          cards={cards}
          onApply={() => showFiltered(draft)}
          onReset={() => showFiltered(NO_FILTERS)}
          actions={
            <button type="button" className={PRIMARY_ACTION} disabled={loading} onClick={() => setOpen({ kind: "category", id: "", name: "" })}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add category
            </button>
          }
          filters={
            <>
              {searchBox("Search category")}
              <FilterSelect
                label="Status"
                value={draft.status}
                onChange={(status) => setDraft((value) => ({ ...value, status }))}
                options={[{ value: "", label: "All statuses" }, ...STATUS_OPTIONS.filter((option) => option.value !== "out")]}
              />
            </>
          }
        >
          <DataTable
            rows={categories}
            rowKey={(section) => section.id}
            loading={loading}
            error={error}
            empty={list.length ? "No category matches these filters." : "No category yet. Press Add category to start."}
            columns={[
              { key: "name", header: "Name", cell: (section) => <span className="text-[12.5px] font-semibold text-white">{section.name}</span> },
              { key: "items", header: "Items", cell: (section) => <span className="text-[12px]">{section.items.length}</span> },
              { key: "status", header: "Status", cell: (section) => <StatusText status={section.active === false ? "disabled" : "active"} /> },
              {
                key: "actions",
                header: "Actions",
                cell: (section) => (
                  <Actions>
                    <RowAction
                      label="View"
                      subject={section.name}
                      onClick={() => {
                        showFiltered({ ...NO_FILTERS, category: section.id });
                        onView?.("items");
                      }}
                    />
                    <RowAction label="Edit" subject={section.name} onClick={() => setOpen({ kind: "category", id: section.id, name: section.name })} />
                    <RowAction
                      label={section.active === false ? "Enable" : "Disable"}
                      subject={section.name}
                      disabled={saving}
                      onClick={() =>
                        void quick((current) =>
                          current.map((item) => (item.id === section.id ? { ...item, active: section.active === false } : item))
                        )
                      }
                    />
                    <RowAction label="Delete" subject={section.name} tone="danger" disabled={saving} onClick={() => void deleteCategory(section)} />
                  </Actions>
                ),
              },
            ]}
          />
        </ListLayout>
      ) : (
        <ListLayout
          title="Menu items"
          summary={loading ? "Loading…" : `${items.length} ${items.length === 1 ? "item" : "items"}`}
          cards={cards}
          onApply={() => showFiltered(draft)}
          onReset={() => showFiltered(NO_FILTERS)}
          actions={
            readOnly ? null : (
              <button
                type="button"
                className={PRIMARY_ACTION}
                disabled={loading}
                onClick={() => setOpen(list.length ? { kind: "item", row: null } : { kind: "category", id: "", name: "" })}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {list.length ? "Add menu item" : "Add category first"}
              </button>
            )
          }
          filters={
            <>
              {searchBox("Search menu item")}
              <FilterSelect
                label="Category"
                value={draft.category}
                onChange={(category) => setDraft((value) => ({ ...value, category }))}
                options={[{ value: "", label: "All categories" }, ...list.map((section) => ({ value: section.id, label: section.name }))]}
              />
              <FilterSelect
                label="Status"
                value={draft.status}
                onChange={(status) => setDraft((value) => ({ ...value, status }))}
                options={[{ value: "", label: "All statuses" }, ...STATUS_OPTIONS]}
              />
            </>
          }
        >
          <DataTable<Row>
            rows={items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
            rowKey={(row) => row.id}
            loading={loading}
            error={error}
            empty={rows.length ? "No menu item matches these filters." : "No menu item yet."}
            pagination={{ page, pageSize: PAGE_SIZE, total: items.length, onPageChange: setPage }}
            columns={[
              { key: "photo", header: "Photo", cell: (row) => <Photo item={row} /> },
              {
                key: "name",
                header: "Name",
                cell: (row) => (
                  <div className="min-w-[8rem]">
                    <p className="text-[12.5px] font-semibold text-white">{row.name}</p>
                    {row.diet ? (
                      <p className={`text-[10.5px] ${row.diet === "veg" ? "text-emerald-400" : "text-red-300"}`}>
                        {row.diet === "veg" ? "Veg" : "Non-veg"}
                      </p>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "category",
                header: "Category",
                cell: (row) => (
                  <span className="text-[12px]">
                    {row.category}
                    {row.categoryActive ? "" : " (disabled)"}
                  </span>
                ),
              },
              { key: "price", header: "Price", cell: (row) => <span className="whitespace-nowrap text-[12px]">{row.price || "—"}</span> },
              { key: "status", header: "Status", cell: (row) => <StatusText status={statusOf(row)} /> },
              ...(readOnly
                ? []
                : [
                    {
                      key: "actions",
                      header: "Actions",
                      cell: (row: Row) => (
                        <Actions>
                          <RowAction label="View" subject={row.name} onClick={() => setOpen({ kind: "view", row })} />
                          <RowAction label="Edit" subject={row.name} onClick={() => setOpen({ kind: "item", row })} />
                          {row.active === false ? (
                            <RowAction label="Enable" subject={row.name} disabled={saving} onClick={() => void patchItem(row, { active: true })} />
                          ) : (
                            <>
                              <RowAction
                                label={row.outOfStock ? "In stock" : "Out of stock"}
                                subject={row.name}
                                disabled={saving}
                                onClick={() => void patchItem(row, { outOfStock: !row.outOfStock })}
                              />
                              <RowAction label="Disable" subject={row.name} disabled={saving} onClick={() => void patchItem(row, { active: false })} />
                            </>
                          )}
                          <RowAction label="Delete" subject={row.name} tone="danger" disabled={saving} onClick={() => void deleteItem(row)} />
                        </Actions>
                      ),
                    },
                  ]),
            ]}
          />
        </ListLayout>
      )}

      {open?.kind === "category" ? (
        <CategoryDialog
          name={open.name}
          isNew={!open.id}
          taken={list.map((section) => section.name.trim().toLowerCase())}
          onClose={() => setOpen(null)}
          onSave={(name) => saveCategory(open.id, name)}
        />
      ) : null}
      {open?.kind === "item" ? (
        <ItemDialog
          credential={credential}
          row={open.row}
          sections={list}
          defaultCategory={filters.category}
          onClose={() => setOpen(null)}
          onSave={(item, sectionId) => saveItem(open.row, item, sectionId)}
        />
      ) : null}
      {open?.kind === "view" ? (
        <Dialog title={open.row.name} onClose={() => setOpen(null)}>
          <div className="space-y-3 overflow-y-auto p-5 text-[12.5px] text-silver-200">
            {open.row.image ? <img src={open.row.image} alt={open.row.name} className="max-h-56 w-full rounded-xl object-cover" /> : null}
            <p>Category: {open.row.category}</p>
            <p>Price: {open.row.price || "—"}</p>
            <p>Type: {open.row.diet === "veg" ? "Veg" : open.row.diet === "nonveg" ? "Non-veg" : "Not set"}</p>
            <p>Status: {STATUS[statusOf(open.row)].label}</p>
            <p className="break-words">Description: {open.row.description || "—"}</p>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>;
}

function StatusText({ status }: { status: ItemStatus }) {
  return <span className={`whitespace-nowrap text-[12px] font-semibold ${STATUS[status].tone}`}>{STATUS[status].label}</span>;
}

function Photo({ item }: { item: MenuItem }) {
  return item.image ? (
    <img src={item.image} alt="" loading="lazy" className="h-11 w-11 rounded-lg object-cover" />
  ) : (
    <span className="grid h-11 w-11 place-items-center rounded-lg border border-dashed border-white/15 text-silver-600">
      <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

function CategoryDialog({
  name: initial,
  isNew,
  taken,
  onClose,
  onSave,
}: {
  name: string;
  isNew: boolean;
  taken: string[];
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  return (
    <DialogForm title={isNew ? "Add category" : `Edit ${initial}`} onClose={onClose} onSubmit={() => onSave(name)}>
      <DialogField label="Category name">
        <input
          required
          pattern=".*\S.*"
          maxLength={60}
          list="menu-category-names"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={FILTER_CONTROL}
        />
      </DialogField>
      <datalist id="menu-category-names">
        {MENU_PRESETS.filter((preset) => !taken.includes(preset.toLowerCase())).map((preset) => (
          <option key={preset} value={preset} />
        ))}
      </datalist>
    </DialogForm>
  );
}

function ItemDialog({
  credential,
  row,
  sections,
  defaultCategory,
  onClose,
  onSave,
}: {
  credential: string;
  row: Row | null;
  sections: MenuSection[];
  defaultCategory: string;
  onClose: () => void;
  onSave: (item: MenuItem, sectionId: string) => Promise<void>;
}) {
  const [item, setItem] = useState({
    name: row?.name ?? "",
    price: row?.price ?? "",
    description: row?.description ?? "",
    image: row?.image ?? null,
    diet: row?.diet ?? ("" as NonNullable<MenuItem["diet"]>),
  });
  const [sectionId, setSectionId] = useState(row?.sectionId || defaultCategory || (sections.length === 1 ? sections[0].id : ""));
  const [status, setStatus] = useState<ItemStatus>(row ? statusOf(row) : "active");
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const set = (patch: Partial<typeof item>) => setItem((current) => ({ ...current, ...patch }));

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setPhotoError("");
    try {
      set({ image: (await uploadMenuImage(credential, await compressImage(file))).url });
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Could not upload that photo.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <DialogForm
      title={row ? `Edit ${row.name}` : "Add menu item"}
      onClose={onClose}
      onSubmit={async () => {
        if (uploading) throw new Error("Wait for the photo to finish uploading.");
        await onSave(
          { id: row?.id ?? newId("itm"), ...item, name: item.name.trim(), price: item.price.trim(), ...statusFields(status) },
          sectionId
        );
      }}
    >
      <DialogField label="Category">
        <select required value={sectionId} onChange={(event) => setSectionId(event.target.value)} className={FILTER_CONTROL}>
          <option value="">Choose a category</option>
          {sections.map((section) => (
            <option key={section.id} value={section.id}>{section.name}</option>
          ))}
        </select>
      </DialogField>
      <DialogField label="Name">
        <input required pattern=".*\S.*" maxLength={90} value={item.name} onChange={(event) => set({ name: event.target.value })} className={FILTER_CONTROL} />
      </DialogField>
      <div className="grid grid-cols-2 gap-3">
        <DialogField label="Price">
          <input required pattern=".*\S.*" maxLength={24} value={item.price} placeholder="₹250" onChange={(event) => set({ price: event.target.value })} className={FILTER_CONTROL} />
        </DialogField>
        <DialogField label="Veg / Non-veg">
          <select value={item.diet} onChange={(event) => set({ diet: event.target.value as typeof item.diet })} className={FILTER_CONTROL}>
            <option value="">Not set</option>
            <option value="veg">Veg</option>
            <option value="nonveg">Non-veg</option>
          </select>
        </DialogField>
      </div>
      <DialogField label="Description">
        <textarea rows={3} maxLength={280} value={item.description} onChange={(event) => set({ description: event.target.value })} className={`${FILTER_CONTROL} py-2`} />
      </DialogField>
      <DialogField label="Status">
        <select value={status} onChange={(event) => setStatus(event.target.value as ItemStatus)} className={FILTER_CONTROL}>
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </DialogField>
      <div>
        <p className="mb-1 text-[11px] font-semibold text-silver-400">Photo</p>
        <div className="flex flex-wrap items-center gap-2">
          {item.image ? <img src={item.image} alt="Selected" className="h-14 w-14 rounded-lg object-cover" /> : null}
          <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[11.5px] font-semibold text-silver-200 focus-within:border-amber-400 hover:bg-white/5">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />}
            {uploading ? "Uploading…" : item.image ? "Change photo" : "Add photo"}
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              className="sr-only"
              onChange={(event) => {
                void upload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          {item.image ? (
            <button type="button" onClick={() => set({ image: null })} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[11.5px] font-semibold text-silver-300 hover:text-white">
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove photo
            </button>
          ) : null}
        </div>
        {photoError ? <p role="alert" className="mt-1.5 text-[11.5px] text-red-300">{photoError}</p> : null}
      </div>
    </DialogForm>
  );
}
