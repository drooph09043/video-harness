/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
// public/ stays the default — it holds junctions into /characters, /assets, /brands
// (see scripts/lib/publicLinks.ts) rather than the whole project, so Remotion's
// "copy public dir" render step doesn't drag node_modules along with it.
