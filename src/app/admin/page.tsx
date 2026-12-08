import { Navbar } from "@/components/Navbar";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export default function AdminPage() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <AdminDashboardClient />
      </main>
    </>
  );
}
