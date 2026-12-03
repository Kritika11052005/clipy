import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { startCapture } from "../src/capture.js";

/**
 * Regression test for maxSeconds after pause()/resume(). Fake ffmpeg and
 * ffprobe scripts stand in for the real tools: the fake ffprobe reports 5 s of
 * video for a segment that only ran for about a second on the wall clock (as
 * real ffmpeg writes more video than the wall-clock span), and the fake ffmpeg
 * logs the arguments it was started with. The resumed segment's -t must be
 * what is left after the probed video length, not after the wall-clock span.
 */
const dir = mkdtempSync(join(tmpdir(), "clipy-pause-resume-"));
const logPath = join(dir, "ffmpeg-calls.log");

function script(name: string, body: string): string {
  const path = join(dir, name);
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
  return path;
}

const FFMPEG = script(
  "ffmpeg",
  [
    'case "$*" in',
    '  *-encoders*) echo " V....D libx264              libx264 H.264 / AVC / MPEG-4 AVC / MPEG-4 part 10 (codec h264)"; exit 0;;',
    '  *-devices*|*"-h filter"*|*-list_devices*) exit 0;;',
    "esac",
    `echo "$*" >> "${logPath}"`,
    'for a; do case "$a" in *.mp4) out=$a;; esac; done',
    'echo "Press [q] to stop, [?] for help" >&2',
    "cat > /dev/null",
    '[ -n "$out" ] && echo video > "$out"',
    "exit 0",
  ].join("\n"),
);

const FFPROBE = script(
  "ffprobe",
  `echo '{"format":{"duration":"5.000"},"streams":[{"codec_type":"video","codec_name":"h264","width":1280,"height":720}]}'`,
);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.skipIf(process.platform === "win32")("maxSeconds across pause() and resume()", () => {
  it("counts a finished segment by its real video length, not its wall-clock span", async () => {
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, CLIPY_FFMPEG: FFMPEG, CLIPY_FFPROBE: FFPROBE, DISPLAY: ":99" };
    const session = await startCapture({ source: "display:0", outPath: join(dir, "out.mp4"), maxSeconds: 10, xDisplay: ":99" }, { env });
    try {
      await session.pause();
      await session.resume();
      const calls = readFileSync(logPath, "utf8").trim().split("\n");
      expect(calls).toHaveLength(2);
      const limits = calls.map((line) => {
        const args = line.split(/\s+/);
        return Number(args[args.indexOf("-t") + 1]);
      });
      expect(limits[0]).toBe(10);
      // 10 s limit minus the 5 s of video in the first segment. Counting the
      // wall-clock span instead would leave about 9.3 s.
      expect(limits[1]).toBeCloseTo(5, 1);
    } finally {
      await session.abort();
    }
  }, 30_000);
});
