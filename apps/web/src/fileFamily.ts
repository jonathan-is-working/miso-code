import { basenameOfPath } from "./pierre-icons";

const FAMILY_EXTENSIONS = {
  pdf: "pdf ps eps djvu",
  document: "doc docx odt rtf epub mobi tex",
  spreadsheet: "xls xlsx xlsm ods csv tsv numbers",
  slides: "ppt pptx odp key",
  notes: "md mdx markdown txt rst org adoc",
  code:
    "ts tsx mts cts js jsx mjs cjs py ipynb rs go c h cc cpp hpp cs java kt kts swift rb php lua r jl " +
    "dart scala ex exs erl hs ml zig nim pl sh bash zsh fish ps1 bat vim html htm css scss sass less vue " +
    "svelte astro asm s patch diff",
  data:
    "json jsonc json5 jsonl yml yaml toml ini conf cfg env sql db sqlite sqlite3 xml graphql gql proto " +
    "parquet lock properties plist nix tf dockerfile makefile gitignore gitattributes editorconfig npmrc",
  image: "png jpg jpeg gif webp avif bmp ico tif tiff heic svg psd xcf",
  media: "mp4 mkv webm mov avi m4v mp3 wav ogg opus flac m4a aac",
} as const;

export type FileFamily = keyof typeof FAMILY_EXTENSIONS | "folder" | "other";

const FAMILY_BY_EXTENSION: ReadonlyMap<string, FileFamily> = new Map(
  Object.entries(FAMILY_EXTENSIONS).flatMap(([family, extensions]) =>
    extensions.split(" ").map((extension) => [extension, family as FileFamily] as const),
  ),
);

/** The kind of file a path names, which sets its color in chat. */
export function fileFamilyOf(path: string, isDirectory: boolean): FileFamily {
  if (isDirectory) return "folder";
  const name = basenameOfPath(path).toLowerCase();
  // A name without a dot is its own extension: Dockerfile, Makefile.
  const family = FAMILY_BY_EXTENSION.get(name.slice(name.lastIndexOf(".") + 1));
  if (family) return family;
  return /^(\.env|dockerfile)\./.test(name) ? "data" : "other";
}
