import "./load-env";
import { runDemoSeed } from "../src/lib/store/seed";
import { getDataFilePath } from "../src/lib/store";

runDemoSeed()
  .then((summary) => {
    console.log("Seed completed:", summary);
    console.log("Data file:", getDataFilePath());
  })
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  });
