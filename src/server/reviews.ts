/*
 * Keep submission, moderation and media delivery separate. Only the admin router can list
 * raw records or decide their status.
 */
import crypto from "node:crypto";
import path from "node:path";
import express from "express";
import { dataDir, readContent } from "../admin/content-store";
import { loadReviews, saveReviews } from "./review-store";
import { reviewFiles } from "./review-media";
import { publicCors, rateLimit, sensitiveRequestGuard } from "./security";
import { writePrivateUpload } from "./storage";
import { uploadBudgetBytes, uploadedBytes } from "./upload-files";
import type { Review } from "../reviews/types";

const folder = path.join(dataDir, "review-media");
export const reviews = express.Router();
export const reviewAdmin = express.Router();
const field = (value: unknown, max: number) =>
  typeof value === "string" && value.length <= max ? value.trim() : "";

// Bound simultaneous JSON bodies and media processing on a small service.
let processing = 0;
const limitUploads: express.RequestHandler = (_req, res, next) => {
  if (processing >= 2)
    return res
      .status(503)
      .json({ error: "Uploads are busy. Please try again shortly." });
  processing++;
  res.once("close", () => {
    processing--;
  });
  next();
};

reviews.post(
  "/",
  sensitiveRequestGuard,
  rateLimit(5, 15 * 60000),
  limitUploads,
  express.json({ limit: "28mb" }),
  async (req, res, next) => {
    try {
      const data = req.body ?? {};
      const name = field(data.name, 100),
        place = field(data.place, 120);
      const email = field(data.email, 254),
        phone = field(data.phone, 20);
      const product = readContent().products.find(
        (p) => p.id === data.productId,
      );
      const rating = data.rating;
      if (
        !name ||
        !place ||
        !product ||
        !/^[6-9]\d{9}$/.test(phone) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5 ||
        typeof (data.message ?? "") !== "string" ||
        data.message?.length > 1500 ||
        data.consent !== true
      )
        return res
          .status(400)
          .json({
            error:
              "Check your details, product, rating and permission to publish.",
          });
      const files = await reviewFiles(data.media ?? []).catch(() => null);
      if (!files)
        return res
          .status(400)
          .json({
            error:
              "Choose up to four valid JPEG, PNG, WebP, MP4 or WebM files totalling 20 MB or less.",
          });
      // Read after processing so concurrent approvals and submissions are retained.
      const rows = loadReviews(dataDir);
      if (
        rows.length >= 2000 ||
        uploadedBytes([folder]) +
          files.reduce((n, f) => n + f.bytes.length, 0) >
          uploadBudgetBytes(process.env.REVIEW_STORAGE_MB, 256)
      )
        return res
          .status(507)
          .json({ error: "Review storage is full. Please contact Areva." });
      const row: Review = {
        id: crypto.randomUUID(),
        status: "pending",
        submitted: new Date().toISOString(),
        name,
        nameConsent: data.nameConsent === true,
        commentConsent: data.commentConsent === true,
        place,
        email,
        phone,
        product: product.name,
        productId: product.id,
        message: field(data.message, 1500),
        rating,
        media: files.map((f) => f.file),
      };
      // Roll back the whole batch if any write or the final metadata commit fails.
      function write(index: number) {
        if (index === files!.length)
          return saveReviews(dataDir, [row, ...rows]);
        const file = files![index];
        writePrivateUpload(path.join(folder, file.file), file.bytes, () =>
          write(index + 1),
        );
      }
      write(0);
      res.status(201).json({ status: "pending" });
    } catch (error) {
      next(error);
    }
  },
);

/*
 * Check the parent review on every public request so withdrawing approval also hides its
 * attachments.
 */
function serveMedia(admin: boolean): express.RequestHandler {
  return (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    const file = req.params.file;
    if (
      !/^[a-f0-9-]{36}\.(webp|mp4|webm)$/.test(file) ||
      !loadReviews(dataDir).some(
        (row) =>
          (admin || row.status === "approved") && row.media.includes(file),
      )
    )
      return res.sendStatus(404);
    res.sendFile(file, { root: folder, cacheControl: false });
  };
}
reviews.get("/media/:file", publicCors, serveMedia(false));
// Mounted behind the shared admin session and same-origin write guards.
reviewAdmin.get("/media/:file", serveMedia(true));
reviewAdmin.get("/", (_req, res) => res.json(loadReviews(dataDir)));
reviewAdmin.patch("/:id", (req, res) => {
  const rows = loadReviews(dataDir);
  const item = rows.find((row) => row.id === req.params.id);
  if (!item) return res.sendStatus(404);
  const { status, expected } = req.body;
  if (!["approved", "rejected"].includes(status))
    return res.status(400).json({ error: "Choose Approve or Reject." });
  // Older forms did not collect permission for every public field.
  const addName = req.body.confirmNamePermission === true &&
    status === "approved" && expected === "approved" && !item.nameConsent;
  const addComment = req.body.confirmCommentPermission === true &&
    status === "approved" && expected === "approved" && !!item.message && !item.commentConsent;
  if (item.status !== expected || (status === expected && !addName && !addComment))
    return res
      .status(409)
      .json({ error: "This review changed. Refresh the queue." });
  if (addName) item.nameConsent = true;
  if (addComment) item.commentConsent = true;
  item.status = status;
  item.decided = new Date().toISOString();
  saveReviews(dataDir, rows);
  res.json(item);
});
reviewAdmin.get("/count", (_req, res) =>
  res.json({
    pending: loadReviews(dataDir).filter((row) => row.status === "pending")
      .length,
  }),
);
