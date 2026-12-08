import { readStore } from "@/lib/store";
import { byKeys } from "@/lib/store/sort";
import { Navbar } from "@/components/Navbar";
import { SetupNotice } from "@/components/SetupNotice";
import { classifyStorageError, STORAGE_MESSAGE } from "@/lib/http/safe-route";
import { PrintCenterClient } from "@/components/PrintCenterClient";

export const dynamic = "force-dynamic";

export default async function PrintPage() {
  let data;
  try {
    const store = await readStore();
    data = {
      allRooms: [...store.rooms].sort(byKeys((r) => r.roomCode)),
      allAssignments: [...store.seatAssignments].sort(
        byKeys(
          (a) => a.examDate,
          (a) => a.examSlot,
          (a) => a.roomCode
        )
      ),
      allDuties: store.invigilationDuties
    };
  } catch (err) {
    const kind = classifyStorageError(err);
    return (
      <>
        <Navbar />
        <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
          <SetupNotice
            title={kind === "storage" ? "Data file problem" : "Could not load print data"}
            message={
              kind === "storage"
                ? STORAGE_MESSAGE
                : "An unexpected error occurred while loading data. Please refresh and try again."
            }
            showSteps={kind === "storage"}
          />
        </main>
      </>
    );
  }
  const { allRooms, allAssignments, allDuties } = data;

  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <PrintCenterClient rooms={allRooms} assignments={allAssignments} duties={allDuties} />
      </main>
    </>
  );
}
