import { normalizeDocxName } from './saveDocx';

const STORAGE_KEY = 'pinlu.exportFilenames';

type FilenameMap = Record<string, string>;

function readMap(storage: Storage | null): FilenameMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const out: FilenameMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof k === 'string' && typeof v === 'string' && k && v.trim()) {
        out[k] = normalizeDocxName(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeMap(storage: Storage | null, map: FilenameMap): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Quota / private mode — ignore; export still works without memory.
  }
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Neutral first-time suggestion — never bake a personal name into the product. */
export const DEFAULT_EXPORT_FILENAME = '简历.docx';

/**
 * Suggested save-as name for a resume export.
 * Prefers the last successful export name for this resume; otherwise a neutral default.
 */
export function resolveSuggestedExportName(
  resumeId: string,
  storage: Storage | null = defaultStorage(),
): string {
  if (!resumeId.trim()) return DEFAULT_EXPORT_FILENAME;
  const remembered = readMap(storage)[resumeId];
  return remembered || DEFAULT_EXPORT_FILENAME;
}

/** Persist the filename the user actually saved (after a successful export). */
export function rememberExportFilename(
  resumeId: string,
  filename: string,
  storage: Storage | null = defaultStorage(),
): void {
  if (!resumeId.trim() || !filename.trim()) return;
  const name = normalizeDocxName(filename);
  const map = readMap(storage);
  map[resumeId] = name;
  writeMap(storage, map);
}
