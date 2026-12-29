// train_base/progress.ts — resume state, and the index passes that keep a
// checkpointed store queryable.
//
// The store IS the model: memories, training metadata and the config snapshot
// all live in {DB_PATH}.sqlite, so a run resumes from the store alone. The keys
// below are that resume record.

import type { Mind, Store } from "../../src/index.js";
import { INDEX_MAINTENANCE } from "./config.js";
import { GRN, int, R, YEL } from "./ui.js";

const META_COMPLETED = "train.completedFiles";
const META_DEPOSITS = "train.depositCount";
const META_TRAINED_BYTES = "train.trainedContentBytes";
const META_BYTES = "train.totalBytesProcessed";
const META_CORPUS_BYTES = "train.totalCorpusBytes";

export interface SavedProgress {
  completedFiles: string[];
  depositCount: number;
  trainedContentBytes: number;
  totalBytesProcessed: number;
  totalCorpusBytes: number;
}

export async function loadProgress(store: Store): Promise<SavedProgress> {
  try {
    const raw = await store.getMeta(META_COMPLETED);
    const deps = await store.getMeta(META_DEPOSITS);
    const b = await store.getMeta(META_BYTES);
    if (raw !== null && deps !== null && b !== null) {
      const completedFiles = JSON.parse(raw);
      if (Array.isArray(completedFiles)) {
        const trained = await store.getMeta(META_TRAINED_BYTES);
        const corpus = await store.getMeta(META_CORPUS_BYTES);
        return {
          completedFiles,
          depositCount: Number(deps) || 0,
          trainedContentBytes: Number(trained) || 0,
          totalBytesProcessed: Number(b) || 0,
          totalCorpusBytes: Number(corpus) || 0,
        };
      }
    }
  } catch { /* corrupt/missing — start fresh */ }
  return {
    completedFiles: [],
    depositCount: 0,
    trainedContentBytes: 0,
    totalBytesProcessed: 0,
    totalCorpusBytes: 0,
  };
}

export async function saveProgress(
  store: Store,
  p: SavedProgress,
): Promise<void> {
  await store.setMeta(META_COMPLETED, JSON.stringify(p.completedFiles));
  await store.setMeta(META_DEPOSITS, String(p.depositCount));
  await store.setMeta(META_TRAINED_BYTES, String(p.trainedContentBytes));
  await store.setMeta(META_BYTES, String(p.totalBytesProcessed));
  await store.setMeta(META_CORPUS_BYTES, String(p.totalCorpusBytes));
  await store.setMeta("train.updatedAt", new Date().toISOString());
  store.commit();
}

/** Run index maintenance: repair (fill gaps), then refresh the
 *  canonical-form index (see below).  Both are idempotent — running twice
 *  produces the same result as once.  Repair adds back every form whose
 *  gist was evicted from the pending cache before it reached the content index.
 *
 *  Logs the number of entries added so a run that silently degrades
 *  (repair never recovering anything) is visible in the training log. */
export async function runIndexMaintenance(
  mind: Mind,
  log: (msg: string) => void,
): Promise<void> {
  if (!INDEX_MAINTENANCE) return;
  try {
    const added = await mind.repairContentIndex();
    if (added > 0) {
      log(
        `  ${GRN}index repair: added ${
          int(added)
        } missing resonance targets${R}`,
      );
    }
  } catch (err) {
    log(
      `  ${YEL}⚠ index repair failed${R}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
  // Canonical-form index (src/canon.ts): lets resolution find stored forms
  // across surface variation (case, width, whitespace).  Incremental and
  // idempotent by construction — the `canon.upto` meta cursor scans only
  // nodes newer than the last pass, and the (h, id) primary key ignores
  // re-inserted rows — so it composes with the resume model exactly like
  // repair: every checkpoint (and finish) leaves the index
  // covering all content trained so far.
  try {
    const added = await mind.buildCanonIndex();
    if (added > 0) {
      log(
        `  ${GRN}canon index: added ${int(added)} canonical-form entries${R}`,
      );
    }
  } catch (err) {
    log(
      `  ${YEL}⚠ canon index build failed${R}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
}
