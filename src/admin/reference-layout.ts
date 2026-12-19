/*
 * Transform the preserved public HTML into the current branded layout, shared banners and navigation.
 * Insert CMS text through escaping or React static markup, not raw user HTML.
 */
import { getProductDisplayDetails } from '../data/productDetails';
import { BrandLogo } from '../components/BrandLogo';
import { TermsAndConditions } from '../components/TermsAndConditions';
import { MoreMenuCards } from '../components/MoreMenuCards';
import { ProductSummaryHeading, ProductWarrantyBadge } from '../components/ProductSummaryHeading';
import { ProductDocumentDownloads } from '../components/CertificationCards';
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DreamsHero } from "../components/DreamsHero";
import { CategorySceneCard } from "../components/CategorySceneCard";
import { CategoryLandingHero } from "../components/CategoryLandingHero";
import type { SiteContent } from "./content-types";
import { CATEGORIES } from "../data/paintsData";
import { templateSlots } from "./template-slots";

/* Escape values interpolated into the shared public layout. */
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/** Apply the supplied corporate concept around the existing functional page. */
export function referenceLayout(html: string, content: SiteContent) {
  const slots = templateSlots();
  const inlineJson = (value: unknown) => slots.add(JSON.stringify(value).replace(/</g, "\\u003c"));
  html = html.replace(
    "</head>",
    '<link rel="stylesheet" href="/assets/dreams-hero.css"><link rel="stylesheet" href="/assets/category-scenes.css"><link rel="stylesheet" href="/assets/category-landings.css"><link rel="stylesheet" href="/assets/brand.css"><link rel="stylesheet" href="/assets/page-gradient.css"><link rel="stylesheet" href="/assets/product-details.css"><link rel="stylesheet" href="/assets/more-menu.css"><link rel="stylesheet" href="/assets/terms-conditions.css"></head>',
  );
  const logo = renderToStaticMarkup(createElement(BrandLogo));
  html = html.replace(
    /<header>[\s\S]*?<\/header>/,
    () => `<header class="ref-header">
    <div class="topbar"><div class="wrap"><span>Paint your dreams</span><span id="today"></span></div></div>
    <div class="wrap nav"><a class="logo" href="#home" aria-label="Areva Paints home">${logo}</a>
      <nav aria-label="Main"><ul>
        <li><a href="#home" data-ref-nav="home">Home</a></li>
        <li><a href="#products" data-ref-nav="products">Products</a></li>
        <li><a href="#visualizer" data-ref-nav="visualizer">Colour Visualizer</a></li>
        <li><a href="#calculator" data-ref-nav="calculator">Paint Calculator</a></li>
        <li><a href="#gallery" data-ref-nav="gallery">Gallery</a></li>
        <li><a href="/warranty" target="_top">Warranty Registration</a></li>
        <li><details class="ref-more"><summary aria-controls="ref-more-panel">More<svg class="ref-more-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>${renderToStaticMarkup(createElement(MoreMenuCards))}</details></li>
      </ul></nav><div class="ref-nav-actions"><button class="btn btn-line" data-r="Customer">Login</button><a class="btn btn-main" href="#contact">Enquire now</a></div>
    </div></header>`,
  );
  const start = html.indexOf('<div class="wrap hero">');
  const end = html.indexOf('<div class="mq"', start);
  if (start !== -1 && end !== -1) {
    const original = html.slice(start, end),
      statsStart = original.indexOf('<div class="stats">');
    const carousel = original.slice(
      '<div class="wrap hero">'.length,
      statsStart,
    );
    const stats = original.slice(statsStart).replace(/<\/div>\s*$/, "");
    const solutions = CATEGORIES.map(
      (category) =>
        `<a class="ref-solution category-scene-card" href="#products/${category.id}" aria-label="Explore ${escapeHtml(category.name)}">${renderToStaticMarkup(createElement(CategorySceneCard, { category }))}</a>`,
    ).join("");
    const home = `<section id="home" class="ref-home" data-ref-view="home">
      ${renderToStaticMarkup(createElement(DreamsHero))}
      <section class="ref-campaign-section" aria-label="Latest from Areva"><div class="wrap"><div class="ref-campaign-heading"><span class="ref-eyebrow">COLOUR. COMMUNITY. POSSIBILITIES.</span><h2>Latest from Areva</h2><p>Discover our latest updates, collections and moments from the Areva family.</p></div><div class="ref-campaign">${carousel}</div></div></section>
      <div class="ref-benefits"><div class="wrap"><a href="#visualizer"><span aria-hidden="true">◉</span>Colour visualizer</a><a href="#products"><span aria-hidden="true">✦</span>Specialist coatings</a><a href="#calculator"><span aria-hidden="true">▧</span>Paint calculator</a><a href="#services"><span aria-hidden="true">◇</span>Expert guidance</a><a href="#portals"><span aria-hidden="true">⌖</span>Dealer network</a></div></div>
      <div class="ref-solutions-band" id="solutions"><div class="wrap ref-solutions"><span class="ref-eyebrow">MADE FOR EVERY SPACE</span><h2 class="category-hub-title">Solutions for <em>every surface.</em></h2><p class="lead">Explore the right finish, from your first coat to the final detail.</p><div class="category-scene-grid">${solutions}</div><a class="btn btn-line ref-view-all" href="#products/all">View all products <span aria-hidden="true">→</span></a></div></div>
      <div class="wrap ref-home-stats">${stats}</div>
    </section>\n`;
    html = html.slice(0, start) + home + html.slice(end);
  }
  const banners = [
    [
      "products",
      "Our paint collection",
      "Find your perfect finish",
      "Explore every category, compare the details and choose the right coating for your space.",
    ],
    [
      "visualizer",
      "Colour visualizer",
      "See the possibilities",
      "Try colours in a ready room, upload your own home or explore them through your camera.",
    ],
    [
      "calculator",
      "Paint calculator",
      "Plan with confidence",
      "Use your selected product’s coverage to estimate paint for your project.",
    ],
    [
      "services",
      "Services",
      "Painting services",
      "Explore painting services and request guidance from the Areva team.",
    ],
    [
      "our-story",
      "Our story",
      "Colouring the future.",
      "Discover the Areva story, our values and our approach to better spaces.",
      "Protecting every surface.",
    ],
    [
      "portals",
      "Authorised dealers",
      "Find your local Areva team",
      "Explore our dealer network and connect with the right support for your project.",
    ],
    [
      "certs",
      "Certifications & Compliance",
      "Certifications & Compliance",
      "Browse product information, technical documents and certification details.",
    ],
    [
      "contact",
      "Contact",
      "Let’s bring your ideas to life",
      "Ask for a quotation, product guidance, dealership information or support.",
    ],
  ];
  for (const [id, eyebrow, title, copy, accent] of banners) {
    html = html.replace(
      new RegExp(`(<section id="${id}"[^>]*>)`),
      (opening) =>
        `${opening.slice(0, -1)} data-ref-view="${id}">${id === "products" ? "<div data-ref-category-hero hidden></div>" : ""}<div class="ref-page-banner"><div class="wrap"><span class="ref-eyebrow">HOME / ${escapeHtml(eyebrow.toUpperCase())}</span><h1>${escapeHtml(title)}${accent ? `<em>${accent}</em>` : ""}</h1><p>${copy}</p></div></div>`,
    );
  }
  const documents = content.products.map((product) =>
    renderToStaticMarkup(createElement(ProductDocumentDownloads, {
      content, productId: product.id, excludeWarranty: true,
    })),
  );
  const specs = content.products.map((p, i) => {
    const fields = getProductDisplayDetails(p);
    return `<dl class="ref-product-specs">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>` + documents[i];
  });
  const json = inlineJson(specs);
  const warrantyHtml = inlineJson(content.products.map((product) => renderToStaticMarkup(createElement(ProductWarrantyBadge, { product }))));
  const documentHtml = inlineJson(documents);
  html = html.replace('<ul id="dSec"></ul></div>', '<ul id="dSec"></ul></div><div id="refProductDocuments"></div>');
  html = html.replace('$("#dSec").innerHTML = p[3].map(s=>"<li>"+s+"</li>").join("");', '$("#dSec").innerHTML = p[3].map(s=>"<li>"+s+"</li>").join(""); $("#refProductDocuments").innerHTML=REFERENCE_PRODUCT_DOC_HTML[i]||"";');
  html = html.replace(
    "const $ =",
    () => `const REFERENCE_PRODUCT_DOC_HTML=${documentHtml};\nconst REFERENCE_PRODUCT_WARRANTY_HTML=${warrantyHtml};\nconst REFERENCE_PRODUCT_HEADER_HTML=${inlineJson(content.products.map(product=>renderToStaticMarkup(createElement(ProductSummaryHeading, { product, level: "h4" }))))};\nconst REFERENCE_PRODUCT_SPEC_HTML=${json};\nconst $ =`,
  );
  html = html.replace(
    /<h2>Products for every surface<\/h2>[\s\S]*?<div class="tiles" id="tiles"><\/div>/,
    "",
  );
  html = html.replace(/function renderTiles\(\)\{[\s\S]*?\n\}/, "");
  html = html.replace(
    '<div class="grid" id="grid"',
    '<p class="lead ref-category-intro" id="refCategoryIntro" hidden></p><div class="grid" id="grid"',
  );
  html = html.replace(
    /function renderGrid\(\)\{[\s\S]*?\n\}/,
    () => `function renderGrid(){
  const list=P.map((p,i)=>[p,i]).filter(([p])=>sel.c===null||p[1]===sel.c);
  $("#listTitle").textContent=sel.c===null?"All products":"Our "+cats[sel.c][0];
  $("#showAll").hidden=sel.c===null;
  $("#showAll").textContent="All product types";
  $("#grid").innerHTML=list.map(([p,i])=>{const c=cats[p[1]];return '<article class="card ref-category-product"><div class="product-copy">'+(REFERENCE_PRODUCT_HEADER_HTML[i]||'')+'<p>'+p[2]+'</p>'+(REFERENCE_PRODUCT_SPEC_HTML[i]||'')+'<button type="button" class="btn btn-line" aria-haspopup="dialog" '+(p[5]?'data-specification-pdf="'+p[5]+'" data-product-name="'+p[0]+'"':'data-p="'+i+'"')+'>View specifications &amp; photo</button></div><div class="ref-badge-panel"><button type="button" class="ref-product-badge ref-flip-badge" data-product-flip data-product-name="'+p[0]+'" aria-label="Show product photo for '+p[0]+'" aria-pressed="false"'+(p[4]?'':' disabled')+'><span class="ref-flip-inner" aria-hidden="true"><span class="ref-flip-face ref-flip-front"><span class="ref-badge-brand">AREVA<small>PAINTS</small></span><strong>'+p[0].replace(/^Areva\\s+/i,'')+'</strong></span>'+(p[4]?'<span class="ref-flip-face ref-flip-back"><img class="ref-flip-photo" src="'+p[4]+'" alt="" loading="lazy" decoding="async"></span>':'')+'</span></button></div></article>'}).join("")||'<div class="ref-catalog-empty"><h3>New products are on the way</h3><p>Contact our team for guidance on this product category.</p><a class="btn btn-main" href="#contact">Enquire now</a></div>';
}`,
  );
  const categoryData = inlineJson(
    CATEGORIES.map((category) => ({
      id: category.id,
      name: category.name,
      description: category.description,
      hero: renderToStaticMarkup(
        createElement(CategoryLandingHero, { category }),
      ),
    })),
  );
  html = html.replace(
    /function pick\(i, scroll\)\{[^\n]*\}/,
    () => `window.arevaProductCategories=${categoryData};
window.arevaSetProductCategory=(i)=>{sel.c=i;renderGrid();};
function pick(i, scroll){if(window.arevaOpenCategory){window.arevaOpenCategory(i);return;}window.arevaSetProductCategory(i);}`,
  );
  html = html.replace('if(t.closest(".slide")) location.hash="#products";', "");
  html = html.replace(
    '<div><b>Page sections</b><ul id="dSec">',
    '<div><b>Product specifications</b><ul id="dSec">',
  );
  html = html.replace(
    '<span class="tag" id="dCat">',
    '<div id="refDialogWarranty" class="ref-dialog-warranty"></div><img id="refProductPhoto" class="ref-product-photo" alt="" hidden><span class="tag" id="dCat">',
  );
  html = html.replace(
    "cur=i; const p=P[i], c=cats[p[1]];",
    () => `cur=i; const p=P[i], c=cats[p[1]];
  document.getElementById("refDialogWarranty").innerHTML=REFERENCE_PRODUCT_WARRANTY_HTML[i]||"";
  const photo=document.getElementById("refProductPhoto"),decode=v=>{const field=document.createElement("textarea");field.innerHTML=v;return field.value;};
  photo.hidden=!p[4];if(p[4]){photo.src=decode(p[4]);photo.alt=decode(p[0]);}`,
  );
  html = html.replace(
    '<button class="btn btn-main" id="dEnq">',
    '<button type="button" class="btn btn-line" id="refProductCancel">Cancel</button>$&',
  );
  html = html.replace(
    '$("#x").onclick = ()=>dlg.close();',
    '$("#refProductCancel").onclick = $("#x").onclick = ()=>dlg.close();',
  );
  // Show the containing view before the established actions scroll to their targets.
  html = html.replace(
    /\$\("#([^"\n]+)"\)\.scrollIntoView\((\{[^}]*\})\)/g,
    (_match, id, options) => `window.arevaNavigate("${id}",${options})`,
  );
  html = html.replace(
    'if (viz) viz.scrollIntoView({ behavior: "smooth" });',
    'if (viz) window.arevaNavigate("visualizer", { behavior: "smooth" });',
  );
  /* Add content after prototype script rewrites so document text cannot match a code anchor. */
  html = html.replace("</main>", () => renderToStaticMarkup(createElement(TermsAndConditions, { content })) + "</main>");
  const specificationsScript = process.env.NODE_ENV === "production"
    ? "/assets/specification-dialog.js"
    : "/src/specification-dialog.ts";
  html = html.replace(
    "</body>",
    '<script src="/assets/reference-layout.js" defer></script><script type="module" src="/assets/terms-conditions.js"></script>' +
      `<script type="module" src="${specificationsScript}"></script></body>`,
  );
  return slots.restore(html);
}
