import {
  READ_RETRY_DELAYS_MS,
  retryTransient,
  RunRequestError,
  sleep,
} from "@/lib/client/run-stream";

/** "missing": the result never wrote it. "unknown": no clear answer, so it is offered as a link. */
export type RunFileState = "present" | "missing" | "unknown";

/**
 * Only a 404 means "missing" (the media route's answer for anything not there): a busy 429 or a
 * gateway error leaves the file "unknown". A failed connection is thrown, as the other reads do.
 */
export async function probeRunFile(
  url: string,
  {
    fetchFile = fetch,
    wait = sleep,
    delays = READ_RETRY_DELAYS_MS,
  }: {
    fetchFile?: (url: string, init: RequestInit) => Promise<Response>;
    wait?: (ms: number) => Promise<void>;
    delays?: readonly number[];
  } = {},
): Promise<RunFileState> {
  try {
    return await retryTransient<RunFileState>(
      async () => {
        const response = await fetchFile(url, { headers: { Range: "bytes=0-0" } });
        await response.body?.cancel();
        if (response.ok) return "present";
        if (response.status === 404) return "missing";
        throw new RunRequestError(response.status, {});
      },
      delays,
      wait,
    );
  } catch (error) {
    if (error instanceof RunRequestError) return "unknown";
    throw error;
  }
}

/**
 * What the probes found missing, by run media base (which holds the run id). A run's files never
 * change once they are listed (an edit makes a new run), so each run is probed once per page.
 */
const knownMissing = new Map<string, ReadonlySet<string>>();
/** Probes under way, so a remount (or React's development double mount) waits for them. */
const probing = new Map<string, Promise<ReadonlySet<string>>>();

/** The keys of a run's files found missing, or undefined until every file had a clear answer. */
export function knownMissingFiles<K extends string>(base: string): ReadonlySet<K> | undefined {
  return knownMissing.get(base) as ReadonlySet<K> | undefined;
}

/**
 * Concurrent calls for one run share a probe; a run with an "unknown" file is probed again the next
 * time it is asked for.
 */
export function probeRunFiles<K extends string>(
  base: string,
  files: Record<K, string>,
  probe: (url: string) => Promise<RunFileState> = probeRunFile,
): Promise<ReadonlySet<K>> {
  const known = knownMissingFiles<K>(base);
  if (known) return Promise.resolve(known);
  const pending = probing.get(base);
  if (pending) return pending as Promise<ReadonlySet<K>>;
  const keys = Object.keys(files) as K[];
  const started = Promise.all(
    keys.map(async (key) => [key, await probe(`${base}/${files[key]}`)] as const),
  )
    .then((states) => {
      const found = new Set(states.filter(([, state]) => state === "missing").map(([key]) => key));
      if (states.every(([, state]) => state !== "unknown")) knownMissing.set(base, found);
      return found;
    })
    .finally(() => probing.delete(base));
  probing.set(base, started);
  return started;
}
