/**
 * Notes are filed under the page being built (its position in `slides/index.ts`, see `placePage`),
 * never under a number the slide file names, so reordering the deck regroups the notes with it.
 */
import { currentPlace } from "./html";

export interface Note {
  n: number;
  /** 1-based position of the slide the note belongs to. */
  position: number;
  /** Page number printed on that slide; null on pages that print none (the cover, the close). */
  folio: number | null;
  slide: string;
  /** HTML: already escaped by the caller. */
  html: string;
}

const registry: Note[] = [];

export type NoteMarker = (html: string) => string;

export function notesFor(slide: string): NoteMarker;
/** @deprecated The number is ignored: notes file under the slide's position. Pass the name only. */
export function notesFor(folio: number | null, slide: string): NoteMarker;
export function notesFor(first: string | number | null, second?: string): NoteMarker {
  const slide = typeof first === "string" ? first : second;
  if (slide === undefined) throw new Error("notesFor needs the slide's short name");
  const { position, folio } = currentPlace();
  return (html: string): string => {
    const n = registry.length + 1;
    registry.push({ n, position, folio, slide, html });
    return `<sup class="fn"><a href="#note-${n}">${n}</a></sup>`;
  };
}

export function allNotes(): readonly Note[] {
  return registry;
}
