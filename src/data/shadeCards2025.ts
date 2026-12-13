import type { ShadeCard } from "../admin/content-types";
import type { ColorShade } from "../types";
import { legacyGrouping, type ShadeFamily } from "./shadeFamilies";
import groups from "./shadeCards2025.json";

/*
 * The AP cards print names and codes. HEX previews sample each swatch's centre. Five
 * repeated codes have distinct samples. Keep the printed code for display and a unique
 * key for selection, saved colours and admin history.
 */
export const libraryShades: ColorShade[] = groups.flatMap(({ family, shades }) =>
  shades.map(([name, code, hex, printedCode]) => ({
    name, code, hex, ...(printedCode && { printedCode }),
    family: family as ShadeFamily,
    tones: legacyGrouping(hex).tones,
    goesWellWith: [],
  })),
);
export const libraryCards: ShadeCard[] = groups.map(({ family, slug }) => ({
  id: "ap-" + slug,
  title: family,
  family: family as ShadeFamily,
  url: "/assets/shade-cards/" + slug + ".pdf",
  tones: [],
}));
