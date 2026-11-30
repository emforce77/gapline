import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { runFfmpeg } from "./ffmpeg";

/** Change it with the encode settings below, so copies made with the old ones are not reused. */
const WATCHING_COPY_VERSION = "watch-v1";

/**
 * Named after the clip's size and mtime: a sample prepared again rewrites its clip.mp4 in place
 * (ingest.ts), and a copy named only after the version kept showing the old picture (review,
 * 2026-10-03). Hashing instead would read the whole clip from Cloud Storage before every run.
 */
export async function watchingCopyFile(clipFile: string): Promise<string> {
  const { size, mtimeMs } = await stat(clipFile);
  return join(dirname(clipFile), `${WATCHING_COPY_VERSION}-${size}-${Math.trunc(mtimeMs)}.mp4`);
}

/**
 * Encoded once and kept: re-encoding took 5–22 s before every run and edit on Cloud Run (QA,
 * 2026-10-03). The encode is deterministic, so two racing first runs write the same bytes, each
 * renaming its own file into place.
 */
export async function watchingVideoFor(clipFile: string): Promise<Buffer> {
  const file = await watchingCopyFile(clipFile);
  try {
    return await readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const video = await encodeWatchingVideo(clipFile);
  const partial = `${file}.${randomBytes(4).toString("hex")}.part`;
  await writeFile(partial, video);
  await rename(partial, file);
  const dir = dirname(file);
  for (const name of await readdir(dir))
    if (name.startsWith("watch-") && name.endsWith(".mp4") && name !== basename(file))
      await rm(join(dir, name), { force: true });
  return video;
}

/**
 * Gemini samples about one frame per second at reduced resolution, so a 360-line proxy keeps the
 * request small without changing what it sees. A real file, not a pipe: a piped, fragmented MP4 has
 * no duration in its header, and Gemini then stretched the sample's 65 s timeline to 105 s.
 * "ultrafast": on Cloud Run's 2 vCPU "veryfast" took 13 s for 65 s of video, before any stage.
 */
export async function encodeWatchingVideo(file: string): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "scene-watch-"));
  const out = join(dir, "watch.mp4");
  try {
    await runFfmpeg([
      "-y",
      "-i",
      file,
      "-vf",
      "scale=-2:360",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "30",
      "-c:a",
      "aac",
      "-b:a",
      "48k",
      "-ac",
      "1",
      "-movflags",
      "+faststart",
      out,
    ]);
    return await readFile(out);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
