/**
 * TerraFormer.Online — public runtime configuration.
 *
 * Loaded FIRST by every TerraMine page (index.html, cave-experience.html,
 * admin.html) so the game never depends on scripts hosted on another site.
 *
 * Everything here is PUBLIC and safe to ship to browsers:
 *   - the Supabase anon key is governed by Row Level Security;
 *   - the treasury wallet is a receive-only address;
 *   - the token mint is public on-chain data.
 * NEVER put a service_role key, private key or unrestricted API key here.
 */
(function (w) {
  'use strict';
  var rc = w.RUNTIME_CONFIG = w.RUNTIME_CONFIG || {};

  // ── Brand ──────────────────────────────────────────────────────────────
  rc.GAME_NAME    = 'TerraMine';
  rc.GAME_DOMAIN  = 'terraformer.online';   // terramine.online redirects here
  rc.SITE_URL     = 'https://terraformer.online';

  // ── Supabase (auth, player state mirror, edge functions) ────────────────
  rc.SUPABASE_URL = rc.SUPABASE_URL || 'https://iadptixzmckbetwpoycq.supabase.co';
  rc.SUPABASE_ANON_KEY = rc.SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlhZHB0aXh6bWNrYmV0d3BveWNxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyMzMwODgsImV4cCI6MjA4OTgwOTA4OH0.jGAMwAVe533YYJgT_OMFnoRwrCgY39PcKP8SdiVQGxc';
  w.SUPABASE_URL = w.SUPABASE_URL || rc.SUPABASE_URL;
  w.SUPABASE_ANON_KEY = w.SUPABASE_ANON_KEY || rc.SUPABASE_ANON_KEY;

  // ── Game API — Supabase Edge Function (the whole backend runs on Supabase) ──
  rc.GAME_API = rc.GAME_API || (rc.SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/game-api');

  // ── ARAYA Energy (⚡) coin — Solana / pump.fun ────────────────────────────
  rc.TOKEN_NAME   = 'ARAYA Energy';
  rc.TOKEN_SYMBOL = 'ENERGY';   // shown in game as ⚡ Energy
  rc.TOKEN_DECIMALS = 6;
  rc.TOKEN_ICON   = 'images/brand/energy-coin-128.webp';
  rc.TOKEN_MINT   = 'FwHB1xfXJWRz4ogkEdrt3LX7j9tQYkVwmN8Wi7eupump';
  rc.TOKEN_URL    = 'https://pump.fun/coin/' + rc.TOKEN_MINT;

  // Treasury / vault wallet that receives Energy deposits and fees.
  rc.TREASURY = rc.TREASURY || '6HTjfgWZYMbENnMAJJFhxWR2VZDxdze3qV7zznSAsfk';

  // Optional: a DOMAIN-RESTRICTED Helius key (allowed domain: terramine.online)
  // for direct browser RPC reads. Leave null to use public RPC endpoints.
  rc.HELIUS_API_KEY = rc.HELIUS_API_KEY || null;
})(window);
