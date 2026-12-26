// Export PDF (notes, sujets et corrigés d'exercices) : le contenu est mis en page dans un cadre invisible puis confié à l'impression du
// navigateur (« Enregistrer au format PDF »). Le PDF garde du vrai texte, la police de Niala, les tableaux,
// l'alignement et les styles de liste, sans bibliothèque supplémentaire.

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function printAsPdf(title: string, bodyHtml: string): void {
  const name = title.trim() || "Document";
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.title = "Export PDF";
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);

  const win = frame.contentWindow!;
  const doc = win.document;
  const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map((n) => n.outerHTML).join("");
  // Thème clair sur papier : on reprend les classes de police de la page, sans le mode sombre.
  const rootClass = document.documentElement.className.replace(/\bdark\b/g, "");
  doc.open();
  doc.write(
    `<!doctype html><html lang="fr" class="${escapeHtml(rootClass)}"><head><meta charset="utf-8"><title>${escapeHtml(name)}</title>${styles}</head>` +
      `<body class="${escapeHtml(document.body.className)} niala-print"><h1 class="niala-print-title">${escapeHtml(name)}</h1><div class="sf-prose">${bodyHtml}</div></body></html>`
  );
  doc.close();

  // Chrome nomme le fichier d'après le titre de la page principale : on le remplace le temps de l'export.
  const previousTitle = document.title;
  const cleanup = () => {
    document.title = previousTitle;
    frame.remove();
  };
  // Les feuilles de style du cadre se chargent à part : imprimer avant elles sortirait un texte sans mise en forme.
  const sheets = [...doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((link) =>
    link.sheet ? Promise.resolve() : new Promise<void>((done) => {
      link.addEventListener("load", () => done(), { once: true });
      link.addEventListener("error", () => done(), { once: true });
    })
  );
  const run = async () => {
    await Promise.all(sheets);
    void doc.body.offsetHeight; // applique les styles avant d'attendre les polices qu'ils demandent
    await doc.fonts?.ready;
    document.title = name;
    win.addEventListener("afterprint", cleanup, { once: true });
    win.focus();
    win.print();
  };
  void run();
}
