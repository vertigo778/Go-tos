/** Public / private choice when making a list. */
export function VisibilityField({ defaultValue = "private" }: { defaultValue?: "public" | "private" }) {
  const opt = "flex-1 flex items-start gap-2.5 rounded-xl border border-line-2 bg-paper px-4 py-3 cursor-pointer has-[:checked]:border-accent has-[:checked]:bg-accent-wash";
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="text-sm font-semibold mb-1.5">Who can see it</legend>
      <div className="flex flex-wrap gap-2.5">
        <label className={opt}>
          <input type="radio" name="visibility" value="public" defaultChecked={defaultValue === "public"} className="mt-1 accent-[var(--color-accent)]" />
          <span>
            <span className="block font-semibold">Public</span>
            <span className="block text-xs text-muted">Anyone can find and vote on it. Goes live once it has 3 places.</span>
          </span>
        </label>
        <label className={opt}>
          <input type="radio" name="visibility" value="private" defaultChecked={defaultValue === "private"} className="mt-1 accent-[var(--color-accent)]" />
          <span>
            <span className="block font-semibold">Private</span>
            <span className="block text-xs text-muted">Only you can see it. You can publish it later.</span>
          </span>
        </label>
      </div>
    </fieldset>
  );
}
