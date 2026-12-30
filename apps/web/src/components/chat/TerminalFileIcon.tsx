import { memo } from "react";

import { fileFamilyOf, type FileFamily } from "../../fileFamily";
import { basenameOfPath } from "../../pierre-icons";
import { TERMINAL_FILE_GLYPHS, type TerminalFileGlyph } from "../../terminalFileGlyphs";
import { cn } from "~/lib/utils";

const GLYPH_BY_FAMILY: Record<FileFamily, TerminalFileGlyph> = {
  pdf: "pdf",
  document: "word",
  spreadsheet: "spreadsheet",
  slides: "slides",
  notes: "document",
  code: "code",
  data: "cog",
  image: "image",
  media: "video",
  folder: "folder",
  other: "file",
};

const GLYPH_BY_EXTENSION: ReadonlyMap<string, TerminalFileGlyph> = new Map(
  (
    [
      ["book", "epub mobi"],
      ["markdown", "md mdx markdown"],
      ["react", "tsx jsx"],
      ["typescript", "ts mts cts"],
      ["javascript", "js mjs cjs"],
      ["python", "py ipynb"],
      ["rust", "rs"],
      ["go", "go"],
      ["java", "java"],
      ["ruby", "rb"],
      ["php", "php"],
      ["c", "c h"],
      ["cpp", "cc cpp hpp"],
      ["csharp", "cs"],
      ["vue", "vue"],
      ["swift", "swift"],
      ["lua", "lua"],
      ["kotlin", "kt kts"],
      ["terminal", "sh bash zsh fish ps1 bat"],
      ["html", "html htm"],
      ["css", "css scss sass less"],
      ["braces", "json jsonc json5 jsonl"],
      ["database", "sql db sqlite sqlite3"],
      ["docker", "dockerfile"],
      ["git", "gitignore gitattributes"],
      ["audio", "mp3 wav ogg opus flac m4a aac"],
      ["archive", "zip tar gz tgz bz2 xz zst 7z rar"],
      ["font", "ttf otf woff woff2"],
      ["document", "log"],
    ] as const
  ).flatMap(([glyph, extensions]) =>
    extensions.split(" ").map((extension) => [extension, glyph] as const),
  ),
);

export function terminalFileGlyphOf(path: string, isDirectory: boolean): TerminalFileGlyph {
  if (isDirectory) return "folder";
  const name = basenameOfPath(path).toLowerCase();
  if (/^dockerfile\.|^(docker-)?compose(\..+)?\.ya?ml$/.test(name)) return "docker";
  return (
    GLYPH_BY_EXTENSION.get(name.slice(name.lastIndexOf(".") + 1)) ??
    GLYPH_BY_FAMILY[fileFamilyOf(path, false)]
  );
}

/** A file's terminal-style icon, in the color of the text around it. */
export const TerminalFileIcon = memo(function TerminalFileIcon(props: {
  path: string;
  isDirectory?: boolean;
  className?: string;
}) {
  const glyph = terminalFileGlyphOf(props.path, props.isDirectory === true);
  return (
    <svg
      aria-hidden="true"
      data-file-glyph={glyph}
      className={cn("size-4 shrink-0", props.className)}
      viewBox="0 0 16 16"
      fill="currentColor"
    >
      <path d={TERMINAL_FILE_GLYPHS[glyph]} />
    </svg>
  );
});
