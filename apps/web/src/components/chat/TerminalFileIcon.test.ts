import { expect, it } from "vite-plus/test";

import { terminalFileGlyphOf } from "./TerminalFileIcon";

it.each([
  ["src/App.tsx", "react"],
  ["Dockerfile", "docker"],
  ["docker-compose.yml", "docker"],
  ["compose.prod.yaml", "docker"],
  ["config.yml", "cog"],
  [".gitignore", "git"],
  ["report.pdf", "pdf"],
  ["main.zig", "code"],
  ["LICENSE", "file"],
])("draws %s with the %s glyph", (path, glyph) => {
  expect(terminalFileGlyphOf(path, false)).toBe(glyph);
});

it("draws a folder with a folder whatever its name", () => {
  expect(terminalFileGlyphOf("/repo/site.css", true)).toBe("folder");
});
