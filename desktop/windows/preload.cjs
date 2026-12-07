/**
 * Minimal, sandbox-safe bridge. The web bundle uses this marker to classify the
 * runtime as the Windows desktop app (same HUD as desktop web, app bar with a
 * fullscreen control). No Node APIs are exposed to the page.
 */
'use strict';

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('LoftLifeDesktop', {
  isNative: true,
  platform: process.platform,
  version: process.env.npm_package_version || '1.0.0',
});
