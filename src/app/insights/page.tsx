import { Navbar } from "@/components/Navbar";
import { InsightsClient } from "@/components/InsightsClient";

export default function InsightsPage() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <InsightsClient />
      </main>
    </>
  );
}
