/*
 * Share upload limits and distinguish private submissions from the smaller approved
 * fields safe for public display.
 */
export const maxFiles = 4;
export const maxBytes = 20 * 1024 * 1024;
export const reviewTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
];

export type PublicReview = { name?: string; message?: string; rating: number; media: string[] };
export type ReviewStatus = "pending" | "approved" | "rejected";
export interface Review extends PublicReview {
  id: string;
  name: string;
  nameConsent?: boolean;
  commentConsent?: boolean;
  phone: string;
  email: string;
  place: string;
  product: string;
  productId: string;
  message: string;
  status: ReviewStatus;
  submitted: string;
  decided?: string;
}
