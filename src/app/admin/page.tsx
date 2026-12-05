import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/modules/auth/session";

export default async function AdminEntry() {
  redirect((await getCurrentAdmin()) ? "/admin/dashboard" : "/admin/login");
}
