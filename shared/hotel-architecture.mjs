/**
 * Compatibility entry point.
 *
 * The old nine-level building described by this module has been retired. The
 * canonical architecture is now shared/resort-architecture.mjs (the LoftLife
 * Meridian), and everything — drawings, directory, construction and tests —
 * reads it from there. This file remains only so older imports resolve to the
 * new design instead of a stale copy of the old one.
 */
export * from './resort-architecture.mjs';
