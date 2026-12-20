import { CATEGORIES, type Category } from "@/lib/types";

/** Category picker for list forms. */
export function CategoryField({ defaultValue = "food", className }: { defaultValue?: Category; className: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">Category</span>
      <select name="category" required defaultValue={defaultValue} className={className}>
        {CATEGORIES.map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
      <span className="text-xs text-muted">Pick Mixed when a list covers more than one kind of place.</span>
    </label>
  );
}
