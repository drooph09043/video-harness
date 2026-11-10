import fs from "node:fs";
import path from "node:path";
import { assetsDir } from "../lib/paths";

export const asset = (slug: string, filePath: string): boolean => {
  if (!fs.existsSync(filePath)) {
    console.log(`asset ${slug}: FAILED — "${filePath}" does not exist`);
    return false;
  }
  fs.mkdirSync(assetsDir(slug), { recursive: true });
  const dest = path.join(assetsDir(slug), path.basename(filePath));
  fs.copyFileSync(filePath, dest);
  console.log(`asset ${slug}: registered ${path.basename(filePath)}`);
  return true;
};
