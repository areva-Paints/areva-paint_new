/*
 * Validate customer attachments separately from public CMS uploads. Only sanitized output
 * receives private storage keys.
 */
import crypto from "node:crypto";
import { maxBytes, maxFiles, reviewTypes } from "../reviews/types";

/*
 * Create fresh media without the customer's filename, EXIF/GPS or container tags.
 */
async function sanitize(bytes: Buffer, mime: string) {
  if (mime.startsWith("image/")) {
    const { default: sharp } = await import("sharp");
    const image = sharp(bytes, {
      limitInputPixels: 32_000_000,
      failOn: "error",
    });
    if ("image/" + (await image.metadata()).format !== mime) throw Error();
    return image
      .rotate()
      .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
  }
  const {
    Input,
    Output,
    BufferSource,
    BufferTarget,
    Conversion,
    WEBM,
    MP4,
    WebMOutputFormat,
    Mp4OutputFormat,
  } = await import("mediabunny");
  const mp4 = mime === "video/mp4";
  const input = new Input({
    source: new BufferSource(bytes),
    formats: [mp4 ? MP4 : WEBM],
  });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw Error();
    const target = new BufferTarget();
    const output = new Output({
      target,
      format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    });
    const job = await Conversion.init({
      input,
      output,
      tracks: "primary",
      tags: {},
    });
    if (!job.isValid || !job.utilizedTracks.includes(video)) throw Error();
    await job.execute();
    return Buffer.from(target.buffer!);
  } finally {
    input.dispose();
  }
}

/*
 * Enforce the attachment count and combined byte limit before accepting review media.
 */
export async function reviewFiles(files: unknown) {
  if (!Array.isArray(files) || files.length > maxFiles) throw Error();
  const result: { file: string; bytes: Buffer }[] = [];
  let total = 0;
  for (const file of files) {
    const match =
      typeof file === "string" &&
      /^data:([^;,]{1,30});base64,([A-Za-z0-9+/]+={0,2})$/.exec(file);
    if (!match || !reviewTypes.includes(match[1])) throw Error();
    const bytes = Buffer.from(match[2], "base64");
    total += bytes.length;
    if (total > maxBytes || !bytes.length) throw Error();
    const clean = await sanitize(bytes, match[1]);
    const ext = match[1].startsWith("image/") ? "webp" : match[1].split("/")[1];
    result.push({ file: crypto.randomUUID() + "." + ext, bytes: clean });
  }
  return result;
}
