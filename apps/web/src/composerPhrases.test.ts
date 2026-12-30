import { expect, it } from "vite-plus/test";

import { COMPOSER_PHRASES, composerPhraseFor } from "./composerPhrases";

it("keeps a chat's phrase until its next turn, and shows every phrase in time", () => {
  expect(composerPhraseFor("chat", 0)).toBe(composerPhraseFor("chat", 0));
  const seen = COMPOSER_PHRASES.map((_, turn) => composerPhraseFor("chat", turn));
  expect(COMPOSER_PHRASES.length).toBeGreaterThanOrEqual(150);
  expect(new Set(seen).size).toBe(COMPOSER_PHRASES.length);
  expect(COMPOSER_PHRASES.filter((phrase) => phrase.length > 30)).toEqual([]);
});
