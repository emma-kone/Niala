// Alignement du texte et styles de liste : deux attributs ajoutés aux blocs de l'éditeur de notes.
// Les mêmes valeurs sont acceptées par le nettoyage serveur (server/domain/note-content.ts).

import { Extension, type Editor } from "@tiptap/core";

export const TEXT_ALIGNS = ["left", "center", "right", "justify"] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];

export const BULLET_STYLES = [
  { value: "disc", label: "Points pleins", sample: "•" },
  { value: "circle", label: "Cercles", sample: "○" },
  { value: "square", label: "Carrés", sample: "■" },
  { value: "dash", label: "Tirets", sample: "–" },
  { value: "arrow", label: "Flèches", sample: "➤" },
  { value: "check", label: "Coches", sample: "✓" },
] as const;

export const ORDERED_STYLES = [
  { value: "decimal", label: "Chiffres", sample: "1. 2. 3." },
  { value: "outline", label: "Hiérarchique", sample: "1. 1.1 1.2" },
  { value: "lower-alpha", label: "Lettres minuscules", sample: "a. b. c." },
  { value: "upper-alpha", label: "Lettres majuscules", sample: "A. B. C." },
  { value: "lower-roman", label: "Romains minuscules", sample: "i. ii. iii." },
  { value: "upper-roman", label: "Romains majuscules", sample: "I. II. III." },
] as const;

export type ListType = "bulletList" | "orderedList";

export const NoteFormatting = Extension.create({
  name: "noteFormatting",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el) => ((TEXT_ALIGNS as readonly string[]).includes(el.style.textAlign) ? el.style.textAlign : null),
            renderHTML: (attrs) => (attrs.textAlign ? { style: `text-align: ${attrs.textAlign}` } : {}),
          },
        },
      },
      {
        types: ["bulletList", "orderedList"],
        attributes: {
          listStyle: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-list-style"),
            renderHTML: (attrs) => (attrs.listStyle ? { "data-list-style": attrs.listStyle } : {}),
          },
        },
      },
    ];
  },
  addKeyboardShortcuts() {
    const align = (value: TextAlign) => () => setTextAlign(this.editor, value);
    return { "Mod-Shift-l": align("left"), "Mod-Shift-e": align("center"), "Mod-Shift-r": align("right"), "Mod-Shift-j": align("justify") };
  },
});

/** Aligne les paragraphes et titres sélectionnés, dans la page comme dans les cellules d'un tableau. */
export function setTextAlign(editor: Editor, value: TextAlign): boolean {
  const textAlign = value === "left" ? null : value;
  return editor.chain().focus().updateAttributes("paragraph", { textAlign }).updateAttributes("heading", { textAlign }).run();
}

/** Liste la plus proche du curseur (les listes parentes d'une sous-liste ne sont pas touchées). */
function closestList(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "bulletList" || node.type.name === "orderedList") return { node, pos: $from.before(depth) };
  }
  return null;
}

export function currentList(editor: Editor): { type: ListType; style: string } | null {
  const list = closestList(editor);
  if (!list) return null;
  const type = list.node.type.name as ListType;
  return { type, style: (list.node.attrs.listStyle as string | null) ?? (type === "bulletList" ? "disc" : "decimal") };
}

/** Crée la liste (ou la convertit) puis lui applique le style choisi. */
export function setListStyle(editor: Editor, type: ListType, style: string): void {
  if (closestList(editor)?.node.type.name !== type) {
    const chain = editor.chain().focus();
    (type === "bulletList" ? chain.toggleBulletList() : chain.toggleOrderedList()).run();
  }
  const list = closestList(editor);
  if (!list) return;
  editor
    .chain()
    .focus()
    .command(({ tr }) => {
      tr.setNodeMarkup(list.pos, undefined, { ...list.node.attrs, listStyle: style });
      return true;
    })
    .run();
}
