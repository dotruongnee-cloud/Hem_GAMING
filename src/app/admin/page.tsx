import { redirect } from "next/navigation";
import { apiOrigin } from "@/data/hemData";

export default function AdminRedirectPage() {
  redirect(`${apiOrigin}/admin`);
}
