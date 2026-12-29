import { readReleases } from '../link/version.ts'

// Written by the firmware side and built into the app. The app still builds without it.
const found = import.meta.glob('../../../firmware/changelog.json', { eager: true, import: 'default' })
export const RELEASES = readReleases(Object.values(found)[0])
