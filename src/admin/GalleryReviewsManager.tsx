/*
 * Moderate private customer submissions independently of the CMS draft. Decisions take
 * effect through the authenticated reviews API.
 */
import React, { useEffect, useState } from "react";
import type { Review, ReviewStatus } from "../reviews/types";
import "./review-queue.css";

/*
 * Load the queue and send the expected status with decisions to detect concurrent edits.
 */
export function GalleryReviewsManager({
  onPending,
}: {
  onPending: (count: number) => void;
}) {
  const [rows, setRows] = useState<Review[]>([]);
  const [filter, setFilter] = useState<ReviewStatus>("pending");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    fetch("/api/admin/reviews", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok)
          throw Error(
            "Could not load reviews. Please refresh or sign in again.",
          );
        const data: Review[] = await res.json();
        setRows(data);
        onPending(data.filter((r) => r.status === "pending").length);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [refresh, onPending]);

  async function decide(row: Review, status: "approved" | "rejected", permission?: "name" | "comment") {
    if (permission && !window.confirm(
      `Has this customer given you permission to publish their ${permission}? Confirm to show it on the website.`,
    )) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/reviews/" + row.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status, expected: row.status,
          confirmNamePermission: permission === "name",
          confirmCommentPermission: permission === "comment",
        }),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error || "Unable to update the review.");
      const next = rows.map((item) => (item.id === row.id ? result : item));
      setRows(next);
      onPending(next.filter((item) => item.status === "pending").length);
      setNotice(
        status === "approved"
          ? "Review published. Fields marked private remain hidden."
          : row.status === "approved"
            ? "Review removed from the website."
            : "Review rejected. It remains private.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const items = rows.filter((row) => row.status === filter);
  return (
    <section className="adm-panel review-queue">
      <div className="adm-panel-toolbar">
        <h2>Customer reviews</h2>
        <button
          className="adm-secondary"
          disabled={busy}
          onClick={() => {
            setNotice("");
            setRefresh((n) => n + 1);
          }}
        >
          Refresh
        </button>
      </div>
      <p>
        Check comments and media for personal details before approval. Names and comments are public only with permission. Decisions take effect immediately.
      </p>
      <div className="rq-tabs">
        {(["pending", "approved", "rejected"] as const).map((status) => (
          <button
            key={status}
            aria-pressed={filter === status}
            className={filter === status ? "adm-primary" : "adm-secondary"}
            onClick={() => {
              setNotice("");
              setFilter(status);
            }}
          >
            {status[0].toUpperCase() + status.slice(1)} ·{" "}
            {rows.filter((row) => row.status === status).length}
          </button>
        ))}
      </div>
      {error && (
        <p className="adm-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!items.length && !error && (
        <p>{busy ? "Loading reviews…" : "No " + filter + " reviews."}</p>
      )}
      {items.map((row) => (
        <article key={row.id}>
          <header>
            <strong>{row.product}</strong>
            <b>{row.rating} / 5 ★</b>
          </header>
          <small>
            Submitted {new Date(row.submitted).toLocaleString("en-IN")}
          </small>
          <dl>
            {[
              ["Name", row.name + (row.nameConsent ? " (public on approval)" : " (private)")],
              ["Phone", row.phone],
              ["Email", row.email],
              ["Place", row.place],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {row.message && (
            <p><strong>{row.commentConsent ? "Public comment on approval" : "Private comment"}</strong><br />{row.message}</p>
          )}
          <div className="rq-media">
            {row.media.map((file, i) => {
              const src = "/api/admin/reviews/media/" + file;
              return /\.(webm|mp4)$/.test(file) ? (
                <video
                  key={file}
                  src={src}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={"Video " + (i + 1)}
                />
              ) : (
                <a
                  key={file}
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    src={src}
                    alt={"Review photo " + (i + 1)}
                    loading="lazy"
                  />
                </a>
              );
            })}
          </div>
          <div className="rq-tabs">
            {row.status === "approved" && !row.nameConsent && (
              <button
                className="adm-secondary"
                disabled={busy}
                onClick={() => decide(row, "approved", "name")}
              >
                Confirm permission and show name
              </button>
            )}
            {row.status === "approved" && row.message && !row.commentConsent && (
              <button className="adm-secondary" disabled={busy}
                onClick={() => decide(row, "approved", "comment")}>
                Confirm permission and show comment
              </button>
            )}
            {row.status !== "approved" && (
              <button
                className="adm-primary"
                disabled={busy}
                onClick={() => decide(row, "approved")}
              >
                Approve and publish
              </button>
            )}
            {row.status !== "rejected" && (
              <button
                className="adm-secondary"
                disabled={busy}
                onClick={() => decide(row, "rejected")}
              >
                {row.status === "approved" ? "Unpublish" : "Reject"}
              </button>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
