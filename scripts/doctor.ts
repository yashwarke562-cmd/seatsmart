import "./load-env";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getDataFilePath, isEphemeralStorage } from "../src/lib/store";

/** `npm run doctor` checks that the JSON data file can be created and read. */
async function main() {
  const file = getDataFilePath();
  console.log(`OK    Data file location: ${file}`);
  if (isEphemeralStorage()) {
    console.warn("WARN  Serverless host detected: data in the temp folder can reset at any time.");
  }
  try {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const probe = `${file}.doctor`;
    await fs.writeFile(probe, "ok");
    await fs.rm(probe);
    console.log("OK    Folder is writable");
  } catch {
    console.error("FAIL  Cannot write to the data folder. Set DATA_FILE to a writable path.");
    process.exit(1);
  }
  try {
    JSON.parse(await fs.readFile(file, "utf8"));
    console.log("OK    Data file exists and is valid JSON. You are ready: npm run dev");
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      console.log("OK    No data file yet (it is created on first upload). Optional: npm run seed");
    } else {
      console.error("FAIL  Data file is corrupted. Delete it or restore a backup.");
      process.exit(1);
    }
  }
}

void main();
