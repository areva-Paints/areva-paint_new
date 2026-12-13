/*
 * Submit customer feedback for moderation. A successful upload acknowledges receipt and
 * leaves publication to the admin.
 */
import React, { useEffect, useState } from "react";
import { useSiteContent, useContentStatus } from "../admin/ContentContext";
import { maxBytes, maxFiles, reviewTypes } from "./types";
import { contentOrigin } from "../site-content";
import "./review.css";

/*
 * Convert a selected file to a data URL for the JSON submission endpoint.
 */
function encode(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(Error("Could not read a file. Please select it again."));
    reader.readAsDataURL(file);
  });
}

export default function ReviewPage() {
  const content = useSiteContent();
  const status = useContentStatus();
  const [rating, setRating] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const remote = contentOrigin() !== location.origin;
  useEffect(() => {
    if (remote) location.replace(contentOrigin() + "/review");
  }, [remote]);
  function add(selected: FileList | null) {
    const next = [...files, ...Array.from(selected ?? [])];
    if (
      next.some((f) => !reviewTypes.includes(f.type) || !f.size) ||
      next.length > maxFiles ||
      next.reduce((n, f) => n + f.size, 0) > maxBytes
    ) {
      setError(
        "Files not added. Choose up to four JPEG, PNG, WebP, MP4 or WebM files, 20 MB total.",
      );
      return;
    }
    setError("");
    setFiles(next);
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const phone = String(form.get("phone"))
      .replace(/\D/g, "")
      .replace(/^(?:91|0)(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(phone))
      return setError("Enter a valid 10-digit Indian mobile number.");
    setBusy(true);
    setError("");
    try {
      const result = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(form),
          phone,
          rating,
          consent: form.has("consent"),
          nameConsent: form.has("consent"),
          commentConsent: form.has("consent"),
          media: await Promise.all(files.map(encode)),
        }),
      });
      const data = await result.json();
      if (!result.ok || data.status !== "pending")
        throw Error(data.error || "Please try again.");
      setSent(true);
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your review.");
    } finally {
      setBusy(false);
    }
  }
  if (remote) return null;
  return (
    <main className="review-page">
      <div className="review-sheet">
        <a href="/attached-page?tab=reviews#gallery">← Customer Reviews</a>
        {sent ? (
          <section role="status">
            <h1>Thank you for your review</h1>
            <p>Sent to Areva for approval. Your review is not public yet.</p>
          </section>
        ) : (
          <>
            <h1>Review your paint</h1>
            <p>
              After approval, your name, rating, comment and any photos or videos
              will appear publicly. Your phone number, email, location and
              product choice stay private.
            </p>
            {status.error ? (
              <button onClick={status.reload}>Retry loading products</button>
            ) : !content ? (
              <p role="status">Loading products…</p>
            ) : (
              <form onSubmit={submit}>
                <fieldset disabled={busy}>
                  <label>
                    Product used
                    <select name="productId" defaultValue="" required>
                      <option value="" disabled>
                        Choose your paint
                      </option>
                      {content.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <fieldset className="review-stars">
                    <legend>Your rating</legend>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n}>
                        <input
                          required
                          type="radio"
                          name="rating"
                          value={n}
                          aria-label={n + " out of 5"}
                          checked={rating === n}
                          onChange={() => setRating(n)}
                        />
                        <span
                          aria-hidden="true"
                          className={n <= rating ? "chosen" : ""}
                        >
                          ★
                        </span>
                      </label>
                    ))}{" "}
                    {rating > 0 && <strong>{rating}/5</strong>}
                  </fieldset>
                  <div className="review-fields">
                    <label>
                      Public name
                      <input
                        name="name"
                        autoComplete="name"
                        required
                        maxLength={100}
                      />
                    </label>
                    <label>
                      Phone number
                      <input
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="10-digit mobile number"
                        required
                        maxLength={20}
                      />
                    </label>
                    <label>
                      Email
                      <input
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                      />
                    </label>
                    <label>
                      City or town
                      <input
                        name="place"
                        autoComplete="address-level2"
                        required
                        maxLength={120}
                      />
                    </label>
                  </div>
                  <label>
                    Public review comment (optional)
                    <small>Leave out phone numbers, addresses and other personal details.</small>
                    <textarea name="message" rows={3} maxLength={1500} />
                  </label>
                  <label>
                    Photos or videos (optional)
                    <small>
                      Up to four files, 20 MB total. JPEG, PNG, WebP, MP4 or
                      WebM.
                    </small>
                    <span className="review-picker">
                      {files.length ? "Add more files" : "Choose files"}
                      <input
                        type="file"
                        multiple
                        accept={reviewTypes.join(",")}
                        onChange={(e) => {
                          add(e.target.files);
                          e.target.value = "";
                        }}
                      />
                    </span>
                  </label>
                  {files.map((file, index) => (
                    <div key={index} className="review-file">
                      {file.name}
                      <button
                        type="button"
                        onClick={() => {
                          setFiles(files.filter((_, i) => i !== index));
                          setError("");
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <label className="review-consent">
                    <input required type="checkbox" name="consent" />I agree to
                    publish my name, rating, comment and media after approval. I have
                    permission to share them and have checked for personal
                    details in pictures, video and audio.
                  </label>
                  {error && <p role="alert">{error}</p>}
                  <button type="submit">
                    {busy ? "Submitting…" : "Submit for approval"}
                  </button>
                </fieldset>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
