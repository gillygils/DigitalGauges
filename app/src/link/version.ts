// The gauge program's version, and what a gauge is missing.

export interface Release { version: string; date: string; notes: string[] }

/** The first gauge program that says which version it is. */
export const FIRST_VERSION = '1.1.0'

/** Below zero if `a` is older than `b`. Part by part, so 1.10.0 is newer than 1.9.0. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [a, b].map((v) => v.split('.').map((n) => parseInt(n, 10) || 0))
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

export type VersionState =
  | { state: 'current' | 'unknown' | 'newer' }
  /** Releases the gauge does not have, newest first. */
  | { state: 'old'; missing: Release[] }

export function versionState(version: string | undefined, releases: Release[]): VersionState {
  if (!releases.length) return { state: 'unknown' }
  // A gauge that reports no version has the last program from before there were any.
  const missing = releases.filter((r) => (version ? compareVersions(r.version, version) > 0 : compareVersions(r.version, FIRST_VERSION) >= 0))
  if (missing.length) return { state: 'old', missing }
  return { state: version && compareVersions(version, releases[0].version) > 0 ? 'newer' : 'current' }
}

/** Leaves out anything that is not a release, so a slip in the file cannot break the page. */
export const readReleases = (raw: unknown): Release[] => (Array.isArray(raw) ? raw : []).filter((r): r is Release =>
  typeof r?.version === 'string' && /^\d+(\.\d+)*$/.test(r.version) && Array.isArray(r.notes) && r.notes.every((n: unknown) => typeof n === 'string'))
  .sort((a, b) => compareVersions(b.version, a.version))
