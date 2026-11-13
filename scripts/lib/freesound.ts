import fs from "node:fs";
import path from "node:path";

export type FreesoundLicense = "CC0" | "CC-BY";

export type FreesoundResult = {
  id: number;
  name: string;
  username: string;
  license: FreesoundLicense;
  previewUrl: string;
  durationSeconds: number;
};

type RawFreesoundResult = {
  id: number;
  name: string;
  username: string;
  license: string;
  previews: Record<string, string>;
  duration: number;
};

/** Only plain CC0 and plain CC-BY are allowed — CC-BY-SA/NC/ND are deliberately excluded. */
export const classifyLicense = (licenseUrl: string): FreesoundLicense | null => {
  if (licenseUrl.includes("/publicdomain/zero/")) return "CC0";
  if (/\/licenses\/by\/[\d.]+\/?$/.test(licenseUrl)) return "CC-BY";
  return null;
};

const toResult = (raw: RawFreesoundResult, license: FreesoundLicense): FreesoundResult => ({
  id: raw.id,
  name: raw.name,
  username: raw.username,
  license,
  previewUrl: raw.previews["preview-hq-mp3"],
  durationSeconds: raw.duration,
});

export const searchSound = async (
  query: string,
  opts: { apiKey: string; maxDurationSec?: number; fetchFn?: typeof fetch },
): Promise<FreesoundResult[]> => {
  const fetchFn = opts.fetchFn ?? fetch;
  const url = new URL("https://freesound.org/apiv2/search/text/");
  url.searchParams.set("query", query);
  url.searchParams.set("fields", "id,name,username,license,previews,duration");
  url.searchParams.set("token", opts.apiKey);

  const res = await fetchFn(url.toString());
  if (!res.ok) {
    throw new Error(`freesound search ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as { results: RawFreesoundResult[] };

  const out: FreesoundResult[] = [];
  for (const raw of data.results) {
    const license = classifyLicense(raw.license);
    if (!license) continue;
    if (opts.maxDurationSec !== undefined && raw.duration > opts.maxDurationSec) continue;
    const previewUrl = raw.previews["preview-hq-mp3"];
    if (!previewUrl) continue;
    out.push(toResult(raw, license));
  }
  return out;
};

export const downloadSound = async (
  result: FreesoundResult,
  destFile: string,
  opts: { fetchFn?: typeof fetch } = {},
): Promise<void> => {
  const fetchFn = opts.fetchFn ?? fetch;
  const res = await fetchFn(result.previewUrl);
  if (!res.ok) {
    throw new Error(`freesound download ${res.status}: ${await res.text()}`);
  }
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  fs.writeFileSync(destFile, Buffer.from(await res.arrayBuffer()));
};
