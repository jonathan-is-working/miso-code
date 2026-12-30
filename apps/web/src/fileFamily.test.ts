import { expect, it } from "vite-plus/test";

import { fileFamilyOf } from "./fileFamily";

it.each([
  ["docs/Report.PDF", "pdf"],
  ["budget.xlsx", "spreadsheet"],
  ["README.md", "notes"],
  ["src/app.test.tsx", "code"],
  ["Dockerfile", "data"],
  [".env", "data"],
  [".env.local", "data"],
  ["archive.tar.gz", "other"],
  ["LICENSE", "other"],
])("puts %s in the %s family", (path, family) => {
  expect(fileFamilyOf(path, false)).toBe(family);
});

it("puts a folder in its own family whatever its name", () => {
  expect(fileFamilyOf("/repo/site.css", true)).toBe("folder");
});
