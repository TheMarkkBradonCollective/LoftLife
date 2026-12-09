/**
 * LoftLife API server.
 *
 *   npm run server      # API + realtime on :8787 (also serves ./dist if built)
 *
 * The client talks to /api and /ws; Vite proxies both in development so the
 * browser only ever sees one origin.
 */
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { db } from './db.mjs';
import {
  loginUser,
  optionalAuth,
  publicUser,
  rateLimiter,
  registerUser,
  requireAuth,
  revokeSession,
} from './auth.mjs';
import {
  CLOTHING_SHOP,
  FURNITURE_SHOP,
  GENERAL_STORE_SHOP,
  TONGBAO,
  YUANZI,
  adjustCurrency,
  adminEconomySnapshot,
  bankTransfer,
  claimDaily,
  ensureBankAccount,
  getBankOverview,
  getWallet,
  grantCurrency,
  grantItem,
  listInventory,
  purchase,
  refundPurchase,
  transactionHistory,
  transferToPlayer,
} from './economy.mjs';
import {
  identityDashboard,
  listVerificationQueue,
  requestVerification,
  reviewVerification,
  revokeVerification,
  verificationFor,
  verificationHistory,
} from './identity.mjs';
import { ageStatusFor, publicAgeStatusFor } from './ageStatus.mjs';
import {
  ageRatingMessage,
  canAccessAgeRating,
  normalizeAgeRating,
} from '../shared/age-status.mjs';
import { CLOTHING_CATEGORIES } from '../shared/character.mjs';
import { DAILY_REWARD, WALLET_CURRENCIES, currencyMeta } from '../shared/finance.mjs';
import { PERMISSIONS, hasPermission, permissionsForRole } from '../shared/staff-permissions.mjs';
import { ApiError, forbidden, handler, notFound, unauthorized } from './errors.mjs';
import {
  applyAssetOverride,
  creatorLibraryPayload,
  listCatalogAssets,
  listOverrides,
} from './creatorAssets.mjs';
import { createGuestSession, guestForToken, revokeGuestSession } from './guests.mjs';
import {
  editableShellsFor,
  getShellDesign,
  listShellDesigns,
  meridianRoomDashboard,
  publishShellDesign,
  resetShellDesign,
  revertShellDesign,
  shellDesignHistory,
} from './meridianDesigns.mjs';
import {
  assetFile,
  assetUsage,
  createCategory,
  deleteAsset,
  duplicateAsset,
  getAsset,
  importAsset,
  listAssetLibrary,
  listCategories,
  updateAsset,
} from './meridianAssets.mjs';
import { canManageAssetLibrary, isStudioStaff } from '../shared/meridian-assets.mjs';
import { createDiscordRouter } from './discord.mjs';
import {
  attachRealtime,
  broadcastRoomState,
  broadcastWorldEdit,
  presenceSnapshot,
  worldHasPlayer,
  worldPlayerCount,
} from './realtime.mjs';
import {
  applySuiteTemplate,
  grantSuiteEditor,
  listSuiteEditors,
  listSuiteTemplates,
  resetSuiteToTemplate,
  revokeSuiteEditor,
  suiteAccessForOwner,
} from './suiteRooms.mjs';
import { partyFor, partyView, pendingInvitesFor } from './parties.mjs';
import { transitHubs, transitLines } from './transit.mjs';
import { travelDestinations } from './travel.mjs';
import { worldAccessForActor } from './worldAccess.mjs';
import { canEnterMainWorld } from '../shared/world-access.mjs';
import {
  acceptFriend,
  applyMakeover,
  blockPlayer,
  chatHistory,
  deleteOutfit,
  dmScopeId,
  fileReport,
  listBlocked,
  listConversations,
  listFriends,
  listOpenReports,
  listOutfits,
  markConversationRead,
  readProfile,
  removeFriend,
  renameOutfit,
  saveOutfit,
  searchPlayers,
  sendFriendRequest,
  suspendAccount,
  unblockPlayer,
  updateProfile,
} from './social.mjs';
import { canViewProfile, readSettings, writeSettings } from './settings.mjs';
import {
  addCollaborator,
  canEnterWorld,
  createWorld,
  deleteWorld,
  getSuite,
  getSuiteFor,
  getWorld,
  inviteToWorld,
  listWorlds,
  removeCollaborator,
  requestWorldBuildMode,
  saveSuite,
  saveWorldState,
  setSuiteVisibility,
  setWorldStatus,
  updateWorld,
} from './worlds.mjs';
import {
  applyBuildOperation,
  buildStateFor,
  ensureOfficialMainCity,
  foundationMeta,
  publishBuild,
  redoBuild,
  restoreBuild,
  undoBuild,
} from './worldBuild.mjs';
import { readControls, readHudLayout, saveControls, saveHudLayout } from './preferences.mjs';

const PORT = Number(process.env.PORT || process.env.LOFTLIFE_PORT || 8787);
const ROOT = process.cwd();

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // Set before the large-upload route so every response carries the headers.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  const requireStudioStaff = (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (!isStudioStaff(req.user.role)) return next(forbidden('Only Meridian staff can open the design studio.'));
    return next();
  };
  const requireAssetManager = (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (!canManageAssetLibrary(req.user.role)) {
      return next(forbidden('Your staff role cannot change the asset library.'));
    }
    return next();
  };

  // Asset import is the one large JSON route. It is registered before the
  // global 512 kB parser so a GLB (base64) can arrive without weakening every
  // other endpoint. The route still validates the file itself.
  const uploadLimiter = rateLimiter({ windowMs: 60_000, max: 30 });
  const importBody = express.json({ limit: '32mb' });
  const handleImport = handler((req, res) => {
    const result = importAsset({
      fileName: req.body?.fileName,
      dataBase64: req.body?.dataBase64,
      text: req.body?.text,
      meta: req.body?.meta,
      previewBase64: req.body?.previewBase64,
      actorId: req.user.id,
    });
    res.status(result.duplicate ? 200 : 201).json(result);
  });
  app.post('/api/meridian/assets', requireAuth, requireAssetManager, importBody, uploadLimiter, handleImport);
  app.post(
    '/api/meridian/assets/:id/versions',
    requireAuth,
    requireAssetManager,
    importBody,
    uploadLimiter,
    handler((req, res) => {
      const result = importAsset({
        fileName: req.body?.fileName,
        dataBase64: req.body?.dataBase64,
        text: req.body?.text,
        meta: req.body?.meta,
        previewBase64: req.body?.previewBase64,
        actorId: req.user.id,
        assetId: String(req.params.id),
      });
      res.status(result.duplicate ? 200 : 201).json(result);
    })
  );

  app.use(
    express.json({
      limit: '512kb',
      // Kept so signed service requests can be verified byte-for-byte.
      verify: (req, _res, buffer) => {
        req.rawBody = buffer.toString('utf8');
      },
    })
  );

  const authLimiter = rateLimiter({
    windowMs: 60_000,
    max: Number(process.env.LOFTLIFE_AUTH_RATE_MAX ?? 12),
  });
  const writeLimiter = rateLimiter({ windowMs: 60_000, max: 120 });

  /* ------------------------------- health ------------------------------- */

  app.get('/api/health', (req, res) => {
    const row = db.prepare('SELECT COUNT(*) AS n FROM users').get();
    res.json({ ok: true, accounts: row.n, realtime: presenceSnapshot() });
  });

  /**
   * Main-world capability. The client uses this only to render the hotel-first
   * navigation; the gateway re-checks on every socket join and journey.
   */
  app.get(
    '/api/world-access',
    optionalAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json(
        req.user
          ? worldAccessForActor({
              userId: req.user.id,
              handle: req.user.handle,
              email: req.user.email,
            })
          : worldAccessForActor(null)
      );
    })
  );

  /* -------------------------------- auth -------------------------------- */

  app.post(
    '/api/auth/register',
    authLimiter,
    handler((req, res) => {
      const result = registerUser(req.body ?? {});
      res.status(201).json(result);
    })
  );

  app.post(
    '/api/auth/login',
    authLimiter,
    handler((req, res) => {
      res.json(loginUser(req.body ?? {}));
    })
  );

  /** Guest access matches the Worker: city-only, 12-hour opaque session. */
  app.post(
    '/api/guest/session',
    authLimiter,
    handler((req, res) => {
      res.status(201).json(createGuestSession(req.body?.displayName));
    })
  );

  app.delete(
    '/api/guest/session',
    handler((req, res) => {
      const header = req.get('authorization') ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!guestForToken(token)) throw unauthorized('Guest session is invalid or expired.');
      revokeGuestSession(token);
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/settings',
    requireAuth,
    handler((req, res) => res.json({ settings: readSettings(req.user.id) }))
  );

  app.put(
    '/api/settings',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json({ settings: writeSettings(req.user.id, req.body ?? {}) }))
  );

  app.post(
    '/api/auth/logout',
    requireAuth,
    handler((req, res) => {
      revokeSession(req.token);
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/auth/me',
    requireAuth,
    handler((req, res) => {
      res.json({
        user: publicUser(req.user),
        profile: readProfile(req.user.id),
        wallet: getWallet(req.user.id),
        identity: identityDashboard(req.user.id),
        bank: getBankOverview(req.user.id),
        inventory: listInventory(req.user.id),
        outfits: listOutfits(req.user.id),
        suite: getSuite(req.user.id),
      });
    })
  );

  /* ------------------------------- discord ------------------------------ */

  app.use('/api/discord', createDiscordRouter({ writeLimiter }));

  /* ------------------------------ profiles ------------------------------ */

  app.get(
    '/api/profile',
    requireAuth,
    handler((req, res) => res.json(readProfile(req.user.id)))
  );

  app.patch(
    '/api/profile',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(updateProfile(req.user.id, req.body ?? {})))
  );

  // Foundational appearance changes are paid, idempotent, and separate from
  // free hair/makeup/outfit saves.
  app.post(
    '/api/character/makeover',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(applyMakeover(req.user.id, req.body ?? {})))
  );

  app.get(
    '/api/outfits',
    requireAuth,
    handler((req, res) => res.json(listOutfits(req.user.id)))
  );

  app.post(
    '/api/outfits',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(saveOutfit(req.user.id, req.body ?? {})))
  );

  app.patch(
    '/api/outfits/:id',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(renameOutfit(req.user.id, req.params.id, req.body ?? {})))
  );

  app.delete(
    '/api/outfits/:id',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(deleteOutfit(req.user.id, req.params.id)))
  );

  // Keybindings + touch layout: local-first on the client, account-synced here.
  app.get(
    '/api/preferences/controls',
    requireAuth,
    handler((req, res) => res.json(readControls(req.user.id)))
  );

  app.put(
    '/api/preferences/controls',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(saveControls(req.user.id, req.body ?? {})))
  );

  app.get(
    '/api/preferences/hud',
    requireAuth,
    handler((req, res) => res.json(readHudLayout(req.user.id)))
  );

  app.put(
    '/api/preferences/hud',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(saveHudLayout(req.user.id, req.body ?? {})))
  );

  app.get(
    '/api/players',
    requireAuth,
    handler((req, res) => res.json(searchPlayers(req.user.id, req.query.q)))
  );

  app.get(
    '/api/profiles/:handle',
    optionalAuth,
    handler((req, res) => {
      const row = db
        .prepare('SELECT id FROM users WHERE handle = ?')
        .get(String(req.params.handle).toLowerCase());
      if (!row) throw notFound('No player with that handle');
      if (!canViewProfile(req.user?.id ?? null, row.id)) {
        throw forbidden('This profile is private');
      }
      const profile = readProfile(row.id);
      res.json({
        userId: profile.userId,
        handle: profile.handle,
        displayName: profile.displayName,
        bio: profile.bio,
        avatar: profile.avatar,
        age: publicAgeStatusFor(row.id),
      });
    })
  );

  /* -------------------------------- shop -------------------------------- */

  app.get('/api/shop', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({
      currencies: WALLET_CURRENCIES.map((currency) => currencyMeta(currency)),
      furniture: FURNITURE_SHOP,
      clothing: CLOTHING_SHOP,
      general: GENERAL_STORE_SHOP,
      clothingCategories: CLOTHING_CATEGORIES,
      dailyReward: { ...DAILY_REWARD },
    });
  });

  /* ----------------------------- staff economy -----------------------------
   * Permission-controlled, audited money and ownership tools. Only accounts with
   * the admin role reach these routes; every action writes an audit row.
   */
  const adminOnly = (req, res, next) => {
    if (!req.user) return next(unauthorized('Sign in required'));
    if (req.user.role !== 'admin') return next(forbidden('Administrator access required'));
    return next();
  };

  const adminPlayer = (idOrHandle) => {
    const key = String(idOrHandle ?? '').trim();
    if (!key) throw notFound('Player not found');
    const row = db
      .prepare('SELECT id FROM users WHERE id = ? OR handle = ?')
      .get(key, key.toLowerCase());
    if (!row) throw notFound('Player not found');
    return row.id;
  };

  app.get(
    '/api/admin/economy/players',
    requireAuth,
    adminOnly,
    handler((req, res) => {
      const q = String(req.query.q ?? '').trim().toLowerCase().slice(0, 32);
      const rows = db
        .prepare(
          `SELECT u.id, u.handle, u.email,
                  COALESCE(w.yuanzi, 0) AS yuanzi, COALESCE(w.tongbao, 0) AS tongbao,
                  COALESCE(w.marks, 0) AS retained_marks
           FROM users u LEFT JOIN wallets w ON w.user_id = u.id
           WHERE (? = '' OR lower(u.handle) LIKE ? OR lower(u.email) LIKE ?)
           ORDER BY u.created_at DESC LIMIT 25`
        )
        .all(q, `%${q}%`);
      res.json(
        rows.map((row) => ({
          ...row,
          yuanzi: Number(row.yuanzi),
          tongbao: Number(row.tongbao),
          retained_marks: Number(row.retained_marks),
        }))
      );
    })
  );

  app.get(
    '/api/admin/economy/players/:id',
    requireAuth,
    adminOnly,
    handler((req, res) => res.json(adminEconomySnapshot(adminPlayer(req.params.id))))
  );

  app.post(
    '/api/admin/economy/adjust',
    requireAuth,
    adminOnly,
    writeLimiter,
    handler((req, res) => {
      const body = req.body ?? {};
      res.json(
        adjustCurrency({
          userId: adminPlayer(body.userId ?? body.handle),
          actorId: req.user.id,
          currency: body.currency === TONGBAO ? TONGBAO : YUANZI,
          delta: Number(body.delta),
          reason: body.reason,
          kind: body.kind === 'promo_grant' ? 'promo_grant' : 'admin_adjustment',
        })
      );
    })
  );

  app.post(
    '/api/admin/economy/grant',
    requireAuth,
    adminOnly,
    writeLimiter,
    handler((req, res) => {
      const body = req.body ?? {};
      const userId = adminPlayer(body.userId ?? body.handle);
      if (body.catalogId) {
        return res.json(
          grantItem({
            userId,
            actorId: req.user.id,
            catalogId: body.catalogId,
            qty: body.qty,
            reason: body.reason,
          })
        );
      }
      return res.json(
        grantCurrency({
          userId,
          actorId: req.user.id,
          currency: body.currency === TONGBAO ? TONGBAO : YUANZI,
          amount: Number(body.amount ?? body.marks),
          reason: body.reason,
        })
      );
    })
  );

  app.post(
    '/api/admin/economy/refund',
    requireAuth,
    adminOnly,
    writeLimiter,
    handler((req, res) => {
      const body = req.body ?? {};
      res.json(
        refundPurchase({
          userId: adminPlayer(body.userId ?? body.handle),
          ledgerId: body.ledgerId,
          actorId: req.user.id,
          reason: body.reason,
        })
      );
    })
  );

  app.get(
    '/api/inventory',
    requireAuth,
    handler((req, res) => res.json(listInventory(req.user.id)))
  );

  app.get(
    '/api/economy/wallet',
    requireAuth,
    handler((req, res) => res.json(getWallet(req.user.id)))
  );

  app.get(
    '/api/economy/history',
    requireAuth,
    handler((req, res) => res.json(transactionHistory(req.user.id, req.query.limit)))
  );

  app.post(
    '/api/economy/purchase',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const { catalogId, idempotencyKey, paymentMethod } = req.body ?? {};
      res.json(purchase(req.user.id, { catalogId, idempotencyKey, paymentMethod }));
    })
  );

  app.get(
    '/api/bank',
    requireAuth,
    handler((req, res) => res.json(getBankOverview(req.user.id)))
  );

  app.post(
    '/api/bank/deposit',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(bankTransfer(req.user.id, { ...(req.body ?? {}), kind: 'deposit' })))
  );

  app.post(
    '/api/bank/withdraw',
    requireAuth,
    writeLimiter,
    handler((req, res) =>
      res.json(bankTransfer(req.user.id, { ...(req.body ?? {}), kind: 'withdrawal' }))
    )
  );

  app.post(
    '/api/bank/account',
    requireAuth,
    handler((req, res) => res.json(ensureBankAccount(req.user.id)))
  );

  app.get(
    '/api/bank/history',
    requireAuth,
    handler((req, res) => res.json(getBankOverview(req.user.id).payments))
  );

  app.post(
    '/api/economy/daily',
    requireAuth,
    handler((req, res) => res.json(claimDaily(req.user.id)))
  );

  /* --------------------------- identity & social ------------------------ */

  /**
   * The complete profile dashboard: real profile, identity scores, wallet and
   * bank balances. Everything is read server-side from account state; nothing
   * here accepts a submitted score or balance.
   */
  app.get(
    '/api/profile/dashboard',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        profile: readProfile(req.user.id),
        identity: identityDashboard(req.user.id),
        wallet: getWallet(req.user.id),
        bank: getBankOverview(req.user.id),
        inventorySummary: {
          furniture: listInventory(req.user.id)
            .filter((entry) => entry.kind === 'furniture')
            .reduce((total, entry) => total + entry.qty, 0),
          clothing: listInventory(req.user.id)
            .filter((entry) => entry.kind === 'clothing')
            .reduce((total, entry) => total + entry.qty, 0),
        },
      });
    })
  );

  app.get(
    '/api/identity',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json(identityDashboard(req.user.id));
    })
  );

  app.get(
    '/api/achievements',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const identity = identityDashboard(req.user.id);
      res.json({ ...identity.achievements, verified: identity.verified, stats: identity.stats });
    })
  );

  /**
   * Identity verification request. A player can only ask; the VERIFIED state
   * is granted by a reviewer with the verify_players permission.
   */
  /**
   * The player's own age classification. It is server-derived and read-only;
   * no request can set it. The raw date of birth is never returned.
   */
  app.get(
    '/api/identity/age',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ age: ageStatusFor(req.user.id) });
    })
  );

  app.post(
    '/api/identity/verify/request',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      res.status(201).json({
        verification: requestVerification(req.user.id, req.body ?? {}),
        history: verificationHistory(req.user.id),
      });
    })
  );

  app.get(
    '/api/identity/verify',
    requireAuth,
    handler((req, res) =>
      res.json({
        verification: verificationFor(req.user.id),
        history: verificationHistory(req.user.id),
      })
    )
  );

  /** Player-to-player payment in one currency, atomic and idempotent. */
  app.post(
    '/api/economy/transfer',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(transferToPlayer(req.user.id, req.body ?? {})))
  );

  /* ---------------------- verification administration -------------------- */

  /**
   * The Node authority stores game accounts with role 'admin' or 'player'; the
   * Cloudflare console maps staff assignments to permissions. A platform admin
   * receives the Founder permission set, so verification review is gated by the
   * same explicit `verify_players` capability on both paths.
   */
  const permissionsOf = (user) => {
    if (!user) return [];
    if (user.role === 'admin') return permissionsForRole('founder');
    return permissionsForRole(user.role);
  };
  const requirePermission = (permission) => (req, _res, next) => {
    if (!req.user) return next(unauthorized('Sign in required'));
    if (!hasPermission(permissionsOf(req.user), permission)) {
      return next(forbidden('You do not have permission to do that'));
    }
    return next();
  };

  app.get(
    '/api/admin/console/verification',
    requireAuth,
    requirePermission(PERMISSIONS.VERIFY_PLAYERS),
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ requests: listVerificationQueue(String(req.query.status ?? 'pending')) });
    })
  );

  app.post(
    '/api/admin/console/verification/:userId',
    requireAuth,
    requirePermission(PERMISSIONS.VERIFY_PLAYERS),
    writeLimiter,
    handler((req, res) => {
      const body = req.body ?? {};
      const userId = String(req.params.userId);
      if (body.decision === 'revoked') {
        return res.json({
          verification: revokeVerification({
            actorId: req.user.id,
            userId,
            note: body.note,
          }),
        });
      }
      res.json({
        verification: reviewVerification({
          actorId: req.user.id,
          userId,
          decision: body.decision,
          note: body.note,
        }),
      });
    })
  );

  /* -------------------------------- suite ------------------------------- */

  app.get(
    '/api/suite',
    requireAuth,
    handler((req, res) => res.json(getSuite(req.user.id)))
  );

  app.put(
    '/api/suite',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const saved = saveSuite(req.user.id, req.body ?? {});
      // An occupant already in this suite (or the same account on another
      // device) receives the accepted layout without reloading.
      broadcastRoomState(saved.number, saved, {
        by: req.user.id,
        revision: saved.layoutRevision,
      });
      res.json(saved);
    })
  );

  /* ------------------------- room templates ---------------------------- */

  /** The five furnished defaults. Public read: they are a starting point. */
  app.get(
    '/api/suite/templates',
    optionalAuth,
    handler((_req, res) => res.json({ templates: listSuiteTemplates() }))
  );

  /** This account's role in its own room, plus its authorized editors. */
  app.get(
    '/api/suite/access',
    requireAuth,
    handler((req, res) => {
      const access = suiteAccessForOwner(req.user.id, req.user.id);
      if (!access) throw notFound('Suite not found');
      res.setHeader('Cache-Control', 'no-store');
      res.json({ access, editors: listSuiteEditors(req.user.id, req.user.id) });
    })
  );

  /** Assign a template and furnish the room from it (owner or staff). */
  app.post(
    '/api/suite/template',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const result = applySuiteTemplate(req.user.id, String(req.body?.templateId ?? ''));
      broadcastRoomState(result.state.number, result.state, {
        by: req.user.id,
        revision: result.state.layoutRevision,
      });
      res.status(201).json(result);
    })
  );

  /** Back to the default furnished room. Never run automatically. */
  app.post(
    '/api/suite/reset-template',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const result = resetSuiteToTemplate(req.user.id);
      broadcastRoomState(result.state.number, result.state, {
        by: req.user.id,
        revision: result.state.layoutRevision,
      });
      res.status(201).json(result);
    })
  );

  app.get(
    '/api/suite/editors',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ editors: listSuiteEditors(req.user.id, req.user.id) });
    })
  );

  app.post(
    '/api/suite/editors',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      res
        .status(201)
        .json({ editors: grantSuiteEditor(req.user.id, String(req.body?.handle ?? '')) });
    })
  );

  app.delete(
    '/api/suite/editors/:userId',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      res.json({ editors: revokeSuiteEditor(req.user.id, String(req.params.userId)) });
    })
  );

  app.post(
    '/api/suite/visibility',
    requireAuth,
    handler((req, res) => res.json(setSuiteVisibility(req.user.id, Boolean(req.body?.isPublic))))
  );

  app.get(
    '/api/suites/:handle',
    requireAuth,
    handler((req, res) => {
      const row = db
        .prepare('SELECT id FROM users WHERE handle = ?')
        .get(String(req.params.handle).toLowerCase());
      if (!row) throw notFound('No player with that handle');
      // The visitor's own role travels with the room, so the UI can show
      // "view only" or the edit tools without guessing.
      const access = suiteAccessForOwner(req.user.id, row.id);
      res.json({ ...getSuiteFor(req.user.id, row.id), access });
    })
  );

  /* -------------------------- Meridian designs -------------------------- */

  /** Persisted room designs for one level. Public read: a room looks the same
   *  to its visitors, and the payload is one shell's finishes, not account data. */
  app.get(
    '/api/meridian/designs',
    optionalAuth,
    handler((req, res) => {
      const level = Number(req.query.level);
      if (!Number.isInteger(level) || level < 0 || level > 9) {
        throw new ApiError(400, 'bad_request', 'level must be an integer from 0 to 9.');
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(listShellDesigns(level));
    })
  );

  app.get(
    '/api/meridian/designs/:shellId',
    optionalAuth,
    handler((req, res) => {
      const design = getShellDesign(String(req.params.shellId));
      if (!design) throw notFound('Unknown Meridian shell.');
      res.setHeader('Cache-Control', 'no-store');
      res.json({ design });
    })
  );

  /** Publish one room's design. Staff any shell, a suite owner their own suite. */
  app.post(
    '/api/meridian/designs/:shellId',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const design = publishShellDesign(
        String(req.params.shellId),
        req.body?.design ?? req.body ?? {},
        { id: req.user.id, role: req.user.role },
        { expectedRevision: req.body?.expectedRevision }
      );
      res.status(201).json({ design });
    })
  );

  app.get(
    '/api/meridian/designs/:shellId/history',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        shellId: String(req.params.shellId),
        revisions: shellDesignHistory(String(req.params.shellId), {
          id: req.user.id,
          role: req.user.role,
        }),
      });
    })
  );

  /** Rooms this account may redesign. The studio lists exactly these. */
  app.get(
    '/api/meridian/editable',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        shells: editableShellsFor({ id: req.user.id, role: req.user.role }),
      });
    })
  );

  /** Rollback publishes the old payload as a new revision; nothing is erased. */
  app.post(
    '/api/meridian/designs/:shellId/revert',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const revision = Number(req.body?.revision);
      if (!Number.isInteger(revision) || revision < 1) {
        throw new ApiError(400, 'bad_request', 'revision must be a positive integer.');
      }
      const design = revertShellDesign(
        String(req.params.shellId),
        revision,
        { id: req.user.id, role: req.user.role },
        { expectedRevision: req.body?.expectedRevision }
      );
      res.status(201).json({ design });
    })
  );

  /** Reset publishes the compiled default as a new revision; history stays. */
  app.post(
    '/api/meridian/designs/:shellId/reset',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const design = resetShellDesign(
        String(req.params.shellId),
        { id: req.user.id, role: req.user.role },
        { expectedRevision: req.body?.expectedRevision }
      );
      res.status(201).json({ design });
    })
  );

  /* -------------------------- Meridian asset library --------------------- */

  app.get(
    '/api/meridian/asset-categories',
    requireAuth,
    requireStudioStaff,
    handler((_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ categories: listCategories() });
    })
  );

  app.post(
    '/api/meridian/asset-categories',
    requireAuth,
    requireAssetManager,
    writeLimiter,
    handler((req, res) => {
      res.status(201).json({ category: createCategory(req.body?.name, req.user.id) });
    })
  );

  app.get(
    '/api/meridian/assets',
    requireAuth,
    requireStudioStaff,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json(
        listAssetLibrary({
          q: req.query.q,
          category: req.query.category,
          tag: req.query.tag,
          collection: req.query.collection,
          status: req.query.status,
          includeArchived: req.query.archived === '1',
        })
      );
    })
  );

  app.get(
    '/api/meridian/assets/:id',
    requireAuth,
    requireStudioStaff,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ asset: getAsset(String(req.params.id)) });
    })
  );

  app.patch(
    '/api/meridian/assets/:id',
    requireAuth,
    requireAssetManager,
    writeLimiter,
    handler((req, res) => {
      res.json({ asset: updateAsset(String(req.params.id), req.body ?? {}, req.user.id) });
    })
  );

  app.post(
    '/api/meridian/assets/:id/duplicate',
    requireAuth,
    requireAssetManager,
    writeLimiter,
    handler((req, res) => {
      res.status(201).json({ asset: duplicateAsset(String(req.params.id), req.user.id) });
    })
  );

  app.delete(
    '/api/meridian/assets/:id',
    requireAuth,
    requireAssetManager,
    writeLimiter,
    handler((req, res) => {
      res.json(deleteAsset(String(req.params.id)));
    })
  );

  app.get(
    '/api/meridian/assets/:id/usage',
    requireAuth,
    requireStudioStaff,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json(assetUsage(String(req.params.id)));
    })
  );

  /** Immutable runtime model. Public: every visitor must render the room. */
  app.get(
    '/api/meridian/assets/:id/model',
    handler((req, res) => {
      const version = Number(req.query.v) || null;
      const file = assetFile(String(req.params.id), version, 'model');
      if (!file) throw notFound('That asset has no stored model.');
      res.setHeader('Content-Type', file.type);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.sendFile(file.absolute);
    })
  );

  app.get(
    '/api/meridian/assets/:id/preview',
    handler((req, res) => {
      const version = Number(req.query.v) || null;
      const file = assetFile(String(req.params.id), version, 'preview');
      if (file) {
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        return res.sendFile(file.absolute);
      }
      const asset = getAsset(String(req.params.id), { includeVersions: false });
      const name = String(asset.name)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(
        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#0e1726"/><path d="M60 210h280M80 210v-70h240v70" fill="none" stroke="#2dd4bf" stroke-width="3"/><text x="200" y="255" fill="#e2e8f0" font-family="sans-serif" font-size="18" text-anchor="middle">${name}</text></svg>`
      );
    })
  );

  /** Original upload. Staff only: the source is never public. */
  app.get(
    '/api/meridian/assets/:id/source',
    requireAuth,
    requireStudioStaff,
    handler((req, res) => {
      const version = Number(req.query.v) || null;
      const file = assetFile(String(req.params.id), version, 'source');
      if (!file) throw notFound('That asset has no stored source.');
      res.setHeader('Content-Type', file.type);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(file.absolute)}"`);
      res.sendFile(file.absolute);
    })
  );

  /** Room management dashboard: plan rooms, revisions and live occupancy. */
  app.get(
    '/api/meridian/rooms',
    requireAuth,
    requireStudioStaff,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json(
        meridianRoomDashboard(
          { id: req.user.id, role: req.user.role },
          presenceSnapshot().shells ?? {}
        )
      );
    })
  );

  /* -------------------------------- worlds ------------------------------ */

  app.get(
    '/api/worlds',
    optionalAuth,
    handler((req, res) =>
      res.json(
        listWorlds(req.user?.id ?? null, {
          mine: req.query.mine === '1',
          search: req.query.q ?? '',
          kind: req.query.kind ?? '',
        })
      )
    )
  );

  app.get(
    '/api/worlds/foundations',
    handler((_req, res) => res.json({ default: 'TG-MapDefault', foundations: foundationMeta() }))
  );

  app.get(
    '/api/official/main-city',
    requireAuth,
    handler((req, res) => res.json(ensureOfficialMainCity(req.user.id)))
  );

  app.post(
    '/api/worlds',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.status(201).json(createWorld(req.user.id, req.body ?? {})))
  );

  app.get(
    '/api/worlds/:id',
    optionalAuth,
    handler((req, res) => res.json(getWorld(req.user?.id ?? null, req.params.id)))
  );

  app.patch(
    '/api/worlds/:id',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(updateWorld(req.user.id, req.params.id, req.body ?? {})))
  );

  app.put(
    '/api/worlds/:id/state',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(saveWorldState(req.user.id, req.params.id, req.body ?? {})))
  );

  app.post(
    '/api/worlds/:id/status',
    requireAuth,
    writeLimiter,
    handler((req, res) =>
      res.json(
        setWorldStatus(req.user.id, req.params.id, req.body?.status, {
          activeCount: worldPlayerCount(req.params.id),
          viewerPresent: worldHasPlayer(req.params.id, req.user.id),
        })
      )
    )
  );

  app.post(
    '/api/worlds/:id/build-mode',
    requireAuth,
    writeLimiter,
    handler((req, res) =>
      res.json(requestWorldBuildMode(req.user.id, req.params.id, worldPlayerCount(req.params.id)))
    )
  );

  /* --------------------------- city building --------------------------- */

  app.get(
    '/api/worlds/:id/build',
    requireAuth,
    handler((req, res) => res.json(buildStateFor(req.user.id, req.params.id)))
  );

  app.post(
    '/api/worlds/:id/build/op',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const result = applyBuildOperation(req.user.id, req.params.id, req.body ?? {});
      broadcastWorldEdit(req.params.id, {
        revision: result.state.world.layoutVersion,
        actorId: req.user.id,
      });
      res.json(result);
    })
  );

  app.post(
    '/api/worlds/:id/build/undo',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const result = undoBuild(req.user.id, req.params.id);
      broadcastWorldEdit(req.params.id, { revision: result.state.world.layoutVersion, actorId: req.user.id });
      res.json(result);
    })
  );

  app.post(
    '/api/worlds/:id/build/redo',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const result = redoBuild(req.user.id, req.params.id);
      broadcastWorldEdit(req.params.id, { revision: result.state.world.layoutVersion, actorId: req.user.id });
      res.json(result);
    })
  );

  app.post(
    '/api/worlds/:id/build/restore',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const result = restoreBuild(req.user.id, req.params.id, req.body?.revision);
      broadcastWorldEdit(req.params.id, { revision: result.state.world.layoutVersion, actorId: req.user.id });
      res.json(result);
    })
  );

  app.post(
    '/api/worlds/:id/build/publish',
    requireAuth,
    writeLimiter,
    handler((req, res) => {
      const worldId = req.params.id;
      const active = worldPlayerCount(worldId) - (worldHasPlayer(worldId, req.user.id) ? 1 : 0);
      res.json(publishBuild(req.user.id, worldId, Math.max(0, active)));
    })
  );

  app.delete(
    '/api/worlds/:id',
    requireAuth,
    handler((req, res) => res.json(deleteWorld(req.user.id, req.params.id)))
  );

  app.post(
    '/api/worlds/:id/collaborators',
    requireAuth,
    writeLimiter,
    handler((req, res) =>
      res.json(addCollaborator(req.user.id, req.params.id, req.body?.handle, req.body?.role))
    )
  );

  app.delete(
    '/api/worlds/:id/collaborators/:userId',
    requireAuth,
    handler((req, res) =>
      res.json(removeCollaborator(req.user.id, req.params.id, req.params.userId))
    )
  );

  app.post(
    '/api/worlds/:id/invite',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(inviteToWorld(req.user.id, req.params.id, req.body?.handle)))
  );

  /** Authorize entering a world's live instance before the socket connects. */
  app.get(
    '/api/worlds/:id/entry',
    requireAuth,
    handler((req, res) => {
      const world = db.prepare('SELECT * FROM worlds WHERE id = ?').get(req.params.id);
      if (!world) throw notFound('World not found');
      if (!canEnterWorld(world, req.user.id)) {
        // Prefer the precise Trust & Safety refusal so a player knows that age
        // verification, not an invite, is what stands between them and the door.
        const rating = normalizeAgeRating(world.age_rating);
        const age = ageStatusFor(req.user.id);
        if (rating !== 'all' && !canAccessAgeRating(age.status, rating)) {
          throw forbidden(ageRatingMessage(age.status, rating), {
            ageStatus: age.status,
            requiredRating: rating,
            code: 'age_verification_required',
          });
        }
        throw forbidden('You do not have access to this world');
      }
      res.json({
        instanceId: `world:${world.id}`,
        capacity: world.max_visitors,
        name: world.name,
      });
    })
  );

  /* -------------------------------- social ------------------------------ */

  app.get(
    '/api/friends',
    requireAuth,
    handler((req, res) => res.json(listFriends(req.user.id)))
  );

  app.post(
    '/api/friends/request',
    requireAuth,
    writeLimiter,
    handler((req, res) => res.json(sendFriendRequest(req.user.id, req.body?.handle)))
  );

  app.post(
    '/api/friends/accept',
    requireAuth,
    handler((req, res) => res.json(acceptFriend(req.user.id, String(req.body?.userId ?? ''))))
  );

  app.delete(
    '/api/friends/:userId',
    requireAuth,
    handler((req, res) => res.json(removeFriend(req.user.id, req.params.userId)))
  );

  app.get(
    '/api/blocks',
    requireAuth,
    handler((req, res) => res.json(listBlocked(req.user.id)))
  );

  app.post(
    '/api/blocks',
    requireAuth,
    handler((req, res) => res.json(blockPlayer(req.user.id, req.body?.handle)))
  );

  app.delete(
    '/api/blocks/:handle',
    requireAuth,
    handler((req, res) => res.json(unblockPlayer(req.user.id, req.params.handle)))
  );

  app.get(
    '/api/chat/history',
    requireAuth,
    handler((req, res) => {
      const scope = String(req.query.scope ?? 'city');
      const withHandle = req.query.with;
      let scopeId = String(req.query.scopeId ?? '');
      if (scope === 'dm') {
        if (!withHandle) throw new ApiError(400, 'bad_request', 'A "with" handle is required for DMs');
        const row = db
          .prepare('SELECT id FROM users WHERE handle = ?')
          .get(String(withHandle).toLowerCase());
        if (!row) throw notFound('No player with that handle');
        scopeId = dmScopeId(req.user.id, row.id);
      }
      res.json(chatHistory({ scope, scopeId, viewerId: req.user.id, limit: req.query.limit }));
    })
  );

  app.get(
    '/api/messages/conversations',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ conversations: listConversations(req.user.id, req.query.limit) });
    })
  );

  app.post(
    '/api/messages/read',
    requireAuth,
    handler((req, res) => res.json(markConversationRead(req.user.id, req.body?.handle)))
  );

  /* ------------------------------ moderation ---------------------------- */

  app.post(
    '/api/reports',
    requireAuth,
    handler((req, res) => res.status(201).json(fileReport(req.user.id, req.body ?? {})))
  );

  const requireAdmin = (req, _res, next) => {
    if (req.user?.role !== 'admin') return next(forbidden('Administrator access required'));
    next();
  };

  app.get(
    '/api/mod/reports',
    requireAuth,
    requireAdmin,
    handler((_req, res) => res.json(listOpenReports()))
  );

  app.post(
    '/api/mod/suspend',
    requireAuth,
    requireAdmin,
    handler((req, res) =>
      res.json(suspendAccount(req.user.id, req.body?.handle, Number(req.body?.hours ?? 0)))
    )
  );

  /* --------------------------- creator library -------------------------- */

  /**
   * Creator Asset Library metadata: categories, variations, finishes and the
   * id list. Metadata only, so it is safe to serve before sign-in and cheap to
   * cache; nothing here decides ownership, pricing or placement permission.
   */
  app.get('/api/creator/library', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(creatorLibraryPayload());
  });

  /** Admin asset administration. Never reachable by an ordinary account. */
  app.get(
    '/api/admin/creator/assets',
    requireAuth,
    requireAdmin,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        assets: listCatalogAssets({
          query: typeof req.query.q === 'string' ? req.query.q : '',
          status: ['available', 'retired'].includes(String(req.query.status))
            ? String(req.query.status)
            : 'all',
          limit: Number(req.query.limit ?? 200),
        }),
        overrides: listOverrides(),
        version: creatorLibraryPayload().version,
      });
    })
  );

  app.patch(
    '/api/admin/creator/assets/:id',
    requireAuth,
    requireAdmin,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const asset = applyAssetOverride(req.user.id, req.params.id, req.body ?? {});
      res.json({ asset, overrides: listOverrides() });
    })
  );

  /* ------------------------------ presence ------------------------------ */

  app.get('/api/presence', (_req, res) => res.json(presenceSnapshot()));

  /* ------------------------- party + transit ---------------------------- */

  app.get(
    '/api/party',
    requireAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        party: partyView(partyFor(req.user.id)),
        invites: pendingInvitesFor(req.user.id).map(partyView),
      });
    })
  );

  /** Route data is server-owned so a Unity client can render the same lines. */
  app.get('/api/transit', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      lines: transitLines(),
      taxis: [],
      hubs: transitHubs(),
    });
  });

  /**
   * Eligible long-distance destinations. Private worlds are filtered through
   * the same access rules as entering them, so this list is the only source the
   * departure UI can offer.
   */
  app.get(
    '/api/travel/destinations',
    optionalAuth,
    handler((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const player = req.user
        ? {
            userId: req.user.id,
            handle: req.user.handle,
            email: req.user.email,
            role: req.user.role,
            isGuest: false,
          }
        : { userId: null, isGuest: true };
      res.json(travelDestinations(player, canEnterMainWorld(player)));
    })
  );

  /* ------------------------------- static ------------------------------- */

  const distDir = path.join(ROOT, 'dist');
  if (fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found', code: 'not_found' }));

  app.use((error, _req, res, _next) => {
    if (error instanceof ApiError) {
      return res.status(error.status).json({
        error: error.message,
        code: error.code,
        detail: error.detail,
      });
    }
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON body', code: 'bad_json' });
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'That file is too large.', code: 'too_large' });
    }
    console.error('[loftlife] unhandled error:', error);
    return res.status(500).json({ error: 'Internal server error', code: 'internal' });
  });

  return app;
}

export function startServer({ port = PORT } = {}) {
  const app = createApp();
  const server = http.createServer(app);
  attachRealtime(server);
  return new Promise((resolve) => {
    server.listen(port, '0.0.0.0', () => {
      const address = server.address();
      console.log(`[loftlife] api + realtime listening on http://0.0.0.0:${address.port}`);
      resolve({ server, port: address.port });
    });
  });
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
  startServer().catch((error) => {
    console.error('[loftlife] failed to start:', error);
    process.exitCode = 1;
  });
}
