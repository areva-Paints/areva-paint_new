import fs from "node:fs";
import path from "node:path";
import type { PublicReview, Review } from "../reviews/types";
import { writePrivateJson } from "./storage";

export function loadReviews(dir: string): Review[] {
  const file = path.join(dir, "customer-reviews.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
}

export function saveReviews(dir: string, rows: Review[]) {
  writePrivateJson(path.join(dir, "customer-reviews.json"), rows);
}

// Never spread a submission into a public response or the embedded catalogue.
export function publicReviews(dir: string): PublicReview[] {
  return loadReviews(dir)
    .filter((row) => row.status === "approved")
    .map((row) => ({
      ...(row.nameConsent === true ? { name: row.name } : {}),
      ...(row.commentConsent === true && row.message ? { message: row.message } : {}),
      rating: row.rating,
      media: row.media.map((file) => "/api/reviews/media/" + file),
    }));
}
