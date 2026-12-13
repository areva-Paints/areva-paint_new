/*
 * Share upload types and media detection across the gallery editors and public renderers.
 */
import { IMAGE_MIME_TYPES } from "./uploadLimits";

export const galleryTypes = [...IMAGE_MIME_TYPES, "video/mp4", "video/webm"];

/*
 * Existing galleries store media in the image field. Only server-owned videos are
 * playable, including their resolved URLs on the separate frontend.
 */
export function galleryVideo(src = "") {
  return /^(?:https?:\/\/[^/]+)?\/uploads\/[a-f0-9-]+\.(mp4|webm)$/.test(src);
}

/*
 * Use a neutral item count for albums containing both photos and videos.
 */
export function galleryCount(files: { image: string }[]) {
  const videos = files.filter(file => galleryVideo(file.image)).length;
  if (videos && videos !== files.length) return files.length + " items";
  const type = videos ? "video" : "photo";
  return files.length + " " + type + (files.length === 1 ? "" : "s");
}
