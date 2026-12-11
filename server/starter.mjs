/**
 * The furnished starter suite every new account receives.
 *
 * Mirrors the `cozy_studio` preset in src/game/catalog.ts so a brand-new
 * player opens the door to the same room the prototype shipped with, instead
 * of an empty box. Every catalog id here must exist in economy.FURNITURE_PRICES
 * — `npm test` asserts that.
 */
export const STARTER_SUITE = {
  name: 'Grand Suite 402',
  surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
  mood: 'morning',
  items: [],
};
