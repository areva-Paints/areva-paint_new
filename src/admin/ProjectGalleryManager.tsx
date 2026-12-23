import { readAdminResponse } from "./admin-response";
/*
 * Stage categorized project albums, descriptions and ordered photos and videos.
 * Stable project/photo identifiers preserve history across edits.
 */
import { AdminUpdated } from "./ActivityHistory";
import React, { useEffect, useId, useRef, useState } from "react";
import {
  Camera,
  Check,
  ImagePlus,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { GalleryProject, SiteContent } from "./content-types";
import { galleryTypes } from "../data/galleryMedia";
import { checkMedia, GalleryPreview } from "./GalleryPreview";
import {
  GALLERY_PROJECT_CATEGORIES,
  projectCategory,
  type GalleryProjectCategory,
} from "../data/galleryCategories";

/* Keep label, required state and validation layout consistent across editor fields. */
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactElement<any>;
}) {
  const id = useId();
  return (
    <div className="adm-field">
      <label htmlFor={id}>{label}</label>
      {React.cloneElement(children, { id })}
    </div>
  );
}
/* Allocate stable identifiers for project and photo drafts. */
const id = () => crypto.randomUUID();
/* Stage categorized project albums, descriptions and ordered photos and videos. */
export function ProjectGalleryManager({
  content,
  onChange,
  onPublish,
  onBusy,
  publishError,
}: {
  content: SiteContent;
  onChange: (next: SiteContent) => void;
  onPublish: (next: SiteContent) => Promise<boolean>;
  onBusy: (busy: boolean) => void;
  publishError: string;
}) {
  const [draft, setDraft] = useState<GalleryProject | null>(null),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [uploading, setUploading] = useState(false),
    [saving, setSaving] = useState(false),
    [progress, setProgress] = useState(""),
    [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (draft) {
      dialog.current?.showModal();
      dialog.current?.querySelector<HTMLInputElement>("input")?.focus();
    } else dialog.current?.close();
  }, [!!draft]);
  const locked = uploading || saving;
  /* Initialize an isolated editor draft from the selected record before showing its dialog. */
  function open(project?: GalleryProject) {
    setError("");
    setProgress("");
    const now = new Date().toISOString();
    setDraft(
      project
        ? {
            ...project,
            category: projectCategory(project),
            photos: project.photos.map((p) => ({ ...p })),
          }
        : {
            id: id(),
            title: "",
            category: "other",
            location: "",
            description: "",
            photos: [],
            createdAt: now,
            updatedAt: now,
          },
    );
  }
  /* Update one draft field while preserving the other form values. */
  function patch(
    key: "title" | "location" | "description" | "category",
    value: string,
  ) {
    if (key === "category") {
      setDraft((p) =>
        p ? { ...p, category: value as GalleryProjectCategory } : p,
      );
      return;
    }
    setDraft((p) => (p ? { ...p, [key]: value } : p));
  }
  /* Send the selected file to its authenticated upload API and keep the returned server-owned URL. */
  async function upload(files: FileList | null) {
    if (!files?.length || !draft) return;
    const selected = Array.from(files);
    if (draft.photos.length + selected.length > 20) {
      setError("Keep up to 20 photos or videos per project.");
      return;
    }
    for (const file of selected) {
      if (
        file.size > 25 * 1024 * 1024 ||
        !galleryTypes.includes(file.type)
      ) {
        setError(`${file.name}: choose a JPEG, PNG, WebP, MP4 or WebM file up to 25 MB.`);
        return;
      }
    }
    setUploading(true);
    onBusy(true);
    setError("");
    try {
      for (let n = 0; n < selected.length; n++) {
        const file = selected[n];
        setProgress(`Uploading file ${n + 1} of ${selected.length}…`);
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const response = await fetch("/api/admin/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            data,
            originalName: file.name,
            section: "galleryProjects",
          }),
        });
        const result = await readAdminResponse(response);
        if (!response.ok) throw Error(result.error || "Media upload failed.");
        await checkMedia(result.url);
        setDraft((p) =>
          p
            ? {
                ...p,
                photos: [
                  ...p.photos,
                  { id: id(), image: result.url, caption: "" },
                ],
              }
            : p,
        );
      }
      setProgress("Files uploaded. Save the project to publish them.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      onBusy(false);
    }
  }
  /* Validate the draft, then stage or publish the next CMS revision according to the selected action. */
  async function apply(publish: boolean) {
    if (!draft || locked) return;
    if (!draft.title.trim()) {
      setError("Enter a project name.");
      return;
    }
    if (!draft.photos.length) {
      setError("Upload at least one photo or video for this project.");
      return;
    }
    const project = {
      ...draft,
      title: draft.title.trim(),
      updatedAt: new Date().toISOString(),
    };
    const existing = content.galleryProjects.some((p) => p.id === project.id);
    const next = {
      ...content,
      galleryProjects: existing
        ? content.galleryProjects.map((p) =>
            p.id === project.id ? project : p,
          )
        : [...content.galleryProjects, project],
    };
    setError("");
    if (publish) {
      setSaving(true);
      try {
        if (await onPublish(next)) setDraft(null);
      } finally {
        setSaving(false);
      }
    } else {
      onChange(next);
      setDraft(null);
    }
  }
  const projects = content.galleryProjects
    .map((project, index) => ({ project, index }))
    .sort(
      (a, b) =>
        Date.parse(b.project.updatedAt) - Date.parse(a.project.updatedAt) ||
        b.index - a.index,
    )
    .map((x) => x.project)
    .filter(
      (p) =>
        (!category || projectCategory(p) === category) &&
        `${p.title} ${p.location} ${p.description} ${GALLERY_PROJECT_CATEGORIES[projectCategory(p)]}`
          .toLowerCase()
          .includes(search.toLowerCase().trim()),
    );
  return (
    <section className="adm-panel adm-project-manager">
      <div className="adm-panel-toolbar">
        <div>
          <h2>Project gallery</h2>
          <small>
            {content.galleryProjects.length} projects · Latest updated projects
            appear first
          </small>
        </div>
        <button
          className="adm-primary"
          disabled={locked || content.galleryProjects.length >= 100}
          onClick={() => open()}
        >
          <Plus size={17} />
          Add project
        </button>
      </div>
      <div className="adm-project-tools">
        <Field label="Search projects">
          <input
            placeholder="Search project, description, location or category"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Field>
        <Field label="Filter project category">
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {Object.entries(GALLERY_PROJECT_CATEGORIES).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </select>
        </Field>
        <p className="adm-muted">
          Upload up to 20 photos or videos per project, 25 MB per file. Project name and
          at least one photo or video are required. The first file is the card cover;
          the description appears below the title.
        </p>
      </div>
      <div className="adm-gallery">
        {projects.map((project) => (
          <article key={project.id}>
            <div className="adm-gallery-image">
              <GalleryPreview src={project.photos[0].image} alt={project.title} />
              <span className="adm-project-category">
                {GALLERY_PROJECT_CATEGORIES[projectCategory(project)]}
              </span>
              <span>
                {project.photos.length}{" "}
                {project.photos.length === 1 ? "item" : "items"}
              </span>
            </div>
            <div className="adm-gallery-copy">
              <h3>{project.title}</h3>
              {project.description && (
                <p className="adm-project-card-description">
                  {project.description}
                </p>
              )}
              <AdminUpdated
                section="galleryProjects"
                id={project.id}
                fallback={project.updatedAt}
              />
              <p>{project.location || "Project album"}</p>
              <div className="adm-row-actions">
                <button
                  disabled={locked}
                  onClick={() => open(project)}
                  aria-label={"Manage media for " + project.title}
                >
                  <Pencil size={14} />
                  Manage media
                </button>
                <button
                  disabled={locked}
                  aria-label={"Remove project " + project.title}
                  onClick={() => {
                    if (
                      confirm(
                        "Remove this project from the gallery? Save changes to publish the removal.",
                      )
                    )
                      onChange({
                        ...content,
                        galleryProjects: content.galleryProjects.filter(
                          (p) => p.id !== project.id,
                        ),
                      });
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!projects.length && (
        <div className="adm-empty">
          <Camera size={32} />
          <h3>
            {search || category
              ? "No matching projects"
              : "Your project stories start here"}
          </h3>
          <p>
            Add a project and upload completed-work photos or videos. Customers can open
            each project album from the Gallery tab.
          </p>
        </div>
      )}
      <dialog
        className="adm-dialog adm-project-dialog"
        ref={dialog}
        onCancel={(e) => {
          if (locked) e.preventDefault();
          else setDraft(null);
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void apply(true);
          }}
        >
          <div className="adm-dialog-heading">
            <div>
              <span className="adm-eyebrow">PROJECT ALBUM</span>
              <h2>
                {content.galleryProjects.some((p) => p.id === draft?.id)
                  ? "Edit project"
                  : "Add project"}
              </h2>
            </div>
            <button
              type="button"
              className="adm-close"
              disabled={locked}
              aria-label="Close project editor"
              onClick={() => setDraft(null)}
            >
              <X />
            </button>
          </div>
          {draft && (
            <div className="adm-dialog-body">
              <fieldset disabled={locked} className="adm-project-fields">
                <Field label="Project name">
                  <input
                    required
                    maxLength={150}
                    value={draft.title}
                    onChange={(e) => patch("title", e.target.value)}
                  />
                </Field>
                <Field label="Project category">
                  <select
                    value={draft.category}
                    onChange={(event) => patch("category", event.target.value)}
                  >
                    {Object.entries(GALLERY_PROJECT_CATEGORIES).map(
                      ([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ),
                    )}
                  </select>
                </Field>
                <Field label="Location (optional)">
                  <input
                    maxLength={200}
                    value={draft.location}
                    onChange={(e) => patch("location", e.target.value)}
                  />
                </Field>
                <Field label="Project description (optional)">
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={draft.description}
                    onChange={(e) => patch("description", e.target.value)}
                  />
                </Field>
                <div className="adm-project-upload-heading">
                  <h3>Photos and videos · {draft.photos.length}/20</h3>
                  <label className="adm-upload">
                    <Upload size={16} />
                    {uploading ? "Uploading…" : "Upload photos or videos"}
                    <input
                      type="file"
                      aria-label="Upload project photos or videos"
                      accept={galleryTypes.join(",")}
                      multiple
                      disabled={locked || draft.photos.length >= 20}
                      onChange={(e) => {
                        void upload(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <div className="adm-project-photos">
                  {draft.photos.map((photo, index) => (
                    <article className="adm-project-photo" key={photo.id}>
                      <div className="adm-project-photo-image">
                        <GalleryPreview
                          src={photo.image}
                          alt={photo.caption || draft.title || "Project photo"}
                        />
                        {index === 0 && <span>Cover</span>}
                      </div>
                      <AdminUpdated
                        section="galleryPhotos"
                        id={draft.id + "/" + photo.id}
                      />
                      <Field label={`Photo ${index + 1} caption (optional)`}>
                        <input
                          maxLength={300}
                          value={photo.caption}
                          onChange={(e) =>
                            setDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    photos: p.photos.map((x) =>
                                      x.id === photo.id
                                        ? { ...x, caption: e.target.value }
                                        : x,
                                    ),
                                  }
                                : p,
                            )
                          }
                        />
                      </Field>
                      <div className="adm-row-actions">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() =>
                            setDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    photos: [
                                      photo,
                                      ...p.photos.filter(
                                        (x) => x.id !== photo.id,
                                      ),
                                    ],
                                  }
                                : p,
                            )
                          }
                        >
                          Use as cover
                        </button>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() =>
                            setDraft((p) => {
                              if (!p) return p;
                              const photos = [...p.photos];
                              [photos[index - 1], photos[index]] = [
                                photos[index],
                                photos[index - 1],
                              ];
                              return { ...p, photos };
                            })
                          }
                        >
                          Move earlier
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove item ${index + 1}`}
                          onClick={() =>
                            setDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    photos: p.photos.filter(
                                      (x) => x.id !== photo.id,
                                    ),
                                  }
                                : p,
                            )
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
                {!draft.photos.length && (
                  <div className="adm-image-placeholder">
                    <ImagePlus size={32} />
                    <span>
                      Choose photos or MP4 or WebM videos for this album.
                    </span>
                  </div>
                )}
              </fieldset>
              {progress && (
                <p className="adm-muted" role="status">
                  {progress}
                </p>
              )}
              {(error || publishError) && (
                <p className="adm-error" role="alert">
                  {error || publishError}
                </p>
              )}
            </div>
          )}
          <div className="adm-dialog-footer">
            <button
              type="button"
              disabled={locked}
              className="adm-secondary"
              onClick={() => setDraft(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={locked}
              className="adm-secondary"
              onClick={() => void apply(false)}
            >
              Apply to workspace
            </button>
            <button type="submit" disabled={locked} className="adm-primary">
              <Save size={17} />
              {uploading
                ? "Uploading files…"
                : saving
                  ? "Publishing…"
                  : "Save project to website"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
