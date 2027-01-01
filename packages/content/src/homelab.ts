import homelabData from "../data/homelab.json" with { type: "json" };
import type { HomelabTour } from "./types.ts";

/** Not in index.ts, where every page would download it. */
export const homelab: HomelabTour = homelabData as HomelabTour;
