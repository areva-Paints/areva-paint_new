/*
 * Map coating categories to committed artwork and accessible descriptions.
 * Artwork is served locally; no image-generation service is called at runtime.
 */
/** Decorative range photography; individual product photos remain admin-managed. */
export const CATEGORY_ART: Record<
  string,
  { image: string; ink: string; paper: string; tint: string }
> = {
  interior: {
    image: "/assets/images/hero_architectural_living_1793203849445.jpg",
    ink: "#421257",
    paper: "#fffaf2",
    tint: "#e8d8ee",
  },
  exterior: {
    image: "/assets/images/room_visualizer_exterior_1793203850484.jpg",
    ink: "#123d6a",
    paper: "#f1fbff",
    tint: "#b6e4f6",
  },
  waterproofing: {
    image: "/assets/images/category-waterproofing.webp",
    ink: "#155d2c",
    paper: "#f4fff6",
    tint: "#bde5c8",
  },
  "tile-adhesives": {
    image: "/assets/images/category-tile-adhesives.webp",
    ink: "#873c24",
    paper: "#fff7ee",
    tint: "#f4dcc0",
  },
  sealants: {
    image: "/assets/images/category-sealants.webp",
    ink: "#165b57",
    paper: "#f0fffc",
    tint: "#bce7df",
  },
  "putty-primers": {
    image: "/assets/images/category-putty-primers.webp",
    ink: "#454e7a",
    paper: "#f6f8ff",
    tint: "#d3ddf4",
  },
  textures: {
    image: "/assets/images/category-textures.webp",
    ink: "#7d2850",
    paper: "#fff3f7",
    tint: "#f1cddd",
  },
  chemicals: {
    image: "/assets/images/category-chemicals.webp",
    ink: "#654810",
    paper: "#fff9e8",
    tint: "#eed68f",
  },
  "special-products": {
    image: "/assets/images/more/services.webp",
    ink: "#552763",
    paper: "#fff8f3",
    tint: "#f1ddeb",
  },
};
