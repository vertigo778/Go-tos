import { redirect } from "next/navigation";

/** Saved lists now live on the dashboard. */
export default function SavedPage() {
  redirect("/me?tab=saved");
}
