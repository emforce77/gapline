import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

/** Longest a line waits before it is written. */
const BATCH_DELAY_MS = 1000;

/**
 * On Cloud Run DATA_DIR is gcsfuse: each append re-uploads the object (~0.1 s) and Cloud Storage
 * takes about one write per second per object, so per-line appends waited and hit 429s (QA,
 * 2026-10-03). A failed write keeps its lines at the head of the queue: delayed, not lost.
 */
export class BufferedAppend {
  private pending: string[] = [];
  private timer: NodeJS.Timeout | undefined;
  private written: Promise<void> = Promise.resolve();
  private dirReady = false;

  constructor(readonly file: string) {}

  add(line: string): void {
    this.pending.push(line);
    this.timer ??= setTimeout(() => {
      this.flush().catch((error) =>
        console.error(`append failed, lines kept for the next flush: file=${this.file}`, error),
      );
    }, BATCH_DELAY_MS);
  }

  flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    // Writes go one after another. An earlier failure was already given to its own caller; its
    // lines are back in the queue for this write.
    this.written = this.written.catch(() => {}).then(() => this.writePending());
    return this.written;
  }

  private async writePending(): Promise<void> {
    const chunk = this.pending.splice(0).join("");
    if (!chunk) return;
    try {
      if (!this.dirReady) await mkdir(dirname(this.file), { recursive: true });
      this.dirReady = true;
      await appendFile(this.file, chunk);
    } catch (error) {
      this.pending.unshift(chunk);
      throw error;
    }
  }

  get idle(): boolean {
    return this.pending.length === 0 && this.timer === undefined;
  }
}
