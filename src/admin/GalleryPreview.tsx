/*
 * Use the same media detection for previews and checks before publishing gallery edits.
 */
import React from "react";
import { galleryVideo } from "../data/galleryMedia";
import { ImagePreview, checkImage } from "./ImagePreview";

/*
 * Choose the preview element by media type so videos never enter the image loader.
 */
export function GalleryPreview({src, alt}: {src: string; alt: string}) {
  return galleryVideo(src)
    ? <video src={src} controls playsInline preload="metadata" aria-label={alt}
        style={{width:"100%", height:"100%", maxHeight:320, objectFit:"contain"}} />
    : <ImagePreview src={src} alt={alt} />;
}

/*
 * Wait for video metadata or a successful image load before accepting the preview.
 */
export function checkMedia(src: string) {
  if (!galleryVideo(src)) return checkImage(src);
  return new Promise<void>((resolve, reject) => {
    const video = document.createElement("video");
    const timeout = window.setTimeout(() => finish(false), 20000);
    function finish(ok: boolean) {
      clearTimeout(timeout);
      video.onerror = video.onloadedmetadata = null;
      video.removeAttribute("src");
      video.load();
      if (ok) resolve();
      else reject(Error("Cannot play this video. Try an H.264 MP4 or WebM file."));
    }
    video.preload = "metadata";
    video.onloadedmetadata = () => finish(video.videoWidth > 0);
    video.onerror = () => finish(false);
    video.src = src;
  });
}
