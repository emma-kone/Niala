import { PDFDocument, clip, closePath, concatTransformationMatrix, degrees, endPath, lineTo, moveTo, popGraphicsState, pushGraphicsState, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import "katex/dist/katex.min.css";
import { markerText, paginate, type Span } from "./pdf-layout";

// Vrai fichier PDF (notes, sujets et corrigés) fabriqué dans le navigateur. Le contenu est mis en page dans un cadre invisible,
// puis chaque mot, trait et fond est redessiné à la même place dans le PDF : texte sélectionnable, police de Niala, formules nettes.

const PT = 0.75; // un pixel CSS en points PDF
const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 45; // 16 mm
const CONTENT_WIDTH = Math.floor((A4.w - 2 * MARGIN) / PT);
const PAGE_HEIGHT = (A4.h - 2 * MARGIN) / PT;
const INVISIBLE = /[\u200b-\u200d\u2060\ufeff]/g;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ── Puces et numéros de liste ────────────────────────────────────────────────

/** Les puces dessinées par le navigateur n'existent pas dans la page : elles sont écrites comme du texte avant la mise en page. */
function writeMarkers(win: Window, root: HTMLElement) {
  const outline = new Map<Element, string>();
  const markers: [Element, string, boolean][] = [];
  for (const list of root.querySelectorAll<HTMLElement>("ol, ul")) {
    const type = win.getComputedStyle(list).listStyleType;
    [...list.children].filter((c) => c.tagName === "LI").forEach((li, i) => {
      const nested = type === "none" && win.getComputedStyle(li, "::before").content.includes("counter");
      if (nested) outline.set(li, `${outline.get(list.closest("li") ?? list) ?? ""}${i + 1}.`);
      const text = nested ? outline.get(li)! : markerText(type, i + (list instanceof (win as Window & typeof globalThis).HTMLOListElement ? list.start : 1));
      if (text) markers.push([li, text, nested]);
    });
  }
  for (const [li, text, nested] of markers) {
    const marker = root.ownerDocument.createElement("span");
    marker.className = nested ? "niala-marker niala-marker-outline" : "niala-marker";
    marker.textContent = text;
    li.prepend(marker);
  }
  root.classList.add("niala-markers");
}

// ── Mise en page dans un cadre invisible ─────────────────────────────────────

async function layOut(title: string, bodyHtml: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${CONTENT_WIDTH}px;height:1000px;border:0;visibility:hidden`;
  document.body.appendChild(frame);
  const win = frame.contentWindow!;
  const doc = win.document;
  const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map((n) => n.outerHTML).join("");
  // Polices du PDF : mêmes fichiers à l'écran et dans le document, donc mêmes largeurs. Les symboles absents viennent de KaTeX.
  const fonts = [["Niala PDF", "bricolage"], ["Niala PDF Code", "jetbrains"]]
    .flatMap(([family, file]) => [400, 700].map((w) => `@font-face{font-family:"${family}";font-weight:${w};src:url(${location.origin}/fonts/pdf/${file}-${w}.ttf) format("truetype")}`)).join("");
  const symbols = "KaTeX_Main, KaTeX_AMS, KaTeX_Math";
  doc.open();
  doc.write(
    `<!doctype html><html lang="fr" style='--font-bricolage:"Niala PDF", ${symbols};--font-jetbrains:"Niala PDF Code", ${symbols}'><head><meta charset="utf-8">${styles}<style>${fonts}</style></head>` +
      `<body class="niala-print"><h1 class="niala-print-title">${escapeHtml(title)}</h1><div class="sf-prose">${bodyHtml}</div></body></html>`
  );
  doc.close();
  await Promise.all([...doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((link) =>
    link.sheet ? undefined : new Promise<void>((done) => {
      link.addEventListener("load", () => done(), { once: true });
      link.addEventListener("error", () => done(), { once: true });
    })
  ));
  writeMarkers(win, doc.body);
  void doc.body.offsetHeight; // applique les styles avant d'attendre les polices qu'ils demandent
  await doc.fonts.ready;
  return { frame, win, doc };
}

// ── Polices ──────────────────────────────────────────────────────────────────

interface Face { family: string; bold: boolean; italic: boolean; url: string }
interface LoadedFont { font: PDFFont; chars: Set<number>; slant: boolean }

const unquote = (s: string) => s.trim().replace(/^["']|["']$/g, "");

/** Polices déclarées par les styles du cadre qui existent en TTF, seul format que l'on sait intégrer au PDF. */
function readFaces(doc: Document): Face[] {
  return [...doc.styleSheets].flatMap((sheet) =>
    [...sheet.cssRules].flatMap((rule) => {
      const style = rule.cssText.startsWith("@font-face") ? (rule as CSSFontFaceRule).style : null;
      const file = style && /url\(["']?([^"')]+\.ttf[^"')]*)/.exec(style.getPropertyValue("src"))?.[1];
      if (!style || !file) return [];
      return [{ family: unquote(style.getPropertyValue("font-family")), bold: /bold|[6-9]00/.test(style.getPropertyValue("font-weight")), italic: style.getPropertyValue("font-style") === "italic", url: new URL(file, sheet.href ?? location.href).href }];
    })
  );
}

function fontLoader(pdf: PDFDocument, faces: Face[]) {
  const loaded = new Map<string, Promise<LoadedFont>>();
  const load = (face: Face, slant: boolean) => {
    const key = `${face.url} ${slant}`;
    if (!loaded.has(key)) loaded.set(key, (async () => {
      const res = await fetch(face.url);
      if (!res.ok) throw new Error("Une police du PDF n'a pas pu être chargée. Vérifiez votre connexion et réessayez.");
      // Le navigateur n'applique ni ligature ni crénage dans le cadre : le PDF non plus, pour garder les mêmes largeurs.
      const font = await pdf.embedFont(await res.arrayBuffer(), { subset: true, features: { liga: false, kern: false } });
      return { font, chars: new Set(font.getCharacterSet()), slant };
    })());
    return loaded.get(key)!;
  };
  /** Polices possibles pour un style, dans l'ordre de préférence du navigateur. */
  return (style: CSSStyleDeclaration): Promise<LoadedFont[]> => {
    const bold = Number(style.fontWeight) >= 600;
    const italic = style.fontStyle !== "normal";
    return Promise.all(style.fontFamily.split(",").flatMap((name) => {
      const family = faces.filter((f) => f.family === unquote(name));
      const face = family.find((f) => f.bold === bold && f.italic === italic) ?? family.find((f) => f.bold === bold) ?? family.find((f) => !f.bold && !f.italic) ?? family[0];
      return face ? [load(face, italic && !face.italic)] : [];
    }));
  };
}

// ── Dessin ───────────────────────────────────────────────────────────────────

type Paint = { r: number; g: number; b: number; a: number };
type Item = Span & { draw: (page: PDFPage, y: (cssY: number) => number, from: number, to: number) => void };
const x = (cssX: number) => MARGIN + cssX * PT;

/** Fabrique le PDF d'un contenu HTML déjà nettoyé. */
export async function htmlToPdf(title: string, bodyHtml: string): Promise<Blob> {
  const name = title.trim() || "Document";
  const pdf = await PDFDocument.create();
  pdf.registerFontkit((await import("@pdf-lib/fontkit")).default);
  pdf.setTitle(name);
  pdf.setCreator("Niala");
  const { frame, win, doc } = await layOut(name, bodyHtml);
  try {
    const fontsFor = fontLoader(pdf, readFaces(doc));
    const items: Item[] = [];
    const spans: Span[] = [];

    const ctx = doc.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const paints = new Map<string, Paint>();
    /** Couleur CSS, quelle que soit sa notation, en rouge, vert, bleu et opacité. */
    const paint = (css: string): Paint => {
      if (!paints.has(css)) {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        paints.set(css, { r: r / 255, g: g / 255, b: b / 255, a: a / 255 });
      }
      return paints.get(css)!;
    };
    const cssFont = (s: CSSStyleDeclaration) => `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const ascents = new Map<string, number>();
    const ascent = (font: string) => {
      if (!ascents.has(font)) {
        ctx.font = font;
        ascents.set(font, ctx.measureText("x").fontBoundingBoxAscent);
      }
      return ascents.get(font)!;
    };

    const images = new Map<string, Promise<PDFImage>>();
    /** Caractère absent de nos polices (émoji, autre alphabet) : dessiné par l'appareil, puis placé comme une image. */
    const picture = (text: string, font: string, color: string, size: number, width: number) => {
      const key = [text, font, color].join("|");
      if (!images.has(key)) {
        const zoom = 4;
        const canvas = doc.createElement("canvas");
        canvas.width = Math.ceil(width * zoom);
        canvas.height = Math.ceil(size * 1.5 * zoom);
        const c = canvas.getContext("2d")!;
        c.scale(zoom, zoom);
        c.font = font;
        c.fillStyle = color;
        c.fillText(text, 0, size * 1.1);
        images.set(key, pdf.embedPng(canvas.toDataURL("image/png")));
      }
      return images.get(key)!;
    };

    const rectItem = (r: { left: number; top: number; right: number; bottom: number }, color: Paint) => {
      if (color.a === 0 || r.right <= r.left || r.bottom <= r.top) return;
      items.push({ top: r.top, bottom: r.bottom, draw: (page, y, from, to) => {
        const [top, bottom] = [Math.max(r.top, from), Math.min(r.bottom, to)];
        page.drawRectangle({ x: x(r.left), y: y(bottom), width: (r.right - r.left) * PT, height: (bottom - top) * PT, color: rgb(color.r, color.g, color.b), opacity: color.a });
      } });
    };

    const boxes = (el: Element) => {
      const s = win.getComputedStyle(el);
      const line = el.matches("a, u") ? 0.88 : el.matches("s, del") ? 0.58 : 0;
      for (const r of el.getClientRects()) {
        rectItem(r, paint(s.backgroundColor));
        const side = (width: string, style: string, color: string, box: { left: number; top: number; right: number; bottom: number }) => {
          if (style === "none" || !parseFloat(width)) return;
          if (style !== "dotted") return rectItem(box, paint(color));
          const c = paint(color);
          items.push({ top: box.top, bottom: box.bottom, draw: (page, y) => page.drawLine({ start: { x: x(box.left), y: y(box.bottom) }, end: { x: x(box.right), y: y(box.bottom) }, thickness: 0.75, dashArray: [0.75, 2], color: rgb(c.r, c.g, c.b) }) });
        };
        const { left, top, right, bottom } = r;
        side(s.borderTopWidth, s.borderTopStyle, s.borderTopColor, { left, right, top, bottom: top + parseFloat(s.borderTopWidth) });
        side(s.borderBottomWidth, s.borderBottomStyle, s.borderBottomColor, { left, right, top: bottom - parseFloat(s.borderBottomWidth), bottom });
        side(s.borderLeftWidth, s.borderLeftStyle, s.borderLeftColor, { left, right: left + parseFloat(s.borderLeftWidth), top, bottom });
        side(s.borderRightWidth, s.borderRightStyle, s.borderRightColor, { left: right - parseFloat(s.borderRightWidth), right, top, bottom });
        if (line) rectItem({ left, right, top: top + r.height * line, bottom: top + r.height * line + 1 }, paint(s.color));
      }
      if (el.matches("tr, li, blockquote, section, .katex-display")) {
        const r = el.getBoundingClientRect();
        spans.push({ top: r.top, bottom: r.bottom, soft: true });
      }
      // Un titre ne reste jamais seul en bas de page.
      if (el.matches("h1, h2, h3")) {
        const r = el.getBoundingClientRect();
        spans.push({ top: r.top, bottom: r.bottom + 44 });
      }
    };

    /** Racines, accolades et flèches de KaTeX : tracés vectoriels, limités à la partie visible. */
    const shape = (path: SVGPathElement) => {
      const m = path.getScreenCTM();
      const svg = path.ownerSVGElement?.getBoundingClientRect();
      const d = path.getAttribute("d");
      if (!m || !svg || !d) return;
      const hide = path.closest(".hide-tail")?.getBoundingClientRect() ?? svg;
      const box = { left: Math.max(svg.left, hide.left), right: Math.min(svg.right, hide.right), top: Math.max(svg.top, hide.top), bottom: Math.min(svg.bottom, hide.bottom) };
      const c = paint(win.getComputedStyle(path).color);
      items.push({ top: box.top, bottom: box.bottom, draw: (page, y) => {
        const [l, r, t, b] = [x(box.left), x(box.right), y(box.top), y(box.bottom)];
        page.pushOperators(pushGraphicsState(), moveTo(l, b), lineTo(r, b), lineTo(r, t), lineTo(l, t), closePath(), clip(), endPath(), concatTransformationMatrix(m.a * PT, 0, 0, m.d * PT, x(m.e), y(m.f)));
        page.drawSvgPath(d, { x: 0, y: 0, color: rgb(c.r, c.g, c.b) });
        page.pushOperators(popGraphicsState());
      } });
    };

    const range = doc.createRange();
    const words = async (node: Text) => {
      const style = win.getComputedStyle(node.parentElement!);
      if (style.visibility === "collapse" || !node.data.trim()) return;
      const fonts = await fontsFor(style);
      const size = parseFloat(style.fontSize);
      const font = cssFont(style);
      const color = paint(style.color);
      const fontOf = (ch: string) => fonts.find((f) => f.chars.has(ch.codePointAt(0)!));

      const piece = async (from: number, to: number) => {
        range.setStart(node, from);
        range.setEnd(node, to);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        const text = node.data.slice(from, to).replace(INVISIBLE, "");
        if (!rects.length || !text) return;
        const chars = [...text];
        const used = fontOf(chars[0]);
        // Mot coupé en fin de ligne ou mêlant plusieurs polices : il est replacé caractère par caractère.
        if (chars.length > 1 && (rects.length > 1 || chars.some((ch) => fontOf(ch) !== used))) {
          let at = from;
          for (const { segment } of new Intl.Segmenter("fr").segment(node.data.slice(from, to))) {
            await (segment === node.data.slice(from, to) ? draw(segment, rects[0], undefined) : piece(at, at + segment.length));
            at += segment.length;
          }
          return;
        }
        await draw(text, rects[0], used);
      };
      const draw = async (text: string, r: DOMRect, used: LoadedFont | undefined) => {
        const baseline = r.top + ascent(font);
        spans.push({ top: r.top, bottom: r.bottom });
        if (used) {
          items.push({ top: r.top, bottom: r.bottom, draw: (page, y) => page.drawText(text, { x: x(r.left), y: y(baseline), size: size * PT, font: used.font, color: rgb(color.r, color.g, color.b), opacity: color.a, ...(used.slant && { xSkew: degrees(0), ySkew: degrees(14) }) }) });
          return;
        }
        const image = await picture(text, font, style.color, size, r.width);
        items.push({ top: r.top, bottom: r.bottom, draw: (page, y) => page.drawImage(image, { x: x(r.left), y: y(baseline + size * 0.4), width: r.width * PT, height: size * 1.5 * PT }) });
      };
      for (const word of node.data.matchAll(/\S+/g)) await piece(word.index, word.index + word[0].length);
    };

    const { SHOW_ELEMENT, SHOW_TEXT, FILTER_ACCEPT, FILTER_REJECT } = NodeFilter;
    const walker = doc.createTreeWalker(doc.body, SHOW_ELEMENT | SHOW_TEXT, (n) => ((n as Element).classList?.contains("katex-mathml") ? FILTER_REJECT : FILTER_ACCEPT));
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === 3) await words(n as Text);
      else if ((n as Element).tagName === "path") shape(n as SVGPathElement);
      else if (!(n as Element).closest("svg")) boxes(n as Element);
    }

    const total = doc.body.getBoundingClientRect().bottom;
    const starts = paginate(spans, total, PAGE_HEIGHT);
    starts.forEach((from, i) => {
      const to = starts[i + 1] ?? from + PAGE_HEIGHT;
      const page = pdf.addPage([A4.w, A4.h]);
      const y = (cssY: number) => A4.h - MARGIN - (cssY - from) * PT;
      for (const item of items) if (item.top < to - 0.5 && item.bottom > from + 0.5) item.draw(page, y, from, to);
    });
    return new Blob([(await pdf.save()) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
  } finally {
    frame.remove();
  }
}
