import "./load-env";
import { promises as fs } from "node:fs";
import { getDataFilePath } from "../src/lib/store";

const file = getDataFilePath();
fs.rm(file, { force: true }).then(() =>
  console.log(`Deleted ${file}. The app starts empty again.`)
);
