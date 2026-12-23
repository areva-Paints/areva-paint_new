import { readAdminResponse } from "./admin-response";
/*
 * Coordinate authenticated CMS editing, section navigation and revision-aware saves.
 * Fresh sessions start on Certifications and documents; inactivity is handled by the shared session hook.
 */
import {
  CATALOGUE_IMAGE_MAX_BYTES,
  IMAGE_MIME_TYPES,
} from "../data/uploadLimits";
import { WarrantyManager } from "../warranty/WarrantyManager";
import { BrandLogo } from "../components/BrandLogo";
import { CertificationsManager } from "./CertificationsManager";
import {
  announceAdminSignout,
  useAdminIdleSession,
} from "./useAdminIdleSession";
import type { AdminSessionTiming } from "./session-policy";
import { ProductWarrantyTermsFields } from "./ProductWarrantyTermsFields";
import type { CertificationDocument } from "./content-types";
import { ProductTechnicalFields } from "./ProductTechnicalFields";
import { ProductSpecificationPdfField } from "./ProductSpecificationPdfField";
import { ProductQrDialog } from "./ProductQrDialog";
import { GalleryReviewsManager } from "./GalleryReviewsManager";
import { UsersManager } from "./UsersManager";
import type { AccountUser } from "./user-types";
import {
  ActivityContext,
  ActivityClockProvider,
  ActivityHistory,
  ActivityTime,
  AdminUpdated,
} from "./ActivityHistory";
import type { ActivitySummary, ActivitySection } from "./activity-types";
import { ProjectGalleryManager } from "./ProjectGalleryManager";
import { GalleryAdsManager } from "./GalleryAdsManager";
import { ImagePreview, checkImage } from "./ImagePreview";
import { ColourManager } from "./ColourManager";
import React, { useEffect, useRef, useState } from "react";
import {
  Users,
  History,
  ArrowLeft,
  Check,
  ImagePlus,
  LogOut,
  MapPin,
  Package,
  Plus,
  Search,
  ShieldCheck,
  FileText,
  Trash2,
  X,
  Droplets,
  ExternalLink,
  Upload,
  Save,
  Pencil,
  QrCode,
} from "lucide-react";
import { CATEGORIES } from "../data/paintsData";
import type { Product } from "../types";
import type { Dealer, LandingImage, SiteContent } from "./content-types";
import "./admin.css";
import "../../public/assets/page-gradient.css";

type Tab =
  | "landingImages"
  | "products"
  | "dealers"
  | "colours"
  | "galleryProjects"
  | "history"
  | "users"
  | "warranties"
  | "certifications";
const sections = [
  {
    id: "certifications" as Tab,
    label: "Certifications and documents",
    icon: FileText,
    description:
      "Publish certificates, product reports, data sheets and warranty documents as downloadable cards.",
  },
  {
    id: "warranties" as Tab,
    label: "Warranty registrations",
    icon: ShieldCheck,
    description:
      "Search customer registrations, product and dealer details, and private purchase receipts.",
  },
  {
    id: "users" as Tab,
    label: "Users",
    icon: Users,
    description:
      "Create admin, customer, architect and builder accounts. Only admins can manage users.",
  },
  {
    id: "history" as Tab,
    label: "Activity history",
    icon: History,
    description:
      "Review saved changes, uploads and update dates. Only visible to admins.",
  },
  {
    id: "galleryProjects" as Tab,
    label: "Gallery",
    icon: ImagePlus,
    description:
      "Share project albums, digital/social media ads and customer reviews.",
  },
  {
    id: "colours" as Tab,
    label: "Colours & shade cards",
    icon: Droplets,
    description:
      "Manage searchable colour names and codes, or upload a PDF shade card.",
  },
  {
    id: "landingImages" as Tab,
    label: "Landing images",
    icon: ImagePlus,
    description:
      "Set the first impression. Add and arrange your homepage images.",
  },
  {
    id: "products" as Tab,
    label: "Products",
    icon: Package,
    description:
      "Manage product photos, descriptions, coverage and calculator settings.",
  },
  {
    id: "dealers" as Tab,
    label: "Authorised dealers",
    icon: MapPin,
    description: "Help customers find a trusted stockist close to home.",
  },
];
/* Send a no-store admin API request and surface structured server failures. */
async function request(url: string, options: RequestInit = {}) {
  const r = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const d = await readAdminResponse(r);
  if (!r.ok) throw Error(d.error || "Request failed. Please try again.");
  return d;
}
/* Allocate stable identifiers for new CMS draft entries. */
const uid = () => crypto.randomUUID();
/* Keep label, required state and validation layout consistent across editor fields. */
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  const id = React.useId();
  return (
    <div className="adm-field">
      <label htmlFor={id}>{label}</label>
      {React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<any>, {
            id,
            "aria-describedby": hint ? id + "-hint" : undefined,
          })
        : children}
      {hint && <small id={id + "-hint"}>{hint}</small>}
    </div>
  );
}

/* Coordinate authenticated CMS editing, section navigation and revision-aware saves. */
export function AdminPage() {
  const [authenticated, setAuthenticated] = useState(false),
    [checking, setChecking] = useState(true),
    [password, setPassword] = useState("");
  const [username, setUsername] = useState("admin");
  const [content, setContent] = useState<SiteContent | null>(null),
    [tab, setTab] = useState<Tab>("certifications"),
    [search, setSearch] = useState(""),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false);
  const [currentAdmin, setCurrentAdmin] = useState<AccountUser | null>(null);
  const [sessionTiming, setSessionTiming] = useState<AdminSessionTiming | null>(
    null,
  );
  const authEpoch = useRef(0);
  const [activity, setActivity] = useState<ActivitySummary | null>(null);
  const [activityError, setActivityError] = useState("");
  /* Reload audit summaries after a saved operation without publishing private events. */
  async function refreshActivity() {
    const epoch = authEpoch.current;
    try {
      const result = await request("/api/admin/history?pageSize=1");
      if (epoch !== authEpoch.current) return;
      setActivity(result);
      setActivityError("");
    } catch {
      if (epoch !== authEpoch.current) return;
      setActivityError(
        "Update dates could not be loaded. Open Activity history to retry.",
      );
    }
  }
  /* Refresh saved-event summaries after authentication, uploads or an accepted CMS revision. */
  useEffect(() => {
    if (authenticated && !uploading) void refreshActivity();
  }, [authenticated, uploading, content?.revision]);
  const [pendingReviews, setPendingReviews] = useState(0);
  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    const refresh = () => request("/api/admin/reviews/count")
      .then(data => { if (active) setPendingReviews(data.pending); })
      .catch(() => {});
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [authenticated, tab]);
  const [galleryView, setGalleryView] = useState<
    "projects" | "ads" | "reviews"
  >("projects");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [editor, setEditor] = useState<Product | Dealer | LandingImage | null>(
      null,
    ),
    [isNew, setIsNew] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  /* An audit date describes a previous save. Track staged product edits separately. */
  const [draftProductIds, setDraftProductIds] = useState<Set<string>>(() => new Set());
  const [qrProduct, setQrProduct] = useState<Product | null>(null);
  const [productTerms, setProductTerms] = useState<
    CertificationDocument[] | null
  >(null);
  /* Terms edits stay in the product dialog until its complete CMS revision is saved. */
  useEffect(() => {
    setProductTerms(
      tab === "products" && editor
        ? structuredClone(content?.certifications ?? [])
        : null,
    );
  }, [editor?.id, tab]);
  /* Discard authenticated editing state when the session ends. */
  function clearAdminSession(message = "") {
    authEpoch.current++;
    setAuthenticated(false);
    setDirty(false);
    setContent(null);
    setDraftProductIds(new Set());
    setActivity(null);
    setCurrentAdmin(null);
    setSessionTiming(null);
    setEditor(null);
    setQrProduct(null);
    setPassword("");
    setSearch("");
    setBusy(false);
    setUploading(false);
    setNotice("");
    setError(message);
  }
  useAdminIdleSession(authenticated, sessionTiming, (reason) => {
    clearAdminSession(
      reason === "idle"
        ? "Signed out after 5 minutes of inactivity. Please sign in again."
        : "Your admin session ended. Please sign in again.",
    );
  });
  const section = sections.find((s) => s.id === tab)!;
  /* Restore the authenticated CMS snapshot and its server revision. */
  async function load() {
    const epoch = authEpoch.current;
    const [c, session] = await Promise.all([
      request("/api/admin/content"),
      request("/api/admin/session"),
    ]);
    if (epoch !== authEpoch.current) return;
    if (!session.timing)
      throw Error(
        "Your session could not be checked. Please reload and sign in again.",
      );
    setCurrentAdmin(session.user);
    setSessionTiming(session.timing);
    setContent(c);
    setAuthenticated(true);
  }
  /* Restore an existing session on mount; unauthenticated visitors remain on the login screen. */
  useEffect(() => {
    load()
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);
  /* Register and clean up the unsaved-change warning for browser unloads. */
  useEffect(() => {
    /* Warn before a page unload would discard unsaved CMS edits. */
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  /* Keep the native editor dialog synchronized with the current draft and focus its first field. */
  useEffect(() => {
    if (editor) {
      dialogRef.current?.showModal();
      dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    } else dialogRef.current?.close();
  }, [!!editor]);
  /* Keep failed saves visible even when the product form is taller than the screen. */
  useEffect(() => {
    if (tab === "products" && editor && error && !busy && !uploading) {
      dialogRef.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: "center" });
    }
  }, [tab, editor?.id, error, busy, uploading]);
  /* Stage a complete content draft and mark it as unsaved. */
  function update(c: SiteContent) {
    setContent(c);
    setDirty(true);
    setNotice("");
    setError("");
  }
  /* Change one field in the open product, dealer or landing-image draft. */
  function patch(key: string, value: unknown) {
    setEditor((e) => ({ ...e, [key]: value }) as typeof e);
  }
  /* Sign in and load the initial Certifications and documents workspace. */
  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      setPassword("");
      setTab("certifications");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  /* Send revision-aware content to the server and refresh the accepted snapshot. */
  async function persist(next: SiteContent): Promise<boolean> {
    if (busy || uploading) return false;
    const epoch = authEpoch.current;
    setBusy(true);
    setError("");
    try {
      const c = await request("/api/admin/content", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      if (epoch !== authEpoch.current) return false;
      setContent(c);
      setDraftProductIds(new Set());
      setDirty(false);
      setNotice("Changes saved. Your website is up to date.");
      try {
        localStorage.setItem("areva-content-updated", String(c.revision));
      } catch {}
      return true;
    } catch (e) {
      if (epoch === authEpoch.current) setError((e as Error).message);
      return false;
    } finally {
      if (epoch === authEpoch.current) setBusy(false);
    }
  }
  /* End the admin session and clear local editing state. */
  async function logout() {
    if (busy || uploading) return;
    if (dirty && !confirm("Discard unsaved changes and log out?")) return;
    try {
      await request("/api/admin/logout", { method: "POST" });
      announceAdminSignout(sessionTiming?.activityId);
      clearAdminSession();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  /* Persist the staged full-content revision and report server conflicts. */
  async function save() {
    if (content) await persist(content);
  }
  /* Start a new entry for the selected content section. */
  function add() {
    setIsNew(true);
    setError("");
    if (tab === "landingImages")
      setEditor({
        id: uid(),
        label: "",
        image: "",
        roomType: "",
        recommendedProduct: "",
      });
    else if (tab === "dealers")
      setEditor({
        id: uid(),
        name: "",
        pin: "",
        city: "",
        state: "",
        address: "",
        phone: "",
        badges: [],
      });
    else
      setEditor({
        id: uid(),
        name: "",
        description: "",
        tagline: "",
        image: "",
        categoryId: CATEGORIES[0].id,
        categoryName: CATEGORIES[0].name,
        coverageSqFtPerLiter: 120,
        coverageUnit: "L",
        calculationBasis: "area",
        recommendedCoats: 2,
        availableSizes: [1, 4, 10, 20],
        sheen: "Soft Sheen",
        vocLevel: "Standard",
        washability: "Wipeable",
        tintable: true,
        featured: false,
        specs: {
          dryingTime: "",
          recoatTime: "",
          thinnedWith: "",
          warrantyYears: 0,
          recommendedSurfaces: [],
          surfacePreparation: "",
          applicationMethod: "",
        },
      });
  }
  /* Validate the modal draft, then stage it or persist the next revision using the selected submit action. */
  async function apply(publish: boolean) {
    if (
      !content ||
      !editor ||
      uploading ||
      busy ||
      tab === "colours" ||
      tab === "certifications" ||
      tab === "galleryProjects" ||
      tab === "history" ||
      tab === "users"
    )
      return;
    if ("image" in editor) {
      setUploading(true);
      setError("");
      try {
        await checkImage(editor.image.trim());
      } catch (e) {
        setError((e as Error).message);
        return;
      } finally {
        setUploading(false);
      }
    }
    const key = tab;
    const items = content[key] as (Product | Dealer | LandingImage)[];
    const entry =
      "image" in editor ? { ...editor, image: editor.image.trim() } : editor;
    const next = {
      ...content,
      certifications:
        tab === "products" && productTerms
          ? productTerms
          : content.certifications,
      [key]: isNew
        ? [...items, entry]
        : items.map((i) => (i.id === entry.id ? entry : i)),
    };
    if (publish) {
      if (await persist(next)) setEditor(null);
    } else {
      update(next);
      if (tab === "products") {
        setDraftProductIds((ids) => new Set(ids).add(entry.id));
      }
      setEditor(null);
    }
  }
  /* Remove an entry from the staged content after the editor confirmation. */
  function remove(id: string) {
    if (
      !content ||
      tab === "colours" ||
      tab === "certifications" ||
      tab === "galleryProjects" ||
      tab === "history" ||
      tab === "users"
    )
      return;
    const key = tab;
    if (key === "products" && content.products.length === 1) {
      setError("Keep at least one product for the paint calculator.");
      return;
    }
    if (
      !window.confirm(
        "Remove this entry? It will be removed from the website when you save changes.",
      )
    )
      return;
    update({ ...content, [key]: content[key].filter((i) => i.id !== id) });
  }
  /* Upload media to the protected server endpoint and use its returned URL. */
  async function upload(file?: File) {
    if (!file) return;
    if (
      file.size > CATALOGUE_IMAGE_MAX_BYTES ||
      !IMAGE_MIME_TYPES.includes(file.type)
    ) {
      setError("Choose a JPEG, PNG or WebP image up to 25 MB.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      const result = await request("/api/admin/upload", {
        method: "POST",
        body: JSON.stringify({ data, originalName: file.name, section: tab }),
      });
      patch("image", result.url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }
  /* Render a controlled form field using the shared label and change handler. */
  const input = (
    key: string,
    label: string,
    type = "text",
    required = true,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <input
        type={type}
        required={required}
        maxLength={type === "number" ? undefined : 500}
        min={
          type === "number"
            ? key === "coverageSqFtPerLiter"
              ? 0
              : 1
            : undefined
        }
        max={type === "number" ? 10000 : undefined}
        step={type === "number" ? "any" : undefined}
        value={(editor as any)?.[key] ?? ""}
        onChange={(e) =>
          patch(
            key,
            type === "number" ? Number(e.target.value) : e.target.value,
          )
        }
      />
    </Field>
  );
  const imageEditor = editor && "image" in editor && (
    <div className="adm-image-editor">
      {editor.image ? (
        <ImagePreview src={editor.image} alt="Image preview" />
      ) : (
        <div className="adm-image-placeholder">
          <ImagePlus size={30} />
          <span>Add a clear, high quality image</span>
        </div>
      )}
      <label className="adm-upload">
        <Upload size={16} />
        {uploading ? "Uploading…" : "Upload image"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploading}
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <small>JPEG, PNG or WebP · Up to 25 MB</small>
      {input(
        "image",
        "Or use an image URL",
        "text",
        true,
        "Use an HTTPS URL or a path starting with /.",
      )}
    </div>
  );
  if (checking)
    return (
      <div className="adm-login">
        <p>Loading administration…</p>
      </div>
    );
  if (!authenticated)
    return (
      <div className="adm-login">
        <form onSubmit={login}>
          <a href="/" className="adm-back">
            <ArrowLeft size={16} />
            Back to website
          </a>
          <div className="adm-logo">
            <BrandLogo />
          </div>
          <span className="adm-eyebrow">AREVA PAINTS / ADMINISTRATION</span>
          <h1>
            A fresh start
            <br />
            for every space.
          </h1>
          <p>Sign in to manage your website, products and dealer network.</p>
          <Field label="Username">
            <input
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label="Admin password">
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && (
            <p className="adm-error" role="alert">
              {error}
            </p>
          )}
          <button className="adm-primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in securely"}
            <ShieldCheck size={17} />
          </button>
          <small className="adm-login-note">
            Use the credentials configured by your website administrator.
          </small>
        </form>
        <div className="adm-login-art">
          <span>
            GOOD COLOUR.
            <br />
            GREAT POSSIBILITIES.
          </span>
        </div>
      </div>
    );
  const items = content
    ? tab === "colours" ||
      tab === "certifications" ||
      tab === "galleryProjects" ||
      tab === "history" ||
      tab === "users" ||
      tab === "warranties"
      ? []
      : content[tab]
    : [];
  const sectionKeys: ActivitySection[] =
    tab === "galleryProjects"
      ? ["galleryProjects", "galleryAds", "galleryPhotos", "galleryReviews"]
      : tab === "colours"
        ? ["colours", "shadeCards"]
        : tab === "history" || tab === "users" || tab === "warranties"
          ? []
          : [tab];
  const sectionUpdatedAt = sectionKeys
    .map((key) => activity?.lastSection[key])
    .filter(Boolean)
    .sort()
    .at(-1);
  const filtered = items.filter((i) =>
    JSON.stringify(i).toLowerCase().includes(search.toLowerCase()),
  );
  const page = (
    <div className="adm-root">
      <aside className="adm-sidebar" aria-label="Administration sidebar">
        <a className="adm-brand" href="/" aria-label="Areva Paints home">
          <BrandLogo />
        </a>
        <div className="adm-workspace">
          <span className="adm-status-dot" />
          Website workspace<small>Content administration</small>
        </div>
        <span className="adm-nav-title">MANAGE WEBSITE</span>
        <nav aria-label="Website administration sections">
          {sections.map((s) => (
            <button
              key={s.id}
              disabled={uploading || busy}
              className={tab === s.id ? "active" : ""}
              aria-current={tab === s.id ? "page" : undefined}
              onClick={() => {
                setTab(s.id);
                setSearch("");
                setError("");
              }}
            >
              <s.icon size={19} />
              {s.label}
              <span>
                {content
                  ? s.id === "users" || s.id === "warranties"
                    ? null
                    : s.id === "history"
                      ? activity?.totalEvents || 0
                      : s.id === "galleryProjects"
                        ? content.galleryProjects.length +
                          (content.galleryAds?.length || 0) +
                          pendingReviews
                        : content[s.id].length
                  : 0}
              </span>
            </button>
          ))}
        </nav>
        <div className="adm-sidebar-bottom">
          <a href="/" target="_blank" rel="noreferrer">
            <ExternalLink size={17} />
            View website
          </a>
          <button onClick={logout}>
            <LogOut size={17} />
            Logout
          </button>
          <small>
            <ShieldCheck size={14} />
            <span>
              Private admin workspace
              <br />
              5-minute inactivity sign-out
            </span>
          </small>
        </div>
      </aside>
      <div className="adm-main">
        <header className="adm-page-banner" inert={busy}>
          <div className="adm-page-heading">
            <div>
              <span className="adm-eyebrow">YOUR WEBSITE, YOUR WAY</span>
              <h1>{section.label}</h1>
              <p>{section.description}</p>
            </div>
            {tab !== "colours" &&
              tab !== "certifications" &&
              tab !== "galleryProjects" &&
              tab !== "history" &&
              tab !== "users" &&
              tab !== "warranties" && (
                <button className="adm-primary" onClick={add}>
                  <Plus size={17} />
                  Add{" "}
                  {tab === "landingImages"
                    ? "image"
                    : tab === "dealers"
                      ? "dealer"
                      : "product"}
                </button>
              )}
          </div>
        </header>
        <main className="adm-content" inert={busy}>
          <div className="adm-overview">
            {[
              {
                label: "Homepage images",
                value: content?.landingImages.length || "Default",
                icon: ImagePlus,
              },
              {
                label: "Products in catalog",
                value: content?.products.length || 0,
                icon: Package,
              },
              {
                label: "Authorised dealers",
                value: content?.dealers.length || 0,
                icon: MapPin,
              },
            ].map((x, i) => (
              <div key={x.label}>
                <span className={"adm-stat-icon adm-tone-" + i}>
                  <x.icon size={21} />
                </span>
                <div>
                  <strong>{x.value}</strong>
                  <small>{x.label}</small>
                </div>
              </div>
            ))}
          </div>
          {notice && (
            <div className="adm-success" role="status">
              <Check size={18} />
              <span>{notice}</span>
              <a href="/" target="_blank" rel="noreferrer">
                Open updated homepage <ExternalLink size={14} />
              </a>
            </div>
          )}
          {error && !editor && (
            <div className="adm-error" role="alert">
              {error}
            </div>
          )}
          {tab !== "history" && tab !== "users" && tab !== "warranties" && (
            <div className="adm-activity-summary" role="status">
              {activityError ||
                (sectionUpdatedAt ? (
                  <>
                    Last saved in this section:{" "}
                    <ActivityTime value={sectionUpdatedAt} />
                  </>
                ) : (
                  "Update tracking starts with your next saved change."
                ))}
            </div>
          )}
          {tab === "certifications" && content ? (
            <CertificationsManager
              content={content}
              onChange={update}
              onPublish={persist}
              onBusy={setUploading}
              publishError={error}
            />
          ) : tab === "warranties" ? (
            <WarrantyManager />
          ) : tab === "users" ? (
            <UsersManager
              currentUser={currentAdmin}
              onChange={() => void refreshActivity()}
            />
          ) : tab === "history" ? (
            <ActivityHistory refreshKey={activity?.totalEvents || 0} />
          ) : tab === "galleryProjects" && content ? (
            <>
              <div
                className="adm-gallery-tabs"
                role="tablist"
                aria-label="Gallery content"
                onKeyDown={(event) => {
                  if (
                    busy ||
                    uploading ||
                    !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                      event.key,
                    )
                  )
                    return;
                  event.preventDefault();
                  const views = ["projects", "ads", "reviews"] as const;
                  const index = views.indexOf(galleryView);
                  const next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? views.length - 1
                        : (index +
                            (event.key === "ArrowRight" ? 1 : -1) +
                            views.length) %
                          views.length;
                  const nextView = views[next];
                  setGalleryView(nextView);
                  setError("");
                  document
                    .getElementById("adm-gallery-" + nextView + "-tab")
                    ?.focus();
                }}
              >
                <button
                  type="button"
                  id="adm-gallery-projects-tab"
                  role="tab"
                  tabIndex={galleryView === "projects" ? 0 : -1}
                  aria-selected={galleryView === "projects"}
                  aria-controls="adm-gallery-projects-panel"
                  disabled={uploading || busy}
                  onClick={() => {
                    setGalleryView("projects");
                    setError("");
                  }}
                >
                  Projects <span>{content.galleryProjects.length}</span>
                </button>
                <button
                  type="button"
                  id="adm-gallery-ads-tab"
                  role="tab"
                  tabIndex={galleryView === "ads" ? 0 : -1}
                  aria-selected={galleryView === "ads"}
                  aria-controls="adm-gallery-ads-panel"
                  disabled={uploading || busy}
                  onClick={() => {
                    setGalleryView("ads");
                    setError("");
                  }}
                >
                  Ads &amp; Campaigns{" "}
                  <span>{content.galleryAds?.length || 0}</span>
                </button>
                <button
                  type="button"
                  id="adm-gallery-reviews-tab"
                  role="tab"
                  tabIndex={galleryView === "reviews" ? 0 : -1}
                  aria-selected={galleryView === "reviews"}
                  aria-controls="adm-gallery-reviews-panel"
                  disabled={uploading || busy}
                  onClick={() => {
                    setGalleryView("reviews");
                    setError("");
                  }}
                >
                  Customer Reviews{" "}
                  <span>{pendingReviews} pending</span>
                </button>
              </div>
              <div
                id="adm-gallery-projects-panel"
                role="tabpanel"
                aria-labelledby="adm-gallery-projects-tab"
                hidden={galleryView !== "projects"}
              >
                {galleryView === "projects" && (
                  <ProjectGalleryManager
                    content={content}
                    onChange={update}
                    onPublish={persist}
                    onBusy={setUploading}
                    publishError={error}
                  />
                )}
              </div>
              <div
                id="adm-gallery-ads-panel"
                role="tabpanel"
                aria-labelledby="adm-gallery-ads-tab"
                hidden={galleryView !== "ads"}
              >
                {galleryView === "ads" && (
                  <GalleryAdsManager
                    content={content}
                    onChange={update}
                    onPublish={persist}
                    onBusy={setUploading}
                    publishError={error}
                  />
                )}
              </div>
              <div
                id="adm-gallery-reviews-panel"
                role="tabpanel"
                aria-labelledby="adm-gallery-reviews-tab"
                hidden={galleryView !== "reviews"}
              >
                {galleryView === "reviews" && (
                  <GalleryReviewsManager onPending={setPendingReviews} />
                )}
              </div>
            </>
          ) : tab === "colours" && content ? (
            <ColourManager
              content={content}
              onChange={update}
              onBusy={setUploading}
            />
          ) : (
            <section className="adm-panel">
              <div className="adm-panel-toolbar">
                <div>
                  <h2>
                    {tab === "landingImages"
                      ? "Homepage gallery"
                      : tab === "products"
                        ? "Product catalog"
                        : "Dealer directory"}
                  </h2>
                  <small>
                    {items.length} {items.length === 1 ? "entry" : "entries"} ·{" "}
                    {tab === "products"
                      ? "Coverage settings also update the paint calculator"
                      : "Manage what customers see on your website"}
                  </small>
                </div>
                <label className="adm-search">
                  <Search size={17} />
                  <input
                    aria-label="Search entries"
                    placeholder="Search entries…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              {tab === "landingImages" ? (
                <div className="adm-gallery">
                  {filtered.map((item, i) => {
                    const l = item as LandingImage;
                    return (
                      <article key={l.id}>
                        <div className="adm-gallery-image">
                          <ImagePreview
                            src={l.image}
                            alt={l.label || "Landing image"}
                          />
                          <span>{String(i + 1).padStart(2, "0")}</span>
                        </div>
                        <div className="adm-gallery-copy">
                          <h3>{l.label || "Landing image"}</h3>
                          <p>{l.roomType || "Homepage image"}</p>
                          <AdminUpdated section="landingImages" id={l.id} />
                          <div className="adm-row-actions">
                            <button
                              onClick={() => {
                                setEditor(l);
                                setIsNew(false);
                              }}
                            >
                              <Pencil size={14} />
                              Edit
                            </button>
                            <button
                              disabled={content?.landingImages[0]?.id === l.id}
                              onClick={() => {
                                if (!content) return;
                                const list = [...content.landingImages],
                                  index = list.findIndex((x) => x.id === l.id);
                                [list[index - 1], list[index]] = [
                                  list[index],
                                  list[index - 1],
                                ];
                                update({ ...content, landingImages: list });
                              }}
                            >
                              Move earlier
                            </button>
                            <button
                              aria-label={"Remove " + l.label}
                              onClick={() => remove(l.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                  <button className="adm-add-tile" onClick={add}>
                    <span>
                      <Plus size={25} />
                    </span>
                    <b>Add landing image</b>
                    <small>Give your homepage a new look</small>
                  </button>
                </div>
              ) : (
                <div className="adm-table-scroll">
                  <table>
                    <thead>
                      <tr>
                        {(tab === "dealers"
                          ? ["Dealer", "Location", "Contact", ""]
                          : ["Product", "Category", "Coverage / coat", ""]
                        ).map((h, i) => (
                          <th key={i}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((item) => {
                        const p = item as Product,
                          d = item as Dealer;
                        return (
                          <tr key={item.id}>
                            <td>
                              <div className="adm-item-name">
                                {tab !== "dealers" && (
                                  <img src={p.image} alt="" />
                                )}
                                <div>
                                  <strong>
                                    {"name" in item ? item.name : ""}
                                  </strong>
                                  <small>
                                    {tab === "dealers" ? d.address : p.tagline}
                                  </small>
                                  {tab === "products" && draftProductIds.has(item.id) ? (
                                    <small className="adm-updated">
                                      Unsaved draft · Select Save changes
                                    </small>
                                  ) : (
                                    <AdminUpdated section={tab} id={item.id} />
                                  )}
                                </div>
                              </div>
                            </td>
                            {tab === "dealers" ? (
                              <>
                                <td>
                                  {d.city}, {d.state}
                                  <small>PIN {d.pin}</small>
                                </td>
                                <td>{d.phone}</td>
                              </>
                            ) : (
                              <>
                                <td>
                                  <span className="adm-category">
                                    {p.categoryName}
                                  </span>
                                </td>
                                <td>
                                  <b>{p.coverageSqFtPerLiter || "Not set"}</b>{" "}
                                  <span className="adm-muted">
                                    {p.coverageSqFtPerLiter > 0
                                      ? `sq ft/${p.coverageUnit || "L"}`
                                      : ""}
                                  </span>
                                </td>
                              </>
                            )}
                            <td>
                              <div className="adm-row-actions">
                                {tab === "products" && (
                                  <button
                                    type="button"
                                    disabled={dirty || busy || uploading}
                                    title={
                                      dirty
                                        ? "Save changes before creating product QR codes."
                                        : "Copy product link or download its QR code"
                                    }
                                    aria-label={"QR code for " + p.name}
                                    onClick={() => setQrProduct(p)}
                                  >
                                    <QrCode size={15} />
                                    <span>QR code</span>
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setEditor(item);
                                    setIsNew(false);
                                    setError("");
                                  }}
                                  aria-label={
                                    "Edit " +
                                    ("name" in item ? item.name : "entry")
                                  }
                                >
                                  <Pencil size={15} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  onClick={() => remove(item.id)}
                                  aria-label={
                                    "Remove " +
                                    ("name" in item ? item.name : "entry")
                                  }
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!filtered.length && (
                    <div className="adm-empty">
                      <Search size={26} />
                      <h3>
                        {search ? "No matching entries" : "Nothing here yet"}
                      </h3>
                      <p>
                        {search
                          ? "Try another name or keyword."
                          : "Add your first entry to get started."}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
          <div className="adm-tip">
            <ShieldCheck size={18} />
            <p>
              {tab === "warranties"
                ? "Warranty registrations are saved separately from website content. Receipts are private and available only to signed-in admins."
                : tab === "history" || tab === "users"
                  ? "Activity is recorded automatically after successful actions. This history is visible only to signed-in admins."
                  : tab === "landingImages"
                    ? "Images appear in this order in the homepage carousel. With no custom images, the original homepage slides remain."
                    : tab === "products"
                      ? "Save product changes, then use QR code to copy its permanent link or download print artwork. Keep printed product IDs available when updating the catalogue."
                      : "Changes stay in this workspace until you select Save changes."}
            </p>
          </div>
        </main>
        <footer className="adm-savebar">
          <div>
            <span className={dirty ? "adm-unsaved-dot" : "adm-status-dot"} />
            <span>
              {dirty ? "You have unsaved changes" : "All changes saved"}
            </span>
          </div>
          <button
            className="adm-primary"
            disabled={!dirty || busy || uploading}
            onClick={save}
          >
            <Save size={16} />
            {busy ? "Saving…" : "Save changes"}
          </button>
        </footer>
      </div>
      <dialog
        className="adm-dialog"
        ref={dialogRef}
        onCancel={(e) => {
          if (uploading || busy) e.preventDefault();
          else setEditor(null);
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const button = (event.nativeEvent as SubmitEvent).submitter;
            void apply(tab === "products" || button?.getAttribute("value") === "publish");
          }}
        >
          <div className="adm-dialog-heading">
            <div>
              <span className="adm-eyebrow">
                {isNew ? "NEW ENTRY" : "EDIT ENTRY"}
              </span>
              <h2>
                {tab === "landingImages"
                  ? "Landing image"
                  : tab === "dealers"
                    ? "Authorised dealer"
                    : "Product details"}
              </h2>
            </div>
            <button
              type="button"
              className="adm-close"
              aria-label="Close editor"
              disabled={uploading || busy}
              onClick={() => setEditor(null)}
            >
              <X />
            </button>
          </div>
          <div className="adm-dialog-body" inert={uploading || busy}>
            {editor && (
              <>
                {tab === "landingImages" ? (
                  <>
                    {imageEditor}
                    {input(
                      "label",
                      "Image caption / alt text (optional)",
                      "text",
                      false,
                    )}
                    {input("roomType", "Subtitle (optional)", "text", false)}
                    {input(
                      "recommendedProduct",
                      "Recommended product (optional)",
                      "text",
                      false,
                    )}
                  </>
                ) : tab === "dealers" ? (
                  <>
                    {input("name", "Dealer / business name")}
                    <div className="adm-form-grid">
                      {input("city", "City")}
                      {input("state", "State")}
                      {input(
                        "pin",
                        "PIN code",
                        "text",
                        true,
                        "Six-digit Indian PIN code",
                      )}
                      {input("phone", "Phone number", "tel")}
                    </div>
                    <Field label="Full address">
                      <textarea
                        required
                        maxLength={500}
                        value={(editor as Dealer).address}
                        onChange={(e) => patch("address", e.target.value)}
                      />
                    </Field>
                    <Field
                      label="Services / badges"
                      hint="Separate services with commas."
                    >
                      <input
                        value={(editor as Dealer).badges.join(", ")}
                        onChange={(e) =>
                          patch(
                            "badges",
                            e.target.value.split(",").map((x) => x.trim()),
                          )
                        }
                      />
                    </Field>
                  </>
                ) : (
                  <>
                    {imageEditor}
                    {input("name", "Product name")}
                    <div className="adm-form-grid">
                      <Field label="Category">
                        <select
                          value={(editor as Product).categoryId}
                          onChange={(e) => {
                            const c = CATEGORIES.find(
                              (c) => c.id === e.target.value,
                            )!;
                            setEditor({
                              ...editor,
                              categoryId: c.id,
                              categoryName: c.name,
                            } as Product);
                          }}
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field
                        label="Finish / sheen"
                        hint="Free text, for example High Sheen, Soft Sheen or Matt."
                      >
                        <input
                          required
                          maxLength={100}
                          value={(editor as Product).sheen}
                          onChange={(event) =>
                            patch("sheen", event.target.value)
                          }
                        />
                      </Field>
                      {input(
                        "coverageSqFtPerLiter",
                        "Coverage (sq ft per unit)",
                        "number",
                        true,
                        "Per coat. Example: 120 sq ft/L.",
                      )}
                      <Field label="Material unit">
                        <select
                          value={(editor as Product).coverageUnit || "L"}
                          onChange={(e) =>
                            patch("coverageUnit", e.target.value)
                          }
                        >
                          <option value="L">Litre (L)</option>
                          <option value="kg">Kilogram (kg)</option>
                        </select>
                      </Field>
                      <Field label="Coat calculation" hint="Area is always length × width in feet.">
                        <select
                          value={(editor as Product).calculationBasis || "area"}
                          onChange={(e) =>
                            patch("calculationBasis", e.target.value)
                          }
                        >
                          <option value="area">Use selected coats</option>
                          <option value="floor">Fixed single coat (floor)</option>
                        </select>
                      </Field>
                      <Field label="Recommended coats">
                        <input
                          type="number"
                          required
                          min="1"
                          max="10"
                          step="1"
                          value={(editor as Product).recommendedCoats}
                          onChange={(e) =>
                            patch("recommendedCoats", Number(e.target.value))
                          }
                        />
                      </Field>
                    </div>
                    <>
                      {input("tagline", "Short product tagline", "text", false)}
                      <Field label="Product description">
                        <textarea
                          required
                          rows={4}
                          maxLength={3000}
                          value={(editor as Product).description}
                          onChange={(e) => patch("description", e.target.value)}
                        />
                      </Field>
                      <label className="adm-checkbox">
                        <input
                          type="checkbox"
                          checked={!!(editor as Product).featured}
                          onChange={(e) => patch("featured", e.target.checked)}
                        />
                        Feature this product in the catalog
                      </label>
                    </>
                    <ProductTechnicalFields
                      key={editor.id}
                      product={editor as Product}
                      onChange={(changes) =>
                        setEditor(
                          (current) => ({ ...current, ...changes }) as Product,
                        )
                      }
                    />
                    <ProductSpecificationPdfField
                      key={editor.id + "-spec-sheet"}
                      url={(editor as Product).specSheetUrl || ""}
                      productName={(editor as Product).name}
                      onChange={(url) => patch("specSheetUrl", url)}
                      onBusy={setUploading}
                    />
                    <ProductWarrantyTermsFields
                      key={
                        editor.id +
                        "-" +
                        (editor as Product).categoryId +
                        "-terms"
                      }
                      product={editor as Product}
                      documents={productTerms ?? content.certifications}
                      onChange={setProductTerms}
                      onBusy={setUploading}
                    />
                    <div className="adm-coverage-preview">
                      <Droplets size={21} />
                      <div>
                        <strong>
                          {(editor as Product).name || "Your product"} —{" "}
                          {(editor as Product).coverageSqFtPerLiter || 0} sq ft/
                          {(editor as Product).coverageUnit || "L"}
                        </strong>
                        <p>
                          A 40 × 25 ft area (1,000 sq ft) with{" "}
                          {(editor as Product).calculationBasis === "floor"
                            ? 1
                            : (editor as Product).recommendedCoats}{" "}
                          coats needs approximately{" "}
                          {(editor as Product).coverageSqFtPerLiter > 0
                            ? Math.ceil(
                                ((1000 *
                                  ((editor as Product).calculationBasis ===
                                  "floor"
                                    ? 1
                                    : (editor as Product).recommendedCoats)) /
                                  (editor as Product).coverageSqFtPerLiter) *
                                  1.1 *
                                  2,
                              ) / 2
                            : 0}{" "}
                          {(editor as Product).coverageUnit || "L"}, including
                          10% extra.
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
            {error && (
              <p className="adm-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <div className="adm-dialog-footer">
            <button
              type="button"
              className="adm-secondary"
              disabled={uploading || busy}
              onClick={() => setEditor(null)}
            >
              Cancel
            </button>
            {tab === "landingImages" || tab === "products" ? (
              <>
                <button
                  className="adm-secondary"
                  type={tab === "products" ? "button" : "submit"}
                  name="action"
                  value="workspace"
                  disabled={uploading || busy}
                  onClick={tab === "products" ? (event) => {
                    if (event.currentTarget.form?.reportValidity()) void apply(false);
                  } : undefined}
                >
                  {tab === "products" ? "Keep in workspace only" : "Apply to workspace"}
                </button>
                <button
                  className="adm-primary"
                  type="submit"
                  name="action"
                  value="publish"
                  disabled={uploading || busy}
                >
                  <Save size={17} />
                  {uploading
                    ? "Checking image…"
                    : busy
                      ? "Saving…"
                      : tab === "products"
                        ? dirty
                          ? "Save all changes to website"
                          : "Save product to website"
                        : "Save to website"}
                </button>
              </>
            ) : (
              <button className="adm-primary" disabled={uploading || busy}>
                <Check size={17} />
                {uploading ? "Checking image…" : "Apply to workspace"}
              </button>
            )}
          </div>
        </form>
      </dialog>
      {qrProduct && (
        <ProductQrDialog
          key={qrProduct.id}
          product={qrProduct}
          onClose={() => setQrProduct(null)}
          onSessionExpired={clearAdminSession}
        />
      )}
    </div>
  );
  return (
    <ActivityClockProvider>
      <ActivityContext.Provider value={activity}>
        {page}
      </ActivityContext.Provider>
    </ActivityClockProvider>
  );
}
