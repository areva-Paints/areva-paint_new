/*
 * Display the public review projection only. A missing name or comment can reflect a
 * privacy choice.
 */
import React from "react";
import type { PublicReview } from "../reviews/types";

/*
 * Render approved ratings and attachments even when the optional text fields are absent.
 */
export function GalleryReviews({
  reviews,
  formUrl = "/review",
}: {
  reviews: PublicReview[];
  formUrl?: string;
}) {
  return (
    <div className="gr-reviews">
      <div className="gr-invite">
        <div>
          <h3>How did your project turn out?</h3>
          <p>
            Rate your paint and share photos or videos. We review every
            submission before publishing.
          </p>
        </div>
        <a href={formUrl} target="_top">
          Write a review
        </a>
      </div>
      {reviews.length ? (
        <div className="gr-grid">
          {reviews.map(({ name, message, rating, media }, i) => (
            <article className="gr-card" key={media[0] || i}>
              <h3 className="gr-name" dir="auto">{name || "Areva customer"}</h3>
              <div
                className="gr-rating"
                aria-label={rating + " out of 5 stars"}
              >
                <span aria-hidden="true">
                  {"★".repeat(rating)}
                  {"☆".repeat(5 - rating)}
                </span>{" "}
                {rating}/5
              </div>
              {message && <p className="gr-comment" dir="auto">{message}</p>}
              {media.map((src, index) =>
                /\.(webm|mp4)$/.test(src) ? (
                  <video
                    key={src}
                    src={src}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={"Review video " + (index + 1)}
                  />
                ) : (
                  <a
                    key={src}
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gr-cover"
                  >
                    <img
                      src={src}
                      loading="lazy"
                      alt={"Review photo " + (index + 1)}
                    />
                  </a>
                ),
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="pg-empty">
          <h3>No reviews yet</h3>
          <p>Be the first to share your experience.</p>
        </div>
      )}
    </div>
  );
}
