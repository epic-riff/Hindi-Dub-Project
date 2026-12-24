import { test } from "node:test";
import assert from "node:assert/strict";
import { youtube, parse, position, define, schedule } from "../src/core.ts";
test("official YouTube URLs", () => {
  for (const s of [
    "https://www.youtube.com/watch?v=",
    "https://youtu.be/",
    "youtube.com/shorts/",
  ])
    assert.equal(youtube(s + "M7lc1UVf-VE"), "M7lc1UVf-VE");
  assert.equal(youtube("https://bad.example/watch?v=M7lc1UVf-VE"), "");
});
test("SRT and VTT seek", () => {
  const s = parse(
    "1\r\n00:00:01,000 --> 00:00:02,000\r\nआज\r\n\r\n2\r\n00:00:02,000 --> 00:00:04,000\r\nकल",
  );
  assert.equal(position(s, 0.99), -1);
  assert.equal(position(s, 2), 1);
  assert.deepEqual(
    parse("WEBVTT\n\n00:01.000 --> 00:02.000 align:start\n<b>आज</b>"),
    s.slice(0, 1),
  );
  assert.throws(() => parse("00:05 --> 00:01\ninvalid"));
  assert.equal(parse("एक\nदो", 10)[1].start, 5);
});
test("Hindi context and compound", () => {
  assert.equal(define("कल", "कल बारिश हुई थी।").context, "yesterday");
  assert.equal(define("कल", "हम कल आएँगे।").context, "tomorrow");
  assert.equal(
    define("समझ", "मुझे तुम्हारी बात समझ नहीं आई।").context,
    "did not understand",
  );
});
test("intervals grow and reset", () => {
  assert.equal(schedule(4, 0).days, 0);
  assert.ok(schedule(4, 2).days > schedule(4, 1).days);
});
