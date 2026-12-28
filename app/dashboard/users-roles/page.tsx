import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/bookingAuth";
import AdminUsersAndRoles from "@/components/newbookings/AdminUsersAndRoles";
import BackToCalendarButton from "@/components/newbookings/BackToCalendarButton";
import NewBookingsHeader from "@/components/newbookings/NewBookingsHeader";

export const metadata = {
  title: "Nastavenia | Telio NTC",
};

export default async function UsersAndRolesPage() {
  const session = await getSession();
  if (!session) redirect("/newbookings");
  if (session.role !== "admin") redirect("/dashboard/newbookings");

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-900" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
      <NewBookingsHeader currentUser={session} activeTab="settings" />
      <main className="px-4 py-6 text-slate-900 sm:px-6 lg:py-8">
        {/* Mobile webview compatibility dummy first-child */}
        <div className="hidden" aria-hidden="true" />
        <div className="mx-auto max-w-[1500px]">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Nastavenia</h1>
              <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">Správa používateľských rolí a rezervačných privilégií.</p>
            </div>
            <BackToCalendarButton className="self-start sm:self-auto" />
          </div>
          <AdminUsersAndRoles />
        </div>
      </main>
    </div>
  );
}
