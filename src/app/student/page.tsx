import { Navbar } from "@/components/Navbar";
import { StudentLookupClient } from "@/components/StudentLookupClient";

export default function StudentPage() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <StudentLookupClient />
      </main>
    </>
  );
}
