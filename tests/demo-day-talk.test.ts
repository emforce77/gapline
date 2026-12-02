import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sentences } from "../scripts/demo-day/film-text";
import { TALK, plainLine } from "../scripts/demo-day/talk";

describe("demo-day talk", () => {
  it("should drop the pause and stress marks from the spoken line", () => {
    assert.equal(
      plainLine("Hi, I'm *Jeyoon*, / from Grab Your Dream. *Done*."),
      "Hi, I'm Jeyoon, from Grab Your Dream. Done.",
    );
  });

  it("should give every written line a plain spoken form with no marks left", () => {
    for (const beat of TALK.flatMap((c) => c.beats).filter((b) => b.read)) {
      assert.equal((beat.read!.match(/\*/g) ?? []).length % 2, 0, `unpaired * in: ${beat.read}`);
      assert.doesNotMatch(beat.say!, /[*/]/, beat.say);
    }
  });

  it("should keep each slide line to one caption the slideshow can show", () => {
    for (const chapter of TALK.filter((c) => c.screen.kind === "slide")) {
      for (const beat of chapter.beats) {
        assert.ok(beat.say, `${chapter.id}: a slide beat needs a line`);
        assert.ok(beat.say.split(/\s+/).length <= 24, `${chapter.id}: too long for two lines`);
        assert.ok(sentences(beat.say).length <= 2, `${chapter.id}: ${beat.say}`);
      }
    }
  });
});
