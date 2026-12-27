// ==UserScript==
// @name         [Universal] Xiv Media Downloader
// @namespace    https://github.com/myouisaur/Universal
// @icon         data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23FF4081'%3E%3Cpath d='M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 11h3l-4 4-4-4h3V8h2v5z'/%3E%3C/svg%3E
// @version      37.0
// @description  Organizes, tracks, and saves categorized media files through a centralized overlay.
// @author       Xiv
// @match        *://*/*
// @match        file:///*
// @grant        GM_download
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_removeValueChangeListener
// @grant        window.close
// @connect      raw.githubusercontent.com
// @connect      xiv-media-proxy.myouisaur.workers.dev
// @connect      *
// @noframes
// @run-at       document-end
// @updateURL    https://myouisaur.github.io/Universal/xiv_media_downloader/downloader.user.js
// @downloadURL  https://myouisaur.github.io/Universal/xiv_media_downloader/downloader.user.js
// ==/UserScript==

(function () {
    'use strict';

    // ── Debug Mode ────────────────────────────────────────────────────────────
    // Set to true to enable verbose console logging. Keep false in production.
    const DEBUG = false;

    // =========================================================
    // CONFIGURATION
    // =========================================================
    const CONFIG = {
        // Branding
        // Single source of truth for the script's accent color. Every other
        // accent reference (CSS var --tm-primary, trending-tint rgba calc,
        // etc.) derives from this value — change it here only.
        MAIN_ACCENT_HEX: '#ff4081',
        // Active/selected keeps the original plain accent tint; hover is a
        // distinctly weaker (lower-opacity) version of the same color, so
        // the two read as clearly different intensities rather than
        // blending into the same look against the panel's dark background.
        // Shared by the main list and link rows so both stay visually
        // identical.
        ITEM_HOVER_TINT_OPACITY: 0.06,
        ITEM_ACTIVE_TINT_OPACITY: 0.14,

        // Naming & Execution
        NAMING_FORMAT: '{group}-{member}-{random}.{ext}',
        CUSTOM_NAMING_FORMAT: '{custom}-{random}.{ext}',
        RANDOM_STRING_LENGTH: 8,
        PROMPT_ON_IDOL_SAVE: false,

        // Hardcoded Cloud Configs
        WORKER_URL: 'https://xiv-media-proxy.myouisaur.workers.dev',
        GITHUB_OWNER: 'myouisaur',
        GITHUB_REPO: 'Universal',
        GITHUB_DB_PATH: 'xiv_media_downloader/json/db.json',
        GITHUB_HISTORY_PATH: 'xiv_media_downloader/json/history.json',
        GITHUB_BRANCH: 'main',

        // UI Identity & Namespacing
        UI_PREFIX: 'xiv-media-dl',

        // ZIP Queue
        ZIP_QUEUE_KEY: 'xiv_media_dl_zip_queue',
        ZIP_MODE_KEY: 'xiv_media_dl_zip_mode',
        ZIP_JOB_KEY: 'xiv_media_dl_zip_job',
        ZIP_TICKET_KEY: 'xiv_media_dl_zip_tickets',
        ZIP_PART_MAX_BYTES: 500 * 1024 * 1024, // larger batches are split into several ZIPs
        ZIP_FETCH_ATTEMPTS: 3,
        ZIP_FETCH_TIMEOUT_MS: 120000,
        ZIP_JOB_STALE_MS: 90000,               // background tabs can throttle the heartbeat heavily
        STORAGE_PREFIX: 'xiv_media_dl',
        STORAGE_KEY: 'xiv_media_dl_history',

        // Text Encoding Repair
        // Garbled text (UTF-8 bytes misread as Latin-1) is decoded back one
        // layer per pass. The cap stops a pathological string from looping.
        TEXT_REPAIR_MAX_PASSES: 16,

        // Search Box Copy
        // Shown while the search box has focus vs. while it's blurred
        // (e.g. after arrow-key list navigation moved focus off it).
        SEARCH_PLACEHOLDER_FOCUSED: 'Search idols or groups...',
        SEARCH_PLACEHOLDER_UNFOCUSED: 'Press / to search...',

        // Keyboard Shortcuts
        // Every hotkey the panel responds to, centralized here — consumed
        // by the document-level nav listener in render() and by the
        // Comments accordion. Letter-based Alt combos are matched against
        // the lowercased e.key. These are DEFAULTS — the actual effective
        // binding for any KEY_* entry with a matching id in
        // SHORTCUT_REGISTRY may be overridden per-user via the Shortcuts
        // module and Settings > Keyboard Shortcuts; read it through
        // Shortcuts.get('ID'), not CONFIG.KEY_ID directly, wherever a
        // shortcut is checked. KEY_EDIT is reused across two contexts on
        // purpose — it's mutually exclusive by view (Manage Database edit
        // only shows for groups/members, link edit only shows for links)
        // and the handler guards it to whichever view is active.
        KEY_FOCUS_SEARCH: '/',              // Refocus the search box from anywhere
        KEY_BACK: 'Backspace',              // Trigger the back button wherever it's visible
        KEY_BACK_FORCE_MODIFIER: 'ctrlKey', // Held with Backspace to override an active text field
        KEY_LIST_UP: 'ArrowUp',             // Move the highlight up (main list or link rows)
        KEY_LIST_DOWN: 'ArrowDown',         // Move the highlight down (main list or link rows)
        KEY_ACTIVATE: 'Enter',              // Select the highlighted item / open the highlighted link
        KEY_DELETE_ITEM: 'Delete',          // Delete the highlighted link, or Manage Database list item
        KEY_TOGGLE_COMMENTS: 't',           // Alt+T — expand/focus/collapse the Comments accordion
        KEY_ADD_LINK: 'a',                  // Alt+A — open the Add Link form
        KEY_EDIT: 'e',                      // Alt+E — edit the highlighted link, or Manage Database list item
        KEY_STANDARD_SAVE: 's',             // Alt+S — click the Standard Save button
        KEY_CUSTOM_SAVE: 'c',               // Alt+C — click the Custom Save button
        KEY_HISTORY_TOGGLE: 'h',            // Alt+H — toggle Recent/Raw History view (Recent panel)
        KEY_FEATURED_TOGGLE: 'f',           // Alt+F — expand/collapse Featured Member (Trending panel)
        KEY_MULTISELECT_TOGGLE: 'm',        // Alt+M — toggle Select Multiple Members
        KEY_TRENDING_VIEW_TOGGLE: 'q',      // Alt+Q — flip Trending panel's Group/Member switch
        KEY_SETTINGS: 'z',                  // Alt+Z — open Settings
        KEY_FORCE_SYNC: 'x',                // Alt+X — trigger Force Manual Sync
        KEY_REROLL: 'r',                    // Alt+R — reroll the Featured Member (Trending panel)
        KEY_MANAGE_TOGGLE: 'w',             // Alt+W — toggle Manage Database mode
        KEY_GROUP_LINKS: 'v',               // Alt+V — view the current group's links (header button)
        KEY_ITEM_LINKS: 'l',                // Alt+L — view links for the highlighted list item
        KEY_GROUP_BADGE: 'g',                // Alt+G — activate the highlighted member's group badge
        KEY_OPEN_DIRECTORY: 'd',            // Alt+Shift+D — open the directory (browse-only on non-media pages), from any page

        // Z-Index Layering
        FAB_Z_INDEX: 999990,
        OVERLAY_Z_INDEX: 999999,

        // Floating Save Button
        BUTTON_PREFS_KEY: 'xiv_media_dl_button_prefs',
        FAB_DEFAULT_MOTION: 'fade',          // 'fade' (teleport) or 'glide'
        FAB_MOVE_MS: 200,                    // one glide hop, or a full fade-out + fade-in
        QUICK_SAVE_COUNT: 3,
        QUICK_SAVE_HOLD_MARGIN_PX: 48,       // the button stays put while the cursor is this close

        // History Retention & Cloud Sync Timing
        SAVE_DEBOUNCE_MS: 1000,
        DUPLICATE_SAVE_GUARD_MS: 1500,       // Rejects a second record for the same group+name if it arrives within this window of the first (accidental double-fire protection)
        CLOUD_SAVE_QUIET_WINDOW_MS: 10000,
        CLOUD_HISTORY_THROTTLE_MS: 30000,
        CLOUD_DB_THROTTLE_MS: 30000,
        CLOUD_MENU_POLL_MS: 10000,
        CLOUD_REQUEST_TIMEOUT_MS: 30000,      // per request to the cloud proxy (a GitHub commit can be slow)
        CLOUD_WRITE_MIN_GAP_MS: 1000,         // pause after each upload so db and history commits never overlap on GitHub
        HISTORY_MAX_DAYS: 99999,

        // Cross-Tab Ticket Lock (TicketLock / HistoryLock / DialogBroker)
        // Bakery-algorithm-style mutual exclusion: a tab only proceeds once
        // it can verify, from the shared ticket table, that it holds the
        // lowest live ticket. Waiting tabs react to
        // GM_addValueChangeListener instead of guessing with fixed delays,
        // so correctness does not depend on timing and does not degrade as
        // tab count grows — more tabs mean more change notifications, not
        // more collisions.
        TICKET_STALE_MS: 4000,            // a held ticket with no heartbeat for this long is treated as an abandoned/crashed tab and evicted
        TICKET_HEARTBEAT_MS: 1500,        // how often a held ticket refreshes its timestamp to prove the holder is still alive
        TICKET_FALLBACK_POLL_MS: 250,     // safety-net re-check interval used alongside GM_addValueChangeListener (also covers managers without it)
        TICKET_ACQUIRE_TIMEOUT_MS: 20000, // circuit breaker: force execution if a fair turn never comes, preventing a permanent stall

        // Native Save Dialog Broker (Downloader / DialogBroker)
        // Browsers only allow ONE native "Save As" dialog on screen at a
        // time — across the ENTIRE browser, not per tab. Without a
        // cross-tab broker, two tabs can each believe they're clear to
        // open a prompted GM_download at once; the browser silently drops
        // the second with no onload/onerror ever firing. The broker
        // ensures only one tab holds the dialog slot at a time.
        DIALOG_TICKET_KEY: 'xiv_media_dl_dialog_tickets',

        // Cross-Tab History Mutex (Storage / HistoryLock)
        HISTORY_TICKET_KEY: 'xiv_media_dl_history_tickets',

        // Cross-Device History Sync (Storage / HistoryMerge)
        // The history as of the last successful sync. The three-way merge
        // needs it to tell "deleted somewhere" from "saved somewhere".
        HISTORY_BASE_KEY: 'xiv_media_dl_history_base',
        HISTORY_SYNC_MAX_CONFLICT_RETRIES: 3,   // re-merge attempts when another device writes mid-sync
        HISTORY_SYNC_MAX_PASSES: 5,             // cap on back-to-back sync passes triggered by edits made during a sync
        // Circuit breaker: a sync that would remove at least this many
        // entries AND at least this share of one side is paused instead
        // of applied (e.g. a truncated cloud file or a wiped local store).
        HISTORY_SYNC_MASS_REMOVAL_MIN: 500,
        HISTORY_SYNC_MASS_REMOVAL_RATIO: 0.5,

        // Cross-Device Database Sync (Database / DatabaseMerge)
        DB_SYNC_MAX_ATTEMPTS: 4,                // fresh download + merge + upload tries per sync (version conflicts and temporary failures)
        DB_SYNC_MAX_PASSES: 5,                  // cap on back-to-back passes triggered by edits made during a sync
        DB_SYNC_CONFLICT_RETRY_MS: 300,         // wait before re-merging after another device wrote first
        DB_SYNC_TRANSIENT_RETRY_BASE_MS: 1000,  // doubles after each temporary failure (1s, 2s, 4s)
        DB_SYNC_RETRY_LATER_MS: 60000,          // a failed sync tries again by itself after this long...
        DB_SYNC_RETRY_LATER_MAX: 5,             // ...up to this many times in a row
        // Circuit breaker, same idea as the history one: pause instead of
        // applying a sync that would remove this many items AND this share
        // of one side (e.g. a truncated db.json).
        DB_SYNC_MASS_REMOVAL_MIN: 300,
        DB_SYNC_MASS_REMOVAL_RATIO: 0.5,

        // Pending Save Ledger (Downloader / SaveLedger)
        // A record is written the instant a save is queued and cleared
        // only on confirmed success or definitive failure — so a save can
        // never disappear without a trace, even if its native dialog is
        // dropped by the browser or the tab closes mid-download.
        PENDING_SAVE_KEY: 'xiv_media_dl_pending_saves',
        PENDING_SAVE_STALE_MS: 180000, // longer than SAVE_QUEUE_STALL_TIMEOUT_MS; anything still pending after this on startup could not have resolved normally and is surfaced to the user

        // Save Queue (Downloader / SaveQueue)
        // Serializes save attempts WITHIN a single tab (browsers only
        // allow one native "Save As" dialog on screen at a time). Combined
        // with DialogBroker for cross-tab serialization and SaveLedger for
        // loss-proof tracking.
        SAVE_QUEUE_STALL_TIMEOUT_MS: 120000, // circuit breaker: assume a save is stalled/orphaned and advance the queue after this long

        // Trending Score (Storage.getTrendingStats/getGroupTrendingStats)
        TRENDING_SCOPE_DAYS: 99999,
        TRENDING_HALF_LIFE_DAYS: 6,
        // Entries whose decayed score falls below this are hidden from
        // Trending entirely, so long-decayed one-off downloads from long ago
        // don't linger forever at the bottom of the list. Tune to taste.
        TRENDING_MIN_SCORE: 0.05,
        // Each list row's border is tinted with the accent color at an
        // opacity proportional to its score relative to the current
        // highest-scoring member/group (members and groups each use their
        // own baseline — the single highest-scoring member gets full
        // opacity among member rows, independent of the highest group).
        // Score 0 => fully transparent, matching the original default look.
        TRENDING_BORDER_ENABLED: true,

        // List Rendering / Virtualization
        VIRTUAL_ITEM_HEIGHT: 50,
        // Subtracted from the item-height-snapped scroll container height
        // (see the ResizeObserver in bootstrap()). Without this, the
        // visible height can land EXACTLY flush with the next row's top
        // border (e.g. 9 rows * 50px = 450px container height, next row's
        // top edge also at 450px) — at that exact shared boundary, sub-
        // pixel/device-pixel rounding can let a hairline sliver of that
        // border bleed through the clip, which is far more likely to
        // surface inside a GPU-compositing layer (e.g. the carousel's
        // swipe-transition layer) than in normal single-layer rendering.
        // A couple of pixels of margin means the boundary never sits
        // exactly on a row edge in the first place.
        VIRTUAL_LIST_CLIP_SAFETY_PX: 2,

        // Toasts & Auto-Close
        MAX_ACTIVE_TOASTS: 3,
        AUTO_CLOSE_COUNTDOWN_MS: 5000,
        AUTO_CLOSE_MAX_WAIT_MS: 5000,

        // Responsive Layout
        CAROUSEL_BREAKPOINT_PX: 1450,

        // Database Local Cache
        DB_URL: 'https://raw.githubusercontent.com/myouisaur/Universal/refs/heads/main/xiv_media_downloader/json/db.json',
        DB_CACHE_KEY: 'xiv_media_dl_db_cache',
        // The database as of the last successful sync. The three-way merge
        // needs it to tell "deleted somewhere" from "added somewhere".
        DB_BASE_KEY: 'xiv_media_dl_db_base',

        // Link Title Autofill — Domain Aliases
        // Maps a URL's extracted domain label (lowercase) to the brand name
        // it should be matched/autofilled against, for rebrands or domains
        // that don't match their commonly-used name.
        LINK_TITLE_DOMAIN_ALIASES: {
            'x': 'twitter'
        },

        // Generic Link Titles
        // When Title is manually set (typed or picked from the suggestion
        // dropdown) to one of these words — typically because the pasted
        // URL's domain wasn't recognized, so Title was left blank — Notes
        // auto-fills from the URL instead of just the first path segment.
        // 'domain' -> just the hostname, e.g. Title "Website" + Notes
        // "testsite123.gg". 'full' -> the full URL minus protocol, e.g.
        // Title "Links" + Notes "testsite123.gg/johndoe". Only fires while
        // Notes is still blank.
        GENERIC_LINK_TITLES: {
            'website': 'domain',
            'links': 'full'
        },

        // Link Cleanup Exceptions
        // Hostnames (lowercase, without "www.") for which a pasted link URL
        // is kept exactly as posted — no stripping of query strings,
        // fragments, or trailing slashes. Needed for sites where the query
        // string IS the actual content being linked to (e.g. a search-
        // results page), rather than disposable tracking params.
        LINK_CLEANUP_EXCEPTION_DOMAINS: ['balbums.st', 'api.whatsapp.com', 'web.whatsapp.com'],

        // Duplicate Link Guard
        // A link is a duplicate when its URL means the same page as one
        // already saved on the same person/group, even if it is written
        // differently. Only the COMPARISON is lenient; the saved URL is
        // never changed. Always ignored: http/https/no scheme, a trailing
        // slash, "#fragments" and "?queries" (queries are kept for
        // LINK_CLEANUP_EXCEPTION_DOMAINS, where the query IS the page).
        // Leading subdomains dropped from the host (only when a real
        // domain remains, so "mobile.de" and "m.me" are left alone):
        LINK_COMPARE_STRIP_HOST_PREFIXES: ['www', 'm', 'mobile'],
        // Different hostnames for the same site:
        LINK_COMPARE_HOST_ALIASES: {
            'twitter.com': 'x.com',
            'fb.com': 'facebook.com',
            'instagr.am': 'instagram.com',
            'threads.net': 'threads.com'
        },
        // Sites where the account name (first path segment) ignores capital
        // letters. Everywhere else the path is case-sensitive, because
        // things like short links ("bit.ly/AbC" vs "bit.ly/abc") differ.
        LINK_COMPARE_CASE_INSENSITIVE_ACCOUNT_HOSTS: ['instagram.com', 'x.com', 'tiktok.com', 'facebook.com', 'threads.com', 'twitch.tv'],

        // Featured Member — Weighted Lottery
        FEATURED_ENABLED: true,
        FEATURED_STORAGE_KEY: 'xiv_media_dl_featured',
        FEATURED_HISTORY_KEY: 'xiv_media_dl_featured_history',
        FEATURED_NO_REPEAT_ROLLS: 50,
        FEATURED_REROLL_COOLDOWN_MS: 1000,
        // Every member starts with this many tickets regardless of activity;
        // bonus tickets on top of this come from their Trending score.
        FEATURED_BASE_TICKETS: 1,

        // Comments (per group/member notes, independent of Links)
        COMMENT_MAX_LENGTH: 2000,
        COMMENT_SAVE_DEBOUNCE_MS: 800
    };

    // =========================================================
    // ICONS DICTIONARY
    // =========================================================
    const ICONS = {
        fab: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
        back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
        sync: "M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46A7.93 7.93 0 0020 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74A7.93 7.93 0 004 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z",
        edit: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
        config: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z",
        close: "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
        trash: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
        checklist: "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
        history: "M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z",
        recent: "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z",
        database: "M2 20h20v-4H2v4zm2-3h2v2H4v-2zM2 4v4h20V4H2zm4 3H4V5h2v2zm-4 7h20v-4H2v4zm4-3h2v2H4v-2z",
        inbox: "M19 3H4.99c-1.11 0-1.98.9-1.98 2L3 19c0 1.1.88 2 1.99 2H19c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H4.99V5H19v10z",
        flame: "M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z",
        globe: "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.09 13.36 4 12.69 4 12s.09-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zm2.95-8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.34.16-2h4.68c.09.66.16 1.32.16 2s-.07 1.34-.16 2zm1.8 4h-2.95c.32-1.25.78-2.45 1.38-3.56 1.84.63 3.37 1.9 4.33 3.56zm1.6-6h-3.38c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.17.64.26 1.31.26 2s-.09 1.36-.26 2z",
        link: "M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z",
        plus: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
        dice: "M7,3 H17 A4,4 0 0 1 21,7 V17 A4,4 0 0 1 17,21 H7 A4,4 0 0 1 3,17 V7 A4,4 0 0 1 7,3 Z M6.4,8 A1.6,1.6 0 1,0 9.6,8 A1.6,1.6 0 1,0 6.4,8 Z M10.4,12 A1.6,1.6 0 1,0 13.6,12 A1.6,1.6 0 1,0 10.4,12 Z M14.4,16 A1.6,1.6 0 1,0 17.6,16 A1.6,1.6 0 1,0 14.4,16 Z",
        paste: "M19 3h-4.18C14.4 1.84 13.3 1 12 1c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 16H5V5h2v3h10V5h2v14z",
        ticket: "M20 12v-2c0-1.11-.89-2-2-2H6c-1.11 0-2 .89-2 2v2c1.11 0 2 .89 2 2s-.89 2-2 2v2c0 1.11.89 2 2 2h12c1.11 0 2-.89 2-2v-2c-1.11 0-2-.89-2-2s.89-2 2-2zm-9 6.5h-1v-1h1v1zm0-2.5h-1v-2h1v2zm0-3h-1v-2h1v2zm0-3h-1v-2h1v2z",
        lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z",
        unlock: "M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h1.9c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2z",
        chevronDown: "M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z",
        reset: "M12 5V2L8 6l4 4V7c3.31 0 6 2.69 6 6 0 2.97-2.17 5.43-5 5.91v2.02c3.95-.49 7-3.85 7-7.93 0-4.42-3.58-8-8-8zm-6 8c0-1.65.67-3.15 1.76-4.24L6.34 7.34C4.9 8.79 4 10.79 4 13c0 4.08 3.05 7.44 7 7.93v-2.02c-2.83-.48-5-2.94-5-5.91z"
    };

    // =========================================================
    // KEYBOARD SHORTCUT REGISTRY & RUNTIME OVERRIDES
    // =========================================================
    // Every rebindable hotkey (the Alt+<letter> combos) is listed here with
    // the panel/view context(s) it's active in. Structural keys (Backspace,
    // Enter, Arrow keys, '/') aren't rebindable — they're core interaction
    // primitives (see CONFIG's Keyboard Shortcuts section), not named
    // shortcuts, and rebinding them would undermine the "arrow keys always
    // move the highlight" contract the rest of the UI relies on.
    //
    // `context` drives conflict detection in Settings: two shortcuts that
    // share a context can never be bound to the same key at once (checked
    // in Shortcuts.findConflict). EDIT legitimately spans two contexts
    // (Manage Database in 'main', link editing in 'links') since it's the
    // same physical Alt+E key doing two mutually-exclusive-by-view jobs —
    // it still needs to avoid colliding with anything active in either one.
    //
    // `category` is purely presentational — it groups the Settings >
    // Keyboard Shortcuts list into sub-sections so it doesn't read as one
    // undifferentiated wall of rows.
    //
    // `modifiers` (optional, default 'Alt') is the label of the fixed
    // modifier chord the key is pressed with. Only the key is rebindable.
    // OPEN_DIRECTORY uses Alt+Shift because it must work on ANY page, where
    // plain Alt+letter opens browser menus (Windows/Linux) and Ctrl combos
    // belong to the browser; it has its own 'global' context since it is
    // never active inside the panel and so can't collide with its keys.
    const SHORTCUT_REGISTRY = [
        { id: 'HISTORY_TOGGLE',       label: 'Toggle Recent / Raw History',                context: ['recent'],         category: 'Recent Panel' },
        { id: 'FEATURED_TOGGLE',      label: 'Expand/Collapse Featured Member',            context: ['trending'],       category: 'Trending Panel' },
        { id: 'TRENDING_VIEW_TOGGLE', label: "Flip Trending's Group/Member Switch",        context: ['trending'],       category: 'Trending Panel' },
        { id: 'REROLL',               label: 'Reroll Featured Member',                     context: ['trending'],       category: 'Trending Panel' },
        { id: 'STANDARD_SAVE',        label: 'Standard Save',                              context: ['main'],           category: 'Main Panel' },
        { id: 'CUSTOM_SAVE',          label: 'Custom Save',                                context: ['main'],           category: 'Main Panel' },
        { id: 'MULTISELECT_TOGGLE',   label: 'Select Multiple Members',                    context: ['main'],           category: 'Main Panel' },
        { id: 'SETTINGS',             label: 'Open Settings',                              context: ['main'],           category: 'Main Panel' },
        { id: 'FORCE_SYNC',           label: 'Force Manual Sync',                          context: ['main'],           category: 'Main Panel' },
        { id: 'MANAGE_TOGGLE',        label: 'Manage Database Mode',                       context: ['main'],           category: 'Main Panel' },
        { id: 'GROUP_LINKS',          label: "View Group's Links (header button)",         context: ['main'],           category: 'Main Panel' },
        { id: 'ITEM_LINKS',           label: 'View Links for Highlighted Item',            context: ['main'],           category: 'Main Panel' },
        { id: 'GROUP_BADGE',          label: "Activate Highlighted Member's Group Badge",  context: ['main'],           category: 'Main Panel' },
        { id: 'TOGGLE_COMMENTS',      label: 'Toggle Comments',                            context: ['links'],          category: 'Links View' },
        { id: 'ADD_LINK',             label: 'Add New Link',                               context: ['links'],          category: 'Links View' },
        { id: 'EDIT',                 label: 'Edit (Link or Manage Database Item)',        context: ['main', 'links'],  category: 'Shared' },
        { id: 'OPEN_DIRECTORY',       label: 'Open Directory (any page)',                  context: ['global'],         category: 'Global', modifiers: 'Alt + Shift' },
    ];

    const Shortcuts = {
        _overrides: {},
        _storageKey: null,

        init() {
            this._storageKey = `${CONFIG.STORAGE_PREFIX}_shortcut_overrides`;
            try {
                const raw = GM_getValue(this._storageKey, '{}');
                const parsed = JSON.parse(raw);
                this._overrides = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
            } catch (e) {
                console.warn(`[${CONFIG.UI_PREFIX}][Shortcuts] Corrupt stored overrides, resetting.`, e);
                this._overrides = {};
            }
            // Drop anything that no longer maps to a real shortcut or isn't
            // a valid single-character binding — storage can be corrupted
            // or stale after an update, and a bad value here should never
            // crash the keydown handler that reads it.
            let changed = false;
            for (const id of Object.keys(this._overrides)) {
                const entry = SHORTCUT_REGISTRY.find(s => s.id === id);
                const val = this._overrides[id];
                if (!entry || typeof val !== 'string' || !/^[a-z0-9]$/i.test(val)) {
                    delete this._overrides[id];
                    changed = true;
                }
            }
            if (changed) this._persist();
        },

        _persist() {
            try {
                GM_setValue(this._storageKey, JSON.stringify(this._overrides));
            } catch (e) {
                console.warn(`[${CONFIG.UI_PREFIX}][Shortcuts] Failed to persist overrides.`, e);
            }
        },

        getDefault(id) {
            return CONFIG[`KEY_${id}`];
        },

        get(id) {
            const override = this._overrides[id];
            return (typeof override === 'string' && override) ? override : this.getDefault(id);
        },

        isOverridden(id) {
            return typeof this._overrides[id] === 'string';
        },

        // True when a keydown is the global "open directory" chord
        // (Alt+Shift+key). The typed character is checked first; the
        // physical key position is the fallback because on macOS Option
        // changes the typed character (Option+Shift+D types "Î"), which
        // would otherwise never match.
        matchesOpenDirectory(e) {
            if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return false;
            const key = this.get('OPEN_DIRECTORY').toLowerCase();
            if ((e.key || '').toLowerCase() === key) return true;
            const physicalKey = /^[0-9]$/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`;
            return e.code === physicalKey;
        },

        // Returns the id of the shortcut currently bound to `key` within
        // any of `context`, other than `excludeId` — or null if none.
        findConflict(key, context, excludeId) {
            for (const entry of SHORTCUT_REGISTRY) {
                if (entry.id === excludeId) continue;
                const sharesContext = entry.context.some(c => context.includes(c));
                if (sharesContext && this.get(entry.id).toLowerCase() === key) return entry.id;
            }
            return null;
        },

        // Never mutates state on failure — a blocked rebind leaves the
        // previous binding untouched, per the "block, don't override"
        // conflict policy.
        set(id, key) {
            const entry = SHORTCUT_REGISTRY.find(s => s.id === id);
            if (!entry) return { ok: false };
            const normalized = (key || '').toLowerCase();
            if (!/^[a-z0-9]$/.test(normalized)) return { ok: false, invalid: true };
            const conflictId = this.findConflict(normalized, entry.context, id);
            if (conflictId) return { ok: false, conflictId };
            this._overrides[id] = normalized;
            this._persist();
            return { ok: true };
        },

        reset(id) {
            delete this._overrides[id];
            this._persist();
        },

        resetAll() {
            this._overrides = {};
            this._persist();
        },
    };

    // =========================================================
    // UTILITIES
    // =========================================================
    const Logger = {
        _recentIssues: [],
        _MAX_ISSUES: 20,

        _recordIssue(level, msg) {
            this._recentIssues.unshift({ level, msg, timestamp: Date.now() });
            if (this._recentIssues.length > this._MAX_ISSUES) this._recentIssues.length = this._MAX_ISSUES;
        },

        info(msg)  { if (DEBUG) console.log(`[Xiv Media DL] ${msg}`); },
        warn(msg) { console.warn(`[Xiv Media DL] ${msg}`); this._recordIssue('warn', msg); },
        error(msg, err) { console.error(`[Xiv Media DL] ${msg}`, err); this._recordIssue('error', msg); }
    };

    const Utils = {
        // ── Text repair ──────────────────────────────────────────────
        // An older Worker returned UTF-8 text decoded byte-by-byte, so
        // Korean/Chinese/etc. came back garbled and was then re-saved
        // garbled (and re-garbled on every round trip). These helpers undo
        // that, so the cloud copy and the local copy always resolve to the
        // same correct text no matter which Worker version is deployed.
        // Clean text is never touched: it only changes when every character
        // fits in one byte AND the bytes form valid UTF-8.
        _utf8StrictDecoder: typeof TextDecoder === 'function' ? new TextDecoder('utf-8', { fatal: true }) : null,
        _MOJIBAKE_HINT: /[\u0080-\u00FF]/,

        _decodeLatin1AsUtf8(text) {
            const bytes = new Uint8Array(text.length);
            for (let i = 0; i < text.length; i++) {
                const code = text.charCodeAt(i);
                if (code > 0xFF) return null;
                bytes[i] = code;
            }
            try {
                return this._utf8StrictDecoder.decode(bytes);
            } catch (e) {
                return null;
            }
        },

        repairText(text) {
            if (typeof text !== 'string' || !this._utf8StrictDecoder) return text;
            if (!this._MOJIBAKE_HINT.test(text)) return text;

            let current = text;
            for (let pass = 0; pass < CONFIG.TEXT_REPAIR_MAX_PASSES; pass++) {
                const decoded = this._decodeLatin1AsUtf8(current);
                if (decoded === null) break;
                current = decoded;
            }
            return current;
        },

        repairDeep(value) {
            if (typeof value === 'string') return this.repairText(value);
            if (Array.isArray(value)) return value.map(item => this.repairDeep(item));
            if (value && typeof value === 'object') return this._repairObject(value);
            return value;
        },

        _repairObject(obj) {
            const result = {};
            const repairedKeys = [];

            for (const [key, val] of Object.entries(obj)) {
                if (key === '__proto__') continue;
                const fixedKey = this.repairText(key);
                if (fixedKey === key) result[key] = this.repairDeep(val);
                else repairedKeys.push([fixedKey, val]);
            }

            // A key that was already clean wins over a repaired duplicate.
            for (const [fixedKey, val] of repairedKeys) {
                if (!Object.prototype.hasOwnProperty.call(result, fixedKey)) {
                    result[fixedKey] = this.repairDeep(val);
                }
            }
            return result;
        },

        // Converts '#rrggbb' to an "r, g, b" string, memoized since it's
        // called once per visible row on every render. Falls back to the
        // pink accent's own RGB if given something unparseable, rather than
        // throwing and breaking the whole row render.
        _hexToRgbCache: new Map(),
        hexToRgb(hex) {
            if (this._hexToRgbCache.has(hex)) return this._hexToRgbCache.get(hex);
            const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
            const result = match
                ? `${parseInt(match[1], 16)}, ${parseInt(match[2], 16)}, ${parseInt(match[3], 16)}`
                : '255, 77, 130';
            this._hexToRgbCache.set(hex, result);
            return result;
        },

        // Darkens (negative percent) or lightens (positive percent) a
        // '#rrggbb' color by scaling each channel toward black/white,
        // memoized per hex+percent pair. Used for hover/active shades that
        // need to be a genuinely different shade of the accent, not just a
        // lower-opacity tint of it (that's what hexToRgb + rgba() is for).
        _shadeColorCache: new Map(),
        shadeColor(hex, percent) {
            const cacheKey = `${hex}|${percent}`;
            if (this._shadeColorCache.has(cacheKey)) return this._shadeColorCache.get(cacheKey);
            const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
            if (!match) {
                this._shadeColorCache.set(cacheKey, hex);
                return hex;
            }
            const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
            const shade = (channel) => {
                const scaled = percent < 0 ? channel * (1 + percent / 100) : channel + (255 - channel) * (percent / 100);
                return clamp(scaled).toString(16).padStart(2, '0');
            };
            const result = `#${shade(parseInt(match[1], 16))}${shade(parseInt(match[2], 16))}${shade(parseInt(match[3], 16))}`;
            this._shadeColorCache.set(cacheKey, result);
            return result;
        },

        // Pulls the base domain label out of a URL for Link Title
        // auto-suggestion, e.g. "https://www.instagram.com/*/" -> "instagram".
        // Returns '' for anything unparseable rather than throwing, since
        // this only ever feeds an optional autofill.
        extractDomainName(url) {
            try {
                const parsed = new URL(url);
                let host = parsed.hostname.toLowerCase();
                if (host.startsWith('www.')) host = host.slice(4);
                const label = host.split('.')[0];
                return label || '';
            } catch (e) {
                return '';
            }
        },

        // Full lowercased hostname (www. stripped), e.g.
        // "https://www.balbums.st/search" -> "balbums.st". Used to match
        // against CONFIG.LINK_CLEANUP_EXCEPTION_DOMAINS — unlike
        // extractDomainName() (which returns just the label "balbums" for
        // title-matching), exception matching needs the full registrable
        // domain including its TLD.
        extractHostname(url) {
            try {
                const parsed = new URL(url);
                let host = parsed.hostname.toLowerCase();
                if (host.startsWith('www.')) host = host.slice(4);
                return host;
            } catch (e) {
                return '';
            }
        },

        // Pulls the first path segment out of a URL for Notes auto-
        // suggestion, e.g. "https://www.youtube.com/@LESSERAFIM_official/
        // featured" -> "@LESSERAFIM_official", or
        // "https://www.tiktok.com/@saji_hitori6" -> "@saji_hitori6".
        // Returns '' for a root-only URL or anything unparseable, since
        // this only ever feeds an optional autofill.
        extractFirstPathSegment(url) {
            try {
                const parsed = new URL(url);
                const segment = parsed.pathname.split('/').filter(Boolean)[0];
                return segment ? decodeURIComponent(segment) : '';
            } catch (e) {
                return '';
            }
        },

        // Removes one or more trailing slashes so saved link URLs are
        // consistent (e.g. ".../test_username/" -> ".../test_username").
        stripTrailingSlash(url) {
            return url.replace(/\/+$/, '');
        },

        // Cuts off everything from the first "?" or "#" onward, so pasted
        // links (tracking params, share-link fragments, etc.) are saved as
        // plain clean URLs, e.g.
        // "https://linktr.ee/name?utm_source=ig&utm_medium=social" ->
        // "https://linktr.ee/name". Falls back to the original string if
        // nothing to strip. Deliberately unconditional (not limited to a
        // known tracking-param list) — every query string and fragment is
        // dropped regardless of content.
        stripQueryAndFragment(url) {
            const cutIndex = url.search(/[?#]/);
            return cutIndex === -1 ? url : url.slice(0, cutIndex);
        },

        // Bare email check — deliberately excludes ":" and "/" before the
        // "@" so a URL with userinfo (e.g. "http://user@host") or an
        // already-prefixed "mailto:" address isn't misdetected as a raw
        // email paste.
        isEmailAddress(value) {
            return /^[^\s@:/]+@[^\s@]+\.[^\s@]+$/.test(value);
        },

        // Reduces a link to a comparison key so different spellings of the
        // same URL match, e.g. "bit.ly/1234", "https://www.bit.ly/1234/" and
        // "bit.ly/1234?n=322" all become "bit.ly/1234". Used only to compare
        // (see Database.findDuplicateLink); the saved URL is never altered.
        // See CONFIG.LINK_COMPARE_* for what is ignored and why.
        normalizeUrlForCompare(rawUrl) {
            const value = (rawUrl || '').trim();
            if (!value) return '';

            // Email links: "mailto:A@b.com" and "a@b.com" are one address.
            const emailCandidate = value.replace(/^mailto:/i, '').split('?')[0];
            if (this.isEmailAddress(emailCandidate)) return `mailto:${emailCandidate.toLowerCase()}`;

            let parsed;
            try {
                const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
                const withScheme = hasScheme ? value : `https://${value.replace(/^\/\//, '')}`;
                parsed = new URL(withScheme);
            } catch (e) {
                return value.toLowerCase().replace(/\/+$/, '');
            }

            const prefixPattern = new RegExp(`^(?:${CONFIG.LINK_COMPARE_STRIP_HOST_PREFIXES.join('|')})\\.(?=[^.]+\\.)`);
            const strippedHost = parsed.hostname.toLowerCase().replace(prefixPattern, '');
            const host = CONFIG.LINK_COMPARE_HOST_ALIASES[strippedHost] || strippedHost;

            let path = parsed.pathname;
            try { path = decodeURIComponent(path); } catch (e) { /* keep the raw path */ }
            const segments = path.split('/').filter(Boolean);
            if (segments.length > 0 && CONFIG.LINK_COMPARE_CASE_INSENSITIVE_ACCOUNT_HOSTS.includes(host)) {
                segments[0] = segments[0].toLowerCase();
            }

            const keepsQuery = CONFIG.LINK_CLEANUP_EXCEPTION_DOMAINS.includes(strippedHost);
            const query = keepsQuery ? parsed.search : '';
            return `${host}${segments.length ? '/' : ''}${segments.join('/')}${query}`.normalize('NFC');
        },

        // Drops a leading "http://"/"https://" for display purposes, e.g.
        // "https://testsite123.gg/johndoe" -> "testsite123.gg/johndoe".
        stripProtocol(url) {
            return url.replace(/^https?:\/\//i, '');
        },
        debounce(fn, delay) {
            let timeoutId;
            return function (...args) {
                clearTimeout(timeoutId);
                timeoutId = setTimeout(() => fn.apply(this, args), delay);
            };
        },
        formatBytes(bytes, decimals = 1) {
            if (!+bytes) return '0 B';
            const k = 1024;
            const dm = decimals < 0 ? 0 : decimals;
            const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
        },
        timeAgo(dateMs) {
            const seconds = Math.floor((new Date() - dateMs) / 1000);
            if (seconds < 60) return "just now";
            let interval = seconds / 31536000;
            if (interval > 1) return Math.floor(interval) + " years ago";
            interval = seconds / 2592000;
            if (interval > 1) return Math.floor(interval) + " months ago";
            interval = seconds / 604800;
            if (interval > 1) return Math.floor(interval) + " weeks ago";
            interval = seconds / 86400;
            if (interval > 1) return Math.floor(interval) + " days ago";
            interval = seconds / 3600;
            if (interval > 1) return Math.floor(interval) + " hours ago";
            interval = seconds / 60;
            if (interval > 1) return Math.floor(interval) + " minutes ago";
            return Math.floor(seconds) + " seconds ago";
        },
        toProperCase(str) {
            return str.replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
        },
        // Single source of truth for building an icon <svg>, shared by
        // UI._createSVG and any Utils-level control (e.g. the URL paste
        // button) that needs an icon without depending on the UI module.
        createSVGIcon(pathD, viewBox = '0 0 24 24', fillRule = 'nonzero') {
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('viewBox', viewBox);
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', pathD);
            path.setAttribute('fill-rule', fillRule);
            svg.appendChild(path);
            return svg;
        },
        /**
         * Wraps an input with a trailing clear (×) button. When options.onPaste
         * is provided, a clipboard-paste button also shares the same slot:
         * the paste button shows only while the field is empty, and yields to
         * the clear button as soon as it has a value — the two are mutually
         * exclusive so only one control ever occupies the corner.
         */
        attachClearButton(inputEl, options = {}) {
            const wrapper = document.createElement('div');
            wrapper.className = `${CONFIG.UI_PREFIX}-input-clear-wrapper`;
            wrapper.appendChild(inputEl);

            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = `${CONFIG.UI_PREFIX}-input-clear-btn`;
            clearBtn.setAttribute('aria-label', 'Clear');
            clearBtn.tabIndex = -1;
            clearBtn.textContent = '×';
            wrapper.appendChild(clearBtn);

            let pasteBtn = null;
            if (typeof options.onPaste === 'function') {
                pasteBtn = document.createElement('button');
                pasteBtn.type = 'button';
                pasteBtn.className = `${CONFIG.UI_PREFIX}-input-paste-btn`;
                pasteBtn.setAttribute('aria-label', 'Paste from clipboard');
                pasteBtn.title = 'Paste from clipboard';
                pasteBtn.tabIndex = -1;
                pasteBtn.appendChild(this.createSVGIcon(ICONS.paste));
                wrapper.appendChild(pasteBtn);
            }

            const toggle = () => {
                const hasValue = inputEl.value.length > 0;
                clearBtn.classList.toggle(`${CONFIG.UI_PREFIX}-visible`, hasValue);
                if (pasteBtn) pasteBtn.classList.toggle(`${CONFIG.UI_PREFIX}-visible`, !hasValue);
            };

            clearBtn.addEventListener('mousedown', (e) => e.preventDefault());
            clearBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                inputEl.value = '';
                inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                inputEl.focus();
                toggle();
            });

            if (pasteBtn) {
                pasteBtn.addEventListener('mousedown', (e) => e.preventDefault());
                pasteBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    await options.onPaste(inputEl);
                    toggle();
                });
            }

            inputEl.addEventListener('input', toggle);
            toggle();

            return wrapper;
        },
        makeFocusable(el) {
            el.setAttribute('tabindex', '0');
            el.setAttribute('role', 'button');
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    el.click();
                }
            });
        },
        createInfoTooltip(text) {
            const wrapper = document.createElement('span');
            wrapper.className = `${CONFIG.UI_PREFIX}-tooltip-wrapper`;

            const icon = document.createElement('button');
            icon.type = 'button';
            icon.className = `${CONFIG.UI_PREFIX}-tooltip-icon`;
            icon.textContent = '?';
            icon.setAttribute('aria-label', text);

            const bubble = document.createElement('span');
            bubble.className = `${CONFIG.UI_PREFIX}-tooltip-bubble`;
            bubble.setAttribute('role', 'tooltip');
            bubble.textContent = text;

            wrapper.appendChild(icon);
            wrapper.appendChild(bubble);
            return wrapper;
        }
    };

    // =========================================================
    // CLOUD API MODULE
    // =========================================================
    const CloudAPI = {
        config: { url: '', token: '', owner: '', repo: '', branch: 'main' },
        rateLimitResetTime: 0,

        loadConfig() {
            this.config.url = CONFIG.WORKER_URL;
            this.config.owner = CONFIG.GITHUB_OWNER;
            this.config.repo = CONFIG.GITHUB_REPO;
            this.config.branch = CONFIG.GITHUB_BRANCH;
            this.config.token = GM_getValue(`${CONFIG.STORAGE_PREFIX}_github_token`, '');
        },

        isValid() {
            return !!(this.config.url && this.config.token && this.config.owner && this.config.repo);
        },

        isRateLimited() {
            return Date.now() < this.rateLimitResetTime;
        },

        // A 403 can also mean a bad token or missing permission, which is
        // not a rate limit and must not silence sync for an hour.
        // isTransient = worth retrying shortly (network drop, timeout, 5xx);
        // isConflict = the file changed under us, so merge again and retry.
        buildError(message, { isTransient = false, isConflict = false } = {}) {
            return Object.assign(new Error(message), { isTransient, isConflict });
        },

        handleRateLimit(res) {
            if (res.status !== 403 && res.status !== 429) return false;
            if (res.status === 403 && !JSON.stringify(res.response || '').toLowerCase().includes('rate limit')) return false;
            Logger.warn("GitHub API Rate Limit Hit. Pausing network sync for 1 hour to protect credentials.");
            this.rateLimitResetTime = Date.now() + (60 * 60 * 1000);
            if (UI.toastContainer) UI.showToast('Cloud API Rate Limit exceeded. Pausing sync.', 'error');
            return true;
        },

        // The worker reports each file's version in a response header;
        // an older worker simply omits it (version stays null).
        parseVersionHeader(headersText) {
            const match = /^x-cloud-version:\s*(\S+)/im.exec(headersText || '');
            return match ? match[1] : null;
        },

        getHeaders(targetPath) {
            return {
                'X-GitHub-Token': this.config.token,
                'X-GitHub-Owner': this.config.owner,
                'X-GitHub-Repo': this.config.repo,
                'X-GitHub-Path': targetPath,
                'X-GitHub-Branch': this.config.branch
            };
        },

        fetch(targetPath) {
            return this.fetchVersioned(targetPath).then(result => result.data);
        },

        // Resolves { data, version }. A missing file (404) is { data: null }.
        fetchVersioned(targetPath) {
            return new Promise((resolve, reject) => {
                if (this.isRateLimited()) return reject(new Error('API is currently rate limited.'));

                GM_xmlhttpRequest({
                    method: 'GET',
                    url: this.config.url,
                    headers: this.getHeaders(targetPath),
                    responseType: 'json',
                    timeout: CONFIG.CLOUD_REQUEST_TIMEOUT_MS,
                    onload: (res) => {
                        if (this.handleRateLimit(res)) return reject(new Error('Rate Limit Hit'));

                        if (res.status === 200) {
                            let data = res.response;
                            if (typeof data === 'string') {
                                try { data = JSON.parse(data); } catch (e) { return reject(new Error('Invalid JSON format from proxy.')); }
                            }
                            resolve({ data: Utils.repairDeep(data), version: this.parseVersionHeader(res.responseHeaders) });
                        } else if (res.status === 404) {
                            resolve({ data: null, version: null });
                        } else {
                            reject(this.buildError(`Proxy fetch failed with status ${res.status}`, { isTransient: res.status >= 500 }));
                        }
                    },
                    onerror: () => reject(this.buildError('Network error while contacting the cloud proxy.', { isTransient: true })),
                    ontimeout: () => reject(this.buildError('Cloud Proxy Request Timeout', { isTransient: true }))
                });
            });
        },

        // expectedVersion (optional) makes the worker refuse the write if the
        // file changed since it was read; that rejection carries
        // isConflict = true so the caller can merge again and retry.
        //
        // Uploads from db and history go through one queue with a short gap
        // between them: GitHub rejects commits that overlap on the same
        // branch, and the two files live in the same repository.
        _putChain: Promise.resolve(),
        put(targetPath, payloadData, expectedVersion = null) {
            const result = this._putChain.then(() => this._putNow(targetPath, payloadData, expectedVersion));
            this._putChain = result
                .catch(() => {})
                .then(() => new Promise(resolve => setTimeout(resolve, CONFIG.CLOUD_WRITE_MIN_GAP_MS)));
            return result;
        },

        _putNow(targetPath, payloadData, expectedVersion) {
            return new Promise((resolve, reject) => {
                if (this.isRateLimited()) return reject(new Error('API is currently rate limited.'));

                const headers = { ...this.getHeaders(targetPath), 'Content-Type': 'application/json' };
                if (expectedVersion) headers['X-Expected-Version'] = expectedVersion;

                GM_xmlhttpRequest({
                    method: 'PUT',
                    url: this.config.url,
                    headers,
                    data: JSON.stringify(payloadData),
                    responseType: 'json',
                    timeout: CONFIG.CLOUD_REQUEST_TIMEOUT_MS,
                    onload: (res) => {
                        if (this.handleRateLimit(res)) return reject(new Error('Rate Limit Hit'));

                        if (res.status === 200) {
                            resolve({ version: this.parseVersionHeader(res.responseHeaders) });
                        } else {
                            let msg = `HTTP ${res.status}`;
                            if (res.response && res.response.error) msg += `: ${res.response.error}`;
                            reject(this.buildError(msg, {
                                isConflict: res.status === 409 || res.status === 422,
                                isTransient: res.status >= 500
                            }));
                        }
                    },
                    onerror: () => reject(this.buildError('Network error while contacting the cloud proxy.', { isTransient: true })),
                    ontimeout: () => reject(this.buildError('Cloud Proxy Upload Timeout', { isTransient: true }))
                });
            });
        }
    };

    // =========================================================
    // DATABASE MERGE MODULE (pure logic — no storage, network or DOM)
    // =========================================================
    // The same three-way idea as HistoryMerge, applied to db.json's three
    // parts, always comparing this device ("local"), the cloud copy and the
    // snapshot from the last successful sync ("base"):
    //   - groups and members: each group and each (group, member) pair is
    //     one item
    //   - links: each link on a person/group is one item, so two devices
    //     adding different links both keep theirs
    //   - comments: one text per person/group; if both sides changed the
    //     same comment, this device's text wins (it is the one being saved)
    // For every item: in base and still on both sides -> keep; in base but
    // gone from either side -> deleted/renamed there, so drop it everywhere;
    // not in base and on either side -> newly added, keep it. Renames are
    // simply "old item gone + new item added".
    const DatabaseMerge = {
        SEP: '\u0000',

        compare(a, b) {
            return a.localeCompare(b);
        },

        // Links are identified by what they say, not by position. Missing
        // fields count as empty so hand-edited entries still match.
        linkKey(link) {
            return JSON.stringify([String(link.u ?? ''), String(link.t ?? ''), String(link.n ?? '')]);
        },

        // Plain view of one db payload:
        //   groups: Map(group -> Set(members)), links: Map(id -> [link, ...]),
        //   comments: Map(id -> text)
        analyze(payload) {
            const source = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
            const groups = new Map();
            const links = new Map();
            const comments = new Map();

            Object.keys(source).forEach(key => {
                if (key.startsWith('_xiv_')) return;
                const members = Array.isArray(source[key]) ? source[key] : [];
                groups.set(key, new Set(members.filter(member => typeof member === 'string')));
            });

            const rawLinks = source._xiv_links && typeof source._xiv_links === 'object' ? source._xiv_links : {};
            Object.keys(rawLinks).forEach(id => {
                const seen = new Set();
                const list = [];
                (Array.isArray(rawLinks[id]) ? rawLinks[id] : []).forEach(link => {
                    if (!link || typeof link !== 'object') return;
                    const key = this.linkKey(link);
                    if (seen.has(key)) return;
                    seen.add(key);
                    list.push(link);
                });
                if (list.length > 0) links.set(id, list);
            });

            const rawComments = source._xiv_comments && typeof source._xiv_comments === 'object' ? source._xiv_comments : {};
            Object.keys(rawComments).forEach(id => {
                if (typeof rawComments[id] === 'string' && rawComments[id].trim()) comments.set(id, rawComments[id]);
            });

            return { groups, links, comments };
        },

        // Every item as a string, used to count what a merge would remove.
        itemSet(analysis) {
            const items = new Set();
            analysis.groups.forEach((members, group) => {
                items.add(['g', group].join(this.SEP));
                members.forEach(member => items.add(['m', group, member].join(this.SEP)));
            });
            analysis.links.forEach((list, id) => {
                list.forEach(link => items.add(['l', id, this.linkKey(link)].join(this.SEP)));
            });
            analysis.comments.forEach((text, id) => items.add(['c', id].join(this.SEP)));
            return items;
        },

        countMissing(fromItems, mergedItems) {
            let missing = 0;
            fromItems.forEach(item => {
                if (!mergedItems.has(item)) missing++;
            });
            return missing;
        },

        // Order-insensitive for groups/members/ids (devices may sort
        // differently), order-sensitive for the links of one person.
        canonical(analysis) {
            const groups = Array.from(analysis.groups.keys()).sort().map(group => [group, Array.from(analysis.groups.get(group)).sort()]);
            const links = Array.from(analysis.links.keys()).sort().map(id => [id, analysis.links.get(id).map(link => this.linkKey(link))]);
            const comments = Array.from(analysis.comments.keys()).sort().map(id => [id, analysis.comments.get(id)]);
            return JSON.stringify([groups, links, comments]);
        },

        merge(local, cloud, base) {
            const keep = (inLocal, inCloud, inBase) => (inBase ? (inLocal && inCloud) : (inLocal || inCloud));
            const has = (analysis, group, member) => !!(analysis && analysis.groups.has(group) && analysis.groups.get(group).has(member));

            // Groups and members
            const groups = new Map();
            const ensureGroup = group => {
                if (!groups.has(group)) groups.set(group, new Set());
                return groups.get(group);
            };
            new Set([...local.groups.keys(), ...cloud.groups.keys()]).forEach(group => {
                const inBase = !!base && base.groups.has(group);
                if (keep(local.groups.has(group), cloud.groups.has(group), inBase)) ensureGroup(group);

                const members = new Set([...(local.groups.get(group) || []), ...(cloud.groups.get(group) || [])]);
                members.forEach(member => {
                    if (keep(has(local, group, member), has(cloud, group, member), has(base, group, member))) {
                        // A new member keeps its group alive: adding to a group
                        // someone else just deleted wins over the delete.
                        ensureGroup(group).add(member);
                    }
                });
            });

            // Links
            const links = new Map();
            new Set([...cloud.links.keys(), ...local.links.keys()]).forEach(id => {
                const localList = local.links.get(id) || [];
                const cloudList = cloud.links.get(id) || [];
                const baseKeys = new Set((base && base.links.get(id) ? base.links.get(id) : []).map(link => this.linkKey(link)));
                const localByKey = new Map(localList.map(link => [this.linkKey(link), link]));
                const cloudByKey = new Map(cloudList.map(link => [this.linkKey(link), link]));

                const kept = new Set();
                new Set([...localByKey.keys(), ...cloudByKey.keys()]).forEach(key => {
                    if (keep(localByKey.has(key), cloudByKey.has(key), !!base && baseKeys.has(key))) kept.add(key);
                });
                if (kept.size === 0) return;

                // Order: the cloud's sequence first, so every device ends up
                // showing the same list. A link only this device has goes to
                // the end when it is last here too (a newly added link), and
                // otherwise next to its neighbours here (an edit made in
                // place stays where the user put it).
                const ordered = cloudList.filter(link => kept.has(this.linkKey(link)));
                const indexOfKey = key => ordered.findIndex(link => this.linkKey(link) === key);
                localList.forEach((link, index) => {
                    const key = this.linkKey(link);
                    if (!kept.has(key) || indexOfKey(key) !== -1) return;

                    let insertAt = ordered.length;
                    if (index < localList.length - 1) {
                        for (let before = index - 1; before >= 0; before--) {
                            const found = indexOfKey(this.linkKey(localList[before]));
                            if (found !== -1) { insertAt = found + 1; break; }
                        }
                        if (insertAt === ordered.length) {
                            for (let after = index + 1; after < localList.length; after++) {
                                const found = indexOfKey(this.linkKey(localList[after]));
                                if (found !== -1) { insertAt = found; break; }
                            }
                        }
                    }
                    ordered.splice(insertAt, 0, link);
                });
                links.set(id, ordered);
            });

            // Comments
            const comments = new Map();
            new Set([...cloud.comments.keys(), ...local.comments.keys()]).forEach(id => {
                const localText = local.comments.get(id);
                const cloudText = cloud.comments.get(id);
                const baseText = base ? base.comments.get(id) : undefined;
                let text;
                if (localText === cloudText) text = localText;
                else if (base && localText === baseText) text = cloudText;
                else text = localText !== undefined || !base ? localText : cloudText;
                if (text !== undefined) comments.set(id, text);
            });

            return this.finalize({ groups, links, comments });
        },

        // Drops links/comments whose person or group no longer exists, so a
        // deleted member never leaves entries behind.
        finalize(analysis) {
            const isValidId = id => {
                if (id.startsWith('group::')) return analysis.groups.has(id.slice('group::'.length));
                if (!id.startsWith('member::')) return false;
                const rest = id.slice('member::'.length);
                const separatorIndex = rest.indexOf('::');
                if (separatorIndex === -1) return false;
                const members = analysis.groups.get(rest.slice(0, separatorIndex));
                return !!members && members.has(rest.slice(separatorIndex + 2));
            };
            const links = new Map(Array.from(analysis.links).filter(([id]) => isValidId(id)));
            const comments = new Map(Array.from(analysis.comments).filter(([id]) => isValidId(id)));
            return { groups: analysis.groups, links, comments };
        },

        // Back to the db.json shape: groups A-Z with members A-Z, then the
        // link and comment tables.
        toPayload(analysis) {
            const payload = {};
            Array.from(analysis.groups.keys()).sort((a, b) => this.compare(a, b)).forEach(group => {
                payload[group] = Array.from(analysis.groups.get(group)).sort((a, b) => this.compare(a, b));
            });
            payload._xiv_links = Object.fromEntries(analysis.links);
            payload._xiv_comments = Object.fromEntries(analysis.comments);
            return payload;
        }
    };

    // =========================================================
    // DATABASE MODULE
    // =========================================================
    const Database = {
        data: {},
        metaLinks: {},
        metaComments: {},
        sortedGroups: [],
        isLoaded: false,
        isLoading: false,
        _lastCloudFetch: 0,
        _syncInFlight: null,
        _syncRerunRequested: false,
        _lastSyncError: '',
        _retryLaterTimer: null,
        _retryLaterCount: 0,
        _localUntrusted: false,   // true when local data could not be loaded, so it must not be treated as "deleted everything"
        _foregroundPullBound: false,

        async init() {
            this.isLoading = true;
            if (UI.overlay) UI.updateListData(UI.searchInput ? UI.searchInput.value.toLowerCase().trim() : '', { preserveScroll: true, selectFirst: false });

            this.setupCrossTabSync();
            this.setupForegroundPull();

            try {
                const cached = this.getCache();
                if (cached) {
                    this.processData(cached);
                    this.isLoaded = true;
                    this.isLoading = false;
                    this.fetchBackground();
                } else {
                    const freshData = await this.fetch();
                    this.setCache(freshData);
                    this.processData(freshData);
                    // Freshly downloaded data IS the cloud copy, so it is
                    // also the starting snapshot for future merges.
                    if (CloudAPI.isValid()) this._writeBase(freshData);
                    this.isLoaded = true;
                    this.isLoading = false;
                }
            } catch (e) {
                Logger.error('Failed to initialize database', e);
                if (!this.data || Object.keys(this.data).length === 0) {
                    this.processData({});
                    this._localUntrusted = true;
                    this.isLoaded = true;
                    this.isLoading = false;
                }
            }
            if (UI.overlay) {
                UI.updateListData(UI.searchInput ? UI.searchInput.value.toLowerCase().trim() : '', { preserveScroll: true, selectFirst: false });
                // The Featured card now renders by default before this data exists
                // (previously it only ever opened after the user clicked the
                // dice button, by which point loading had long finished), so
                // give it the same "data just arrived" refresh used for
                // cross-tab updates.
                UI.onFeaturedRemoteUpdate();
            }
        },

        getCache() {
            try {
                const cacheStr = GM_getValue(CONFIG.DB_CACHE_KEY, null);
                if (!cacheStr) return null;
                const cacheObj = JSON.parse(cacheStr);
                return cacheObj.data;
            } catch (e) {
                return null;
            }
        },

        setCache(data) {
            try {
                GM_setValue(CONFIG.DB_CACHE_KEY, JSON.stringify({ timestamp: Date.now(), data: data }));
            } catch (e) {
                Logger.warn('Failed to save DB cache');
            }
        },

        fetchBackground() {
            if (CloudAPI.isValid()) {
                this.fetchCloudBackground(true).catch(() => Logger.warn('Background database update failed.'));
                return;
            }
            // Read-only mode (no credentials): nothing can be edited here, so
            // the public copy simply replaces the cached one.
            this.fetch()
                .then(data => {
                    this.setCache(data);
                    this.processData(data);
                })
                .catch(() => Logger.warn('Background database update failed.'));
        },

        // Instant same-device sync: when another tab writes the on-device
        // copy (an edit, or a sync result), pick it up immediately instead
        // of waiting for this tab's own next poll. Every edit is saved to
        // that copy straight away, so it always holds the latest state.
        setupCrossTabSync() {
            if (typeof GM_addValueChangeListener !== 'function') return;
            GM_addValueChangeListener(CONFIG.DB_CACHE_KEY, (key, oldValue, newValue, remote) => {
                if (!remote) return;
                try {
                    const cacheObj = JSON.parse(newValue || 'null');
                    if (cacheObj && cacheObj.data) {
                        this.processData(cacheObj.data);
                        if (UI.overlay) UI.refreshDatabaseView();
                    }
                } catch (e) {
                    Logger.warn('Failed to sync cross-tab database change.', e);
                }
            });
        },

        // Pulls when the tab comes back into view, so a device that sat in
        // the background catches up right away instead of on the next poll
        // (the polling timers only run while the panel is open).
        setupForegroundPull() {
            if (this._foregroundPullBound) return;
            this._foregroundPullBound = true;
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState !== 'visible') return;
                this.fetchCloudBackground();
                Storage.fetchCloudBackground().catch(() => { /* already logged by Storage */ });
            });
        },

        // Throttled sync used for cross-device updates, mirroring
        // Storage.fetchCloudBackground(). Because every sync merges instead
        // of replacing, it is safe at any moment, even mid-edit.
        async fetchCloudBackground(force = false) {
            if (!CloudAPI.isValid() || CloudAPI.isRateLimited()) return;
            if (!force && Date.now() - this._lastCloudFetch < CONFIG.CLOUD_DB_THROTTLE_MS) return;
            this._lastCloudFetch = Date.now();

            try {
                await this._sync();
            } catch (e) {
                if (force) throw e;
            }
        },

        fetch() {
            if (CloudAPI.isValid()) {
                return CloudAPI.fetch(CONFIG.GITHUB_DB_PATH).then(data => data || {});
            }

            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url: CONFIG.DB_URL,
                    responseType: 'json',
                    timeout: CONFIG.CLOUD_REQUEST_TIMEOUT_MS,
                    onload: (res) => {
                        if (res.status >= 200 && res.status < 300) {
                            let responseData = res.response;
                            if (typeof responseData === 'string') {
                                try { responseData = JSON.parse(responseData); } catch (e) { return reject(new Error('Invalid JSON format from URL')); }
                            }
                            responseData = Utils.repairDeep(responseData);
                            this.setCache(responseData);
                            resolve(responseData);
                        } else {
                            reject(new Error(`HTTP ${res.status}`));
                        }
                    },
                    onerror: (err) => reject(err),
                    ontimeout: () => reject(new Error('Request Timeout'))
                });
            });
        },

        // Saves the current in-memory state to the on-device copy right away,
        // independent of any upload, so an edit survives a failed upload, a
        // closed tab or being offline. It stays pending until a sync pushes it.
        _persistLocalCache() {
            this.setCache(this._buildPayload());
        },

        _buildPayload() {
            return { ...this.data, _xiv_links: this.metaLinks, _xiv_comments: this.metaComments };
        },

        // ── Cloud sync ───────────────────────────────────────────────
        // Every sync is pull -> merge -> (push if anything differs), exactly
        // like the history sync. Nothing here replaces local data wholesale:
        // edits are merged piece by piece (see DatabaseMerge), so a device
        // can never overwrite another device's changes, a stale pull can
        // never revert a fresh edit, and a failed upload loses nothing
        // (the edit stays on this device and goes out on the next sync).
        // The push carries the version it was merged against; if the cloud
        // copy changed in the meantime the worker rejects it and the cycle
        // runs again on fresh data.
        _readBase() {
            try {
                const raw = GM_getValue(CONFIG.DB_BASE_KEY, null);
                if (!raw) return null;
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
            } catch (e) {
                Logger.warn('The database sync snapshot was unreadable and will be rebuilt on the next sync.');
                return null;
            }
        },

        _writeBase(payload) {
            GM_setValue(CONFIG.DB_BASE_KEY, JSON.stringify(payload));
        },

        async saveCloud() {
            if (!CloudAPI.isValid()) throw new Error('Cloud credentials missing.');
            await this._sync();
        },

        // Overlapping requests share one run. A request that arrives while a
        // run is in flight asks for one more pass, because the run may have
        // read this device's data before the new edit landed.
        _sync() {
            if (this._syncInFlight) {
                this._syncRerunRequested = true;
                return this._syncInFlight;
            }
            this._syncInFlight = this._runSyncPasses().finally(() => {
                this._syncInFlight = null;
            });
            return this._syncInFlight;
        },

        async _runSyncPasses() {
            let passes = 0;
            try {
                // Never merge before local data has loaded: an empty
                // in-memory copy would look like "everything was deleted".
                await this.waitForLoad();
                do {
                    this._syncRerunRequested = false;
                    passes++;
                    await this._syncOnce();
                } while (this._syncRerunRequested && passes < CONFIG.DB_SYNC_MAX_PASSES);
                this._lastSyncError = '';
                this._retryLaterCount = 0;
            } catch (e) {
                if (e.message !== this._lastSyncError) Logger.warn(`Database sync did not finish: ${e.message}`);
                this._lastSyncError = e.message;
                if (!e.noRetry) this._scheduleRetryLater();
                throw e;
            }
        },

        // After a failed sync (offline, server trouble) try again later on
        // its own, a few times, so a pending edit does not sit unsent until
        // the next time the panel is opened.
        _scheduleRetryLater() {
            if (this._retryLaterTimer || this._retryLaterCount >= CONFIG.DB_SYNC_RETRY_LATER_MAX) return;
            this._retryLaterCount++;
            this._retryLaterTimer = setTimeout(() => {
                this._retryLaterTimer = null;
                this._sync().catch(() => { /* already logged by _runSyncPasses */ });
            }, CONFIG.DB_SYNC_RETRY_LATER_MS);
        },

        // One sync cycle, retried on version conflicts and on temporary
        // failures (network drop, timeout, server error) with a short
        // backoff. Every retry starts again from a fresh download, which
        // also makes it safe if an "failed" upload had actually gone through.
        async _syncOnce() {
            let lastTransientError = null;
            for (let attempt = 1; attempt <= CONFIG.DB_SYNC_MAX_ATTEMPTS; attempt++) {
                let delayMs = CONFIG.DB_SYNC_CONFLICT_RETRY_MS;
                try {
                    if (await this._attemptSync()) return;
                    Logger.info('Cloud database changed while syncing — merging again with the newer copy.');
                } catch (e) {
                    if (!e.isTransient) throw e;
                    lastTransientError = e;
                    delayMs = CONFIG.DB_SYNC_TRANSIENT_RETRY_BASE_MS * (2 ** (attempt - 1));
                }
                if (attempt < CONFIG.DB_SYNC_MAX_ATTEMPTS) await new Promise(resolve => setTimeout(resolve, delayMs));
            }

            if (lastTransientError) {
                throw new Error(`Could not reach the cloud (${lastTransientError.message}). Your changes are saved on this device and will sync later.`);
            }
            throw new Error('The cloud database kept changing while syncing. It will retry automatically.');
        },

        // Returns true when finished, false when the push lost a version
        // race and the whole cycle should run again.
        async _attemptSync() {
            const cloud = await CloudAPI.fetchVersioned(CONFIG.GITHUB_DB_PATH);
            const cloudFileMissing = cloud.data === null;
            if (!cloudFileMissing && (typeof cloud.data !== 'object' || Array.isArray(cloud.data))) {
                const error = new Error('The cloud database file is not in the expected format, so sync was skipped to protect your data.');
                error.noRetry = true;
                throw error;
            }

            const plan = this._planMerge(cloud.data, cloudFileMissing);
            if (plan.blockedReason) {
                const error = new Error(plan.blockedReason);
                error.noRetry = true;
                throw error;
            }

            if (plan.needsPush) {
                try {
                    await CloudAPI.put(CONFIG.GITHUB_DB_PATH, DatabaseMerge.toPayload(plan.merged), cloud.version);
                } catch (e) {
                    if (e && e.isConflict) return false;
                    throw e;
                }
            }

            this._commitMerge(plan);
            return true;
        },

        // Works on a snapshot of this device's data, because the live
        // objects keep changing while the network calls run.
        _planMerge(cloudData, cloudFileMissing) {
            const local = DatabaseMerge.analyze(JSON.parse(JSON.stringify(this._buildPayload())));
            const cloud = DatabaseMerge.analyze(cloudData);
            // Without a snapshot (first sync on this device, or this device's
            // data could not be loaded) nothing can be called a deletion, so
            // the cloud copy is the starting point. A missing cloud file is
            // not "everything was deleted" either: this device's data is kept.
            const baseSnapshot = cloudFileMissing || this._localUntrusted ? null : this._readBase();
            const base = baseSnapshot ? DatabaseMerge.analyze(baseSnapshot) : null;

            let merged;
            if (cloudFileMissing) merged = DatabaseMerge.finalize(local);
            else if (!base) merged = DatabaseMerge.finalize(cloud);
            else merged = DatabaseMerge.merge(local, cloud, base);

            return {
                local,
                cloud,
                merged,
                baseCanonical: base ? DatabaseMerge.canonical(base) : null,
                // Taking the cloud copy as the starting point (first sync or an
                // explicit reset) is the intended outcome, not a risk.
                blockedReason: base ? this._massRemovalReason(local, cloud, merged) : '',
                needsPush: cloudFileMissing
                    ? merged.groups.size > 0
                    : DatabaseMerge.canonical(merged) !== DatabaseMerge.canonical(cloud)
            };
        },

        // Circuit breaker: a truncated cloud file or an empty local store
        // would otherwise look like "delete almost everything" and spread.
        _massRemovalReason(local, cloud, merged) {
            const mergedItems = DatabaseMerge.itemSet(merged);
            const isMass = (removed, total) =>
                removed >= CONFIG.DB_SYNC_MASS_REMOVAL_MIN &&
                total > 0 && removed / total >= CONFIG.DB_SYNC_MASS_REMOVAL_RATIO;
            const advice = 'If this is intended, edit db.json on GitHub and press "Reset Database from Cloud" in Settings on each device.';

            const localItems = DatabaseMerge.itemSet(local);
            const removedHere = DatabaseMerge.countMissing(localItems, mergedItems);
            if (isMass(removedHere, localItems.size)) {
                return `Sync paused to protect your data: the cloud copy would remove ${removedHere} of ${localItems.size} database items from this device. ${advice}`;
            }
            const cloudItems = DatabaseMerge.itemSet(cloud);
            const removedFromCloud = DatabaseMerge.countMissing(cloudItems, mergedItems);
            if (isMass(removedFromCloud, cloudItems.size)) {
                return `Sync paused to protect your data: this device would remove ${removedFromCloud} of ${cloudItems.size} database items from the cloud. ${advice}`;
            }
            return '';
        },

        // Accepts the cloud copy as-is: forgets the sync snapshot so the
        // next sync starts from the cloud database. Anything not yet
        // uploaded from this device is dropped.
        resetFromCloud() {
            GM_deleteValue(CONFIG.DB_BASE_KEY);
            return this.fetchCloudBackground(true);
        },

        // Applies the merge result here and records it as the new base.
        // Edits made on this device while the network calls were running
        // are layered back on top (a second three-way merge, using the
        // plan-time snapshot as its base), then go out in one more pass.
        // Runs without awaiting anything, so no edit can slip in halfway.
        _commitMerge(plan) {
            const current = DatabaseMerge.analyze(this._buildPayload());
            const final = DatabaseMerge.merge(current, plan.merged, plan.local);
            const finalCanonical = DatabaseMerge.canonical(final);

            if (finalCanonical !== DatabaseMerge.canonical(current)) {
                this.processData(DatabaseMerge.toPayload(final));
                this._persistLocalCache();
                if (UI.overlay) UI.refreshDatabaseView();
            }

            if (plan.baseCanonical !== DatabaseMerge.canonical(plan.merged)) {
                this._writeBase(DatabaseMerge.toPayload(plan.merged));
            }
            this._localUntrusted = false;

            if (finalCanonical !== DatabaseMerge.canonical(plan.merged)) this._syncRerunRequested = true;
        },

        processData(data) {
            data = Utils.repairDeep(data || {});
            this.metaLinks = data._xiv_links || {};
            this.metaComments = data._xiv_comments || {};
            const cleanData = { ...data };
            delete cleanData._xiv_links;
            delete cleanData._xiv_comments;
            this.data = cleanData;
            this.sortedGroups = Object.keys(this.data).sort((a, b) => a.localeCompare(b));

            const prunedCount = this.pruneOrphanedLinks();
            if (prunedCount > 0) this._persistPrunedMeta();
        },

        // Pushes the cleaned metaLinks/metaComments back to db.json after an
        // automatic prune, so orphaned entries are actually removed from the
        // source of truth instead of just being hidden locally until the
        // next fetch brings them right back. Silent (no toast) — this is
        // background maintenance, not a user-initiated save.
        _persistPrunedMeta() {
            if (!CloudAPI.isValid() || CloudAPI.isRateLimited()) return;
            this.saveCloud().catch(e => Logger.warn(`Failed to persist orphaned metadata cleanup: ${e.message}`));
        },

        // Checks whether a link/comment id ("group::X" or "member::X::Y")
        // still points at a group/member that actually exists. Anything in
        // an unrecognized format is treated as invalid too.
        _isLinkIdValid(id) {
            if (id.startsWith('group::')) {
                const groupName = id.slice('group::'.length);
                return !!this.data[groupName];
            }
            if (id.startsWith('member::')) {
                const rest = id.slice('member::'.length);
                const sepIndex = rest.indexOf('::');
                if (sepIndex === -1) return false;
                const groupName = rest.slice(0, sepIndex);
                const memberName = rest.slice(sepIndex + 2);
                return !!(this.data[groupName] && this.data[groupName].includes(memberName));
            }
            return false;
        },

        // Safety net for links/comments left behind by a deleted group/member
        // — whether removed locally, on another device, or via a stale/
        // manually edited db.json. Runs automatically after every
        // processData() call.
        pruneOrphanedLinks() {
            let prunedCount = 0;
            Object.keys(this.metaLinks).forEach(id => {
                if (!this._isLinkIdValid(id)) {
                    delete this.metaLinks[id];
                    prunedCount++;
                }
            });
            Object.keys(this.metaComments).forEach(id => {
                if (!this._isLinkIdValid(id)) {
                    delete this.metaComments[id];
                    prunedCount++;
                }
            });
            if (prunedCount > 0) {
                Logger.warn(`Pruned ${prunedCount} orphaned link/comment ${prunedCount === 1 ? 'entry' : 'entries'} with no matching group/member.`);
            }
            return prunedCount;
        },

        // Moves a group's own links/comments plus every member's to the new
        // group name after a rename, instead of letting them get pruned.
        _migrateGroupLinks(oldGroup, newGroup) {
            const oldGroupId = `group::${oldGroup}`;
            const newGroupId = `group::${newGroup}`;
            if (this.metaLinks[oldGroupId]) {
                this.metaLinks[newGroupId] = this.metaLinks[oldGroupId];
                delete this.metaLinks[oldGroupId];
            }
            if (this.metaComments[oldGroupId]) {
                this.metaComments[newGroupId] = this.metaComments[oldGroupId];
                delete this.metaComments[oldGroupId];
            }
            (this.data[newGroup] || []).forEach(memberName => {
                const oldMemberId = `member::${oldGroup}::${memberName}`;
                const newMemberId = `member::${newGroup}::${memberName}`;
                if (this.metaLinks[oldMemberId]) {
                    this.metaLinks[newMemberId] = this.metaLinks[oldMemberId];
                    delete this.metaLinks[oldMemberId];
                }
                if (this.metaComments[oldMemberId]) {
                    this.metaComments[newMemberId] = this.metaComments[oldMemberId];
                    delete this.metaComments[oldMemberId];
                }
            });
        },


        getLinks(id) {
            return this.metaLinks[id] || [];
        },

        // Checks whether any saved link under this group/member id matches
        // the search term against its URL, Title, or Notes (case-insensitive).
        // searchVal is expected to already be lowercased/trimmed by the caller.
        linksMatchSearch(id, searchVal) {
            const links = this.metaLinks[id];
            if (!links || links.length === 0 || !searchVal) return false;
            return links.some(link =>
                (link.u && link.u.toLowerCase().includes(searchVal)) ||
                (link.t && link.t.toLowerCase().includes(searchVal)) ||
                (link.n && link.n.toLowerCase().includes(searchVal))
            );
        },

        getComment(id) {
            return this.metaComments[id] || '';
        },

        // Empty/whitespace-only text deletes the key entirely rather than
        // storing a blank string, so db.json doesn't accumulate empty
        // comment entries for every group/member that's ever had the
        // accordion opened.
        setComment(id, text) {
            const trimmed = (text || '').trim();
            if (trimmed) {
                this.metaComments[id] = trimmed;
            } else {
                delete this.metaComments[id];
            }
            this._persistLocalCache();
        },

        // Same search convention as linksMatchSearch — searchVal is expected
        // to already be lowercased/trimmed by the caller.
        commentMatchesSearch(id, searchVal) {
            const comment = this.metaComments[id];
            if (!comment || !searchVal) return false;
            return comment.toLowerCase().includes(searchVal);
        },

        // Distinct list of Titles already used across every saved link, for
        // the Title field's suggestion dropdown. De-duped case-insensitively
        // (so "Facebook" and "facebook" collapse into one entry) while
        // keeping whichever casing was first seen.
        getAllLinkTitles() {
            const seen = new Map();
            Object.values(this.metaLinks).forEach(links => {
                links.forEach(link => {
                    const key = (link.t || '').toLowerCase();
                    if (key && !seen.has(key)) seen.set(key, link.t);
                });
            });
            return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
        },

        // Another link on this same person/group with the same URL (judged by
        // Utils.normalizeUrlForCompare), or null. ignoreIndex skips the link
        // currently being edited so it never counts as its own duplicate.
        findDuplicateLink(id, url, ignoreIndex = -1) {
            const key = Utils.normalizeUrlForCompare(url);
            if (!key) return null;
            return (this.metaLinks[id] || []).find((link, index) =>
                index !== ignoreIndex && Utils.normalizeUrlForCompare(link.u) === key
            ) || null;
        },

        addLink(id, url, title, notes) {
            if (!this.metaLinks[id]) this.metaLinks[id] = [];
            this.metaLinks[id].push({ u: Utils.stripTrailingSlash(url.trim()), t: title.trim(), n: (notes || '').trim() });
            this._persistLocalCache();
        },

        editLink(id, index, url, title, notes) {
            if (this.metaLinks[id] && this.metaLinks[id][index]) {
                this.metaLinks[id][index] = { u: Utils.stripTrailingSlash(url.trim()), t: title.trim(), n: (notes || '').trim() };
                this._persistLocalCache();
            }
        },

        deleteLink(id, index) {
            if (this.metaLinks[id]) {
                this.metaLinks[id].splice(index, 1);
                if (this.metaLinks[id].length === 0) delete this.metaLinks[id];
                this._persistLocalCache();
            }
        },

        waitForLoad() {
            return new Promise(resolve => {
                if (this.isLoaded) return resolve();
                const interval = setInterval(() => {
                    if (this.isLoaded) {
                        clearInterval(interval);
                        resolve();
                    }
                }, 100);
            });
        },

        addGroup(groupName) {
            const normalized = groupName.trim();
            if (!normalized || this.data[normalized]) return false;
            this.data[normalized] = [];
            this._persistLocalCache();

            const payload = { ...this.data, _xiv_links: this.metaLinks, _xiv_comments: this.metaComments };
            this.processData(payload);
            return true;
        },

        // Removes the group's own link/comment entry plus every member's,
        // immediately and explicitly — rather than depending on the
        // background prune-on-processData pass to catch them later.
        _purgeGroupMeta(groupName, members) {
            const groupId = `group::${groupName}`;
            delete this.metaLinks[groupId];
            delete this.metaComments[groupId];
            (members || []).forEach(memberName => {
                const memberId = `member::${groupName}::${memberName}`;
                delete this.metaLinks[memberId];
                delete this.metaComments[memberId];
            });
        },

        deleteGroup(groupName) {
            if (!this.data[groupName]) return false;
            const members = this.data[groupName];
            this._purgeGroupMeta(groupName, members);
            delete this.data[groupName];
            this._persistLocalCache();

            const payload = { ...this.data, _xiv_links: this.metaLinks, _xiv_comments: this.metaComments };
            this.processData(payload);
            return true;
        },

        renameGroup(oldName, newName) {
            const normalized = newName.trim();
            if (!normalized || this.data[normalized] || !this.data[oldName]) return false;
            this.data[normalized] = this.data[oldName];
            delete this.data[oldName];
            this._migrateGroupLinks(oldName, normalized);
            this._persistLocalCache();

            const payload = { ...this.data, _xiv_links: this.metaLinks, _xiv_comments: this.metaComments };
            this.processData(payload);
            return true;
        },

        addMember(groupName, memberName) {
            const normalized = memberName.trim();
            if (!this.data[groupName] || !normalized || this.data[groupName].includes(normalized)) return false;
            this.data[groupName].push(normalized);
            this.data[groupName].sort((a, b) => a.localeCompare(b));
            this._persistLocalCache();
            return true;
        },

        // Deletes the member from this exact group only — the id embeds the
        // group name, so a same-named member in a different group is never
        // touched. Only the db-side link/comment entry is removed here;
        // download history is intentionally left alone (history is only
        // ever modified on rename, never on delete).
        deleteMember(groupName, memberName) {
            if (!this.data[groupName]) return false;
            const index = this.data[groupName].indexOf(memberName);
            if (index === -1) return false;
            this.data[groupName].splice(index, 1);
            const memberId = `member::${groupName}::${memberName}`;
            delete this.metaLinks[memberId];
            delete this.metaComments[memberId];
            this._persistLocalCache();
            return true;
        },

        renameMember(groupName, oldName, newName) {
            const normalized = newName.trim();
            if (!this.data[groupName] || !normalized || this.data[groupName].includes(normalized)) return false;
            const index = this.data[groupName].indexOf(oldName);
            if (index === -1) return false;
            this.data[groupName][index] = normalized;
            this.data[groupName].sort((a, b) => a.localeCompare(b));

            // Ids embed the group name, so this only ever moves the link/
            // comment belonging to this exact member in this exact group —
            // a same-named member in a different group has a different id
            // and is never touched.
            const oldId = `member::${groupName}::${oldName}`;
            const newId = `member::${groupName}::${normalized}`;
            if (this.metaLinks[oldId]) {
                this.metaLinks[newId] = this.metaLinks[oldId];
                delete this.metaLinks[oldId];
            }
            if (this.metaComments[oldId]) {
                this.metaComments[newId] = this.metaComments[oldId];
                delete this.metaComments[oldId];
            }
            this._persistLocalCache();
            return true;
        }
    };

    // =========================================================
    // FEATURED MEMBER MODULE
    // =========================================================
    const Featured = {
        current: null,   // { g, n, generatedAt } | null
        history: [],      // most-recently-rolled identifiers ("group|name"), capped at FEATURED_NO_REPEAT_ROLLS

        init() {
            this._loadCurrent();
            this._loadHistory();
            this._setupCrossTabSync();
        },

        _isValidEntryShape(entry) {
            return !!entry && typeof entry === 'object'
                && typeof entry.g === 'string' && entry.g.length > 0
                && typeof entry.n === 'string' && entry.n.length > 0
                && typeof entry.generatedAt === 'number' && Number.isFinite(entry.generatedAt);
        },

        _loadCurrent() {
            try {
                const raw = GM_getValue(CONFIG.FEATURED_STORAGE_KEY, null);
                const parsed = raw ? JSON.parse(raw) : null;
                this.current = this._isValidEntryShape(parsed) ? parsed : null;
            } catch (e) {
                Logger.warn('Corrupted Featured data, resetting.');
                this.current = null;
            }
        },

        _loadHistory() {
            try {
                const parsed = JSON.parse(GM_getValue(CONFIG.FEATURED_HISTORY_KEY, '[]'));
                this.history = Array.isArray(parsed) ? parsed.filter(item => typeof item === 'string') : [];
            } catch (e) {
                Logger.warn('Corrupted Featured roll history, resetting.');
                this.history = [];
            }
        },

        // Keeps every open tab's copy of the pick + roll history in sync the
        // moment another tab generates or rerolls, without polling.
        _setupCrossTabSync() {
            if (typeof GM_addValueChangeListener !== 'function') return;
            GM_addValueChangeListener(CONFIG.FEATURED_STORAGE_KEY, (key, oldValue, newValue, remote) => {
                if (!remote) return;
                try {
                    this.current = newValue ? JSON.parse(newValue) : null;
                    if (UI.overlay) UI.onFeaturedRemoteUpdate();
                } catch (e) {
                    Logger.warn('Failed to sync Featured cross-tab change.', e);
                }
            });
            GM_addValueChangeListener(CONFIG.FEATURED_HISTORY_KEY, (key, oldValue, newValue, remote) => {
                if (!remote) return;
                try {
                    const parsed = JSON.parse(newValue || '[]');
                    this.history = Array.isArray(parsed) ? parsed : [];
                } catch (e) {
                    Logger.warn('Failed to sync Featured roll history cross-tab change.', e);
                }
            });
        },

        _flattenMembers() {
            const flat = [];
            const groups = (Database.sortedGroups && Database.sortedGroups.length)
                ? Database.sortedGroups
                : Object.keys(Database.data || {});
            groups.forEach(g => {
                const members = Database.data[g];
                if (!Array.isArray(members)) return;
                members.forEach(n => flat.push({ g, n }));
            });
            return flat;
        },

        _isStillValid(entry) {
            if (!entry || !entry.g || !entry.n) return false;
            const members = Database.data[entry.g];
            return Array.isArray(members) && members.includes(entry.n);
        },

        /**
         * Single entry point for the popover: flattens the database only once,
         * then either reuses the current pick (if still valid) or generates a
         * fresh one. Picks are permanent — the only things that force a new
         * one are the member being removed from the database, or an explicit
         * reroll. Returns { entry, reason } where reason is null on success,
         * or 'empty' (no members exist at all) / 'error' (pick failed unexpectedly).
         */
        resolveForDisplay() {
            const pool = this._flattenMembers();
            if (pool.length === 0) return { entry: null, reason: 'empty' };

            let entry = this.current;
            if (!entry || !this._isStillValid(entry)) {
                entry = this._generate(pool);
            }
            return { entry, reason: entry ? null : 'error' };
        },

        /** Forces a new pick — the only way to change the Featured Member — used by the manual "Reroll" action. */
        reroll() {
            return this._generate(this._flattenMembers());
        },

        _generate(pool) {
            const list = pool || this._flattenMembers();
            if (list.length === 0) return null;

            const currentId = (this.current && this.current.g && this.current.n)
                ? `${this.current.g}|${this.current.n}`
                : null;

            // Exclusion sets are tried from strictest to most relaxed so the
            // feature degrades gracefully on small databases instead of dead-ending:
            //   1. everyone in the last FEATURED_NO_REPEAT_ROLLS rolls
            //   2. just the exact current pick
            //   3. no exclusion at all (only possible if the database has 1 member)
            const rollHistorySet = new Set(this.history);
            if (currentId) rollHistorySet.add(currentId);
            const currentOnlySet = currentId ? new Set([currentId]) : new Set();

            let candidates = list.filter(m => !rollHistorySet.has(`${m.g}|${m.n}`));
            if (candidates.length === 0) {
                candidates = list.filter(m => !currentOnlySet.has(`${m.g}|${m.n}`));
            }
            if (candidates.length === 0) candidates = list;

            const drawn = this._drawTicket(candidates);
            const entry = {
                g: drawn.pick.g,
                n: drawn.pick.n,
                generatedAt: Date.now(),
                tickets: drawn.tickets,
                totalTickets: drawn.totalTickets
            };

            this.current = entry;
            this.history.push(`${drawn.pick.g}|${drawn.pick.n}`);
            if (this.history.length > CONFIG.FEATURED_NO_REPEAT_ROLLS) {
                this.history = this.history.slice(-CONFIG.FEATURED_NO_REPEAT_ROLLS);
            }
            this._persist();
            if (DEBUG) {
                const odds = ((drawn.tickets / drawn.totalTickets) * 100).toFixed(1);
                Logger.info(`[Featured] Picked "${entry.n}" (${entry.g}) — ${drawn.tickets}/${drawn.totalTickets} tickets (≈${odds}%).`);
            }
            return entry;
        },

        /**
         * Builds a weighted ticket pool from the Trending score of each
         * candidate (base ticket + floor(score) bonus tickets), then draws
         * one winner without materializing per-ticket duplicate entries —
         * a single cumulative-weight walk keeps this O(n) regardless of
         * how large individual scores get.
         */
        _drawTicket(candidates) {
            const scoreMap = this._getTrendingScoreMap();
            let totalTickets = 0;
            const weighted = candidates.map(member => {
                const score = scoreMap.get(`${member.g}|${member.n}`) || 0;
                const bonusTickets = Math.max(0, Math.floor(score));
                const tickets = CONFIG.FEATURED_BASE_TICKETS + bonusTickets;
                totalTickets += tickets;
                return { member, tickets, cumulative: totalTickets };
            });

            // Defensive fallback: should be unreachable since every member
            // has at least FEATURED_BASE_TICKETS, but never dead-end regardless.
            if (totalTickets <= 0) {
                const pick = candidates[Math.floor(Math.random() * candidates.length)];
                return { pick, tickets: 1, totalTickets: candidates.length || 1 };
            }

            const roll = Math.floor(Math.random() * totalTickets);
            const winner = weighted.find(w => roll < w.cumulative) || weighted[weighted.length - 1];
            return { pick: winner.member, tickets: winner.tickets, totalTickets };
        },

        /** Maps "group|name" → Trending score for O(1) ticket lookups per candidate. */
        _getTrendingScoreMap() {
            const map = new Map();
            try {
                const stats = Storage.getTrendingStats();
                stats.forEach(s => map.set(`${s.g}|${s.n}`, s.score));
            } catch (e) {
                Logger.warn('[Featured] Failed to read Trending scores; falling back to base tickets only.', e);
            }
            return map;
        },

        _persist() {
            try {
                GM_setValue(CONFIG.FEATURED_STORAGE_KEY, JSON.stringify(this.current));
                GM_setValue(CONFIG.FEATURED_HISTORY_KEY, JSON.stringify(this.history));
            } catch (e) {
                Logger.warn('Failed to persist Featured data.');
            }
        }
    };

    // =========================================================
    // CROSS-TAB TICKET LOCK FACTORY
    // =========================================================
    // Bakery-algorithm-style mutual exclusion across tabs. Unlike a blind
    // polling lock, correctness here does NOT depend on timing — a tab only
    // proceeds when it can verify, from the shared ticket table, that it
    // holds the lowest live ticket. Waiting tabs react to
    // GM_addValueChangeListener instead of guessing with fixed delays, so
    // contention from more tabs produces more change notifications, not
    // more collisions. A stale-ticket eviction (heartbeat + TICKET_STALE_MS)
    // prevents a crashed or closed tab from permanently blocking the queue.
    // Used for both the shared history mutex and the native save-dialog
    // broker — see HistoryLock and DialogBroker below.
    function createTicketLock(storageKey, label) {
        const tabId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
        let heartbeatTimer = null;

        function readTickets() {
            try {
                const parsed = JSON.parse(GM_getValue(storageKey, '{}'));
                return (parsed && typeof parsed === 'object') ? parsed : {};
            } catch (e) {
                Logger.warn(`${label}: corrupted ticket table, resetting.`);
                return {};
            }
        }

        function writeTickets(tickets) {
            try {
                GM_setValue(storageKey, JSON.stringify(tickets));
            } catch (e) {
                Logger.error(`${label}: failed to write ticket table`, e);
            }
        }

        // Removes tickets whose holder has stopped heartbeating — a crashed
        // tab, a closed browser, or a tab suspended by the OS. Returns
        // whether anything was actually pruned, so callers only write back
        // when the table changed.
        function pruneStale(tickets) {
            const now = Date.now();
            let changed = false;
            Object.keys(tickets).forEach(id => {
                if (now - tickets[id].time > CONFIG.TICKET_STALE_MS) {
                    delete tickets[id];
                    changed = true;
                }
            });
            return changed;
        }

        // Bakery algorithm: lowest ticket number goes first; ties (which
        // can only happen if two tabs read the table in the same instant)
        // are broken deterministically by tabId so exactly one tab wins.
        function hasLowestTicket(tickets) {
            const mine = tickets[tabId];
            if (!mine) return false;
            return Object.keys(tickets).every(id => {
                if (id === tabId) return true;
                const other = tickets[id];
                if (other.num !== mine.num) return other.num > mine.num;
                return id > tabId;
            });
        }

        // Resolves on the next ticket-table change (event-driven) or after
        // a bounded fallback delay, whichever comes first. The fallback
        // covers userscript managers without GM_addValueChangeListener
        // support and same-tab writes some managers don't echo back.
        function waitForChange(timeoutMs) {
            return new Promise(resolve => {
                let settled = false;
                let listenerHandle = null;
                let fallbackTimer = null;

                const done = () => {
                    if (settled) return;
                    settled = true;
                    if (listenerHandle !== null && typeof GM_removeValueChangeListener === 'function') {
                        try { GM_removeValueChangeListener(listenerHandle); } catch (e) {}
                    }
                    if (fallbackTimer) clearTimeout(fallbackTimer);
                    resolve();
                };

                if (typeof GM_addValueChangeListener === 'function') {
                    try {
                        listenerHandle = GM_addValueChangeListener(storageKey, done);
                    } catch (e) {
                        listenerHandle = null;
                    }
                }
                fallbackTimer = setTimeout(done, timeoutMs);
            });
        }

        async function acquire() {
            const startedAt = Date.now();
            let tickets = readTickets();
            pruneStale(tickets);
            const myNum = 1 + Object.values(tickets).reduce((max, t) => Math.max(max, t.num), 0);
            tickets[tabId] = { num: myNum, time: Date.now() };
            writeTickets(tickets);

            while (true) {
                tickets = readTickets();
                let changed = pruneStale(tickets);
                if (!tickets[tabId]) {
                    // Our own ticket got evicted as stale (e.g. this tab was
                    // suspended by the browser for a while) — re-register
                    // with the same number and keep waiting our turn.
                    tickets[tabId] = { num: myNum, time: Date.now() };
                    changed = true;
                }
                if (changed) writeTickets(tickets);

                if (hasLowestTicket(tickets)) return;

                if (Date.now() - startedAt > CONFIG.TICKET_ACQUIRE_TIMEOUT_MS) {
                    Logger.warn(`${label}: fair-turn timeout after ${CONFIG.TICKET_ACQUIRE_TIMEOUT_MS}ms — forcing execution to prevent a permanent stall.`);
                    return;
                }

                await waitForChange(CONFIG.TICKET_FALLBACK_POLL_MS * 4);
            }
        }

        function release() {
            if (heartbeatTimer) {
                clearInterval(heartbeatTimer);
                heartbeatTimer = null;
            }
            const tickets = readTickets();
            if (tickets[tabId]) {
                delete tickets[tabId];
                writeTickets(tickets);
            }
        }

        // Proves to other waiting tabs that this holder is still alive, so
        // a long-running critical section is never mistaken for a crashed
        // tab and evicted mid-use.
        function startHeartbeat() {
            heartbeatTimer = setInterval(() => {
                const tickets = readTickets();
                if (tickets[tabId]) {
                    tickets[tabId].time = Date.now();
                    writeTickets(tickets);
                }
            }, CONFIG.TICKET_HEARTBEAT_MS);
        }

        async function withLock(callback) {
            await acquire();
            startHeartbeat();
            try {
                return await callback();
            } finally {
                release();
            }
        }

        return { withLock };
    }

    // Guards the shared history array (Storage) across every open tab.
    const HistoryLock = createTicketLock(CONFIG.HISTORY_TICKET_KEY, 'HistoryLock');

    // Guards the single native "Save As" dialog slot the browser allows
    // across ALL tabs — see Downloader._executeGMDownload.
    const DialogBroker = createTicketLock(CONFIG.DIALOG_TICKET_KEY, 'DialogBroker');

    // =========================================================
    // HISTORY MERGE MODULE (pure logic — no storage, network or DOM)
    // =========================================================
    // Three-way merge between this device's history, the cloud copy and
    // the snapshot ("base") taken at the last successful sync. The base is
    // what separates "added somewhere" from "deleted somewhere":
    //   in base, still on both sides   -> keep
    //   in base, gone from either side -> deleted/renamed there, drop it everywhere
    //   not in base, on either side    -> a new save, keep it
    // With no base (first sync on a device) nothing can be called a
    // deletion, so the result is the union and no data is lost.
    const HistoryMerge = {
        // Rows are identified by what they ARE (time + group + name), the
        // same way the cloud file stores them. No per-row id is needed.
        keyOf(entry) {
            return `${entry.t}|${entry.g}|${entry.n}`;
        },

        // Valid, de-duplicated rows as Map(key -> { g, n, t }). Anything
        // malformed is skipped and a legacy `id` field is dropped.
        toMap(list) {
            const map = new Map();
            if (!Array.isArray(list)) return map;
            for (const raw of list) {
                if (!raw || typeof raw.g !== 'string' || typeof raw.n !== 'string' || !Number.isFinite(raw.t)) continue;
                const entry = { g: raw.g, n: raw.n, t: raw.t };
                map.set(this.keyOf(entry), entry);
            }
            return map;
        },

        // Array.sort is stable, so rows sharing a timestamp (one batch
        // save) keep the order they arrived in.
        toSortedArray(map) {
            return Array.from(map.values()).sort((a, b) => a.t - b.t);
        },

        sameKeys(mapA, mapB) {
            if (mapA.size !== mapB.size) return false;
            for (const key of mapA.keys()) {
                if (!mapB.has(key)) return false;
            }
            return true;
        },

        // Whether a stored key snapshot (Set) matches a Map's keys.
        sameKeysAsSet(keySet, map) {
            if (!keySet || keySet.size !== map.size) return false;
            for (const key of map.keys()) {
                if (!keySet.has(key)) return false;
            }
            return true;
        },

        merge(localMap, cloudMap, baseKeys) {
            const result = new Map();
            const consider = (entry, key) => {
                if (result.has(key)) return;
                const wasSynced = !!baseKeys && baseKeys.has(key);
                if (wasSynced && !(localMap.has(key) && cloudMap.has(key))) return;
                result.set(key, entry);
            };
            cloudMap.forEach(consider);
            localMap.forEach(consider);
            return result;
        },

        // How many rows of `fromMap` are missing from `mergedMap`.
        countMissing(fromMap, mergedMap) {
            let missing = 0;
            fromMap.forEach((entry, key) => {
                if (!mergedMap.has(key)) missing++;
            });
            return missing;
        }
    };

    // =========================================================
    // STORAGE & TRACKING MODULE
    // =========================================================
    const Storage = {
        _cache: null,
        _saveLocalDebounced: null,
        _quietPushTimer: null,
        _lastCloudFetch: 0,
        _taskQueue: Promise.resolve(),
        _syncInFlight: null,
        _syncRerunRequested: false,
        _lastSyncError: '',

        init(isSilentMode = false) {
            this.cleanupDeprecatedConfig();
            this.syncFromStorage();
            this._stripLegacyIds();

            this._saveLocalDebounced = Utils.debounce(() => {
                GM_setValue(CONFIG.STORAGE_KEY, JSON.stringify(this._cache));
            }, CONFIG.SAVE_DEBOUNCE_MS);
            this.clean();
            this.setupCrossTabSync();
            this.setupDirtyListener();

            if (!isSilentMode) {
                this.fetchCloudBackground();
            }
        },

        cleanupDeprecatedConfig() {
            const deprecatedKeys = [
                `${CONFIG.STORAGE_PREFIX}_worker_url`,
                `${CONFIG.STORAGE_PREFIX}_github_owner`,
                `${CONFIG.STORAGE_PREFIX}_github_repo`,
                `${CONFIG.STORAGE_PREFIX}_github_path`,
                `${CONFIG.STORAGE_PREFIX}_history_path`,
                `${CONFIG.STORAGE_PREFIX}_github_branch`
            ];
            deprecatedKeys.forEach(key => {
                try {
                    if (GM_getValue(key) !== undefined) {
                        GM_deleteValue(key);
                    }
                } catch (e) {
                    Logger.warn(`Failed to cleanup deprecated storage key: ${key}`);
                }
            });
        },

        _queueTask(taskFn) {
            this._taskQueue = this._taskQueue.then(taskFn).catch(e => {
                Logger.error('Storage task queue exception', e);
            });
            return this._taskQueue;
        },

        // ── Local copy ───────────────────────────────────────────────
        // Always reads the shared GM value, never trusting this tab's
        // in-memory copy: another tab may have written since.
        _readFreshStorage() {
            try {
                const parsed = Utils.repairDeep(JSON.parse(GM_getValue(CONFIG.STORAGE_KEY, '[]')));
                return HistoryMerge.toSortedArray(HistoryMerge.toMap(parsed));
            } catch (e) {
                Logger.warn('Saved history looked corrupted, so this tab kept its in-memory copy.');
                return this._cache || [];
            }
        },

        syncFromStorage() {
            this._cache = this._readFreshStorage();
        },

        // Older versions stamped a per-device `id` on every row. Rows are
        // matched on time+group+name now, so rewrite the stored copy once
        // without them instead of carrying dead fields around forever.
        _stripLegacyIds() {
            const stored = GM_getValue(CONFIG.STORAGE_KEY, '[]');
            if (typeof stored === 'string' && stored.includes('"id"')) {
                GM_setValue(CONFIG.STORAGE_KEY, JSON.stringify(this._cache));
            }
        },

        _readBase() {
            try {
                const raw = GM_getValue(CONFIG.HISTORY_BASE_KEY, null);
                if (!raw) return null;
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? new Set(parsed.filter(key => typeof key === 'string')) : null;
            } catch (e) {
                Logger.warn('The history sync snapshot was unreadable and will be rebuilt on the next sync.');
                return null;
            }
        },

        _writeBase(mergedMap) {
            GM_setValue(CONFIG.HISTORY_BASE_KEY, JSON.stringify(Array.from(mergedMap.keys())));
        },

        _setDirty(isDirty) {
            const dirtyKey = `${CONFIG.UI_PREFIX}_sync_dirty`;
            if (GM_getValue(dirtyKey, false) !== isDirty) GM_setValue(dirtyKey, isDirty);
        },

        setupCrossTabSync() {
            if (typeof GM_addValueChangeListener !== 'function') return;
            GM_addValueChangeListener(CONFIG.STORAGE_KEY, (key, oldValue, newValue, remote) => {
                if (!remote) return;
                try {
                    const parsed = Utils.repairDeep(JSON.parse(newValue || '[]'));
                    this._cache = HistoryMerge.toSortedArray(HistoryMerge.toMap(parsed));
                    UI.refreshSidePanels();
                    if (UI.overlay) UI.updateSyncTimeUI();
                } catch (e) {
                    Logger.warn('Another tab updated the history but this tab could not read it. It will catch up on the next sync.');
                }
            });
        },

        setupDirtyListener() {
            if (typeof GM_addValueChangeListener === 'function') {
                GM_addValueChangeListener(`${CONFIG.UI_PREFIX}_sync_dirty`, (key, oldValue, newValue, remote) => {
                    // Only react to the flag changing in ANOTHER tab. The tab
                    // that sets the flag already triggers its own sync at the
                    // point of the edit.
                    if (remote && newValue === true && document.visibilityState === 'visible') {
                        setTimeout(() => this.saveCloud().catch(e => Logger.warn(`History sync did not finish: ${e.message}`)), 200);
                    }
                });
            }

            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible' && GM_getValue(`${CONFIG.UI_PREFIX}_sync_dirty`, false)) {
                    setTimeout(() => this.saveCloud().catch(e => Logger.warn(`History sync did not finish: ${e.message}`)), 200);
                }
            });
        },

        clean() {
            const cutoffDate = Date.now() - (CONFIG.HISTORY_MAX_DAYS * 24 * 60 * 60 * 1000);
            const initialLength = this._cache.length;

            this._cache = this._cache.filter(item => item.t >= cutoffDate);
            if (this._cache.length !== initialLength) {
                this._saveLocalDebounced();
            }
            return this._cache;
        },

        _scheduleQuietPush() {
            const activityKey = `${CONFIG.STORAGE_PREFIX}_last_save_activity`;
            GM_setValue(activityKey, Date.now());

            if (this._quietPushTimer) clearTimeout(this._quietPushTimer);

            const checkQuiet = () => {
                this._quietPushTimer = null;
                const lastActivity = GM_getValue(activityKey, 0);
                const elapsed = Date.now() - lastActivity;

                if (elapsed >= CONFIG.CLOUD_SAVE_QUIET_WINDOW_MS) {
                    this.saveCloud().catch(e => Logger.warn(`History sync did not finish: ${e.message}`));
                } else {
                    this._quietPushTimer = setTimeout(checkQuiet, CONFIG.CLOUD_SAVE_QUIET_WINDOW_MS - elapsed);
                }
            };

            this._quietPushTimer = setTimeout(checkQuiet, CONFIG.CLOUD_SAVE_QUIET_WINDOW_MS);
        },

        // Also forgets the sync snapshot, so the next sync adopts the cloud
        // copy as-is instead of treating this device's missing rows as
        // deletions. This is how a device accepts a big cloud-side change.
        clearLocalHistory() {
            this._cache = [];
            GM_setValue(CONFIG.STORAGE_KEY, '[]');
            GM_deleteValue(CONFIG.HISTORY_BASE_KEY);
            this._setDirty(false);
            this.fetchCloudBackground(true).catch(e => Logger.warn(`History sync did not finish: ${e.message}`));
        },

        // ── Cloud sync ───────────────────────────────────────────────
        // Every sync is pull -> merge -> (push if anything differs), so a
        // device can never overwrite another device's saves or a manual
        // edit of history.json. The push carries the version it was merged
        // against; if the cloud copy changed in the meantime the worker
        // rejects it and the whole cycle runs again on fresh data.
        async fetchCloudBackground(force = false) {
            if (!CloudAPI.isValid() || CloudAPI.isRateLimited()) return;
            if (!force && Date.now() - this._lastCloudFetch < CONFIG.CLOUD_HISTORY_THROTTLE_MS) return;
            this._lastCloudFetch = Date.now();
            try {
                await this._sync();
            } catch (e) {
                if (force) throw e;
            }
        },

        async saveCloud() {
            if (!CloudAPI.isValid() || CloudAPI.isRateLimited()) return 'skipped';
            await this._sync();
            return 'synced';
        },

        // Overlapping requests share one run. A request that arrives while
        // a run is in flight asks for one more pass, because the run may
        // already have read the local history before the new edit landed.
        _sync() {
            if (this._syncInFlight) {
                this._syncRerunRequested = true;
                return this._syncInFlight;
            }
            this._syncInFlight = this._runSyncPasses().finally(() => {
                this._syncInFlight = null;
            });
            return this._syncInFlight;
        },

        async _runSyncPasses() {
            let passes = 0;
            try {
                do {
                    this._syncRerunRequested = false;
                    passes++;
                    await this._syncOnce();
                } while (this._syncRerunRequested && passes < CONFIG.HISTORY_SYNC_MAX_PASSES);
                this._lastSyncError = '';
            } catch (e) {
                if (e.message !== this._lastSyncError) Logger.warn(`History sync did not finish: ${e.message}`);
                this._lastSyncError = e.message;
                throw e;
            }
        },

        async _syncOnce() {
            for (let attempt = 0; attempt <= CONFIG.HISTORY_SYNC_MAX_CONFLICT_RETRIES; attempt++) {
                const cloud = await CloudAPI.fetchVersioned(CONFIG.GITHUB_HISTORY_PATH);
                const cloudMap = HistoryMerge.toMap(cloud.data);
                const cloudFileMissing = cloud.data === null;

                if (!cloudFileMissing && (!Array.isArray(cloud.data) || (cloud.data.length > 0 && cloudMap.size === 0))) {
                    throw new Error('The cloud history file is not in the expected format, so sync was skipped to protect your data.');
                }

                const plan = await this._planMerge(cloudMap, cloudFileMissing);
                if (plan.blockedReason) throw new Error(plan.blockedReason);

                if (plan.needsPush) {
                    try {
                        await CloudAPI.put(CONFIG.GITHUB_HISTORY_PATH, HistoryMerge.toSortedArray(plan.merged), cloud.version);
                    } catch (e) {
                        if (e && e.isConflict) {
                            Logger.info('Cloud history changed while syncing — merging again with the newer copy.');
                            continue;
                        }
                        this._setDirty(true);
                        throw e;
                    }
                }

                await this._commitMerge(plan);
                GM_setValue(`${CONFIG.UI_PREFIX}_last_sync_time`, Date.now());
                if (UI.overlay) UI.updateSyncTimeUI();
                return;
            }

            this._setDirty(true);
            throw new Error('The cloud history kept changing while syncing. It will retry automatically.');
        },

        // Reads local + base and merges them with the cloud copy, under the
        // cross-tab lock so no other tab edits the history mid-read.
        async _planMerge(cloudMap, cloudFileMissing) {
            let plan = null;
            await this._queueTask(() => HistoryLock.withLock(async () => {
                const localMap = HistoryMerge.toMap(this._readFreshStorage());
                // A missing cloud file is not "everything was deleted".
                const baseKeys = cloudFileMissing ? null : this._readBase();
                const merged = HistoryMerge.merge(localMap, cloudMap, baseKeys);

                plan = {
                    localMap,
                    baseKeys,
                    merged,
                    blockedReason: this._massRemovalReason(localMap, cloudMap, merged),
                    needsPush: cloudFileMissing ? merged.size > 0 : !HistoryMerge.sameKeys(merged, cloudMap)
                };
            }));
            if (!plan) throw new Error('Could not read the history saved on this device.');
            return plan;
        },

        // Circuit breaker: a truncated cloud file or a wiped local store
        // would otherwise look like "delete almost everything" and spread.
        _massRemovalReason(localMap, cloudMap, merged) {
            const isMass = (removed, total) =>
                removed >= CONFIG.HISTORY_SYNC_MASS_REMOVAL_MIN &&
                total > 0 && removed / total >= CONFIG.HISTORY_SYNC_MASS_REMOVAL_RATIO;
            const advice = 'If this is intended, edit history.json on GitHub and press "Clear Local History" in Settings on each device.';

            const removedHere = HistoryMerge.countMissing(localMap, merged);
            if (isMass(removedHere, localMap.size)) {
                return `Sync paused to protect your data: the cloud copy would remove ${removedHere} of ${localMap.size} history entries from this device. ${advice}`;
            }
            const removedFromCloud = HistoryMerge.countMissing(cloudMap, merged);
            if (isMass(removedFromCloud, cloudMap.size)) {
                return `Sync paused to protect your data: this device would remove ${removedFromCloud} of ${cloudMap.size} history entries from the cloud. ${advice}`;
            }
            return '';
        },

        // Applies the merge result locally and records it as the new base.
        // Edits made on this device while the network call was running are
        // layered back on top, then synced by one more pass.
        async _commitMerge(plan) {
            let hasPendingLocalChanges = false;
            await this._queueTask(() => HistoryLock.withLock(async () => {
                const currentMap = HistoryMerge.toMap(this._readFreshStorage());
                const finalMap = new Map(plan.merged);
                plan.localMap.forEach((entry, key) => {
                    if (!currentMap.has(key)) finalMap.delete(key);
                });
                currentMap.forEach((entry, key) => {
                    if (!plan.localMap.has(key)) finalMap.set(key, entry);
                });

                const storageChanged = !HistoryMerge.sameKeys(finalMap, currentMap);
                const viewIsStale = !this._cache || this._cache.length !== finalMap.size;
                this._cache = HistoryMerge.toSortedArray(finalMap);
                if (storageChanged) GM_setValue(CONFIG.STORAGE_KEY, JSON.stringify(this._cache));
                if (storageChanged || viewIsStale) UI.refreshSidePanels();

                if (!HistoryMerge.sameKeysAsSet(plan.baseKeys, plan.merged)) this._writeBase(plan.merged);

                hasPendingLocalChanges = !HistoryMerge.sameKeys(finalMap, plan.merged);
                this._setDirty(hasPendingLocalChanges);
            }));
            if (hasPendingLocalChanges) this._syncRerunRequested = true;
        },

        // ── Local edits ──────────────────────────────────────────────
        // Guards against the same click/event accidentally firing a record
        // call twice in immediate succession (e.g. a duplicate onload/onerror
        // callback for one download). Deliberately narrow — CONFIG.
        // DUPLICATE_SAVE_GUARD_MS is a couple of seconds, so it can never
        // suppress two genuine, separately-triggered saves of the same idol
        // done minutes or hours apart.
        _isDuplicateSaveAttempt(entry) {
            const guardWindow = CONFIG.DUPLICATE_SAVE_GUARD_MS;
            return this._cache.some(existing =>
                existing.g === entry.g &&
                existing.n === entry.n &&
                Math.abs(existing.t - entry.t) < guardWindow
            );
        },

        // Both record* entry points funnel through this so a save can never
        // interleave with a concurrent sync on this device (see
        // _queueTask/HistoryLock). The fresh read inside the lock means a
        // save can never be lost just because another tab wrote last.
        _appendHistoryEntries(entries, { allowRepeats = false } = {}) {
            return this._queueTask(() => HistoryLock.withLock(async () => {
                this.syncFromStorage();
                const knownKeys = new Set(this._cache.map(item => HistoryMerge.keyOf(item)));
                const newEntries = entries.filter(entry => {
                    if ((!allowRepeats && this._isDuplicateSaveAttempt(entry)) || knownKeys.has(HistoryMerge.keyOf(entry))) {
                        Logger.warn(`Rejected duplicate save attempt for ${entry.n} (${entry.g}) — same item recorded within the last ${CONFIG.DUPLICATE_SAVE_GUARD_MS}ms.`);
                        return false;
                    }
                    return true;
                });
                if (newEntries.length === 0) return;

                this._cache = this._cache.concat(newEntries);
                this.clean();
                GM_setValue(CONFIG.STORAGE_KEY, JSON.stringify(this._cache));
                this._setDirty(true);

                UI.refreshSidePanels();
                UI.refreshDatabaseView();
            }));
        },

        // One ZIP holds many real files, so the double-fire guard is skipped.
        // Each file gets its own millisecond (members of one file share it),
        // otherwise sync would merge same-member files into one row.
        async recordZipSuccess(picksPerFile) {
            const start = Date.now() - picksPerFile.length;
            const entries = picksPerFile.flatMap((picks, i) => picks.map(p => ({ g: p.g, n: p.n, t: start + i })));
            if (!entries.length) return;
            await this._appendHistoryEntries(entries, { allowRepeats: true });
            this.saveCloud().catch(e => Logger.warn(`Post-ZIP cloud sync failed: ${e.message}`));
        },

        recordSuccess(group, name) {
            if (!group || !name) return;
            this._appendHistoryEntries([{ g: group, n: name, t: Date.now() }])
                .then(() => setTimeout(() => this.saveCloud().catch(e => Logger.warn(`Post-save cloud sync failed: ${e.message}`)), 200))
                .catch(e => Logger.error('Local history write failed', e));
        },

        recordBatchSuccess(cartArray) {
            if (!cartArray || cartArray.length === 0) return;
            const now = Date.now();
            const entries = cartArray.map(item => ({ g: item.g, n: item.n, t: now }));
            this._appendHistoryEntries(entries)
                .then(() => setTimeout(() => this.saveCloud().catch(e => Logger.warn(`Post-batch-save cloud sync failed: ${e.message}`)), 200))
                .catch(e => Logger.error('Local batch history write failed', e));
        },

        // Renames rewrite rows in place; to the merge that is "old row
        // deleted + new row added", which is exactly what other devices
        // need to hear about.
        renameGroupHistory(oldName, newName) {
            ZipQueue.rename(oldName, null, newName);
            this._queueTask(() => HistoryLock.withLock(async () => {
                this.syncFromStorage();
                let changed = false;
                this._cache.forEach(item => {
                    if (item.g === oldName) {
                        item.g = newName;
                        changed = true;
                    }
                });

                if (changed) {
                    GM_setValue(CONFIG.STORAGE_KEY, JSON.stringify(this._cache));
                    this._setDirty(true);
                    this._scheduleQuietPush();
                    UI.refreshSidePanels();
                }
            }));
        },

        renameMemberHistory(groupName, oldName, newName) {
            ZipQueue.rename(groupName, oldName, newName);
            this._queueTask(() => HistoryLock.withLock(async () => {
                this.syncFromStorage();
                let changed = false;
                this._cache.forEach(item => {
                    if (item.g === groupName && item.n === oldName) {
                        item.n = newName;
                        changed = true;
                    }
                });

                if (changed) {
                    GM_setValue(CONFIG.STORAGE_KEY, JSON.stringify(this._cache));
                    this._setDirty(true);
                    this._scheduleQuietPush();
                    UI.refreshSidePanels();
                }
            }));
        },

        deleteRawHistory(idsSet) {
            if (!idsSet || idsSet.size === 0) return;
            const idsClone = new Set(idsSet);
            this._queueTask(() => HistoryLock.withLock(async () => {
                this.syncFromStorage();
                const originalLength = this._cache.length;
                this._cache = this._cache.filter(item => !idsClone.has(`${item.t}-${item.g}-${item.n}`));

                if (this._cache.length !== originalLength) {
                    GM_setValue(CONFIG.STORAGE_KEY, JSON.stringify(this._cache));
                    this._setDirty(true);
                    this._scheduleQuietPush();
                    UI.refreshSidePanels();
                    if (UI.overlay) {
                        UI.showToast(`Deleted ${idsClone.size} item(s) from history.`, 'success');
                    }
                }
            }));
        },

        getRecentStats() {
            const data = [...this._cache].reverse();
            const seen = new Set();
            const result = [];
            for (const item of data) {
                const identifier = `${item.g}|${item.n}`;
                if (!seen.has(identifier)) {
                    seen.add(identifier);
                    result.push(item);
                }
            }
            return result;
        },

        getRawHistory() {
            return [...this._cache].reverse();
        },

        _trendingWeight(timestampMs, nowMs) {
            const ageMs = nowMs - timestampMs;
            const scopeMs = CONFIG.TRENDING_SCOPE_DAYS * 24 * 60 * 60 * 1000;
            if (ageMs < 0 || ageMs > scopeMs) return 0;
            const HALF_LIFE_MS = CONFIG.TRENDING_HALF_LIFE_DAYS * 24 * 60 * 60 * 1000;
            return Math.pow(2, -ageMs / HALF_LIFE_MS);
        },

        // Shared by getTrendingStats/getGroupTrendingStats/getMemberScoreMap/
        // getGroupScoreMap so the decay-weighted score formula lives in one
        // place. byGroupOnly=true aggregates by group; false aggregates by
        // group+member.
        _rawFrequencies(byGroupOnly) {
            const now = Date.now();
            const frequencies = {};
            this._cache.forEach(item => {
                const weight = this._trendingWeight(item.t, now);
                if (weight === 0) return;
                const identifier = byGroupOnly ? item.g : `${item.g}|${item.n}`;
                if (!frequencies[identifier]) {
                    frequencies[identifier] = byGroupOnly
                        ? { g: item.g, count: 0, score: 0 }
                        : { g: item.g, n: item.n, count: 0, score: 0 };
                }
                frequencies[identifier].count++;
                frequencies[identifier].score += weight;
            });
            return frequencies;
        },

        getTrendingStats() {
            return Object.values(this._rawFrequencies(false))
                .filter(entry => entry.score >= CONFIG.TRENDING_MIN_SCORE)
                .sort((a, b) => b.score - a.score);
        },

        getGroupTrendingStats() {
            return Object.values(this._rawFrequencies(true))
                .filter(entry => entry.score >= CONFIG.TRENDING_MIN_SCORE)
                .sort((a, b) => b.score - a.score);
        },

        // Powers the trending-score border tint on list rows
        // (UI.renderVirtualList). Deliberately NOT filtered by
        // TRENDING_MIN_SCORE like the two methods above — a below-cutoff
        // item should just end up with a near-fully-transparent border,
        // not be missing from the map entirely.
        getMemberScoreMap() {
            const frequencies = this._rawFrequencies(false);
            const map = new Map();
            let max = 0;
            Object.entries(frequencies).forEach(([id, entry]) => {
                map.set(id, entry.score);
                if (entry.score > max) max = entry.score;
            });
            return { map, max };
        },

        getGroupScoreMap() {
            const frequencies = this._rawFrequencies(true);
            const map = new Map();
            let max = 0;
            Object.entries(frequencies).forEach(([id, entry]) => {
                map.set(id, entry.score);
                if (entry.score > max) max = entry.score;
            });
            return { map, max };
        }
    };

    // =========================================================
    // PENDING SAVE LEDGER
    // =========================================================
    // Independent of GM_download's onload ever firing. A record is written
    // the instant a save is queued and cleared only on confirmed success or
    // definitive failure (see UI.finishDownloadToast) — so a save can never
    // vanish without a trace, even if the browser silently drops a native
    // Save-As dialog or the tab closes mid-download. Anything still pending
    // at next startup could not have resolved normally and is surfaced to
    // the user via sweepStale().
    const SaveLedger = {
        _readAll() {
            try {
                const parsed = JSON.parse(GM_getValue(CONFIG.PENDING_SAVE_KEY, '{}'));
                return (parsed && typeof parsed === 'object') ? parsed : {};
            } catch (e) {
                Logger.warn('SaveLedger: corrupted pending-save table, resetting.');
                return {};
            }
        },

        _writeAll(entries) {
            try {
                GM_setValue(CONFIG.PENDING_SAVE_KEY, JSON.stringify(entries));
            } catch (e) {
                Logger.error('SaveLedger: failed to write pending-save table', e);
            }
        },

        open(displayName) {
            const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
            const entries = this._readAll();
            entries[id] = { name: displayName, time: Date.now() };
            this._writeAll(entries);
            return id;
        },

        resolve(id) {
            if (!id) return;
            const entries = this._readAll();
            if (entries[id]) {
                delete entries[id];
                this._writeAll(entries);
            }
        },

        // Called once at startup. Anything left over from a previous
        // session (crashed tab, dropped dialog, browser closed mid-save)
        // older than PENDING_SAVE_STALE_MS could not have resolved
        // normally — log it and surface it instead of letting it sit
        // invisibly forever.
        sweepStale() {
            const entries = this._readAll();
            const now = Date.now();
            const stale = [];
            let changed = false;

            Object.keys(entries).forEach(id => {
                if (now - entries[id].time > CONFIG.PENDING_SAVE_STALE_MS) {
                    stale.push(entries[id]);
                    delete entries[id];
                    changed = true;
                }
            });

            if (changed) this._writeAll(entries);
            if (stale.length > 0) {
                Logger.warn(`SaveLedger: ${stale.length} save(s) never confirmed and may be missing from history: ${stale.map(s => s.name).join(', ')}`);
                UI.notifyLostSaves(stale);
            }
        }
    };

    // =========================================================
    // SAVE QUEUE MODULE
    // =========================================================
    // Browsers only allow ONE native "Save As" dialog on screen at a
    // time. Without serialization, triggering a second save before the
    // first dialog resolves can be silently dropped by the browser —
    // no onload, no onerror, nothing. This module captures every save
    // attempt the instant it's requested and processes them strictly
    // one at a time, so a save either completes/fails visibly or is
    // still sitting in the queue — it can never just vanish.
    const SaveQueue = {
        _queue: [],
        _processing: false,
        _idCounter: 0,

        // Number of saves ahead of a newly-enqueued one (already-running
        // task counts as one). Used to show queue position in the toast.
        get pendingCount() {
            return this._queue.length + (this._processing ? 1 : 0);
        },

        // taskFn must return a Promise that settles once the save has
        // definitively succeeded or failed (never left hanging).
        enqueue(taskFn) {
            return new Promise((resolve, reject) => {
                this._queue.push({ id: ++this._idCounter, taskFn, resolve, reject });
                this._processNext();
            });
        },

        _processNext() {
            if (this._processing || this._queue.length === 0) return;
            this._processing = true;
            const job = this._queue.shift();
            this._runJob(job);
        },

        async _runJob(job) {
            let advanced = false;
            const advance = () => {
                if (advanced) return;
                advanced = true;
                this._processing = false;
                this._processNext();
            };

            // Circuit breaker: if a save never calls back (e.g. a dropped
            // native dialog the browser never resolves), don't stall every
            // save behind it forever — log it and let the queue continue.
            const stallTimer = setTimeout(() => {
                Logger.warn(`SaveQueue: save #${job.id} exceeded ${CONFIG.SAVE_QUEUE_STALL_TIMEOUT_MS}ms without resolving — assuming stalled, advancing queue.`);
                advance();
            }, CONFIG.SAVE_QUEUE_STALL_TIMEOUT_MS);

            try {
                const result = await job.taskFn();
                clearTimeout(stallTimer);
                job.resolve(result);
            } catch (e) {
                clearTimeout(stallTimer);
                Logger.error(`SaveQueue: save #${job.id} threw`, e);
                job.reject(e);
            } finally {
                clearTimeout(stallTimer);
                advance();
            }
        }
    };

    // =========================================================
    // DOWNLOADER MODULE
    // =========================================================
    const Downloader = {
        generateRandomString(len) {
            const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
            return Array.from({ length: len })
                .map(() => chars.charAt(Math.floor(Math.random() * chars.length)))
                .join('');
        },

        getExtension() {
            try {
                const url = new URL(window.location.href);
                const format = url.searchParams.get('format');
                if (format) return format.toLowerCase();
                const match = url.pathname.match(/\.([a-zA-Z0-9]+)$/);
                if (match) return match[1].toLowerCase();
                const type = document.contentType || '';
                if (type.startsWith('image/')) return type.split('/')[1].toLowerCase();
                if (type.startsWith('video/')) return type.split('/')[1].toLowerCase();
                return 'jpg';
            } catch (e) {
                return 'jpg';
            }
        },

        generateFileName(group, member, ext = this.getExtension()) {
            return CONFIG.NAMING_FORMAT
                .replace('{group}', group)
                .replace('{member}', member.toLowerCase())
                .replace('{random}', this.generateRandomString(CONFIG.RANDOM_STRING_LENGTH))
                .replace('{ext}', ext);
        },

        generateBatchFileName(cart, ext = this.getExtension()) {
            const groups = {};
            cart.forEach(item => {
                if (!groups[item.g]) groups[item.g] = [];
                groups[item.g].push(item.n.toLowerCase());
            });
            const groupNames = Object.keys(groups);
            let baseName = "";

            if (groupNames.length === 1) {
                const g = groupNames[0];
                const members = groups[g].join('-');
                baseName = `${g}-${members}`;
            } else {
                const parts = groupNames.map(g => {
                    const members = groups[g].join('-');
                    return `${g}-${members}`;
                });
                baseName = parts.join('_');
            }

            const rand = this.generateRandomString(CONFIG.RANDOM_STRING_LENGTH);
            baseName = baseName.replace(/[\\/:*?"<>|]/g, '');
            return `${baseName}-${rand}.${ext}`;
        },

        // Directory mode has no media to save (the page is not a media file),
        // and "saving" the page's own address would download junk. The save
        // buttons are hidden there, but their keyboard shortcuts still reach
        // these methods, so every one of them stops here first.
        _isSaveBlocked() {
            if (!UI.isBrowseOnly) return false;
            UI.showToast('Directory mode: there is nothing to save here.', 'info');
            return true;
        },

        executeStandardSave() {
            if (this._isSaveBlocked()) return;
            const url = window.location.href;
            const originalName = url.substring(url.lastIndexOf('/') + 1).split(/[?#]/)[0] || 'download';
            UI.closeMenu();
            this.triggerDownload(url, originalName, null, null, true, true, null);
        },

        executeCustomSave(customName, cart = null, onSuccess = null) {
            if (this._isSaveBlocked()) return;
            const ext = this.getExtension();
            const safeName = customName.replace(/[\\/:*?"<>|]/g, '_').trim();
            const fileName = CONFIG.CUSTOM_NAMING_FORMAT
                .replace('{custom}', safeName)
                .replace('{random}', this.generateRandomString(CONFIG.RANDOM_STRING_LENGTH))
                .replace('{ext}', ext);
            UI.closeMenu();

            let skipCloudSync = true;
            if (cart && cart.length > 0) skipCloudSync = false;
            this.triggerDownload(window.location.href, fileName, null, null, true, skipCloudSync, cart, onSuccess);
        },

        executeIdolSave(group, name) {
            if (this._isSaveBlocked()) return;
            const fileName = this.generateFileName(group, name);
            UI.closeMenu();
            this.triggerDownload(window.location.href, fileName, group, name, CONFIG.PROMPT_ON_IDOL_SAVE, false, null);
        },

        executeBatchSave(cart) {
            if (this._isSaveBlocked()) return;
            if (!cart || cart.length === 0) return;
            const fileName = this.generateBatchFileName(cart);
            this._lastBatchName = fileName;
            UI.closeMenu();
            this.triggerDownload(window.location.href, fileName, null, null, CONFIG.PROMPT_ON_IDOL_SAVE, false, cart);
        },

        // Public entry point. Every save (Standard, Custom, idol, batch)
        // funnels through here, and every one of them is routed through
        // SaveQueue — browsers only allow one native "Save As" dialog at a
        // time, so overlapping triggers are serialized instead of raced.
        // The toast is created immediately, so the click is visibly
        // acknowledged even while queued behind an earlier save.
        triggerDownload(url, name, groupContext, nameContext, promptUser = true, skipCloudSync = false, cartContext = null, onSuccess = null) {
            if (ZipQueue.editingId) {
                const edited = cartContext && cartContext.length > 0 ? cartContext
                    : (groupContext && nameContext ? [{ g: groupContext, n: nameContext }] : []);
                const onScreen = url.substring(url.lastIndexOf('/') + 1).split(/[?#]/)[0] || 'download';
                ZipQueue.applyEdit({ name, picks: edited, isStandard: !edited.length && name === onScreen });
                if (typeof onSuccess === 'function') onSuccess();
                return;
            }
            if (ZipQueue.isOn()) {
                const picks = cartContext && cartContext.length > 0 ? cartContext
                    : (groupContext && nameContext ? [{ g: groupContext, n: nameContext }] : []);
                // Only idol and batch names can be rebuilt after a rename.
                const custom = !groupContext && !(cartContext && name === this._lastBatchName);
                ZipQueue.add({ url, name, picks, custom }).then(added => {
                    if (!added) return;
                    if (typeof onSuccess === 'function') onSuccess();
                    UI.startAutoCloseSequence(false, 'Queued for ZIP!');
                });
                return;
            }
            const displayFileName = name.includes('/') ? name.substring(name.lastIndexOf('/') + 1) : name;
            const toastObj = UI.createDownloadToast(displayFileName);
            const queuePosition = SaveQueue.pendingCount;

            if (toastObj && queuePosition > 0) {
                UI.updateDownloadToast(toastObj, 0, 0, `Queued — ${queuePosition} save(s) ahead...`);
            }

            // Ledger entry is opened the instant the save is requested —
            // before the queue, before any dialog. It's only ever cleared
            // by UI.finishDownloadToast, so it survives regardless of which
            // internal path (GM_download, fallback XHR, local buffer) the
            // save eventually takes. Without a toast there's no reliable
            // completion signal to key off of, so ledger tracking is
            // skipped for that edge case (see the no-toast branch below).
            if (toastObj) {
                toastObj.ledgerId = SaveLedger.open(displayFileName);
            }

            const settle = { resolve: null };
            if (toastObj) {
                toastObj.onSettle = () => { if (settle.resolve) settle.resolve(); };
            }

            SaveQueue.enqueue(() => new Promise((resolve) => {
                settle.resolve = resolve;

                if (toastObj && queuePosition > 0) {
                    UI.updateDownloadToast(toastObj, 0, 0, 'Initializing stream...');
                }

                this._runDownload(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);

                // No toast means no reliable completion signal to key off
                // of (toastContainer missing). Fall back to a short delay
                // so the queue isn't blocked indefinitely; SaveQueue's
                // stall-timeout circuit breaker remains the ultimate
                // safety net regardless.
                if (!toastObj) setTimeout(resolve, 500);
            })).catch(e => Logger.error('SaveQueue: unhandled download task error', e));
        },

        _runDownload(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess = null) {
            if (url.startsWith('file://')) {
                this.bufferLocalFile(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
                return;
            }

            let isSafeImage = false;
            try {
                isSafeImage = !!new URL(url).pathname.match(/\.(jpg|jpeg|png|webp|avif|gif)$/i);
            } catch (e) {}

            if (isSafeImage && typeof GM_download === 'function') {
                this._executeGMDownload(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
            } else {
                this.fallbackDownload(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
            }
        },

        bufferLocalFile(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess = null) {
            Logger.info('Buffering local file to bypass browser name enforcement...');
            UI.updateDownloadToast(toastObj, 0, 0, 'Buffering local file into memory...');

            const ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase();
            const staticImages = ['jpg', 'jpeg', 'png', 'webp'];

            if (staticImages.includes(ext)) {
                const imgNode = document.querySelector('img');
                if (imgNode && imgNode.complete) {
                    try {
                        const canvas = document.createElement('canvas');
                        canvas.width = imgNode.naturalWidth;
                        canvas.height = imgNode.naturalHeight;
                        canvas.getContext('2d').drawImage(imgNode, 0, 0);

                        let mimeType = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
                        canvas.toBlob((blob) => {
                            if (blob) {
                                this._saveBlob(blob, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
                            } else {
                                this._bufferViaNetwork(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
                            }
                        }, mimeType, 1.0);
                        return;
                    } catch (e) {
                        Logger.warn("Canvas fallback failed, routing to network buffer.");
                    }
                }
            }

            this._bufferViaNetwork(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
        },

        async _bufferViaNetwork(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess = null) {
            try {
                const res = await fetch(url);
                if (res.ok) {
                    const blob = await res.blob();
                    this._saveBlob(blob, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
                    return;
                }
            } catch (e) {}

            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url: url,
                    responseType: 'blob',
                    timeout: 30000,
                    onload: (res) => {
                        if (res.status >= 200 && res.status < 300 || res.status === 0) {
                            this._saveBlob(res.response, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
                        } else {
                            UI.finishDownloadToast(toastObj, 'error', 'Failed to read local file.');
                        }
                    },
                    onerror: (err) => {
                        Logger.error('Local buffer failed', err);
                        UI.finishDownloadToast(toastObj, 'error', 'Enable "Allow local files" in TM Security Settings');
                    },
                    ontimeout: () => {
                        UI.finishDownloadToast(toastObj, 'error', 'Local buffer request timed out.');
                    }
                });
            } else {
                UI.finishDownloadToast(toastObj, 'error', 'Missing TM network engine.');
            }
        },

        _saveBlob(blob, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess = null) {
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = name.substring(name.lastIndexOf('/') + 1);
            a.click();

            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
            if (cartContext && cartContext.length > 0) Storage.recordBatchSuccess(cartContext);
            else if (groupContext && nameContext) Storage.recordSuccess(groupContext, nameContext);

            if (typeof onSuccess === 'function') onSuccess();

            UI.finishDownloadToast(toastObj, 'success', 'Saved Successfully!');
            UI.startAutoCloseSequence(skipCloudSync);
        },

        // A prompted save (saveAs: true) pops the browser's native "Save
        // As" dialog, and browsers only allow ONE such dialog on screen at
        // a time across the ENTIRE browser — not per tab. DialogBroker
        // serializes that specific slot across every open tab so a second
        // tab's dialog is never silently dropped by the browser. Unprompted
        // saves never open a dialog, so they skip the broker entirely — no
        // reason to serialize what was never going to conflict.
        // Note: this only covers GM_download's own saveAs behavior. The
        // anchor-click fallback path (fallbackDownload/_saveBlob) can still
        // trigger the browser's own "ask where to save" prompt if the user
        // has that setting enabled — that prompt isn't exposed to userscripts
        // at all, so it can't be brokered the same way. SaveLedger still
        // catches that case: an unconfirmed save is surfaced on next
        // startup rather than silently lost.
        _executeGMDownload(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess = null) {
            const runDownload = () => new Promise((resolveDialogSlot) => {
                let hasStarted = false;
                let slotReleased = false;
                const releaseSlot = () => {
                    if (slotReleased) return;
                    slotReleased = true;
                    resolveDialogSlot();
                };

                if (promptUser) {
                    UI.updateDownloadToast(toastObj, 0, 0, 'Opening save dialog...');
                }

                GM_download({
                    url: url,
                    name: name,
                    saveAs: promptUser,
                    onprogress: (e) => {
                        hasStarted = true;
                        UI.updateDownloadToast(toastObj, e.loaded, e.total);
                    },
                    onload: () => {
                        hasStarted = true;
                        if (cartContext && cartContext.length > 0) Storage.recordBatchSuccess(cartContext);
                        else if (groupContext && nameContext) Storage.recordSuccess(groupContext, nameContext);

                        if (typeof onSuccess === 'function') onSuccess();

                        UI.finishDownloadToast(toastObj, 'success', 'Saved Successfully!');
                        UI.startAutoCloseSequence(skipCloudSync);
                        releaseSlot();
                    },
                    onerror: () => {
                        if (hasStarted) {
                            UI.finishDownloadToast(toastObj, 'error', 'Download interrupted or blocked.');
                            releaseSlot();
                        } else {
                            UI.updateDownloadToast(toastObj, 0, 0, 'GM Engine blocked, triggering fallback override...');
                            // Free the dialog slot for other tabs BEFORE
                            // handing off — the fallback path doesn't use
                            // GM_download's saveAs, so it doesn't need it.
                            releaseSlot();
                            this.fallbackDownload(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
                        }
                    },
                    ontimeout: () => {
                        UI.finishDownloadToast(toastObj, 'error', 'Download timed out.');
                        releaseSlot();
                    }
                });
            });

            if (promptUser) {
                DialogBroker.withLock(runDownload).catch(e => Logger.error('DialogBroker: unexpected failure', e));
            } else {
                runDownload();
            }
        },

        fallbackDownload(url, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess = null) {
            Logger.info('Using generic XHR fallback download method...');
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url: url,
                    responseType: 'blob',
                    timeout: 30000,
                    onprogress: (e) => {
                        UI.updateDownloadToast(toastObj, e.loaded, e.total);
                    },
                    onload: (res) => {
                        if (res.status >= 200 && res.status < 300) {
                            this._saveBlob(res.response, name, groupContext, nameContext, toastObj, promptUser, skipCloudSync, cartContext, onSuccess);
                        } else {
                            UI.finishDownloadToast(toastObj, 'error', `HTTP ${res.status}`);
                        }
                    },
                    onerror: (err) => {
                        Logger.error('Fallback download failed', err);
                        UI.finishDownloadToast(toastObj, 'error', 'Network failure.');
                    },
                    ontimeout: () => {
                        UI.finishDownloadToast(toastObj, 'error', 'Download request timed out.');
                    }
                });
            } else {
                UI.finishDownloadToast(toastObj, 'error', 'Missing browser download API.');
                window.open(url, '_blank');
            }
        }
    };

    // =========================================================
    // ZIP ARCHIVE WRITER (store only: media is already compressed)
    // =========================================================
    const ZipWriter = {
        _table: null,

        _crc32(bytes) {
            if (!this._table) {
                this._table = new Uint32Array(256);
                for (let i = 0; i < 256; i++) {
                    let c = i;
                    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
                    this._table[i] = c >>> 0;
                }
            }
            let crc = 0xFFFFFFFF;
            for (let i = 0; i < bytes.length; i++) crc = this._table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
            return (crc ^ 0xFFFFFFFF) >>> 0;
        },

        _record(size, fields) {
            const view = new DataView(new ArrayBuffer(size));
            let offset = 0;
            fields.forEach(([width, value]) => {
                if (width === 2) view.setUint16(offset, value, true);
                else view.setUint32(offset, value, true);
                offset += width;
            });
            return new Uint8Array(view.buffer);
        },

        // files: [{ name, blob }] with unique names, under 4 GB in total.
        async build(files) {
            const now = new Date();
            const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
            const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
            const UTF8_FLAG = 0x0800;
            const parts = [];
            const directory = [];
            let offset = 0;

            for (const file of files) {
                const name = new TextEncoder().encode(file.name);
                const crc = this._crc32(new Uint8Array(await file.blob.arrayBuffer()));
                const size = file.blob.size;
                const shared = [[2, 20], [2, UTF8_FLAG], [2, 0], [2, time], [2, date], [4, crc], [4, size], [4, size], [2, name.length], [2, 0]];

                parts.push(this._record(30, [[4, 0x04034b50], ...shared]), name, file.blob);
                directory.push(this._record(46, [[4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
                offset += 30 + name.length + size;
            }

            const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
            const end = this._record(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, directorySize], [4, offset], [2, 0]]);
            return new Blob([...parts, ...directory, end], { type: 'application/zip' });
        }
    };

    // =========================================================
    // ZIP QUEUE (shared by every tab through userscript storage)
    // =========================================================
    const ZipQueueLock = createTicketLock(CONFIG.ZIP_TICKET_KEY, 'ZipQueueLock');

    const ZipQueue = {
        _chain: Promise.resolve(),
        editingId: null,

        list() {
            const raw = GM_getValue(CONFIG.ZIP_QUEUE_KEY, '[]');
            try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed.filter(i => i && i.id && i.url && i.name && Array.isArray(i.picks));
                throw new Error('not a list');
            } catch (e) {
                // Keep a copy before anything can overwrite it.
                GM_setValue(`${CONFIG.ZIP_QUEUE_KEY}_backup`, raw);
                Logger.error('ZipQueue: unreadable queue, a backup copy was kept', e);
                return [];
            }
        },

        isOn() {
            return GM_getValue(CONFIG.ZIP_MODE_KEY, false) === true;
        },

        toggle() {
            GM_setValue(CONFIG.ZIP_MODE_KEY, !this.isOn());
            ZipDock.onModeChange();
        },

        // Every change to shared state is serialized, both inside this tab
        // and across tabs, so two quick adds cannot overwrite each other.
        _locked(task) {
            const run = this._chain.then(() => ZipQueueLock.withLock(async () => task()));
            this._chain = run.catch(() => {});
            return run;
        },

        _update(change) {
            return this._locked(() => {
                const next = change(this.list());
                GM_setValue(CONFIG.ZIP_QUEUE_KEY, JSON.stringify(next));
                ZipDock.refresh();
            });
        },

        // The same Facebook file can carry different query tokens per visit.
        _identity(url) {
            try {
                const parsed = new URL(url);
                return `${parsed.origin}${parsed.pathname}`;
            } catch (e) {
                return url;
            }
        },

        async add({ url, name, picks, custom }) {
            if (!/^https?:/i.test(url)) {
                UI.showToast('This file cannot be queued. Turn ZIP mode off and save it normally.', 'error');
                return false;
            }
            const item = {
                id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
                url,
                name: name.substring(name.lastIndexOf('/') + 1),
                picks: picks.map(p => ({ g: p.g, n: p.n })),
                custom,
                at: Date.now()
            };
            let duplicate = false;
            try {
                await this._update(items => {
                    duplicate = items.some(i => this._identity(i.url) === this._identity(url));
                    return duplicate ? items : items.concat(item);
                });
            } catch (e) {
                Logger.error('ZipQueue: could not add file', e);
                UI.showToast('Could not add to the ZIP queue. Please try again.', 'error');
                return false;
            }
            if (duplicate) {
                UI.showToast('Already in the ZIP queue. Remove it there to change the pick.', 'info');
                return false;
            }
            UI.showToast(`Added to ZIP queue (${this.list().length}).`, 'success');
            return true;
        },

        // Opens the picker for one queued file. The next pick replaces its
        // members instead of saving the file on screen.
        async startEdit(id) {
            const item = this.list().find(i => i.id === id);
            if (!item || ZipJob.running) return;
            if (UI.overlay) UI.closeMenu();
            if (UI.overlay) return; // the person kept unsaved settings open
            await UI.showMenu();
            this.editingId = id;
            ZipDock._open = false;
            if (item.picks.length > 1 && UI.multiSelectBtn) {
                UI.multiSelectBtn.onclick();
                UI.cart = item.picks.map(p => ({ g: p.g, n: p.n }));
                UI.renderCart();
            }
            ZipDock.refresh();
        },

        cancelEdit() {
            this.editingId = null;
            ZipDock._open = true;
            ZipDock.refresh();
        },

        async applyEdit({ name, picks, isStandard }) {
            const id = this.editingId;
            this.editingId = null;
            ZipDock._open = true;
            let found = false;
            try {
                await this._update(items => items.map(item => {
                    if (item.id !== id) return item;
                    found = true;
                    // The new name keeps the queued file's own type.
                    const ext = item.name.substring(item.name.lastIndexOf('.') + 1);
                    let next;
                    if (picks.length === 1) next = Downloader.generateFileName(picks[0].g, picks[0].n, ext);
                    else if (picks.length > 1) next = Downloader.generateBatchFileName(picks, ext);
                    else if (isStandard) next = new URL(item.url).pathname.split('/').pop() || item.name;
                    else next = name.replace(/\.[^.]*$/, `.${ext}`);
                    const custom = !isStandard && name !== Downloader._lastBatchName && picks.length === 0;
                    return { ...item, name: next, picks: picks.map(p => ({ g: p.g, n: p.n })), custom: custom || isStandard, at: Date.now() };
                }));
                UI.showToast(found ? 'Queue item updated.' : 'That file is no longer in the queue.', found ? 'success' : 'error');
            } catch (e) {
                Logger.error('ZipQueue: edit failed', e);
                UI.showToast('Could not update the queue item.', 'error');
            }
        },

        // 5. Queued picks join the floating button's recent list right away.
        quickPicks(history) {
            const queued = this.isOn()
                ? this.list().sort((x, y) => (y.at || 0) - (x.at || 0)).flatMap(i => i.picks)
                : [];
            const seen = new Set();
            return queued.concat(history).filter(p => {
                const key = `${p.g}|${p.n}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
        },

        remove(ids) {
            return this._update(items => items.filter(i => !ids.includes(i.id)));
        },

        // Keeps queued picks and filenames in step with database renames.
        rename(groupName, oldName, newName) {
            const isGroup = oldName === null;
            return this._update(items => items.map(item => {
                let changed = false;
                const picks = item.picks.map(p => {
                    if (p.g !== groupName || (!isGroup && p.n !== oldName)) return p;
                    changed = true;
                    return isGroup ? { g: newName, n: p.n } : { g: p.g, n: newName };
                });
                if (!changed) return item;
                if (item.custom) return { ...item, picks };
                const ext = item.name.substring(item.name.lastIndexOf('.') + 1);
                const name = picks.length === 1
                    ? Downloader.generateFileName(picks[0].g, picks[0].n, ext)
                    : Downloader.generateBatchFileName(picks, ext);
                return { ...item, picks, name };
            })).catch(e => Logger.error('ZipQueue: rename failed', e));
        }
    };

    // =========================================================
    // ZIP JOB (fetch, pack, save, then record history)
    // =========================================================
    const ZipJob = {
        running: false,
        status: '',
        _token: null,
        _heartbeat: null,

        async _claim() {
            const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
            let claimed = false;
            await ZipQueue._locked(() => {
                const held = GM_getValue(CONFIG.ZIP_JOB_KEY, null);
                if (held && Date.now() - held.time < CONFIG.ZIP_JOB_STALE_MS) return;
                GM_setValue(CONFIG.ZIP_JOB_KEY, { token, time: Date.now() });
                claimed = true;
            });
            if (!claimed) return false;
            this._token = token;
            this._heartbeat = setInterval(() => GM_setValue(CONFIG.ZIP_JOB_KEY, { token, time: Date.now() }), 2000);
            return true;
        },

        _release() {
            clearInterval(this._heartbeat);
            const held = GM_getValue(CONFIG.ZIP_JOB_KEY, null);
            if (held && held.token === this._token) GM_deleteValue(CONFIG.ZIP_JOB_KEY);
        },

        _setStatus(text) {
            this.status = text;
            ZipDock.refresh();
        },

        _fetchOnce(url) {
            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url,
                    responseType: 'blob',
                    timeout: CONFIG.ZIP_FETCH_TIMEOUT_MS,
                    onload: (res) => {
                        const blob = res.response;
                        if (res.status < 200 || res.status >= 300) reject(new Error(`HTTP ${res.status}`));
                        // Expired links can answer with an error page.
                        else if (!blob || !blob.size || /^(text\/|application\/(json|xml))/i.test(blob.type)) reject(new Error('Not a media file'));
                        else resolve(blob);
                    },
                    onerror: () => reject(new Error('Network failure')),
                    ontimeout: () => reject(new Error('Timed out'))
                });
            });
        },

        async _fetch(url) {
            for (let attempt = 1; ; attempt++) {
                try {
                    return await this._fetchOnce(url);
                } catch (e) {
                    if (attempt >= CONFIG.ZIP_FETCH_ATTEMPTS) throw e;
                    await new Promise(resolve => setTimeout(resolve, 800 * attempt));
                }
            }
        },

        _uniqueName(name, used) {
            const dot = name.lastIndexOf('.');
            let candidate = name;
            for (let i = 2; used.has(candidate.toLowerCase()); i++) {
                candidate = `${name.slice(0, dot)}-${i}${name.slice(dot)}`;
            }
            used.add(candidate.toLowerCase());
            return candidate;
        },

        _anchorSave(blobUrl, name) {
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = name;
            a.click();
        },

        _gmSave(blob, name) {
            return DialogBroker.withLock(() => new Promise(resolve => {
                try {
                    GM_download({
                        url: blob,
                        name,
                        saveAs: true,
                        onload: () => resolve({ ok: true }),
                        onerror: (e) => resolve({ ok: false, reason: (e && e.error) || 'unknown' })
                    });
                } catch (e) {
                    resolve({ ok: false, reason: e.message });
                }
            }));
        },

        // True only when the file is known (or confirmed) to be saved.
        async _save(blob, name) {
            this._setStatus('Waiting for the save window...');
            const result = await this._gmSave(blob, name);
            if (result.ok) return true;

            Logger.warn(`ZipJob: save not completed (${result.reason})`);
            const retry = await ZipDock.ask(`The ZIP was not saved (${result.reason}).`, 'Try browser download', 'Keep in queue');
            if (!retry) return false;

            const blobUrl = URL.createObjectURL(blob);
            this._anchorSave(blobUrl, name);
            const saved = await ZipDock.ask('Did the ZIP finish saving?', 'Yes, it saved', 'No, keep queue');
            setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
            return saved;
        },

        async run() {
            if (this.running) return;
            this.running = true;
            const warnOnClose = (e) => { e.preventDefault(); e.returnValue = ''; };
            const releaseOnExit = () => this._release();
            let claimed = false;
            try {
                claimed = await this._claim();
                if (!claimed) {
                    this._setStatus('Another tab is already building a ZIP.');
                    return;
                }
                window.addEventListener('beforeunload', warnOnClose);
                window.addEventListener('pagehide', releaseOnExit);
                await this._process(ZipQueue.list());
            } catch (e) {
                Logger.error('ZipJob failed', e);
                this._setStatus(`ZIP failed: ${e.message}. Your queue was kept.`);
            } finally {
                window.removeEventListener('beforeunload', warnOnClose);
                window.removeEventListener('pagehide', releaseOnExit);
                if (claimed) this._release();
                this.running = false;
                ZipDock.refresh();
            }
        },

        async _process(items) {
            const used = new Set();
            const failed = [];
            let part = [];
            let partBytes = 0;
            let partNumber = 1;
            let savedCount = 0;
            let acceptedFailures = 0;
            const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');

            // Saves the current part. Returns false when the job should stop.
            const flush = async (isLast) => {
                if (!part.length) return true;
                if (failed.length > acceptedFailures) {
                    const go = await ZipDock.ask(`${failed.length} file(s) could not be fetched. Save the other ${part.length}?`, 'Save them', 'Cancel');
                    if (!go) return false;
                    acceptedFailures = failed.length;
                }
                this._setStatus('Packing ZIP...');
                const suffix = isLast && partNumber === 1 ? '' : `-part${partNumber}`;
                const blob = await ZipWriter.build(part.map(p => ({ name: p.name, blob: p.blob })));
                if (!await this._save(blob, `media-${stamp}${suffix}.zip`)) return false;

                // History first: if it fails, the items stay queued.
                await Storage.recordZipSuccess(part.map(p => p.item.picks));
                await ZipQueue.remove(part.map(p => p.item.id));
                savedCount += part.length;
                partNumber++;
                part = [];
                partBytes = 0;
                return true;
            };

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                this._setStatus(`Fetching ${i + 1} of ${items.length}...`);
                let blob;
                try {
                    blob = await this._fetch(item.url);
                    if (blob.size >= 0xF0000000) throw new Error('Too large for a ZIP');
                } catch (e) {
                    failed.push(`${item.name} (${e.message})`);
                    continue;
                }
                if (part.length && partBytes + blob.size > CONFIG.ZIP_PART_MAX_BYTES) {
                    if (!await flush(false)) {
                        this._setStatus(`Stopped. ${savedCount} saved, the rest is still queued.`);
                        return;
                    }
                }
                part.push({ item, blob, name: this._uniqueName(item.name, used) });
                partBytes += blob.size;
            }

            const completed = await flush(true);
            const failureText = failed.length ? ` Not fetched, still queued: ${failed.join(', ')}` : '';
            this._setStatus(`${completed ? 'Done.' : 'Stopped.'} ${savedCount} saved.${failureText}`);
        }
    };

    // =========================================================
    // ZIP DOCK (status chip and queue panel, media pages only)
    // =========================================================
    const ZipDock = {
        root: null,
        fabButton: null,
        _open: false,
        _question: null,

        init() {
            const p = `${CONFIG.UI_PREFIX}-zip`;
            const glass = `background: rgba(40,40,48,0.55); backdrop-filter: blur(0.6em) saturate(180%) brightness(1.1); -webkit-backdrop-filter: blur(0.6em) saturate(180%) brightness(1.1); border: none; box-shadow: inset 0 0.09em 0 rgba(255,255,255,0.55), inset 0 -0.09em 0 rgba(255,255,255,0.06), 0 0 0 0.03em rgba(255,255,255,0.2), 0 0.4em 1.25em rgba(0,0,0,0.32);`;
            const F = `.${CONFIG.UI_PREFIX}-fab-dock`;
            GM_addStyle(`
                .${p} { position: fixed; top: 12px; left: 50vw; transform: translateX(-50%); z-index: ${CONFIG.OVERLAY_Z_INDEX + 5}; display: flex; flex-direction: column; align-items: center; gap: 8px; width: max-content; max-width: calc(100vw - 24px); font: 500 13px/1.4 'Inter', 'Segoe UI', system-ui, sans-serif; color: #fff; }
                .${p}:empty { display: none; }
                .${p} button { font: inherit; color: #fff; background: rgba(255,255,255,0.1); border: none; box-shadow: inset 0 0.08em 0 rgba(255,255,255,0.4), 0 0 0 0.03em rgba(255,255,255,0.2); border-radius: 999px; padding: 5px 12px; cursor: pointer; }
                .${p} button:hover { background: rgba(255,255,255,0.22); }
                .${p} button:disabled { opacity: 0.4; cursor: default; }
                .${p} .${p}-chip { ${glass} padding: 7px 16px; }
                .${p}-panel { ${glass} box-sizing: border-box; width: 28rem; max-width: 100%; padding: 12px; border-radius: 16px; }
                .${p}-list { max-height: 45vh; overflow-y: auto; margin-bottom: 8px; }
                .${p}-row { display: flex; gap: 8px; align-items: center; padding: 4px 2px; }
                .${p}-thumb { width: 40px; height: 40px; flex-shrink: 0; object-fit: cover; border-radius: 8px; background: rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center; }
                .${p}-thumb-link { display: flex; flex-shrink: 0; border-radius: 8px; color: #fff; text-decoration: none; cursor: pointer; transition: opacity 0.15s ease, transform 0.15s ease; }
                .${p}-thumb-link:hover { opacity: 0.8; transform: scale(1.08); }
                .${p}-thumb-link:focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
                .${p}-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                .${p}-actions { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
                .${p}-status { margin: 8px 0; text-align: center; overflow-wrap: anywhere; max-height: 8em; overflow-y: auto; }
                .${p}-edit { ${glass} display: flex; gap: 10px; align-items: center; padding: 8px 12px; border-radius: 16px; max-width: 28rem; }
                .${CONFIG.UI_PREFIX}-action-btn.${p}-toggle { display: flex; align-items: center; justify-content: center; flex: 0 0 auto; padding-left: 0.75rem; padding-right: 0.75rem; }
                .${CONFIG.UI_PREFIX}-action-btn.${p}-toggle.active { border: 1px solid var(--tm-primary); color: var(--tm-primary); }
                ${F} .${p}-fab { position: absolute; top: 0.7rem; left: -4.95rem; width: 2.1rem; height: 2.1rem; align-items: center; font-size: 0.62rem; font-weight: 700; }
                ${F}[data-h="W"] .${p}-fab { left: 6.35rem; }
                ${F} .${p}-fab.active { background: var(--tm-primary); }
                ${F} .${p}-fab span.${p}-label { position: relative; z-index: 6; }
            `);
            if (UI.fabDock) {
                this.fabButton = document.createElement('button');
                this.fabButton.type = 'button';
                this.fabButton.className = `${CONFIG.UI_PREFIX}-quick-pill ${p}-fab`;
                UI._appendGlassLayers(this.fabButton);
                const icon = this._el('span', 'label');
                icon.appendChild(this._icon('1.5rem'));
                this.fabButton.appendChild(icon);
                this.fabButton.onclick = () => ZipQueue.toggle();
                UI.fabDock.appendChild(this.fabButton);
                SaveDock.init();
            }
            this.root = document.createElement('div');
            this.root.className = p;
            document.documentElement.appendChild(this.root);
            if (typeof GM_addValueChangeListener === 'function') {
                GM_addValueChangeListener(CONFIG.ZIP_QUEUE_KEY, () => this.refresh());
                GM_addValueChangeListener(CONFIG.ZIP_MODE_KEY, () => this.onModeChange());
            }
            this.refresh();
        },

        ask(message, yesLabel, noLabel) {
            return new Promise(resolve => {
                this._open = true;
                this._question = {
                    message, yesLabel, noLabel,
                    answer: (value) => { this._question = null; this.refresh(); resolve(value); }
                };
                this.refresh();
            });
        },

        _el(tag, className, text) {
            const el = document.createElement(tag);
            if (className) el.className = `${CONFIG.UI_PREFIX}-zip-${className}`;
            if (text) el.textContent = text;
            return el;
        },

        _button(label, onClick, disabled = false) {
            const button = this._el('button', '', label);
            button.type = 'button';
            button.disabled = disabled;
            button.onclick = onClick;
            return button;
        },

        // Turning ZIP mode off folds the panel, unless it is still needed
        // for a running ZIP or an unanswered question.
        onModeChange() {
            if (!ZipQueue.isOn() && !ZipJob.running && !this._question) {
                this._open = false;
                ZipJob.status = '';
            }
            this.refresh();
        },

        // A file with a ZIP label, the letters cut out; takes the button's text color.
        _icon(size) {
            const NS = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('aria-hidden', 'true');
            svg.style.cssText = `width:${size};height:${size};display:block;fill:currentColor;`;
            const path = document.createElementNS(NS, 'path');
            path.setAttribute('fill-rule', 'evenodd');
            path.setAttribute('d', 'M4 1h11l5 5v4h-2V7h-4V3H6v7H4z M4 22h2v-1h12v1h2v1H4z M2 11h20a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z M3.5 13H9v1.6L6 17.4h3V19H3.5v-1.6l3-2.8h-3z M10.8 13h2.1v6h-2.1z M14.8 13h3.6a2.2 2.2 0 0 1 0 4.4h-1.6V19h-2z M16.8 14.6v1.2h1.4a.6.6 0 0 0 0-1.2z');
            svg.appendChild(path);
            return svg;
        },

        syncToggle(button) {
            if (!button) return;
            const on = ZipQueue.isOn();
            button.classList.toggle('active', on);
            button.setAttribute('aria-pressed', String(on));
            button.setAttribute('aria-label', 'ZIP mode');
            button.title = on ? 'ZIP mode is on: picks are queued' : 'ZIP mode is off: picks save right away';
        },

        // Links to the queued URL untouched: CDN query tokens are what
        // make it load.
        _thumb(item) {
            const preview = this._preview(item);
            if (!/^https?:/i.test(item.url)) return preview;
            const link = this._el('a', 'thumb-link');
            link.href = item.url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.title = 'Open in new tab';
            link.setAttribute('aria-label', `Open ${item.name} in a new tab`);
            link.appendChild(preview);
            return link;
        },

        _preview(item) {
            const fallback = () => this._el('span', 'thumb', '\u25B6');
            if (/\.(mp4|webm|mov|m4v)$/i.test(item.name)) return fallback();
            const img = this._el('img', 'thumb');
            img.alt = '';
            img.onerror = () => img.replaceWith(fallback());
            img.src = item.url;
            return img;
        },

        // Also relabels the picker's own buttons while it is open.
        refresh() {
            const on = ZipQueue.isOn();
            this.syncToggle(UI.zipModeBtn);
            this.syncToggle(this.fabButton);
            SaveDock.sync();
            if (UI.cartSaveBtn) UI.cartSaveBtn.textContent = ZipQueue.editingId ? 'Update Queue Item' : (on ? 'Add to ZIP' : 'Save Selection');
            UI.renderQuickSaves();
            if (!this.root) return;

            const items = ZipQueue.list();
            // Nothing left to show: removing the last file also closes it.
            if (!on && !items.length && !ZipJob.running && !this._question && !ZipJob.status) this._open = false;
            const scrollTop = this.root.querySelector(`.${CONFIG.UI_PREFIX}-zip-list`)?.scrollTop || 0;
            this.root.textContent = '';
            const editing = ZipQueue.editingId && items.find(i => i.id === ZipQueue.editingId);
            if (editing) {
                const bar = this._el('div', 'edit');
                bar.append(this._thumb(editing), this._el('span', 'name', `Pick again for ${editing.name}`),
                    this._button('Cancel', () => UI.closeMenu()));
                this.root.appendChild(bar);
                return;
            }
            if (!on && !items.length && !this.running && !this._open) return;

            const chip = this._button(`ZIP ${on ? 'on' : 'off'} · ${items.length} queued`, () => {
                this._open = !this._open;
                this.refresh();
            });
            chip.className = `${CONFIG.UI_PREFIX}-zip-chip`;
            this.root.appendChild(chip);
            if (!this._open) return;

            const panel = this._el('div', 'panel');
            const list = this._el('div', 'list');
            items.forEach(item => {
                const row = this._el('div', 'row');
                const name = this._el('span', 'name', item.name);
                name.title = item.name;
                row.append(this._thumb(item), name,
                    this._button('Edit', () => ZipQueue.startEdit(item.id), ZipJob.running),
                    this._button('Remove', () => ZipQueue.remove([item.id]), ZipJob.running));
                list.appendChild(row);
            });
            panel.appendChild(list);
            if (ZipJob.status) panel.appendChild(this._el('div', 'status', ZipJob.status));

            const actions = this._el('div', 'actions');
            const question = this._question;
            if (question) {
                panel.appendChild(this._el('div', 'status', question.message));
                actions.append(
                    this._button(question.yesLabel, () => question.answer(true)),
                    this._button(question.noLabel, () => question.answer(false))
                );
            } else {
                actions.append(
                    this._button('Download ZIP', () => ZipJob.run(), ZipJob.running || !items.length),
                    this._button(`Turn ZIP mode ${on ? 'off' : 'on'}`, () => ZipQueue.toggle()),
                    this._button('Clear', async () => {
                        if (await this.ask(`Remove all ${items.length} queued file(s)?`, 'Remove all', 'Cancel')) {
                            await ZipQueue.remove(items.map(i => i.id));
                        }
                    }, ZipJob.running || !items.length)
                );
            }
            panel.appendChild(actions);
            this.root.appendChild(panel);
            list.scrollTop = scrollTop;
        }
    };
    // =========================================================
    // SAVE DOCK ("S" Standard and "C" Custom beside the button)
    // =========================================================
    const SaveDock = {
        buttons: [],
        box: null,
        input: null,
        hint: null,
        customButton: null,

        isOpen() {
            return !!this.box && !this.box.hidden;
        },

        init() {
            const P = CONFIG.UI_PREFIX;
            const F = `.${P}-fab-dock`;
            GM_addStyle(`
                ${F} .${P}-save-s, ${F} .${P}-save-c { position: absolute; left: -2.25rem; width: 1.65rem; height: 1.65rem; justify-content: center; align-items: center; font-size: 0.72rem; font-weight: 700; }
                ${F} .${P}-save-s { top: 0; }
                ${F} .${P}-save-c { top: 1.85rem; }
                ${F}[data-h="W"] .${P}-save-s, ${F}[data-h="W"] .${P}-save-c { left: 4.1rem; }
                ${F} .${P}-save-s span.${P}-save-label, ${F} .${P}-save-c span.${P}-save-label { position: relative; z-index: 6; }
                ${F} .${P}-save-box { position: absolute; top: calc(100% + 0.5rem); right: 0; width: 16rem; box-sizing: border-box; padding: 0.7rem; border-radius: 1.4rem; overflow: hidden; background: rgba(255,255,255,0.14); backdrop-filter: blur(0.5em) saturate(180%) brightness(1.1); -webkit-backdrop-filter: blur(0.5em) saturate(180%) brightness(1.1); box-shadow: inset 0 0.09em 0 rgba(255,255,255,0.75), inset 0 -0.09em 0 rgba(255,255,255,0.06), inset 0.06em 0 0 rgba(255,255,255,0.3), inset -0.06em 0 0 rgba(255,255,255,0.1), 0 0 0 0.03em rgba(255,255,255,0.2), 0 0.4em 1.25em rgba(0,0,0,0.32), 0 0.15em 0.4em rgba(0,0,0,0.2); color: rgba(255,255,255,0.96); text-shadow: 0 0 0.25em rgba(0,0,0,0.85), 0 0.06em 0.19em rgba(0,0,0,0.7); font: 600 0.76rem/1.4 'Inter', -apple-system, sans-serif; z-index: 10; }
                ${F} .${P}-save-box::before { content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 0.06em; background: linear-gradient(155deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.35) 25%, rgba(255,255,255,0.08) 55%, rgba(255,255,255,0.22) 100%); -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: xor; mask-composite: exclude; pointer-events: none; z-index: 5; }
                ${F} .${P}-save-box::after { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 45%; background: radial-gradient(ellipse 75% 70% at 50% -8%, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.14) 40%, transparent 90%); border-radius: inherit; pointer-events: none; z-index: 5; }
                ${F} .${P}-save-box[hidden] { display: none; }
                ${F}[data-h="W"] .${P}-save-box { left: 0; right: auto; }
                ${F} .${P}-save-box.${P}-above { top: auto; bottom: calc(100% + 0.5rem); }
                ${F} .${P}-save-box input { position: relative; z-index: 6; width: 100%; box-sizing: border-box; font: inherit; font-size: 0.82rem; color: #fff; text-shadow: inherit; background: rgba(0,0,0,0.25); border: none; border-radius: 999px; padding: 0.55rem 0.85rem; outline: none; box-shadow: inset 0 0.12em 0.3em rgba(0,0,0,0.45), inset 0 -0.06em 0 rgba(255,255,255,0.3); }
                ${F} .${P}-save-box input::placeholder { color: rgba(255,255,255,0.7); }
                ${F} .${P}-save-box input:focus { box-shadow: inset 0 0.12em 0.3em rgba(0,0,0,0.45), 0 0 0 0.09em rgba(255,255,255,0.65); }
                ${F} .${P}-save-hint { position: relative; z-index: 6; margin-top: 0.45rem; padding: 0 0.35rem; font-size: 0.68rem; }
            `);

            const make = (letter, className, title, onClick) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = `${P}-quick-pill ${P}-${className}`;
                button.title = title;
                button.setAttribute('aria-label', title);
                UI._appendGlassLayers(button);
                const label = document.createElement('span');
                label.className = `${P}-save-label`;
                label.textContent = letter;
                button.appendChild(label);
                button.onclick = onClick;
                UI.fabDock.appendChild(button);
                return button;
            };
            const standard = make('S', 'save-s', 'Standard save (original name)', () => {
                this.close();
                Downloader.executeStandardSave();
            });
            this.customButton = make('C', 'save-c', 'Custom save (type a name)', () => (this.isOpen() ? this.close() : this.open()));
            this.buttons = [standard, this.customButton];

            this.box = document.createElement('div');
            this.box.className = `${P}-save-box`;
            this.box.hidden = true;
            this.input = document.createElement('input');
            this.input.type = 'text';
            this.input.setAttribute('aria-label', 'Custom filename');
            this.hint = document.createElement('div');
            this.hint.className = `${P}-save-hint`;
            UI._appendGlassLayers(this.box);
            this.box.append(this.input, this.hint);
            UI.fabDock.appendChild(this.box);

            this.input.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.isComposing) return; // Enter that finishes Korean/Japanese typing
                if (e.key === 'Escape') {
                    e.preventDefault();
                    this.close();
                } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const name = this.input.value.trim();
                    if (!name) {
                        this.hint.textContent = 'Type a name first.';
                        return;
                    }
                    this.close();
                    Downloader.executeCustomSave(name);
                }
            });
            this.input.addEventListener('input', () => this.showHint());
            document.addEventListener('pointerdown', (e) => {
                if (this.isOpen() && !this.box.contains(e.target) && !this.customButton.contains(e.target)) this.close();
            }, true);
            this.sync();
        },

        open() {
            const dock = UI.fabDock.getBoundingClientRect();
            this.box.classList.toggle(`${CONFIG.UI_PREFIX}-above`, dock.top > window.innerHeight / 2);
            this.input.value = '';
            this.input.placeholder = 'Custom filename...';
            this.showHint();
            this.box.hidden = false;
            UI.quickStack.style.visibility = 'hidden';
            this.input.focus();
        },

        showHint() {
            this.hint.textContent = `Enter to ${ZipQueue.isOn() ? 'add to ZIP' : 'save'} · Esc to cancel`;
        },

        close() {
            if (!this.isOpen()) return;
            this.box.hidden = true;
            UI.quickStack.style.visibility = '';
        },

        sync() {
            if (!this.buttons.length) return;
            const zip = ZipQueue.isOn();
            const [standard, custom] = this.buttons;
            standard.title = zip ? 'Add to ZIP with the original name' : 'Standard save (original name)';
            custom.title = zip ? 'Name it, then add to ZIP' : 'Custom save (type a name)';
            this.buttons.forEach(b => b.setAttribute('aria-label', b.title));
        }
    };

    // =========================================================
    // SAVE BUTTON PREFERENCES
    // =========================================================
    const ButtonPrefs = {
        _listeners: [],
        _cache: null,
        _watching: false,

        _normalize(raw) {
            const motion = raw && ['fade', 'glide'].includes(raw.motion) ? raw.motion : CONFIG.FAB_DEFAULT_MOTION;
            const showRecent = !raw || raw.showRecent !== false;
            return { motion, showRecent };
        },

        _parse(json) {
            try {
                return this._normalize(JSON.parse(json));
            } catch (e) {
                Logger.warn('Save button settings were unreadable, so the defaults are being used.');
                return this._normalize(null);
            }
        },

        get() {
            if (!this._cache) this._cache = this._parse(GM_getValue(CONFIG.BUTTON_PREFS_KEY, 'null'));
            return this._cache;
        },

        set(changes) {
            this._cache = this._normalize({ ...this.get(), ...changes });
            GM_setValue(CONFIG.BUTTON_PREFS_KEY, JSON.stringify(this._cache));
            this._notify();
        },

        onChange(listener) {
            this._listeners.push(listener);
            if (this._watching || typeof GM_addValueChangeListener !== 'function') return;
            this._watching = true;
            GM_addValueChangeListener(CONFIG.BUTTON_PREFS_KEY, (key, oldValue, newValue, remote) => {
                if (!remote) return;
                this._cache = this._parse(newValue || 'null');
                this._notify();
            });
        },

        _notify() {
            this._listeners.forEach(listener => listener());
        }
    };

    // =========================================================
    // UI MODULE
    // =========================================================
    const UI = {
        fab: null,
        fabDock: null,
        quickStack: null,
        _lastQuickSaveAt: 0,
        fabTicking: false,

        // Edge Routing Variables
        fabCurrentQuad: 'SE',
        fabTargetQuad: 'SE',
        fabIsAnimating: false,

        overlay: null,
        toastContainer: null,
        currentView: 'groups', // 'groups', 'members', 'config', 'diagnostics', 'links'
        isManageMode: false,
        isMultiSelectMode: false,
        // Directory mode: the overlay was opened on a page that is not a media
        // file, so there is nothing to save. Member rows open their links
        // instead and every save control is off (see Downloader._isSaveBlocked).
        isBrowseOnly: false,
        _previousBodyOverflow: '',
        cart: [],

        recentPanelMode: 'recent',
        historySelected: new Set(),

        syncTimeInterval: null,

        selectedGroup: null,
        activeIndex: -1,
        // Bound reference to the document-level nav listener below, kept so
        // it can be removed on close instead of leaking a new one onto
        // `document` every time the panel is reopened.
        _navKeydownHandler: null,
        deleteBtnTemplate: null,
        editItemBtnTemplate: null,
        syncInterval: null,

        mainListWrapper: null,
        cartContainer: null,
        cartListWrapper: null,
        cartList: null,
        cartListInner: null,
        cartSaveBtn: null,
        cachedCartHeight: 400,

        // Links state
        currentLinkTargetId: null,
        currentLinkTitle: null,
        isLinkFormActive: false,
        editLinkIndex: null,
        // Arrow-key highlight index into currentLinksData (mirrors
        // activeIndex for the main list) and the sorted+indexed link array
        // it points into, refreshed every renderLinks() call.
        activeLinkIndex: -1,
        currentLinksData: [],

        linksWrapper: null,
        linksListInner: null,
        linkFormContainer: null,
        linkTextInput: null,
        linkUrlInput: null,
        linkNotesInput: null,
        linkTitleSuggestionsEl: null,
        _linkTitleSuggestionsData: [],
        linkSaveBtn: null,
        headerAddLinkBtn: null,
        headerGroupLinksBtn: null,

        sidePanels: {
            recent: { data: [], wrapper: null, container: null, inner: null, cachedHeight: 400 },
            trending: { data: [], wrapper: null, container: null, inner: null, cachedHeight: 400, viewMode: 'member', scrollPositions: { member: 0, group: 0 } }
        },

        currentListData: [],
        searchContainer: null,

        listContainer: null,
        listInner: null,
        footer: null,
        footerMainRow: null,
        manageBarContainer: null,

        configContainer: null,
        configInputs: {},
        initialConfigState: null,

        diagnosticsContainer: null,
        diagnosticsBody: null,
        _previousView: null,
        _previousGroupsSearch: null,

        searchInput: null,
        manageInput: null,
        manageBtn: null,
        headerTitle: null,
        headerBackBtn: null,

        multiSelectBtn: null,
        editBtn: null,
        syncBtn: null,
        configBtn: null,
        _tokenLockBtn: null,
        _shortcutListEl: null,
        // True while a shortcut row is listening for its next keypress to
        // rebind — the central nav handler bails out entirely while this is
        // true so a normal shortcut can't fire for the same keypress being
        // captured for a new binding.
        _isCapturingShortcut: false,
        stdSaveBtn: null,
        customBtn: null,
        historyToggleBtn: null,
        _trendingViewToggleCheckbox: null,

        cachedContainerHeight: 400,
        linksCachedHeight: 400,
        resizeObserver: null,

        _pendingRenderFrame: null,
        _pendingResizeFrame: null,

        // ── Carousel system state
        _carousel: {
            isActive: false,
            currentId: 'main',
            panelEls: {},
            layoutEl: null,
            track: null,
            arrowPrev: null,
            arrowNext: null,
            dotsEl: null,
            pillEl: null,
            clip: null,
            wheelTimer: null,
            _resizeHandler: null,
            _mouseUpHandler: null,
            breakpointPx: CONFIG.CAROUSEL_BREAKPOINT_PX,
            cachedCardWidth: 0,
            isSwitching: false,
            closeButtons: null
        },

        initTemplates() {
            this.deleteBtnTemplate = document.createElement('button');
            this.deleteBtnTemplate.className = `${CONFIG.UI_PREFIX}-delete-btn`;
            this.deleteBtnTemplate.title = "Delete Entry";
            this.deleteBtnTemplate.appendChild(this._createSVG(ICONS.trash));

            this.editItemBtnTemplate = document.createElement('button');
            this.editItemBtnTemplate.className = `${CONFIG.UI_PREFIX}-edit-item-btn`;
            this.editItemBtnTemplate.title = "Rename Entry";
            this.editItemBtnTemplate.appendChild(this._createSVG(ICONS.edit));
        },

        _createSVG(pathD, viewBox = '0 0 24 24', fillRule = 'nonzero') {
            return Utils.createSVGIcon(pathD, viewBox, fillRule);
        },

        injectStyles() {
            GM_addStyle(`
                :root {
                    --tm-primary: ${CONFIG.MAIN_ACCENT_HEX};
                    --tm-primary-hover: ${Utils.shadeColor(CONFIG.MAIN_ACCENT_HEX, -15)};
                    --tm-bg-base: #0d0d0d;
                    --tm-bg-panel: #0a0a0a;
                    --tm-bg-input: #161616;
                    --tm-bg-hover: #1c1c1c;
                    --tm-bg-hover-subtle: #2a2a2a;
                    --tm-bg-elevated: #1a1a1a;
                    --tm-border: #222;
                    --tm-border-light: #333;
                    --tm-border-focus: #555;
                    --tm-text-main: #fff;
                    --tm-text-heading: #eee;
                    --tm-text-muted: #aaa;
                    --tm-text-dark: #666;
                    --tm-text-subtle: #888;
                    --tm-text-dim: #999;
                    --tm-danger: #e57373;
                    --tm-success: #81c784;
                    --tm-warning: #ffb74d;
                    --tm-confirm-bg: #1e3a2b;
                    --tm-confirm-border: #2c5941;
                    --tm-confirm-text: #4ade80;
                    --tm-confirm-hover: #244935;
                }

                .${CONFIG.UI_PREFIX}-fab-dock {
                    position: fixed;
                    top: calc(100vh - 6rem); left: calc(100vw - 6rem);
                    width: 3.5rem; height: 3.5rem;
                    z-index: ${CONFIG.FAB_Z_INDEX};
                    pointer-events: none;
                    --xiv-move: 0s;
                    --xiv-pill-min: clamp(6.5rem, 28vw, 9.25rem);
                }
                .${CONFIG.UI_PREFIX}-fab {
                    position: relative;
                    z-index: 2;
                    width: 3.5rem; height: 3.5rem; padding: 0; margin: 0;
                    box-sizing: border-box;
                    border-radius: 50%;
                }
                .${CONFIG.UI_PREFIX}-fab,
                .${CONFIG.UI_PREFIX}-quick-pill {
                    display: flex; align-items: center; justify-content: center;
                    cursor: pointer;
                    pointer-events: auto;
                    overflow: hidden;
                    border: none;
                    outline: none;

                    /* Frosted glass base */
                    background: rgba(255, 255, 255, 0.14);
                    backdrop-filter: blur(0.5em) saturate(180%) brightness(1.1);
                    -webkit-backdrop-filter: blur(0.5em) saturate(180%) brightness(1.1);

                    /* Layered inset highlights + ambient drop shadow — all in em, all relative */
                    box-shadow:
                        inset 0     0.09em 0    rgba(255,255,255,0.75),
                        inset 0    -0.09em 0    rgba(255,255,255,0.06),
                        inset  0.06em 0    0    rgba(255,255,255,0.30),
                        inset -0.06em 0    0    rgba(255,255,255,0.10),
                        0 0 0       0.03em      rgba(255,255,255,0.20),
                        0 0.4em     1.25em      rgba(0,0,0,0.32),
                        0 0.15em    0.4em       rgba(0,0,0,0.20);

                    transition:
                        transform  0.2s  ease,
                        opacity    0.3s  cubic-bezier(0.4, 0, 0.2, 1),
                        box-shadow 0.35s ease,
                        background 0.35s ease;

                    user-select: none; -webkit-user-select: none; -moz-user-select: none;
                }
                /* Gradient border ring (mask-composite trick) */
                .${CONFIG.UI_PREFIX}-fab::before,
                .${CONFIG.UI_PREFIX}-quick-pill::before {
                    content: '';
                    position: absolute;
                    inset: 0;
                    border-radius: inherit;
                    padding: 0.06em;
                    background: linear-gradient(155deg,
                        rgba(255,255,255,0.72) 0%,
                        rgba(255,255,255,0.35) 25%,
                        rgba(255,255,255,0.08) 55%,
                        rgba(255,255,255,0.22) 100%);
                    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
                    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
                    -webkit-mask-composite: xor;
                    mask-composite: exclude;
                    pointer-events: none;
                    z-index: 5;
                }
                /* Top glare / specular highlight */
                .${CONFIG.UI_PREFIX}-fab::after,
                .${CONFIG.UI_PREFIX}-quick-pill::after {
                    content: '';
                    position: absolute;
                    top: 0; left: 0; right: 0;
                    height: 58%;
                    background: radial-gradient(ellipse 75% 70% at 50% -8%,
                        rgba(255,255,255,0.58) 0%,
                        rgba(255,255,255,0.20) 40%,
                        rgba(255,255,255,0.05) 70%,
                        transparent 90%);
                    border-radius: inherit;
                    pointer-events: none;
                    z-index: 5;
                }
                /* Inner glass depth layers — stack low to high z-index */
                .${CONFIG.UI_PREFIX}-fab-glass-lens {
                    position: absolute; inset: 0; border-radius: inherit;
                    background: radial-gradient(ellipse at 72% 56%,
                        rgba(255,255,255,0.22) 0%,
                        rgba(255,255,255,0.06) 45%,
                        rgba(180,200,255,0.04) 80%,
                        rgba(0,0,0,0) 100%);
                    pointer-events: none; z-index: 1;
                }
                .${CONFIG.UI_PREFIX}-fab-glass-scatter {
                    position: absolute; inset: 0.12em; border-radius: inherit;
                    background: radial-gradient(ellipse 60% 50% at 38% 40%,
                        rgba(255,255,255,0.09) 0%, transparent 65%);
                    pointer-events: none; z-index: 2;
                }
                .${CONFIG.UI_PREFIX}-fab-glass-chroma {
                    position: absolute; inset: 0; border-radius: inherit;
                    background: radial-gradient(ellipse 100% 100% at 50% 50%,
                        transparent 62%,
                        rgba(80,200,255,0.09) 74%,
                        rgba(255,80,100,0.07) 84%,
                        transparent 92%);
                    pointer-events: none; z-index: 3;
                }
                .${CONFIG.UI_PREFIX}-fab-glass-rim {
                    position: absolute; bottom: 0; left: 10%; right: 10%; height: 40%;
                    border-radius: 0 0 inherit inherit;
                    background: radial-gradient(ellipse 80% 100% at 50% 115%,
                        rgba(255,255,255,0.26) 0%,
                        rgba(255,255,255,0.08) 45%,
                        transparent 70%);
                    pointer-events: none; z-index: 4;
                }
                .${CONFIG.UI_PREFIX}-fab-icon-wrapper {
                    position: relative;
                    z-index: 6;
                    display: flex; align-items: center; justify-content: center;
                    color: rgba(255, 255, 255, 0.96);
                    filter:
                        drop-shadow(0 0    0.25em rgba(0,0,0,0.65))
                        drop-shadow(0 0.06em 0.19em rgba(0,0,0,0.50));
                }
                .${CONFIG.UI_PREFIX}-fab-icon-wrapper svg { width: 1.5rem; height: 1.5rem; fill: var(--tm-text-main); }
                .${CONFIG.UI_PREFIX}-fab:hover,
                .${CONFIG.UI_PREFIX}-quick-pill:hover {
                    transform: scale(1.05);
                    box-shadow:
                        inset 0     0.09em 0    rgba(255,255,255,0.8),
                        inset 0    -0.09em 0    rgba(255,255,255,0.08),
                        inset  0.06em 0    0    rgba(255,255,255,0.32),
                        inset -0.06em 0    0    rgba(255,255,255,0.12),
                        0 0 0       0.03em      rgba(255,255,255,0.25),
                        0 0.5em     1.5em       rgba(0,0,0,0.35),
                        0 0.18em    0.45em      rgba(0,0,0,0.22);
                }
                .${CONFIG.UI_PREFIX}-fab:active,
                .${CONFIG.UI_PREFIX}-quick-pill:active { transform: scale(0.96); }
                .${CONFIG.UI_PREFIX}-fab:focus-visible,
                .${CONFIG.UI_PREFIX}-quick-pill:focus-visible {
                    outline: 2px solid var(--tm-primary);
                    outline-offset: 3px;
                }

                .${CONFIG.UI_PREFIX}-quick-stack {
                    position: absolute; top: 0;
                    display: flex; flex-direction: column; gap: 0.4rem;
                    width: max-content;
                    min-width: var(--xiv-pill-min);
                    max-width: min(18rem, calc(100vw - 5rem));
                    transform: translate(var(--xiv-x, 0), var(--xiv-y, 0));
                    transition: left var(--xiv-move) ease, transform var(--xiv-move) ease;
                }
                .${CONFIG.UI_PREFIX}-quick-stack[hidden] { display: none; }
                .${CONFIG.UI_PREFIX}-fab-dock[data-v="N"] .${CONFIG.UI_PREFIX}-quick-stack { --xiv-y: 4.1rem; }
                .${CONFIG.UI_PREFIX}-fab-dock[data-v="S"] .${CONFIG.UI_PREFIX}-quick-stack { --xiv-y: calc(-100% - 0.6rem); flex-direction: column-reverse; }
                .${CONFIG.UI_PREFIX}-fab-dock[data-h="W"] .${CONFIG.UI_PREFIX}-quick-stack { left: 0; }
                /* Anchored by its right edge, so any width stays flush with the button */
                .${CONFIG.UI_PREFIX}-fab-dock[data-h="E"] .${CONFIG.UI_PREFIX}-quick-stack { left: 3.5rem; --xiv-x: -100%; }
                .${CONFIG.UI_PREFIX}-quick-pill {
                    position: relative;
                    width: 100%; height: 2.1rem; flex-shrink: 0;
                    margin: 0; padding: 0; box-sizing: border-box;
                    border-radius: 999px;
                    align-items: stretch;
                    font: 600 0.76rem/1.2 'Inter', -apple-system, sans-serif;
                    color: rgba(255,255,255,0.96);
                    text-shadow: 0 0 0.25em rgba(0,0,0,0.85), 0 0.06em 0.19em rgba(0,0,0,0.7);
                }
                .${CONFIG.UI_PREFIX}-quick-name,
                .${CONFIG.UI_PREFIX}-quick-group {
                    position: relative; z-index: 6;
                    display: flex; align-items: center;
                    margin: 0; border: 0; background: none; box-shadow: none; cursor: pointer;
                    color: inherit; font: inherit; text-shadow: inherit;
                    text-transform: none; letter-spacing: normal;
                }
                .${CONFIG.UI_PREFIX}-quick-name { flex: 1 1 auto; min-width: 0; padding: 0 0.25rem 0 0.8rem; text-align: left; }
                .${CONFIG.UI_PREFIX}-quick-group { flex: 0 1 auto; min-width: 0; padding: 0 0.35rem; }
                .${CONFIG.UI_PREFIX}-quick-name:focus-visible,
                .${CONFIG.UI_PREFIX}-quick-group:focus-visible { outline: 2px solid #fff; outline-offset: -3px; border-radius: 999px; }
                .${CONFIG.UI_PREFIX}-quick-label {
                    min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                }
                /* Recessed glass groove, after the Viewed Post Marker switch track */
                .${CONFIG.UI_PREFIX}-quick-chip {
                    font-size: 0.6rem; font-weight: 700; letter-spacing: 0.04em;
                    padding: 0.2rem 0.5rem; border-radius: 999px;
                    background: rgba(255,255,255,0.08);
                    box-shadow:
                        inset 0 0.1rem 0.25rem rgba(0,0,0,0.35),
                        inset 0 -0.06rem 0 rgba(255,255,255,0.28),
                        0 0 0 0.03rem rgba(255,255,255,0.14);
                    transition: background-color 0.2s ease;
                }
                .${CONFIG.UI_PREFIX}-quick-group:hover .${CONFIG.UI_PREFIX}-quick-chip { background: rgba(255,255,255,0.3); }
                .${CONFIG.UI_PREFIX}-fab-dock .${CONFIG.UI_PREFIX}-fab,
                .${CONFIG.UI_PREFIX}-fab-dock .${CONFIG.UI_PREFIX}-quick-pill {
                    transition: opacity ${CONFIG.FAB_MOVE_MS / 2}ms ease, transform 0.2s ease, box-shadow 0.35s ease, background 0.35s ease;
                }
                .${CONFIG.UI_PREFIX}-fab-dock.${CONFIG.UI_PREFIX}-fading .${CONFIG.UI_PREFIX}-fab,
                .${CONFIG.UI_PREFIX}-fab-dock.${CONFIG.UI_PREFIX}-fading .${CONFIG.UI_PREFIX}-quick-pill { opacity: 0; pointer-events: none; }
                .${CONFIG.UI_PREFIX}-settings-choice {
                    display: flex; align-items: center; gap: 0.6rem; cursor: pointer;
                    background: var(--tm-bg-input); border: 1px solid var(--tm-border-light);
                    border-radius: 0.6rem; padding: 0.7rem 0.8rem;
                    font-size: 0.82rem; color: var(--tm-text-main); text-align: left;
                }
                .${CONFIG.UI_PREFIX}-settings-choice:hover { border-color: var(--tm-text-dark); }
                .${CONFIG.UI_PREFIX}-settings-choice:focus-within { border-color: var(--tm-primary); }
                .${CONFIG.UI_PREFIX}-settings-choice input { margin: 0; flex-shrink: 0; accent-color: var(--tm-primary); }

                #${CONFIG.UI_PREFIX}-overlay {
                    position: fixed;
                    top: 0; left: 0; width: 100vw; height: 100vh;
                    background: rgba(0,0,0,0.85); z-index: ${CONFIG.OVERLAY_Z_INDEX};
                    display: flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    font-family: 'Inter', -apple-system, sans-serif; backdrop-filter: blur(8px);
                    user-select: none;
                    -webkit-user-select: none; -moz-user-select: none;
                }
                #${CONFIG.UI_PREFIX}-overlay input,
                #${CONFIG.UI_PREFIX}-overlay textarea {
                    user-select: text;
                    -webkit-user-select: text; -moz-user-select: text;
                }
                #${CONFIG.UI_PREFIX}-overlay button:focus-visible,
                #${CONFIG.UI_PREFIX}-overlay [role="button"]:focus-visible {
                    outline: 2px solid var(--tm-primary);
                    outline-offset: 2px;
                    border-radius: 0.3rem;
                }

                .${CONFIG.UI_PREFIX}-layout {
                    display: flex;
                    flex-wrap: nowrap;
                    gap: clamp(0.5rem, 1.2vw, 1.5rem);
                    max-width: min(98vw, 120rem);
                    max-height: 94vh;
                    justify-content: center;
                    align-items: flex-end;
                    position: relative;
                }

                .${CONFIG.UI_PREFIX}-carousel-track {
                    display: flex;
                    flex-wrap: nowrap;
                    gap: inherit;
                    align-items: flex-end;
                }

                .${CONFIG.UI_PREFIX}-main-container {
                    display: flex; flex-direction: column;
                    order: 2;
                    width: clamp(17rem, 26vw, 28rem);
                    height: clamp(60vh, 78vh, 88vh);
                    position: relative; flex-shrink: 1;
                }
                .${CONFIG.UI_PREFIX}-panel {
                    background: var(--tm-bg-base);
                    border-radius: 1.5rem; padding: 1.5rem; border: 1px solid var(--tm-border);
                    box-shadow: 0 2rem 4rem rgba(0,0,0,0.8); color: var(--tm-text-main);
                    display: flex; flex-direction: column;
                    box-sizing: border-box; overflow: hidden;
                }
                .${CONFIG.UI_PREFIX}-main { width: 100%; height: 100%; position: relative; }
                .${CONFIG.UI_PREFIX}-side {
                    width: calc(clamp(17rem, 26vw, 28rem) * 0.9);
                    height: clamp(60vh, 78vh, 88vh);
                    background: var(--tm-bg-panel); flex-shrink: 1;
                }
                .${CONFIG.UI_PREFIX}-side.left  { order: 1; }
                .${CONFIG.UI_PREFIX}-side.right { order: 3; }

                @keyframes ${CONFIG.UI_PREFIX}-panel-glow-pulse {
                    0%   { box-shadow: 0 2rem 4rem rgba(0,0,0,0.8), 0 0 0 0 transparent; }
                    25%  { box-shadow: 0 2rem 4rem rgba(0,0,0,0.8), 0 0 1rem 0.2rem var(--tm-primary); }
                    100% { box-shadow: 0 2rem 4rem rgba(0,0,0,0.8), 0 0 0 0 transparent; }
                }
                .${CONFIG.UI_PREFIX}-panel-glow {
                    animation: ${CONFIG.UI_PREFIX}-panel-glow-pulse 0.8s ease-out;
                }

                .${CONFIG.UI_PREFIX}-cart-panel {
                    order: 0;
                    flex-shrink: 0;
                    width: 0; min-width: 0;
                    height: clamp(60vh, 78vh, 88vh);
                    padding-left: 0; padding-right: 0;
                    opacity: 0; overflow: hidden; border: none;
                    margin-left: calc(-1 * clamp(0.5rem, 1.2vw, 1.5rem));
                    transition: width 0.3s cubic-bezier(0.25, 0.8, 0.25, 1),
                                opacity 0.3s cubic-bezier(0.25, 0.8, 0.25, 1),
                                padding 0.3s cubic-bezier(0.25, 0.8, 0.25, 1),
                                margin-left 0.3s cubic-bezier(0.25, 0.8, 0.25, 1),
                                border-color 0.3s;
                    display: flex; flex-direction: column;
                    pointer-events: none;
                }
                .${CONFIG.UI_PREFIX}-cart-panel.active {
                    width: calc(clamp(17rem, 26vw, 28rem) * 0.8);
                    padding-left: 1.5rem; padding-right: 1.5rem;
                    opacity: 1; border: 1px solid var(--tm-border);
                    margin-left: 0; pointer-events: auto;
                }

                .${CONFIG.UI_PREFIX}-header {
                    display: flex;
                    align-items: center; justify-content: space-between; gap: 1rem;
                    height: 2.5rem; margin-bottom: 1rem; flex-shrink: 0; width: 100%;
                }
                .${CONFIG.UI_PREFIX}-header-left  { display: flex; align-items: center; gap: 0.8rem; overflow: hidden; flex-grow: 1; }
                .${CONFIG.UI_PREFIX}-header-right { display: flex; align-items: center; justify-content: flex-end; flex-shrink: 0; gap: 0.4rem; }

                .${CONFIG.UI_PREFIX}-icon-title { display: flex; align-items: center; gap: 0.45rem; }
                .${CONFIG.UI_PREFIX}-icon-title-svg { width: 1.1rem; height: 1.1rem; fill: var(--tm-text-main); flex-shrink: 0; }
                .${CONFIG.UI_PREFIX}-header-title-group-badge { flex-shrink: 0; }
                .${CONFIG.UI_PREFIX}-header h2 {
                    font-size: clamp(0.85rem, 1.1vw, 1.1rem);
                    margin: 0; font-weight: 600; color: var(--tm-text-heading); text-align: left;
                    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex-grow: 1;
                }
                .${CONFIG.UI_PREFIX}-history-subtitle {
                    font-size: 0.7rem;
                    color: var(--tm-text-dark); margin-top: 0.2rem;
                    font-weight: 500; cursor: help; display: none;
                }

                .${CONFIG.UI_PREFIX}-icon-btn {
                    background: var(--tm-bg-elevated);
                    border: 1px solid var(--tm-border-light);
                    border-radius: 0.7rem; width: 2.5rem; height: 2.5rem;
                    display: flex; align-items: center; justify-content: center;
                    cursor: pointer;
                    transition: background 0.2s, border-color 0.2s; flex-shrink: 0;
                }
                .${CONFIG.UI_PREFIX}-icon-btn:hover { background: var(--tm-border); border-color: var(--tm-border-focus); }
                .${CONFIG.UI_PREFIX}-icon-btn svg { width: 1.1rem; height: 1.1rem; fill: var(--tm-text-main); transition: fill 0.2s; }
                /* Shared "active" look for any icon button — accent border +
                   accent icon, background stays as-is. Used consistently by
                   the Manage Database toggle and the Featured trigger button alike. */
                .${CONFIG.UI_PREFIX}-icon-btn-active { border-color: var(--tm-primary); }
                .${CONFIG.UI_PREFIX}-icon-btn-active svg { fill: var(--tm-primary); }

                @keyframes tmSpin { 100% { transform: rotate(-360deg); } }
                .${CONFIG.UI_PREFIX}-spin svg { animation: tmSpin 1s linear infinite; }

                .${CONFIG.UI_PREFIX}-notification-dot {
                    position: absolute;
                    top: -2px; right: -2px; width: 10px; height: 10px;
                    background-color: var(--tm-danger); border-radius: 50%; border: 2px solid var(--tm-bg-elevated); box-sizing: content-box;
                }

                /* ── Toast Notifications ──────────────────────────────────── */
                #${CONFIG.UI_PREFIX}-toast-wrapper {
                    position: fixed;
                    top: calc(100vh - 2rem); left: 50vw; transform: translate(-50%, -100%);
                    width: max-content; max-width: calc(100vw - 2rem);
                    display: flex; flex-direction: column; gap: 0.8rem; z-index: ${CONFIG.OVERLAY_Z_INDEX + 10};
                    pointer-events: none; align-items: center;
                    font-family: 'Inter', -apple-system, sans-serif;
                }
                .${CONFIG.UI_PREFIX}-toast {
                    background: rgba(20,20,24,0.45);
                    backdrop-filter: blur(14px) saturate(180%);
                    -webkit-backdrop-filter: blur(14px) saturate(180%);
                    border: 1px solid rgba(255,255,255,0.18);
                    color: #fff; padding: 0.55rem 0.85rem 0.7rem; border-radius: 0.9rem;
                    font-size: 0.78rem; font-weight: 500;
                    text-shadow: 0 0 0.25rem rgba(0,0,0,0.8);
                    box-shadow:
                        inset 0 0.09rem 0 rgba(255,255,255,0.35),
                        inset 0 -0.09rem 0 rgba(255,255,255,0.06),
                        0 0.4rem 1.25rem rgba(0,0,0,0.32);
                    display: flex; align-items: center; gap: 0.6rem; pointer-events: auto;
                    box-sizing: border-box; width: 20rem; max-width: calc(100vw - 2rem); position: relative; overflow: hidden; will-change: transform, opacity;
                }
                .${CONFIG.UI_PREFIX}-dl-toast { flex-direction: column; align-items: flex-start; gap: 0; padding: 0.55rem 0.75rem 0.7rem; }
                .${CONFIG.UI_PREFIX}-dl-info  { display: flex; flex-direction: column; gap: 0.2rem; width: 100%; }
                .${CONFIG.UI_PREFIX}-dl-title  { font-weight: 600; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; max-width: 100%; }
                .${CONFIG.UI_PREFIX}-dl-status { font-size: 0.7rem; color: rgba(255,255,255,0.8); font-variant-numeric: tabular-nums; }
                .${CONFIG.UI_PREFIX}-progress-bg   { position: absolute; bottom: 0; left: 0; width: 100%; height: 3px; background: rgba(255,255,255,0.1); }
                .${CONFIG.UI_PREFIX}-progress-fill { height: 100%; background: var(--tm-primary); border-radius: 2px; }
                .${CONFIG.UI_PREFIX}-toast:not(.${CONFIG.UI_PREFIX}-dl-toast)::after { content: ''; position: absolute; bottom: 0; left: 0; width: 100%; height: 3px; background: var(--tm-primary); }
                .${CONFIG.UI_PREFIX}-toast.syncing:not(.${CONFIG.UI_PREFIX}-dl-toast)::after { background: var(--tm-warning); }
                .${CONFIG.UI_PREFIX}-toast.success:not(.${CONFIG.UI_PREFIX}-dl-toast)::after { background: var(--tm-success); }
                .${CONFIG.UI_PREFIX}-toast.error:not(.${CONFIG.UI_PREFIX}-dl-toast)::after   { background: var(--tm-danger); }
                .${CONFIG.UI_PREFIX}-toast.syncing  .${CONFIG.UI_PREFIX}-progress-fill { background: var(--tm-warning); }
                .${CONFIG.UI_PREFIX}-toast.success  .${CONFIG.UI_PREFIX}-progress-fill { background: var(--tm-success); }
                .${CONFIG.UI_PREFIX}-toast.error    .${CONFIG.UI_PREFIX}-progress-fill { background: var(--tm-danger); }
                .${CONFIG.UI_PREFIX}-countdown-text { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
                @keyframes tmToastFadeIn   { from { opacity: 0; transform: translateY(20px) scale(0.95); } to { opacity: 1; transform: translateY(0) scale(1); } }
                @keyframes tmToastFadeOut  { from { opacity: 1; transform: translateY(0) scale(1); height: auto; } to { opacity: 0; transform: translateY(20px) scale(0.95); margin-top: -10px; } }
                @keyframes tmCountdownFill   { 0% { background-color: var(--tm-success); } 50% { background-color: var(--tm-warning); } 100% { background-color: var(--tm-danger); } }
                @keyframes tmCountdownWidth  { 0% { width: 100%; } 100% { width: 0%; } }
                .${CONFIG.UI_PREFIX}-cancel-btn {
                    background: rgba(255,255,255,0.12);
                    color: #fff; border: 1px solid rgba(255,255,255,0.22);
                    box-shadow: inset 0 0.06rem 0 rgba(255,255,255,0.3);
                    padding: 0.25rem 0.55rem; border-radius: 999px; font-size: 0.72rem;
                    cursor: pointer; transition: background 0.2s, border-color 0.2s;
                    outline: none; flex-shrink: 0;
                }
                .${CONFIG.UI_PREFIX}-cancel-btn:hover { background: rgba(255,255,255,0.25); border-color: rgba(255,255,255,0.45); }
                .${CONFIG.UI_PREFIX}-cancel-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }

                /* ── Queue Panel Items ────────────────────────────────────── */
                .${CONFIG.UI_PREFIX}-queue-item {
                    position: absolute;
                    top: 0; left: 0; width: 100%; height: 42px;
                    background: var(--tm-bg-input); border: 1px solid var(--tm-border-light);
                    border-radius: 0.6rem; padding: 0 0.8rem;
                    display: flex;
                    justify-content: space-between; align-items: center; gap: 0.5rem;
                    transition: background 0.15s; box-sizing: border-box; will-change: transform;
                }
                .${CONFIG.UI_PREFIX}-queue-item:hover { background: var(--tm-bg-hover); border-color: var(--tm-border-focus); }
                .${CONFIG.UI_PREFIX}-history-selected { border-color: var(--tm-danger) !important; background: rgba(229,115,115,0.1) !important; }
                .${CONFIG.UI_PREFIX}-queue-remove {
                    background: none;
                    border: none; color: var(--tm-danger); cursor: pointer;
                    padding: 0 0.5rem 0 0; font-size: 1rem; font-weight: bold; line-height: 1; transition: color 0.2s;
                }
                .${CONFIG.UI_PREFIX}-queue-remove:hover { color: var(--tm-text-main); }

                /* ── Search & Toolbar ─────────────────────────────────────── */
                .${CONFIG.UI_PREFIX}-search-container { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem; flex-shrink: 0; }
                .${CONFIG.UI_PREFIX}-search-input {
                    flex-grow: 1;
                    min-width: 0; background: var(--tm-bg-input); border: 1px solid var(--tm-border-light);
                    border-radius: 0.8rem; padding: 0.8rem 1rem; color: var(--tm-text-main);
                    font-size: 0.95rem; outline: none;
                    box-sizing: border-box; transition: border-color 0.2s, background 0.2s;
                }
                .${CONFIG.UI_PREFIX}-search-input:focus { border-color: var(--tm-text-dark); background: var(--tm-bg-elevated); }

                /* ── Virtual List Architecture ────────────────────────────── */
                .${CONFIG.UI_PREFIX}-list-wrapper { flex-grow: 1; min-height: 0; width: 100%; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-start; }
                .${CONFIG.UI_PREFIX}-list { width: 100%; overflow-y: auto; overflow-x: hidden; position: relative; padding-right: 0.5rem; box-sizing: border-box; outline: none; }
                .${CONFIG.UI_PREFIX}-list::-webkit-scrollbar { width: 6px; }
                .${CONFIG.UI_PREFIX}-list::-webkit-scrollbar-thumb { background: var(--tm-border-light); border-radius: 10px; }
                .${CONFIG.UI_PREFIX}-list-inner { position: relative; width: 100%; min-height: 100%; }
                .${CONFIG.UI_PREFIX}-empty-state { position: absolute; top: 2rem; width: 100%; text-align: center; color: var(--tm-text-dark); font-size: 0.9rem; font-style: italic; }

                .${CONFIG.UI_PREFIX}-item {
                    position: absolute;
                    top: 0; left: 0; width: 100%; height: 42px;
                    background: #141414; border: 1px solid var(--${CONFIG.UI_PREFIX}-trending-tint, transparent); padding: 0 1rem; border-radius: 0.8rem;
                    cursor: pointer; transition: background 0.15s, border-color 0.3s; font-size: 0.85rem;
                    display: flex; justify-content: space-between; align-items: center;
                    box-sizing: border-box; will-change: transform;
                }
                .${CONFIG.UI_PREFIX}-item:hover {
                    /* No border-color change here on purpose — the border
                       always reflects trending score (see --xiv-trending-tint
                       above), including while hovered/selected. Selection
                       feedback comes entirely from the background tint. */
                    background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, ${CONFIG.ITEM_HOVER_TINT_OPACITY});
                }
                .${CONFIG.UI_PREFIX}-item.active-focus {
                    background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, ${CONFIG.ITEM_ACTIVE_TINT_OPACITY});
                }

                .${CONFIG.UI_PREFIX}-badge {
                    font-size: 0.7rem;
                    color: var(--tm-text-subtle); background: var(--tm-bg-elevated); padding: 0.2rem 0.5rem;
                    border-radius: 0.4rem; border: 1px solid #252525; font-weight: 500;
                    transition: background 0.2s, border-color 0.2s, color 0.2s;
                }
                .${CONFIG.UI_PREFIX}-badge.accent { color: var(--tm-text-muted); border-color: var(--tm-border-focus); background: var(--tm-border); }
                .${CONFIG.UI_PREFIX}-badge-actionable:hover       { background: var(--tm-bg-hover-subtle); border-color: var(--tm-border-focus); color: var(--tm-text-main); cursor: pointer; }
                .${CONFIG.UI_PREFIX}-badge-actionable.accent:hover { background: var(--tm-border-light); border-color: var(--tm-text-dark); color: var(--tm-text-main); }

                /* Compact "View Links" trigger on Recent/Trending/History
                   rows. Dim when the target has no saved links yet, lit
                   once it does — mirrors the main list's per-row globe
                   icon so the indicator means the same thing everywhere. */
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn {
                    background: transparent; border: none; cursor: pointer;
                    padding: 0.25rem; border-radius: 0.4rem;
                    display: flex; align-items: center; justify-content: center;
                    flex-shrink: 0; transition: background 0.2s;
                }
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn:hover,
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn:focus-visible {
                    background: var(--tm-bg-hover-subtle);
                    outline: 1px solid var(--tm-border-focus); outline-offset: -1px;
                }
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn svg {
                    width: 1rem; height: 1rem;
                    fill: var(--tm-text-dark); opacity: 0.6;
                    transition: fill 0.2s, opacity 0.2s;
                }
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn:hover svg,
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn:focus-visible svg { fill: var(--tm-text-main); opacity: 1; }
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn-filled svg { fill: var(--tm-text-muted); opacity: 1; }
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn-filled:hover svg,
                .${CONFIG.UI_PREFIX}-sidepanel-globe-btn-filled:focus-visible svg { fill: var(--tm-text-main); }

                /* ── Trending Panel Member/Group Sliding Toggle ────────────── */
                .${CONFIG.UI_PREFIX}-trending-switch {
                    position: relative;
                    display: block;
                    width: calc(100% - 2 * clamp(0.6rem, 2vw, 0.9rem));
                    margin: 0 clamp(0.6rem, 2vw, 0.9rem) 0.7rem;
                    height: 2.2rem;
                    cursor: pointer;
                }
                .${CONFIG.UI_PREFIX}-trending-switch-checkbox {
                    position: absolute;
                    opacity: 0; width: 0; height: 0;
                }
                .${CONFIG.UI_PREFIX}-trending-switch-track {
                    position: absolute;
                    inset: 0;
                    background: var(--tm-bg-elevated);
                    border: 1px solid var(--tm-border-light);
                    border-radius: 999px;
                    display: flex; align-items: center;
                    padding: 0.2rem;
                    overflow: hidden;
                    transition: border-color 0.2s ease;
                }
                .${CONFIG.UI_PREFIX}-trending-switch-checkbox:focus-visible ~ .${CONFIG.UI_PREFIX}-trending-switch-track {
                    outline: 2px solid var(--tm-primary); outline-offset: 2px;
                }
                .${CONFIG.UI_PREFIX}-trending-switch-labels {
                    position: relative;
                    z-index: 1;
                    display: flex; width: 100%;
                }
                .${CONFIG.UI_PREFIX}-trending-switch-member,
                .${CONFIG.UI_PREFIX}-trending-switch-group {
                    flex: 1;
                    text-align: center;
                    font-size: 0.75rem; font-weight: 700; letter-spacing: 0.03em;
                    color: var(--tm-text-dim);
                    transition: color 0.2s ease;
                }
                .${CONFIG.UI_PREFIX}-trending-switch-checkbox:not(:checked) ~ .${CONFIG.UI_PREFIX}-trending-switch-track .${CONFIG.UI_PREFIX}-trending-switch-member,
                .${CONFIG.UI_PREFIX}-trending-switch-checkbox:checked ~ .${CONFIG.UI_PREFIX}-trending-switch-track .${CONFIG.UI_PREFIX}-trending-switch-group {
                    color: var(--tm-text-main);
                }
                .${CONFIG.UI_PREFIX}-trending-switch-thumb {
                    position: absolute;
                    top: 0.2rem; bottom: 0.2rem; left: 0.2rem;
                    width: calc(50% - 0.2rem);
                    background: var(--tm-primary);
                    border-radius: 999px;
                    box-shadow: 0 1px 3px rgba(0,0,0,0.3);
                    transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                    will-change: transform;
                    transform: translateZ(0);
                    z-index: 0;
                }
                .${CONFIG.UI_PREFIX}-trending-switch-checkbox:checked ~ .${CONFIG.UI_PREFIX}-trending-switch-track .${CONFIG.UI_PREFIX}-trending-switch-thumb {
                    transform: translateX(100%) translateZ(0);
                }

                /* ── Featured Member (inline panel accordion) ─────────────── */
                .${CONFIG.UI_PREFIX}-featured-section {
                    display: grid;
                    grid-template-rows: 0fr;
                    transition: grid-template-rows 0.25s ease;
                    flex-shrink: 0;
                    width: calc(100% - 2 * clamp(0.6rem, 2vw, 0.9rem));
                    margin: 0 clamp(0.6rem, 2vw, 0.9rem);
                    box-sizing: border-box;
                }
                .${CONFIG.UI_PREFIX}-featured-section-open {
                    grid-template-rows: 1fr;
                    margin-bottom: 0.75rem;
                }
                .${CONFIG.UI_PREFIX}-featured-section-inner { overflow: hidden; min-height: 0; }
                .${CONFIG.UI_PREFIX}-featured-card {
                    background: var(--tm-bg-elevated);
                    border: 1px solid var(--tm-border-light);
                    border-radius: 1rem;
                    padding: 0.65rem 0.9rem;
                    display: flex; flex-direction: column; gap: 0.35rem;
                    box-sizing: border-box;
                    position: relative;
                }
                .${CONFIG.UI_PREFIX}-featured-card-header { display: flex; align-items: center; }
                .${CONFIG.UI_PREFIX}-featured-label {
                    font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em;
                    color: var(--tm-text-subtle); font-weight: 600;
                    padding-right: 2.6rem;
                }
                .${CONFIG.UI_PREFIX}-featured-reroll-btn {
                    position: absolute;
                    top: 0.65rem; right: 0.9rem;
                }
                .${CONFIG.UI_PREFIX}-featured-reroll-btn.reroll-cooldown { opacity: 0.4; cursor: not-allowed; }
                .${CONFIG.UI_PREFIX}-featured-name {
                    display: block; width: 100%; margin-top: 0.2rem;
                    padding-right: 2.6rem; box-sizing: border-box;
                    font-size: clamp(0.7rem, 1.4vw, 0.9rem); font-weight: 700; color: var(--tm-primary);
                    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
                }
                /* Clickability is signaled by cursor + opacity shift, never
                   by underline-on-hover (kept consistent with the no-underline
                   rule applied to every link/actionable text in this app). */
                .${CONFIG.UI_PREFIX}-featured-name-actionable { cursor: pointer; outline: none; }
                .${CONFIG.UI_PREFIX}-featured-name-actionable:hover,
                .${CONFIG.UI_PREFIX}-featured-name-actionable:focus-visible { opacity: 0.8; }
                .${CONFIG.UI_PREFIX}-featured-meta-row {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.6rem;
                    margin-top: 0.4rem;
                }
                .${CONFIG.UI_PREFIX}-featured-ticket-badge {
                    display: flex; align-items: center; gap: 0.3rem;
                    font-size: clamp(0.65rem, 0.6rem + 0.2vw, 0.75rem);
                    white-space: nowrap;
                    flex-shrink: 0;
                }
                .${CONFIG.UI_PREFIX}-featured-ticket-badge-svg {
                    width: 0.85rem; height: 0.85rem; fill: currentColor; flex-shrink: 0;
                }
                .${CONFIG.UI_PREFIX}-featured-group-badge {
                    min-width: 0; flex-shrink: 1;
                    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
                }
                .${CONFIG.UI_PREFIX}-featured-progress-track {
                    height: 0.35rem; border-radius: 0.2rem; overflow: hidden;
                    background: var(--tm-border-light); margin-top: 0.55rem;
                }
                .${CONFIG.UI_PREFIX}-featured-progress-fill {
                    height: 100%; width: 100%; border-radius: 0.2rem; background: var(--tm-primary);
                }
                .${CONFIG.UI_PREFIX}-featured-empty { font-size: 0.85rem; color: var(--tm-text-dim); text-align: center; padding: 0.4rem 0; }

                /* ── Footer & Action Buttons ──────────────────────────────── */
                .${CONFIG.UI_PREFIX}-footer       { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--tm-border); flex-shrink: 0; display: flex; flex-direction: column; gap: 0.5rem; }
                .${CONFIG.UI_PREFIX}-panel-footer { margin-top: auto; padding-top: 1rem; border-top: 1px solid var(--tm-border); display: none; }
                .${CONFIG.UI_PREFIX}-btn-row      { display: flex; gap: 0.5rem; width: 100%; }
                /* Directory mode: nothing to save, so the save controls are not shown at all. */
                #${CONFIG.UI_PREFIX}-overlay.${CONFIG.UI_PREFIX}-browse-only .${CONFIG.UI_PREFIX}-btn-row,
                #${CONFIG.UI_PREFIX}-overlay.${CONFIG.UI_PREFIX}-browse-only .${CONFIG.UI_PREFIX}-multiselect-btn { display: none !important; }
                .${CONFIG.UI_PREFIX}-action-btn {
                    flex: 1;
                    display: flex; align-items: center; justify-content: center;
                    background: var(--tm-bg-elevated); color: var(--tm-text-dim); border: 1px dashed var(--tm-border-focus); padding: 0.8rem;
                    border-radius: 0.8rem; cursor: pointer;
                    font-size: 0.9rem; transition: background 0.2s, border-color 0.2s, color 0.2s; outline: none;
                }
                .${CONFIG.UI_PREFIX}-action-btn:hover:not(:disabled),
                .${CONFIG.UI_PREFIX}-action-btn:focus:not(:disabled) { background: var(--tm-border); color: var(--tm-text-main); border-color: var(--tm-text-dark); }
                .${CONFIG.UI_PREFIX}-action-btn:disabled { opacity: 0.4; cursor: not-allowed; pointer-events: none; }

                /* ── Custom Input Prompt ──────────────────────────────────── */
                .${CONFIG.UI_PREFIX}-custom-wrapper  { display: none; width: 100%; gap: 0.5rem; align-items: center; }
                .${CONFIG.UI_PREFIX}-custom-input    { background: var(--tm-bg-input); border: 1px solid var(--tm-border-light); border-radius: 0.5rem; padding: 0.7rem 0.8rem; color: var(--tm-text-main); font-size: 0.9rem; outline: none; transition: border-color 0.2s, background 0.2s; }
                .${CONFIG.UI_PREFIX}-custom-input:focus { border-color: var(--tm-text-dark); background: var(--tm-bg-elevated); }
                .${CONFIG.UI_PREFIX}-custom-confirm, .${CONFIG.UI_PREFIX}-custom-cancel { background: var(--tm-bg-elevated); color: var(--tm-text-main); border: 1px solid #444; padding: 0.7rem 1rem; border-radius: 0.5rem; cursor: pointer; font-size: 0.9rem; transition: background 0.2s; }
                .${CONFIG.UI_PREFIX}-custom-confirm       { background: var(--tm-confirm-bg); border-color: var(--tm-confirm-border); color: var(--tm-confirm-text); }
                .${CONFIG.UI_PREFIX}-custom-confirm:hover { background: var(--tm-confirm-hover); }
                .${CONFIG.UI_PREFIX}-custom-cancel:hover  { background: var(--tm-bg-hover-subtle); border-color: var(--tm-text-dark); }

                /* ── Input Clear Button ───────────────────────────────────── */
                .${CONFIG.UI_PREFIX}-input-clear-wrapper { position: relative; display: flex; align-items: center; flex-grow: 1; min-width: 0; }
                .${CONFIG.UI_PREFIX}-input-clear-wrapper input { width: 100%; padding-right: 2.2rem; box-sizing: border-box; }
                /* ── Title Suggestions Dropdown ──────────────────────────────
                   Anchored to the same wrapper as the clear button (which is
                   already position:relative), so it floats directly under
                   the Title field regardless of where that field sits. */
                .${CONFIG.UI_PREFIX}-suggestions-dropdown {
                    position: absolute; top: calc(100% + 0.3rem); left: 0; right: 0;
                    background: var(--tm-bg-elevated); border: 1px solid var(--tm-border-light);
                    border-radius: 0.6rem; max-height: 12rem; overflow-y: auto;
                    z-index: 30; box-shadow: 0 0.4rem 1rem rgba(0, 0, 0, 0.4);
                }
                .${CONFIG.UI_PREFIX}-suggestions-dropdown::-webkit-scrollbar { width: 6px; }
                .${CONFIG.UI_PREFIX}-suggestions-dropdown::-webkit-scrollbar-thumb { background: var(--tm-border-light); border-radius: 10px; }
                .${CONFIG.UI_PREFIX}-suggestion-item {
                    display: block; width: 100%; text-align: left; background: transparent; border: none;
                    color: var(--tm-text-main); font-size: 0.88rem; font-family: inherit;
                    padding: 0.55rem 0.8rem; cursor: pointer; white-space: nowrap;
                    overflow: hidden; text-overflow: ellipsis; transition: background 0.15s;
                }
                .${CONFIG.UI_PREFIX}-suggestion-item:hover,
                .${CONFIG.UI_PREFIX}-suggestion-item:focus { background: var(--tm-bg-hover-subtle); outline: none; }
                .${CONFIG.UI_PREFIX}-input-clear-btn {
                    position: absolute;
                    right: 0.4rem; top: 50%; transform: translateY(-50%);
                    width: 1.5rem; height: 1.5rem; display: flex; align-items: center; justify-content: center;
                    background: transparent; border: none;
                    border-radius: 50%; color: var(--tm-text-dim);
                    font-size: 1.1rem; line-height: 1; cursor: pointer; opacity: 0; pointer-events: none;
                    transition: opacity 0.15s, background 0.15s, color 0.15s;
                }
                .${CONFIG.UI_PREFIX}-input-clear-btn.${CONFIG.UI_PREFIX}-visible { opacity: 1; pointer-events: auto; }
                .${CONFIG.UI_PREFIX}-input-clear-btn:hover,
                .${CONFIG.UI_PREFIX}-input-clear-btn:focus { background: var(--tm-bg-hover-subtle); color: var(--tm-text-main); outline: none; }
                /* Shares the same corner slot as the clear button above —
                   the two are mutually exclusive (empty vs has-value), so
                   no layout conflict ever arises between them. */
                .${CONFIG.UI_PREFIX}-input-paste-btn {
                    position: absolute;
                    right: 0.4rem; top: 50%; transform: translateY(-50%);
                    width: 1.5rem; height: 1.5rem; display: flex; align-items: center; justify-content: center;
                    background: transparent; border: none; padding: 0;
                    border-radius: 50%; color: var(--tm-text-dim);
                    cursor: pointer; opacity: 0; pointer-events: none;
                    transition: opacity 0.15s, background 0.15s, color 0.15s;
                }
                .${CONFIG.UI_PREFIX}-input-paste-btn svg { width: 0.95rem; height: 0.95rem; fill: currentColor; }
                .${CONFIG.UI_PREFIX}-input-paste-btn.${CONFIG.UI_PREFIX}-visible { opacity: 1; pointer-events: auto; }
                .${CONFIG.UI_PREFIX}-input-paste-btn:hover,
                .${CONFIG.UI_PREFIX}-input-paste-btn:focus { background: var(--tm-bg-hover-subtle); color: var(--tm-text-main); outline: none; }

                /* Token lock — shares the same corner slot as clear/paste,
                   but is mutually exclusive with both via the wrapper's
                   "locked" state: while locked, editing is blocked anyway,
                   so clear/paste are hidden and this is the only icon
                   shown. */
                .${CONFIG.UI_PREFIX}-input-clear-wrapper.${CONFIG.UI_PREFIX}-locked .${CONFIG.UI_PREFIX}-input-clear-btn,
                .${CONFIG.UI_PREFIX}-input-clear-wrapper.${CONFIG.UI_PREFIX}-locked .${CONFIG.UI_PREFIX}-input-paste-btn {
                    display: none;
                }
                .${CONFIG.UI_PREFIX}-input-lock-btn {
                    position: absolute;
                    right: 0.4rem; top: 50%; transform: translateY(-50%);
                    width: 1.5rem; height: 1.5rem; display: none; align-items: center; justify-content: center;
                    background: transparent; border: none; padding: 0;
                    border-radius: 50%; color: var(--tm-text-dim);
                    cursor: pointer;
                    transition: background 0.15s, color 0.15s;
                }
                .${CONFIG.UI_PREFIX}-input-clear-wrapper.${CONFIG.UI_PREFIX}-locked .${CONFIG.UI_PREFIX}-input-lock-btn { display: flex; }
                .${CONFIG.UI_PREFIX}-input-lock-btn svg { width: 0.95rem; height: 0.95rem; fill: currentColor; }
                .${CONFIG.UI_PREFIX}-input-lock-btn:hover,
                .${CONFIG.UI_PREFIX}-input-lock-btn:focus { background: var(--tm-bg-hover-subtle); color: var(--tm-primary); outline: none; }
                .${CONFIG.UI_PREFIX}-settings-input:read-only {
                    color: var(--tm-text-muted); cursor: default;
                }

                /* ── Manage Bar ─────────────────────────────────────────────── */
                .${CONFIG.UI_PREFIX}-manage-bar       { display: none; gap: 0.5rem; margin-bottom: 1rem; flex-shrink: 0; transition: opacity 0.2s; }
                .${CONFIG.UI_PREFIX}-manage-input     { flex-grow: 1; background: var(--tm-bg-input); border: 1px solid var(--tm-border-light); border-radius: 0.6rem; padding: 0.7rem 0.8rem; color: var(--tm-text-main); font-size: 0.9rem; outline: none; transition: border-color 0.2s; }
                .${CONFIG.UI_PREFIX}-manage-input:focus { border-color: var(--tm-text-dark); }
                .${CONFIG.UI_PREFIX}-manage-add-btn   { background: #222; color: var(--tm-text-main); border: 1px solid var(--tm-border-light); border-radius: 0.6rem; padding: 0.7rem 1rem; font-size: 0.85rem; cursor: pointer; white-space: nowrap; transition: background 0.2s, border-color 0.2s; }
                .${CONFIG.UI_PREFIX}-manage-add-btn:hover:not(:disabled) { background: var(--tm-border-light); border-color: var(--tm-border-focus); }
                .${CONFIG.UI_PREFIX}-edit-item-btn, .${CONFIG.UI_PREFIX}-delete-btn { background: transparent; border: none; cursor: pointer; padding: 0.3rem; display: flex; align-items: center; justify-content: center; border-radius: 0.4rem; transition: background 0.2s; }
                .${CONFIG.UI_PREFIX}-edit-item-btn svg, .${CONFIG.UI_PREFIX}-delete-btn svg { width: 1.1rem; height: 1.1rem; transition: fill 0.2s; }
                .${CONFIG.UI_PREFIX}-edit-item-btn svg         { fill: var(--tm-text-muted); }
                .${CONFIG.UI_PREFIX}-edit-item-btn:hover       { background: rgba(255,255,255,0.15); }
                .${CONFIG.UI_PREFIX}-edit-item-btn:hover svg   { fill: var(--tm-text-main); }
                .${CONFIG.UI_PREFIX}-delete-btn svg            { fill: var(--tm-danger); }
                .${CONFIG.UI_PREFIX}-delete-btn:hover          { background: rgba(229,115,115,0.15); }

                /* ── Settings Panel ───────────────────────────────────────── */
                .${CONFIG.UI_PREFIX}-config-wrapper { display: none; flex-direction: column; height: 100%; overflow: hidden; }
                .${CONFIG.UI_PREFIX}-config-body    { flex-grow: 1; overflow-y: auto; overflow-x: hidden; padding-right: 0.5rem; display: flex; flex-direction: column; }
                .${CONFIG.UI_PREFIX}-config-body::-webkit-scrollbar       { width: 6px; }
                .${CONFIG.UI_PREFIX}-config-body::-webkit-scrollbar-thumb { background: var(--tm-border-light); border-radius: 10px; }
                .${CONFIG.UI_PREFIX}-config-footer  { flex-shrink: 0; padding-top: 1rem; margin-top: 0.5rem; border-top: 1px solid var(--tm-border); display: flex; }

                /* One section-header style used everywhere in Settings —
                   this is the fix for the reported inconsistency (Token's
                   label used to look nothing like Backup/Maintenance's
                   headers, despite all three being the same kind of thing).
                   Every settings section is wrapped in
                   .settings-section-group, which owns the spacing/divider
                   between sections so nothing needs one-off margins. */
                .${CONFIG.UI_PREFIX}-settings-section-group {
                    display: flex; flex-direction: column; gap: 0.7rem;
                    padding-bottom: 1rem; margin-bottom: 1rem;
                    border-bottom: 1px solid var(--tm-border);
                }
                .${CONFIG.UI_PREFIX}-settings-section-group:last-child {
                    padding-bottom: 0; margin-bottom: 0; border-bottom: none;
                }
                .${CONFIG.UI_PREFIX}-settings-section-header {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
                }
                .${CONFIG.UI_PREFIX}-settings-section {
                    display: flex; align-items: center; gap: 0.4rem;
                    font-size: 0.72rem; font-weight: 700; letter-spacing: 0.04em;
                    color: var(--tm-text-dim); text-transform: uppercase;
                    min-width: 0;
                }
                .${CONFIG.UI_PREFIX}-settings-section-action {
                    background: transparent; border: none; padding: 0;
                    font-size: 0.7rem; font-weight: 600; color: var(--tm-text-dim);
                    text-decoration: underline; text-underline-offset: 2px;
                    cursor: pointer; flex-shrink: 0;
                }
                .${CONFIG.UI_PREFIX}-settings-section-action:hover { color: var(--tm-primary); }

                .${CONFIG.UI_PREFIX}-settings-field { display: flex; flex-direction: column; gap: 0.3rem; }
                .${CONFIG.UI_PREFIX}-settings-field label { font-size: 0.8rem; color: var(--tm-text-muted); font-weight: 500; text-align: left; }
                .${CONFIG.UI_PREFIX}-settings-input { background: var(--tm-bg-input); border: 1px solid var(--tm-border-light); border-radius: 0.6rem; padding: 0.7rem 0.8rem; color: var(--tm-text-main); font-size: 0.9rem; outline: none; transition: border-color 0.2s, background 0.2s; }
                .${CONFIG.UI_PREFIX}-settings-input:focus { border-color: var(--tm-primary); background: var(--tm-bg-elevated); }
                .${CONFIG.UI_PREFIX}-settings-save-btn    { width: 100%; background: var(--tm-primary); color: var(--tm-text-main); border: none; border-radius: 0.6rem; padding: 0.8rem; font-size: 0.95rem; font-weight: 600; cursor: pointer; transition: background 0.2s; }
                .${CONFIG.UI_PREFIX}-settings-utility-btn { width: 100%; background: transparent; color: var(--tm-text-main); border: 1px solid var(--tm-border-light); border-radius: 0.6rem; padding: 0.7rem; font-size: 0.9rem; font-weight: 500; cursor: pointer; transition: background 0.2s, border-color 0.2s; }
                .${CONFIG.UI_PREFIX}-settings-utility-btn:hover { background: var(--tm-bg-hover-subtle); border-color: var(--tm-text-dark); }

                /* ── Keyboard Shortcuts list ──────────────────────────────── */
                .${CONFIG.UI_PREFIX}-shortcut-list { display: flex; flex-direction: column; gap: 0.35rem; }
                .${CONFIG.UI_PREFIX}-shortcut-category {
                    font-size: 0.68rem; font-weight: 600; letter-spacing: 0.03em;
                    color: var(--tm-text-dark); text-transform: uppercase;
                    margin-top: 0.5rem;
                }
                .${CONFIG.UI_PREFIX}-shortcut-category:first-child { margin-top: 0; }
                .${CONFIG.UI_PREFIX}-shortcut-row {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.6rem;
                    background: var(--tm-bg-input); border: 1px solid transparent;
                    border-radius: 0.5rem; padding: 0.5rem 0.6rem;
                    transition: border-color 0.15s;
                }
                .${CONFIG.UI_PREFIX}-shortcut-row.${CONFIG.UI_PREFIX}-shortcut-row-error { border-color: var(--tm-danger); }
                .${CONFIG.UI_PREFIX}-shortcut-label {
                    font-size: 0.82rem; color: var(--tm-text-main);
                    flex: 1 1 auto; min-width: 0; overflow-wrap: break-word;
                }
                .${CONFIG.UI_PREFIX}-shortcut-controls { display: flex; align-items: center; gap: 0.3rem; flex-shrink: 0; }
                .${CONFIG.UI_PREFIX}-shortcut-keybind {
                    font-family: inherit; font-size: 0.75rem; font-weight: 600;
                    color: var(--tm-text-main); background: var(--tm-bg-elevated);
                    border: 1px solid var(--tm-border-light); border-radius: 0.4rem;
                    padding: 0.3rem 0.6rem; cursor: pointer; white-space: nowrap;
                    min-width: 5.5rem; text-align: center;
                    transition: border-color 0.15s, background 0.15s, color 0.15s;
                }
                .${CONFIG.UI_PREFIX}-shortcut-keybind:hover { border-color: var(--tm-primary); }
                .${CONFIG.UI_PREFIX}-shortcut-keybind:focus { outline: none; border-color: var(--tm-primary); }
                .${CONFIG.UI_PREFIX}-shortcut-keybind.${CONFIG.UI_PREFIX}-listening {
                    border-color: var(--tm-primary); color: var(--tm-primary);
                    background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, 0.14);
                }
                .${CONFIG.UI_PREFIX}-shortcut-reset-btn {
                    width: 1.6rem; height: 1.6rem; display: flex; align-items: center; justify-content: center;
                    background: transparent; border: none; border-radius: 50%;
                    color: var(--tm-text-dim); cursor: pointer; flex-shrink: 0;
                    transition: background 0.15s, color 0.15s;
                }
                .${CONFIG.UI_PREFIX}-shortcut-reset-btn:disabled { opacity: 0; pointer-events: none; }
                .${CONFIG.UI_PREFIX}-shortcut-reset-btn:hover { background: var(--tm-bg-hover-subtle); color: var(--tm-primary); }
                .${CONFIG.UI_PREFIX}-shortcut-reset-btn svg { width: 0.85rem; height: 0.85rem; fill: currentColor; }
                .${CONFIG.UI_PREFIX}-shortcut-error-msg {
                    font-size: 0.72rem; color: var(--tm-danger); padding: 0 0.2rem;
                    display: none;
                }
                .${CONFIG.UI_PREFIX}-shortcut-error-msg.${CONFIG.UI_PREFIX}-visible { display: block; }

                /* ── Info Tooltip ─────────────────────────────────────────── */
                .${CONFIG.UI_PREFIX}-tooltip-wrapper { position: relative; display: inline-flex; }
                .${CONFIG.UI_PREFIX}-tooltip-icon {
                    width: 1rem; height: 1rem; border-radius: 50%;
                    background: var(--tm-bg-elevated); border: 1px solid var(--tm-border-light);
                    color: var(--tm-text-dim); font-size: 0.65rem; font-weight: 700;
                    line-height: 1; cursor: help; display: flex; align-items: center;
                    justify-content: center; padding: 0; text-transform: none;
                    letter-spacing: normal; transition: background 0.15s, color 0.15s;
                }
                .${CONFIG.UI_PREFIX}-tooltip-icon:hover,
                .${CONFIG.UI_PREFIX}-tooltip-icon:focus-visible {
                    background: var(--tm-primary); color: var(--tm-text-main); border-color: var(--tm-primary);
                }
                .${CONFIG.UI_PREFIX}-tooltip-bubble {
                    position: absolute; bottom: calc(100% + 0.5rem); left: 0;
                    transform: translateY(0.3rem);
                    width: max-content; max-width: 14rem;
                    background: var(--tm-bg-elevated); border: 1px solid var(--tm-border-light);
                    border-radius: 0.5rem; padding: 0.55rem 0.7rem;
                    font-size: 0.78rem; font-weight: 400; color: var(--tm-text-main);
                    text-transform: none; letter-spacing: normal; line-height: 1.4;
                    box-shadow: 0 0.4rem 1rem rgba(0,0,0,0.4);
                    opacity: 0; pointer-events: none; z-index: 20;
                    transition: opacity 0.15s ease, transform 0.15s ease;
                }
                .${CONFIG.UI_PREFIX}-tooltip-icon:hover ~ .${CONFIG.UI_PREFIX}-tooltip-bubble,
                .${CONFIG.UI_PREFIX}-tooltip-icon:focus-visible ~ .${CONFIG.UI_PREFIX}-tooltip-bubble {
                    opacity: 1; transform: translateY(0);
                }

                /* ── Diagnostics Panel ────────────────────────────────────── */
                .${CONFIG.UI_PREFIX}-diagnostics-section {
                    font-size: 0.72rem;
                    font-weight: 700; letter-spacing: 0.04em;
                    color: var(--tm-text-dim); text-transform: uppercase;
                    margin: 1rem 0 0.4rem; padding-bottom: 0.3rem;
                    border-bottom: 1px solid var(--tm-border-light);
                }
                .${CONFIG.UI_PREFIX}-diagnostics-section:first-child { margin-top: 0; }
                .${CONFIG.UI_PREFIX}-diagnostics-row {
                    display: flex;
                    justify-content: space-between; align-items: baseline;
                    gap: 1rem; padding: 0.35rem 0; font-size: 0.85rem;
                }
                .${CONFIG.UI_PREFIX}-diagnostics-label { color: var(--tm-text-dim); flex-shrink: 0; }
                .${CONFIG.UI_PREFIX}-diagnostics-value { color: var(--tm-text-main); text-align: right; word-break: break-word; }
                .${CONFIG.UI_PREFIX}-settings-save-btn:hover:not(:disabled) { background: var(--tm-primary-hover); }
                .${CONFIG.UI_PREFIX}-history-delete-btn   { width: 100%; background: rgba(229,115,115,0.15); color: var(--tm-danger); border: 1px solid var(--tm-danger); border-radius: 0.6rem; padding: 0.8rem; font-size: 0.95rem; font-weight: 600; cursor: pointer; transition: background 0.2s, color 0.2s; }
                .${CONFIG.UI_PREFIX}-history-delete-btn:hover:not(:disabled) { background: var(--tm-danger); color: #fff; }
                .${CONFIG.UI_PREFIX}-settings-save-btn:disabled,
                .${CONFIG.UI_PREFIX}-history-delete-btn:disabled { opacity: 0.4; cursor: not-allowed; border-color: var(--tm-border-focus); color: var(--tm-text-dark); background: var(--tm-bg-elevated); }

                /* ── Global Hover Rule ────────────────────────────────────── */
                /* Applies to every current and future <a> in the overlay:
                   clickable affordance always comes from cursor/opacity/border
                   changes here, never from a hover underline. */
                #${CONFIG.UI_PREFIX}-overlay a:hover { text-decoration: none; }

                /* ── Comments Accordion (sits above the Links view, per-group/
                   member free-text note independent of Links) ───────────── */
                .${CONFIG.UI_PREFIX}-comments-accordion {
                    display: none; flex-direction: column; flex-shrink: 0; width: 100%;
                    margin-bottom: 0.6rem; box-sizing: border-box;
                }
                .${CONFIG.UI_PREFIX}-comments-header {
                    display: flex; align-items: center; gap: 0.6rem; width: 100%;
                    min-height: 42px; padding: 0 1rem; box-sizing: border-box;
                    background: #141414; border: 1px solid var(--tm-border-focus);
                    border-radius: 0.8rem; cursor: pointer;
                    transition: border-color 0.2s, background 0.2s;
                }
                .${CONFIG.UI_PREFIX}-comments-header:hover,
                .${CONFIG.UI_PREFIX}-comments-header:focus-visible {
                    border-color: var(--tm-border-light);
                }
                /* Real pink accent (var(--tm-primary)) — deliberately distinct
                   from the grey .badge.accent style used elsewhere, since this
                   is the one "has content" signal for this control, not a
                   static label like the group/ticket badges. */
                .${CONFIG.UI_PREFIX}-comments-header-filled {
                    border-color: var(--tm-primary); background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, 0.12);
                }
                .${CONFIG.UI_PREFIX}-comments-label { font-size: 0.9rem; font-weight: 500; flex: 1; }
                .${CONFIG.UI_PREFIX}-comments-chevron {
                    width: 1.1rem; height: 1.1rem; fill: currentColor; flex-shrink: 0;
                    transition: transform 0.2s ease;
                }
                .${CONFIG.UI_PREFIX}-comments-accordion.${CONFIG.UI_PREFIX}-comments-open .${CONFIG.UI_PREFIX}-comments-chevron {
                    transform: rotate(180deg);
                }
                /* Fixed-height expansion (not content-driven auto-grow) so the
                   links list below always resizes by the same known amount —
                   overflow is handled by the textarea's own internal scroll
                   instead of the accordion growing indefinitely. */
                .${CONFIG.UI_PREFIX}-comments-body {
                    max-height: 0; overflow: hidden;
                    transition: max-height 0.25s ease;
                }
                .${CONFIG.UI_PREFIX}-comments-accordion.${CONFIG.UI_PREFIX}-comments-open .${CONFIG.UI_PREFIX}-comments-body {
                    max-height: 9rem;
                }
                .${CONFIG.UI_PREFIX}-comments-textarea {
                    width: 100%; height: 8rem; margin-top: 0.5rem;
                    background: var(--tm-bg-input); border: 1px solid var(--tm-border-light);
                    border-radius: 0.6rem; padding: 0.7rem 0.8rem; color: var(--tm-text-main);
                    font-size: 0.88rem; font-family: inherit; outline: none; resize: none;
                    overflow-y: auto; box-sizing: border-box; transition: border-color 0.2s, background 0.2s;
                }
                    font-size: 0.88rem; font-family: inherit; outline: none; resize: vertical;
                    box-sizing: border-box; transition: border-color 0.2s, background 0.2s;
                }
                .${CONFIG.UI_PREFIX}-comments-textarea:focus {
                    border-color: var(--tm-primary); background: var(--tm-bg-elevated);
                }
                .${CONFIG.UI_PREFIX}-comments-textarea::placeholder { color: var(--tm-text-dark); }

                /* ── Links View ───────────────────────────────────────────── */
                /* Outer — flex-sized by the panel layout, not scrollable
                   itself. Mirrors .${CONFIG.UI_PREFIX}-list-wrapper exactly. */
                .${CONFIG.UI_PREFIX}-links-wrapper {
                    display: none; flex-grow: 1; min-height: 0; width: 100%;
                    overflow: hidden; flex-direction: column; justify-content: flex-start;
                }
                /* Middle — the actual scrollable element, height set explicitly
                   by the ResizeObserver (snapped to itemHeight multiples), same
                   as .${CONFIG.UI_PREFIX}-list. */
                .${CONFIG.UI_PREFIX}-links-list {
                    width: 100%; overflow-y: auto; overflow-x: hidden;
                    position: relative; padding-right: 0.5rem;
                    box-sizing: border-box; outline: none;
                }
                .${CONFIG.UI_PREFIX}-links-list::-webkit-scrollbar { width: 6px; }
                .${CONFIG.UI_PREFIX}-links-list::-webkit-scrollbar-thumb { background: var(--tm-border-light); border-radius: 10px; }
                /* Inner — height set to totalItems*itemHeight so the scrollbar
                   is correctly sized; only the currently-visible rows are
                   actually rendered inside it (real virtualization, not just
                   visual styling this time). Mirrors .${CONFIG.UI_PREFIX}-list-inner. */
                .${CONFIG.UI_PREFIX}-links-list-inner {
                    position: relative; width: 100%; min-height: 100%;
                }
                /* Matches .${CONFIG.UI_PREFIX}-item exactly — same fixed
                   height/position/transform-based placement, not flex flow,
                   so each row occupies a fixed "slot" like every other list
                   in the app. */
                .${CONFIG.UI_PREFIX}-link-item {
                    position: absolute; top: 0; left: 0; width: 100%; height: 42px;
                    background: #141414; border: 1px solid transparent;
                    padding: 0 1rem; border-radius: 0.8rem; display: flex;
                    justify-content: space-between; align-items: center; gap: 0.5rem;
                    transition: background 0.15s, border-color 0.15s;
                    box-sizing: border-box; will-change: transform;
                }
                .${CONFIG.UI_PREFIX}-link-item:hover {
                    /* Identical to .${CONFIG.UI_PREFIX}-item's hover rule on
                       purpose — one shared "hover" look across every list in
                       the panel, always derived from MAIN_ACCENT_HEX. */
                    background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, ${CONFIG.ITEM_HOVER_TINT_OPACITY});
                }
                .${CONFIG.UI_PREFIX}-link-item.active-focus {
                    background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, ${CONFIG.ITEM_ACTIVE_TINT_OPACITY});
                }
                .${CONFIG.UI_PREFIX}-link-text {
                    flex-grow: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
                    color: var(--tm-text-main) !important; text-decoration: none !important;
                    font-size: 0.95rem; outline: none;
                    /* Stretch to the full row height (not just the text's own
                       line-height) so the entire pill is clickable, not just
                       a thin strip around the visible text. */
                    align-self: stretch; display: flex; align-items: center;
                }
                .${CONFIG.UI_PREFIX}-link-actions { display: flex; align-items: center; gap: 0.2rem; flex-shrink: 0; }
                /* Full vertical + horizontal centering — not just a small
                   fixed offset from the top like the main list's empty state,
                   since a links panel is usually either fully empty or has
                   just a couple rows, so centering in the middle reads better. */
                .${CONFIG.UI_PREFIX}-links-empty-state {
                    position: absolute; inset: 0;
                    display: flex; align-items: center; justify-content: center;
                    text-align: center; color: var(--tm-text-dark);
                    font-size: 0.9rem; font-style: italic; padding: 0 1rem;
                }
                .${CONFIG.UI_PREFIX}-link-form {
                    display: none; flex-direction: column; gap: 0.8rem; flex-grow: 1;
                }
                /* The clear-button wrapper defaults to flex-grow:1 for its
                   original horizontal contexts (search/Manage Database bars). Inside this
                   vertical form, that made each field stretch to fill available
                   column height, spreading Title/URL/Save far apart. Scoped
                   override: natural height only, fields stack tightly instead. */
                .${CONFIG.UI_PREFIX}-link-form .${CONFIG.UI_PREFIX}-input-clear-wrapper {
                    flex-grow: 0;
                }

                /* ════════════════════════════════════════════════════════════
                   CAROUSEL SYSTEM
                ════════════════════════════════════════════════════════════ */
                .${CONFIG.UI_PREFIX}-queue-pill {
                    display: none; width: 100%;
                    align-items: center; justify-content: center; gap: 0.45rem;
                    background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, 0.12); color: var(--tm-primary);
                    border: 1px solid rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, 0.35); border-radius: 0.7rem;
                    padding: 0.55rem 1rem; font-size: 0.82rem; font-weight: 600; font-family: inherit;
                    cursor: pointer; white-space: nowrap; flex-shrink: 0;
                    margin-top: 0.5rem; opacity: 0; pointer-events: none;
                    transition: opacity 0.22s ease, background 0.2s ease;
                }
                .${CONFIG.UI_PREFIX}-queue-pill svg { width: 0.95rem; height: 0.95rem; fill: var(--tm-primary); flex-shrink: 0; }
                .${CONFIG.UI_PREFIX}-queue-pill:hover { background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, 0.22); border-color: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, 0.6); }
                .${CONFIG.UI_PREFIX}-queue-pill.visible { display: flex; opacity: 1; pointer-events: auto; }
                .${CONFIG.UI_PREFIX}-layout:not(.${CONFIG.UI_PREFIX}-carousel) .${CONFIG.UI_PREFIX}-queue-pill { display: none !important; }

                .${CONFIG.UI_PREFIX}-carousel-arrow {
                    position: absolute; top: 50%; transform: translateY(-50%);
                    width: 2.4rem; height: 2.4rem; background: rgba(15,15,15,0.92);
                    border: 1px solid var(--tm-border-light); border-radius: 50%;
                    display: none; align-items: center; justify-content: center;
                    cursor: pointer; z-index: 30; opacity: 0.8;
                    transition: opacity 0.2s, background 0.2s; backdrop-filter: blur(6px);
                }
                .${CONFIG.UI_PREFIX}-carousel-arrow:hover      { opacity: 1; background: rgba(40,40,40,0.97); }
                .${CONFIG.UI_PREFIX}-carousel-arrow.prev        { left:  -1.3rem; }
                .${CONFIG.UI_PREFIX}-carousel-arrow.next        { right: -1.3rem; }
                .${CONFIG.UI_PREFIX}-carousel-arrow svg         { width: 1rem; height: 1rem; fill: var(--tm-text-main); }
                .${CONFIG.UI_PREFIX}-carousel-arrow.edge-disabled { opacity: 0.2; pointer-events: none; }

                .${CONFIG.UI_PREFIX}-carousel-dots {
                    position: absolute; bottom: -1.7rem; left: 50%;
                    transform: translateX(-50%); display: none; gap: 0.4rem; align-items: center;
                }
                .${CONFIG.UI_PREFIX}-carousel-dot {
                    width: 0.45rem; height: 0.45rem; border-radius: 50%;
                    background: var(--tm-border-focus); transition: background 0.2s, transform 0.2s;
                    cursor: pointer; border: none; padding: 0; outline: none;
                }
                .${CONFIG.UI_PREFIX}-carousel-dot.active { background: var(--tm-primary); transform: scale(1.5); }

                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel {
                    position: fixed !important; top: 50% !important; left: 50% !important;
                    transform: translate(-50%, -50%) !important;
                    overflow: visible; width: min(92vw, 26rem); max-width: min(92vw, 26rem);
                    /* Matches .main-container/.side's clamp exactly (60vh,
                       78vh, 88vh) — this used to drift slightly (76vh/86vh),
                       which is the entire reason carousel panels were a bit
                       shorter than default-mode panels. */
                    min-width: 0; height: clamp(60vh, 78vh, 88vh); max-height: clamp(60vh, 78vh, 88vh);
                    gap: 0; align-items: stretch;
                }
                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel .${CONFIG.UI_PREFIX}-carousel-arrow { display: flex; }
                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel .${CONFIG.UI_PREFIX}-carousel-dots  { display: flex; }

                .${CONFIG.UI_PREFIX}-carousel-clip { display: contents; }
                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel .${CONFIG.UI_PREFIX}-carousel-clip {
                    display: block; overflow: hidden; width: 100%; height: 100%; border-radius: 1.5rem;
                    box-shadow: 0 24px 64px rgba(0,0,0,0.9), 0 0 0 1px rgba(255,255,255,0.07);
                    transform: translateZ(0); backface-visibility: hidden; -webkit-backface-visibility: hidden; isolation: isolate;
                }

                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel .${CONFIG.UI_PREFIX}-carousel-track {
                    display: flex; flex-wrap: nowrap; width: 100%; height: 100%;
                    will-change: transform; transition: transform 0.28s cubic-bezier(0.25, 0.8, 0.25, 1);
                }

                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel .${CONFIG.UI_PREFIX}-carousel-track > * {
                    flex: 0 0 100%; flex-shrink: 0; order: 0 !important;
                    width: 100% !important; max-width: 100% !important; height: 100% !important; min-height: 0;
                    margin: 0 !important; padding: 1.5rem !important; border: none !important; border-radius: 0 !important;
                    box-shadow: none !important; opacity: 1 !important; pointer-events: auto !important; overflow: hidden;
                    box-sizing: border-box !important; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeLegibility;
                }

                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel .${CONFIG.UI_PREFIX}-carousel-track .${CONFIG.UI_PREFIX}-cart-panel.active {
                    width: 100% !important; padding: 1.5rem !important; margin: 0 !important;
                }

                .${CONFIG.UI_PREFIX}-item-selected { border-color: var(--tm-primary) !important; background: rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, 0.12) !important; }
                .${CONFIG.UI_PREFIX}-cart-check { color: var(--tm-primary); font-weight: 700; font-size: 0.95rem; flex-shrink: 0; line-height: 1; }

                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel .${CONFIG.UI_PREFIX}-carousel-track > .${CONFIG.UI_PREFIX}-main-container { padding: 0 !important; }
                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-carousel .${CONFIG.UI_PREFIX}-carousel-track > .${CONFIG.UI_PREFIX}-main-container > .${CONFIG.UI_PREFIX}-panel {
                    height: 100% !important; border-radius: 0 !important; box-shadow: none !important; border: none !important; box-sizing: border-box !important;
                }

                .${CONFIG.UI_PREFIX}-layout { transition: opacity 0.18s ease; }
                .${CONFIG.UI_PREFIX}-layout.${CONFIG.UI_PREFIX}-mode-switching { opacity: 0; pointer-events: none; }
            `);
        },

        _carouselGetActivePanels() {
            const ids = ['recent', 'main', 'trending'];
            if (this.isMultiSelectMode) ids.unshift('queue');
            return ids;
        },

        // Every panel-scoped keyboard shortcut lives inside one specific
        // panel (search/list/links/save in 'main', history toggle in
        // 'recent', Featured/reroll/group-member-toggle in 'trending').
        // In the default (non-carousel) layout all panels are visible at
        // once, so this is always true; in carousel mode only one panel is
        // visible at a time, so it's true only while that exact panel is
        // the one currently showing.
        _isPanelVisible(panelId) {
            return !this._carousel.isActive || this._carousel.currentId === panelId;
        },
        _isMainPanelVisible() {
            return this._isPanelVisible('main');
        },

        _carouselCurrentIndex() {
            const panels = this._carouselGetActivePanels();
            const idx = panels.indexOf(this._carousel.currentId);
            return idx === -1 ? 0 : idx;
        },

        _carouselGoTo(idOrIndex) {
            if (!this._carousel.isActive) return;
            const panels = this._carouselGetActivePanels();
            let idx;
            if (typeof idOrIndex === 'string') {
                idx = panels.indexOf(idOrIndex);
                if (idx === -1) return;
            } else {
                idx = Math.max(0, Math.min(idOrIndex, panels.length - 1));
            }
            this._carousel.currentId = panels[idx];
            this._carouselApplyTransform(true);
            this._carouselRefreshNav();
        },

        _carouselPrev() {
            if (!this._carousel.isActive) return;
            const idx = this._carouselCurrentIndex();
            if (idx > 0) this._carouselGoTo(idx - 1);
        },

        _carouselNext() {
            if (!this._carousel.isActive) return;
            const idx = this._carouselCurrentIndex();
            const panels = this._carouselGetActivePanels();
            if (idx < panels.length - 1) this._carouselGoTo(idx + 1);
        },

        _carouselApplyTransform(animated) {
            const track = this._carousel.track;
            const layoutEl = this._carousel.layoutEl;
            if (!track || !layoutEl || !this._carousel.isActive) return;

            const panels = this._carouselGetActivePanels();
            ['queue', 'recent', 'main', 'trending'].forEach(id => {
                const el = this._carousel.panelEls[id];
                if (!el) return;
                el.style.display = panels.includes(id) ? '' : 'none';
            });
            const idx = this._carouselCurrentIndex();

            if (!this._carousel.cachedCardWidth) {
                this._carousel.cachedCardWidth = layoutEl.getBoundingClientRect().width;
            }
            const cardWidth = this._carousel.cachedCardWidth;
            if (!animated) {
                track.style.transition = 'none';
                track.style.transform  = `translateX(${-idx * cardWidth}px)`;
                requestAnimationFrame(() => { track.style.transition = ''; });
            } else {
                track.style.transform = `translateX(${-idx * cardWidth}px)`;
            }
        },

        _carouselUpdateDots() {
            const dotsEl = this._carousel.dotsEl;
            if (!dotsEl) return;
            const panels     = this._carouselGetActivePanels();
            const currentIdx = this._carouselCurrentIndex();
            const labels     = { queue: 'Queue', recent: 'Recent', main: 'Main', trending: 'Trending' };
            const existingDots = dotsEl.children;
            if (existingDots.length === panels.length) {
                for (let i = 0; i < existingDots.length; i++) {
                    existingDots[i].classList.toggle('active', i === currentIdx);
                }
                return;
            }

            dotsEl.textContent = '';
            const frag = document.createDocumentFragment();
            panels.forEach((id, i) => {
                const dot = document.createElement('button');
                dot.className = `${CONFIG.UI_PREFIX}-carousel-dot${i === currentIdx ? ' active' : ''}`;
                dot.setAttribute('aria-label', `Go to ${labels[id] || id} panel`);
                dot.onclick = () => this._carouselGoTo(i);
                frag.appendChild(dot);
            });
            dotsEl.appendChild(frag);
        },

        _carouselUpdateArrows() {
            const { arrowPrev, arrowNext } = this._carousel;
            if (!arrowPrev || !arrowNext) return;
            const idx    = this._carouselCurrentIndex();
            const panels = this._carouselGetActivePanels();
            arrowPrev.classList.toggle('edge-disabled', idx === 0);
            arrowNext.classList.toggle('edge-disabled', idx >= panels.length - 1);
        },

        _carouselUpdatePill() {
            const pill = this._carousel.pillEl;
            if (!pill) return;
            const count = this.cart ? this.cart.length : 0;
            const show  = this._carousel.isActive &&
                          this.isMultiSelectMode &&
                          count > 0 &&
                          this._carousel.currentId === 'main';
            const label = count === 1 ? '1 item in queue' : `${count} items in queue`;
            const textNode = pill.querySelector(`.${CONFIG.UI_PREFIX}-queue-pill-label`);
            if (textNode) textNode.textContent = label;
            pill.classList.toggle('visible', show);
        },

        _carouselRefreshNav() {
            this._carouselUpdateDots();
            this._carouselUpdateArrows();
            this._carouselUpdatePill();
        },

        _buildCarouselArrow(direction) {
            const btn = document.createElement('button');
            btn.className = `${CONFIG.UI_PREFIX}-carousel-arrow ${direction}`;
            btn.setAttribute('aria-label', direction === 'prev' ? 'Previous panel' : 'Next panel');
            const pathD = direction === 'prev'
                ? 'M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z'
                : 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z';
            btn.appendChild(this._createSVG(pathD));
            btn.onclick = (e) => {
                e.stopPropagation();
                direction === 'prev' ? this._carouselPrev() : this._carouselNext();
            };
            return btn;
        },

        _buildCarouselDots() {
            const el = document.createElement('div');
            el.className = `${CONFIG.UI_PREFIX}-carousel-dots`;
            return el;
        },

        _carouselSetupInputs(trackEl, layoutEl) {
            let touchStartX = 0, touchStartY = 0;
            trackEl.addEventListener('touchstart', (e) => {
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;
            }, { passive: true });
            trackEl.addEventListener('touchend', (e) => {
                if (!this._carousel.isActive) return;
                const dx = e.changedTouches[0].clientX - touchStartX;
                const dy = e.changedTouches[0].clientY - touchStartY;
                if (Math.abs(dx) > Math.abs(dy) * 1.2 && Math.abs(dx) > 45) {
                    if (dx < 0) this._carouselNext();
                    else        this._carouselPrev();
                }
            }, { passive: true });
            let mouseStartX = 0, mouseDragging = false;
            trackEl.addEventListener('mousedown', (e) => {
                if (!this._carousel.isActive) return;
                mouseStartX  = e.clientX;
                mouseDragging = true;
            });
            trackEl.addEventListener('mousemove', (e) => {
                if (mouseDragging) e.preventDefault();
            });
            this._carousel._mouseUpHandler = (e) => {
                if (!mouseDragging) return;
                mouseDragging = false;
                if (!this._carousel.isActive) return;
                const dx = e.clientX - mouseStartX;
                if (Math.abs(dx) > 60) {
                    if (dx < 0) this._carouselNext();
                    else        this._carouselPrev();
                }
            };
            document.addEventListener('mouseup', this._carousel._mouseUpHandler);

            layoutEl.addEventListener('wheel', (e) => {
                if (!this._carousel.isActive) return;
                const absX = Math.abs(e.deltaX);
                const absY = Math.abs(e.deltaY);
                if (absX < absY * 0.5 || absX < 15) return;
                e.preventDefault();
                const deltaX = e.deltaX;
                clearTimeout(this._carousel.wheelTimer);
                this._carousel.wheelTimer = setTimeout(() => {
                    if (deltaX > 0) this._carouselNext();
                    else        this._carouselPrev();
                }, 60);
            }, { passive: false });
        },

        _carouselInit() {
            const layoutEl = this._carousel.layoutEl;
            const trackEl  = this._carousel.track;
            if (!layoutEl || !trackEl) return;

            this._carouselSetupInputs(trackEl, layoutEl);
            this._carousel._resizeHandler = Utils.debounce(() => {
                this._carouselUpdateMode();
            }, 120);
            window.addEventListener('resize', this._carousel._resizeHandler);

            this._carouselUpdateMode();
            this._updatePanelCloseButtonVisibility();
        },

        _carouselUpdateMode() {
            const layoutEl = this._carousel.layoutEl;
            if (!layoutEl) return;

            this._carousel.cachedCardWidth = 0;

            const shouldBeCarousel = window.innerWidth <= this._carousel.breakpointPx;
            const wasActive = this._carousel.isActive;
            if (shouldBeCarousel === wasActive) {
                if (shouldBeCarousel) {
                    this._carouselApplyTransform(false);
                    this._carouselRefreshNav();
                }
                return;
            }

            if (this._carousel.isSwitching) return;
            this._carousel.isSwitching = true;

            const P = CONFIG.UI_PREFIX;
            const switchingClass = `${P}-mode-switching`;

            layoutEl.classList.add(switchingClass);

            const FADE_MS = 180;
            setTimeout(() => {
                layoutEl.classList.toggle(`${P}-carousel`, shouldBeCarousel);
                this._carousel.isActive = shouldBeCarousel;
                this._updatePanelCloseButtonVisibility();

                if (!shouldBeCarousel) {
                    ['queue', 'recent', 'main', 'trending'].forEach(id => {
                        const el = this._carousel.panelEls[id];
                        if (el) el.style.display = '';
                    });
                    const track = this._carousel.track;
                    if (track) { track.style.transform = ''; track.style.transition = ''; }
                } else {
                    this._carousel.cachedCardWidth = 0;
                    this._carouselApplyTransform(false);
                    this._carouselRefreshNav();
                }

                requestAnimationFrame(() => {
                    layoutEl.classList.remove(switchingClass);
                    this._carousel.isSwitching = false;
                });
            }, FADE_MS);
        },

        _carouselOnMultiSelectActivate() {
            if (!this._carousel.isActive) return;
            this._carouselRefreshNav();
            if (!GM_getValue(`${CONFIG.STORAGE_PREFIX}_carousel_hint_shown`, false)) {
                GM_setValue(`${CONFIG.STORAGE_PREFIX}_carousel_hint_shown`, true);
                this.showToast('Your queue is a swipe away — slide left to view it.', 'info');
            }
        },

        _carouselOnMultiSelectDeactivate() {
            if (!this._carousel.isActive) return;
            if (this._carousel.currentId === 'queue') {
                this._carousel.currentId = 'main';
            }
            this._carouselApplyTransform(false);
            requestAnimationFrame(() => {
                this._carouselApplyTransform(false);
                this._carouselRefreshNav();
            });
        },

        _carouselDestroy() {
            if (this._carousel._resizeHandler) {
                window.removeEventListener('resize', this._carousel._resizeHandler);
                this._carousel._resizeHandler = null;
            }
            if (this._carousel._mouseUpHandler) {
                document.removeEventListener('mouseup', this._carousel._mouseUpHandler);
                this._carousel._mouseUpHandler = null;
            }
            clearTimeout(this._carousel.wheelTimer);
            this._carousel.isActive       = false;
            this._carousel.currentId      = 'main';
            this._carousel.panelEls       = {};
            this._carousel.layoutEl       = null;
            this._carousel.clip           = null;
            this._carousel.track          = null;
            this._carousel.arrowPrev      = null;
            this._carousel.arrowNext      = null;
            this._carousel.dotsEl         = null;
            this._carousel.pillEl         = null;
            this._carousel.closeButtons   = null;
            this._carousel.cachedCardWidth = 0;
            this._carousel.isSwitching    = false;
        },

        // withFab: the floating open-button only exists on media pages. On
        // other pages the overlay is opened with the hotkey, and a button
        // chasing the cursor around someone else's site would be intrusive.
        injectGlobals({ withFab = true } = {}) {
            if (withFab && !document.getElementById(`${CONFIG.UI_PREFIX}-fab`)) {
                this.fabDock = document.createElement('div');
                this.fabDock.className = `${CONFIG.UI_PREFIX}-fab-dock`;
                this.fabDock.dataset.v = 'S';
                this.fabDock.dataset.h = 'E';
                this.fab = document.createElement('div');
                this.fab.id = `${CONFIG.UI_PREFIX}-fab`;
                this.fab.className = `${CONFIG.UI_PREFIX}-fab`;
                this.fab.title = "Open Download Manager (Ctrl+S)";
                this._appendGlassLayers(this.fab);
                const iconWrapper = document.createElement('span');
                iconWrapper.className = `${CONFIG.UI_PREFIX}-fab-icon-wrapper`;
                iconWrapper.appendChild(this._createSVG(ICONS.fab));
                this.fab.appendChild(iconWrapper);

                this.fab.onclick = () => this.showMenu();
                Utils.makeFocusable(this.fab);

                this.quickStack = document.createElement('div');
                this.quickStack.className = `${CONFIG.UI_PREFIX}-quick-stack`;
                this.quickStack.setAttribute('role', 'group');
                this.quickStack.setAttribute('aria-label', 'Recent saves');
                this.quickStack.addEventListener('click', (e) => this._handleQuickSaveClick(e));

                this.fabDock.append(this.fab, this.quickStack);
                document.body.appendChild(this.fabDock);

                this.renderQuickSaves();
                ButtonPrefs.onChange(() => this.renderQuickSaves());
            }
            if (!document.getElementById(`${CONFIG.UI_PREFIX}-toast-wrapper`)) {
                this.toastContainer = document.createElement('div');
                this.toastContainer.id = `${CONFIG.UI_PREFIX}-toast-wrapper`;
                document.body.appendChild(this.toastContainer);
            }
        },

        _appendGlassLayers(el) {
            ['lens', 'scatter', 'chroma', 'rim'].forEach(layer => {
                const div = document.createElement('span');
                div.className = `${CONFIG.UI_PREFIX}-fab-glass-${layer}`;
                el.appendChild(div);
            });
        },

        renderQuickSaves() {
            if (!this.quickStack) return;
            const items = ButtonPrefs.get().showRecent
                ? ZipQueue.quickPicks(Storage.getRecentStats()).slice(0, CONFIG.QUICK_SAVE_COUNT)
                : [];

            // Skip identical rebuilds so background syncs never steal focus or flicker.
            const signature = JSON.stringify(items.map(item => [item.g, item.n]));
            if (this.quickStack.dataset.signature === signature) return;
            this.quickStack.dataset.signature = signature;
            this.quickStack.hidden = items.length === 0;

            this.quickStack.replaceChildren(...items.map(item => {
                const pill = document.createElement('div');
                pill.className = `${CONFIG.UI_PREFIX}-quick-pill`;
                pill.dataset.group = item.g;
                pill.dataset.member = item.n;
                this._appendGlassLayers(pill);

                const createPart = (part, text, title, labelClass) => {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = `${CONFIG.UI_PREFIX}-quick-${part}`;
                    button.title = title;
                    button.setAttribute('aria-label', title);
                    const label = document.createElement('span');
                    label.className = labelClass;
                    label.textContent = text;
                    button.appendChild(label);
                    return button;
                };
                const labelClass = `${CONFIG.UI_PREFIX}-quick-label`;
                pill.append(
                    createPart('name', item.n, `Save as ${item.n} (${item.g})`, labelClass),
                    createPart('group', item.g, `Show ${item.g} members`,
                        `${labelClass} ${CONFIG.UI_PREFIX}-quick-chip`)
                );
                return pill;
            }));
        },

        _handleQuickSaveClick(e) {
            const pill = e.target.closest(`.${CONFIG.UI_PREFIX}-quick-pill`);
            if (!pill) return;
            if (e.target.closest(`.${CONFIG.UI_PREFIX}-quick-group`)) {
                this._openGroupFromQuickSave(pill.dataset.group);
                return;
            }
            if (e.ctrlKey || e.metaKey) {
                const pick = { g: pill.dataset.group, n: pill.dataset.member };
                this.showMenu().then(() => {
                    this._startMultiSelectOnCtrl({ ctrlKey: true });
                    if (!this.isMultiSelectMode || this.cart.some(c => c.g === pick.g && c.n === pick.n)) return;
                    this.cart.push(pick);
                    this.renderCart();
                }).catch(err => Logger.error('Could not start multi-select from a recent pill.', err));
                return;
            }
            // A double-click must not queue the same file twice.
            const now = Date.now();
            if (now - this._lastQuickSaveAt < CONFIG.DUPLICATE_SAVE_GUARD_MS) return;
            this._lastQuickSaveAt = now;
            Downloader.executeIdolSave(pill.dataset.group, pill.dataset.member);
        },

        _openGroupFromQuickSave(group) {
            this.showMenu()
                .then(() => this._openGroupInMainPanel(group))
                .catch(err => {
                    Logger.error(`Could not open the ${group} group from a recent-save pill.`, err);
                    this.showToast('Could not open the menu. Please reload the page and try again.', 'error');
                });
        },

        _isNearFab(x, y) {
            const margin = CONFIG.QUICK_SAVE_HOLD_MARGIN_PX;
            const boxes = [this.fab.getBoundingClientRect()];
            if (ZipDock.fabButton) boxes.push(ZipDock.fabButton.getBoundingClientRect());
            SaveDock.buttons.forEach(button => boxes.push(button.getBoundingClientRect()));
            if (!this.quickStack.hidden) boxes.push(this.quickStack.getBoundingClientRect());
            return x >= Math.min(...boxes.map(box => box.left)) - margin &&
                x <= Math.max(...boxes.map(box => box.right)) + margin &&
                y >= Math.min(...boxes.map(box => box.top)) - margin &&
                y <= Math.max(...boxes.map(box => box.bottom)) + margin;
        },

        updateFABPosition(cursorX, cursorY) {
            if (!this.fab) return;
            if (SaveDock.isOpen()) return; // hold still while a name is being typed
            const halfW = window.innerWidth / 2;
            const halfH = window.innerHeight / 2;
            const newQuad = (cursorY < halfH ? 'N' : 'S') + (cursorX < halfW ? 'W' : 'E');
            if (newQuad === this.fabTargetQuad) return;
            if (!this.fabIsAnimating && this._isNearFab(cursorX, cursorY)) return;
            this.fabTargetQuad = newQuad;
            this.processFABMove();
        },

        processFABMove() {
            if (this.fabIsAnimating || this.fabCurrentQuad === this.fabTargetQuad) return;
            this.fabIsAnimating = true;
            if (ButtonPrefs.get().motion === 'glide') this._glideFAB();
            else this._teleportFAB();
        },

        _placeFAB(quad, moveTime) {
            this.fabDock.style.setProperty('--xiv-move', moveTime);
            this.fabDock.dataset.v = quad[0];
            this.fabDock.dataset.h = quad[1];
            this.fabDock.style.top = quad[0] === 'N' ? '2.5rem' : 'calc(100vh - 6rem)';
            this.fabDock.style.left = quad[1] === 'W' ? '2.5rem' : 'calc(100vw - 6rem)';
        },

        _finishFABMove(quad) {
            this.fabCurrentQuad = quad;
            this.fabIsAnimating = false;
            this.processFABMove();
        },

        // Diagonal moves travel in two hops so the button never crosses the media.
        _glideFAB() {
            const sharesEdge = this.fabCurrentQuad[0] === this.fabTargetQuad[0] ||
                this.fabCurrentQuad[1] === this.fabTargetQuad[1];
            const nextQuad = sharesEdge ? this.fabTargetQuad : this.fabCurrentQuad[0] + this.fabTargetQuad[1];
            const easing = nextQuad === this.fabTargetQuad ? 'cubic-bezier(0.25, 0.8, 0.25, 1)' : 'linear';
            const moveTime = `${CONFIG.FAB_MOVE_MS}ms`;

            this.fabDock.style.transition = `top ${moveTime} ${easing}, left ${moveTime} ${easing}`;
            this._placeFAB(nextQuad, moveTime);
            setTimeout(() => this._finishFABMove(nextQuad), CONFIG.FAB_MOVE_MS);
        },

        _teleportFAB() {
            const half = CONFIG.FAB_MOVE_MS / 2;
            const fadingClass = `${CONFIG.UI_PREFIX}-fading`;
            this.fabDock.classList.add(fadingClass);

            setTimeout(() => {
                // Read the target late so a cursor that kept moving lands correctly.
                const quad = this.fabTargetQuad;
                this.fabDock.style.transition = 'none';
                this._placeFAB(quad, '0s');
                this.fabDock.classList.remove(fadingClass);
                setTimeout(() => this._finishFABMove(quad), half);
            }, half);
        },

        manageToastCount() {
            if (!this.toastContainer) return;
            while (this.toastContainer.childElementCount >= CONFIG.MAX_ACTIVE_TOASTS) {
                const oldest = this.toastContainer.firstElementChild;
                if (oldest) oldest.remove();
            }
        },

        createDownloadToast(filename) {
            if (!this.toastContainer) return null;
            this.manageToastCount();

            const toast = document.createElement('div');
            toast.className = `${CONFIG.UI_PREFIX}-toast ${CONFIG.UI_PREFIX}-dl-toast`;

            const dlInfo   = document.createElement('div');
            dlInfo.className = `${CONFIG.UI_PREFIX}-dl-info`;
            const dlTitle  = document.createElement('div');
            dlTitle.className = `${CONFIG.UI_PREFIX}-dl-title`;
            dlTitle.textContent = `Saving: ${filename}`;
            const dlStatus = document.createElement('div');
            dlStatus.className = `${CONFIG.UI_PREFIX}-dl-status`;
            dlStatus.textContent = 'Initializing stream...';
            dlInfo.appendChild(dlTitle);
            dlInfo.appendChild(dlStatus);
            const progBg   = document.createElement('div');
            progBg.className = `${CONFIG.UI_PREFIX}-progress-bg`;
            const progFill = document.createElement('div');
            progFill.className = `${CONFIG.UI_PREFIX}-progress-fill`;
            progBg.appendChild(progFill);
            toast.appendChild(dlInfo);
            toast.appendChild(progBg);
            toast.style.animation = 'tmToastFadeIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards';

            this.toastContainer.appendChild(toast);
            // onSettle: optional hook invoked exactly once, the moment this
            // download definitively finishes (success or error). Consumed
            // by Downloader.triggerDownload to let SaveQueue know it's safe
            // to advance to the next queued save. See finishDownloadToast.
            return { el: toast, fill: progFill, status: dlStatus, onSettle: null };
        },

        updateDownloadToast(toastObj, loaded, total, customMessage) {
            if (!toastObj || !toastObj.el) return;
            if (customMessage) {
                toastObj.status.textContent = customMessage;
                return;
            }
            if (total && total > 0) {
                const percent = Math.min(100, Math.round((loaded / total) * 100));
                toastObj.fill.style.width = `${percent}%`;
                toastObj.status.textContent = `${Utils.formatBytes(loaded)} / ${Utils.formatBytes(total)} (${percent}%)`;
            } else {
                toastObj.fill.style.width = '100%';
                toastObj.fill.style.background = 'var(--tm-text-subtle)';
                toastObj.status.textContent = `${Utils.formatBytes(loaded)} buffered...`;
            }
        },

        finishDownloadToast(toastObj, type, message) {
            if (!toastObj || !toastObj.el) return;

            // This is the single terminal point every save path (success
            // or definitive failure) already passes through, so ledger
            // resolution lives here instead of being threaded through every
            // download function individually — one save can never finish
            // without clearing its own pending-save record.
            if (toastObj.ledgerId) {
                SaveLedger.resolve(toastObj.ledgerId);
                toastObj.ledgerId = null;
            }

            if (typeof toastObj.onSettle === 'function') {
                const settle = toastObj.onSettle;
                toastObj.onSettle = null;
                settle(type);
            }

            toastObj.el.classList.add(type);
            toastObj.fill.style.width = '100%';

            if (type === 'success') {
                toastObj.status.textContent = message || 'Complete!';
            } else {
                toastObj.status.textContent = message || 'Failed';
            }

            setTimeout(() => {
                if (toastObj.el && toastObj.el.parentNode) {
                    toastObj.el.style.animation = 'tmToastFadeOut 0.3s ease forwards';
                    setTimeout(() => {
                        if (toastObj.el.parentNode) toastObj.el.remove();
                    }, 300);
                }
            }, 3000);
        },

        // Surfaces saves that were requested but never confirmed by a
        // previous session (see SaveLedger.sweepStale) — dropped native
        // dialogs, crashed tabs, or a closed browser mid-download. These
        // can't be silently retried (the original blob/URL context is
        // gone), so the user is told plainly what may be missing.
        notifyLostSaves(staleEntries) {
            if (!this.toastContainer || !staleEntries || staleEntries.length === 0) return;
            const names = staleEntries.map(e => e.name).filter(Boolean);
            const summary = names.length <= 3
                ? names.join(', ')
                : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
            this.showToast(`${staleEntries.length} save(s) from a previous session never confirmed (${summary}) — please check if they saved and re-save if needed.`, 'error');
        },

        showToast(message, type = 'info') {
            if (!this.toastContainer) return;
            this.manageToastCount();

            const toast = document.createElement('div');
            toast.className = `${CONFIG.UI_PREFIX}-toast ${type}`;
            toast.textContent = message;
            toast.style.animation = 'tmToastFadeIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards';
            this.toastContainer.appendChild(toast);
            setTimeout(() => {
                if (toast && toast.parentNode) {
                    toast.style.animation = 'tmToastFadeOut 0.3s ease forwards';
                    setTimeout(() => {
                        if (toast.parentNode) toast.remove();
                    }, 300);
                }
            }, 3000);
        },

        startAutoCloseSequence(skipCloudSync = false, label = null) {
            this.manageToastCount();
            let toast = document.createElement('div');
            if (this.toastContainer) this.toastContainer.appendChild(toast);

            let actionText = 'Saved!';
            if (!skipCloudSync && CloudAPI.isValid() && !CloudAPI.isRateLimited()) {
                actionText = 'Queued for Cloud!';
            } else if (skipCloudSync) {
                actionText = 'Saved Locally!';
            }
            if (label) actionText = label;

            const duration = CONFIG.AUTO_CLOSE_COUNTDOWN_MS;
            toast.className = `${CONFIG.UI_PREFIX}-toast ${CONFIG.UI_PREFIX}-dl-toast`;
            toast.style.animation = `tmToastFadeIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards`;
            const rowDiv    = document.createElement('div');
            rowDiv.style.cssText = 'display:flex;justify-content:space-between;align-items:center;width:100%;gap:0.75rem;';
            const textSpan  = document.createElement('span');
            textSpan.className = `${CONFIG.UI_PREFIX}-countdown-text`;
            textSpan.style.fontWeight = '500';
            textSpan.textContent = `${actionText} Closing in ${Math.ceil(duration / 1000)}s...`;
            const cancelBtn = document.createElement('button');
            cancelBtn.className = `${CONFIG.UI_PREFIX}-cancel-btn`;
            cancelBtn.textContent = 'Cancel';
            rowDiv.appendChild(textSpan);
            rowDiv.appendChild(cancelBtn);
            const progBg2   = document.createElement('div');
            progBg2.className = `${CONFIG.UI_PREFIX}-progress-bg`;
            const fill      = document.createElement('div');
            fill.className  = `${CONFIG.UI_PREFIX}-progress-fill`;
            progBg2.appendChild(fill);
            toast.appendChild(rowDiv);
            toast.appendChild(progBg2);

            let isCancelled = false;
            const startTime = Date.now();
            fill.style.animation = `tmCountdownFill ${duration}ms linear forwards, tmCountdownWidth ${duration}ms linear forwards`;
            const interval = setInterval(() => {
                if (isCancelled) return;
                const remaining = Math.max(0, duration - (Date.now() - startTime));
                textSpan.textContent = `${actionText} Closing in ${Math.ceil(remaining / 1000)}s...`;
            }, 100);
            const closeTimeout = setTimeout(async () => {
                clearInterval(interval);
                if (!isCancelled) {
                    await Promise.race([
                        Storage._taskQueue,
                        new Promise(resolve => setTimeout(resolve, CONFIG.AUTO_CLOSE_MAX_WAIT_MS))
                    ]);
                    try { window.close(); } catch (e) { Logger.warn("Window close blocked by browser."); }
                }
            }, duration);
            cancelBtn.onclick = () => {
                isCancelled = true;
                clearInterval(interval);
                clearTimeout(closeTimeout);

                const currentBg = window.getComputedStyle(fill).backgroundColor;
                const currentWidth = window.getComputedStyle(fill).width;

                toast.style.animation = 'none';
                fill.style.animation = 'none';
                fill.style.backgroundColor = currentBg;
                fill.style.width = currentWidth;

                textSpan.textContent = "Auto-close cancelled.";
                cancelBtn.remove();
                setTimeout(() => {
                    if (toast && toast.parentNode) {
                        toast.style.animation = 'tmToastFadeOut 0.3s ease forwards';
                        setTimeout(() => { if (toast.parentNode) toast.remove(); }, 300);
                    }
                }, 2000);
            };
        },

        updateSyncTimeUI() {
            const timeEl = document.getElementById(`${CONFIG.UI_PREFIX}-sync-time`);
            if (!timeEl) return;
            const lastSync = GM_getValue(`${CONFIG.UI_PREFIX}_last_sync_time`, 0);
            if (!lastSync) {
                timeEl.textContent = '(last synced: never)';
                timeEl.title = 'No successful sync yet.';
            } else {
                timeEl.textContent = `(last synced: ${Utils.timeAgo(lastSync)})`;
                timeEl.title = new Date(lastSync).toLocaleString();
            }
        },

        updateHistoryDeleteBtn() {
            const btn = document.getElementById(`${CONFIG.UI_PREFIX}-history-delete-btn`);
            if (!btn) return;

            if (this.historySelected.size > 0) {
                btn.disabled = false;
                btn.textContent = `Delete Selected (${this.historySelected.size})`;
            } else {
                btn.disabled = true;
                btn.textContent = `Delete Selected`;
            }
        },

        // Resolves which Links target a Recent/Trending/History row points
        // at. Every row shape (Recent summary, Recent history, Trending
        // member mode) represents a member except Trending's Group mode,
        // which represents a group — everything else funnels through the
        // same member:: id. Centralized here so the row renderer and the
        // click handlers can't drift out of sync on what a row means.
        _sidePanelLinkTarget(type, itemData) {
            const isGroupTarget = type === 'trending' && this.sidePanels.trending.viewMode === 'group';
            if (isGroupTarget) {
                return { id: `group::${itemData.g}`, name: itemData.g, isGroup: true };
            }
            return { id: `member::${itemData.g}::${itemData.n}`, name: itemData.n, isGroup: false };
        },

        // Builds the compact "View Links" icon used on Recent/Trending/
        // History rows. Dim when the target has no saved links yet, lit
        // once it does — same at-a-glance convention as the main list's
        // per-row globe icon, so the indicator means the same thing
        // everywhere it appears.
        _createSidePanelGlobeBtn(target) {
            const globeBtn = document.createElement('button');
            globeBtn.type = 'button';
            globeBtn.className = `${CONFIG.UI_PREFIX}-sidepanel-globe-btn`;
            const label = `View ${target.name}'s links`;
            globeBtn.title = label;
            globeBtn.setAttribute('aria-label', label);
            globeBtn.appendChild(this._createSVG(ICONS.globe));

            if (Database.getLinks(target.id).length > 0 || Database.getComment(target.id).length > 0) {
                globeBtn.classList.add(`${CONFIG.UI_PREFIX}-sidepanel-globe-btn-filled`);
            }
            return globeBtn;
        },

        _renderSidePanelVirtual(type) {
            const panelObj = this.sidePanels[type];
            if (!panelObj.container || !panelObj.inner) return;

            const totalItems = panelObj.data.length;
            const emptyMsg = type === 'recent' ? (this.recentPanelMode === 'history' ? 'No history found.' : 'No recent saves.') : 'No data for this month.';
            if (totalItems === 0) {
                panelObj.inner.style.height = '100%';
                panelObj.inner.textContent = '';
                const emptyState = document.createElement('div');
                emptyState.className = `${CONFIG.UI_PREFIX}-empty-state`;
                emptyState.textContent = emptyMsg;
                panelObj.inner.appendChild(emptyState);
                return;
            }

            const itemHeight = CONFIG.VIRTUAL_ITEM_HEIGHT;
            panelObj.inner.style.height = this._virtualInnerHeight(totalItems);

            const scrollTop = panelObj.container.scrollTop;
            const contHeight = panelObj.cachedHeight || 400;
            const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - 5);
            const endIndex = Math.min(totalItems, Math.floor((scrollTop + contHeight) / itemHeight) + 5);
            panelObj.inner.textContent = '';
            const fragment = document.createDocumentFragment();

            // Same "computed once per pass, not per row" approach as the
            // main list's renderVirtualList(). Group mode only applies to
            // the Trending panel; Recent is always member-level.
            const isTrendingGroupModePass = type === 'trending' && this.sidePanels.trending.viewMode === 'group';
            let memberScoreData = null, groupScoreData = null;
            if (CONFIG.TRENDING_BORDER_ENABLED) {
                if (isTrendingGroupModePass) {
                    groupScoreData = Storage.getGroupScoreMap();
                } else {
                    memberScoreData = Storage.getMemberScoreMap();
                }
            }

            for (let i = startIndex; i < endIndex; i++) {
                const itemData = panelObj.data[i];
                const btn = document.createElement('div');
                btn.className = `${CONFIG.UI_PREFIX}-item`;
                btn.style.transform = `translate3d(0, ${i * itemHeight}px, 0)`;
                btn.dataset.index = i;

                if (CONFIG.TRENDING_BORDER_ENABLED) {
                    const scoreData = isTrendingGroupModePass ? groupScoreData : memberScoreData;
                    const scoreId = isTrendingGroupModePass ? itemData.g : `${itemData.g}|${itemData.n}`;
                    const score = scoreData.map.get(scoreId) || 0;
                    const ratio = scoreData.max > 0 ? Math.min(1, score / scoreData.max) : 0;
                    if (ratio > 0) {
                        btn.style.setProperty(`--${CONFIG.UI_PREFIX}-trending-tint`, `rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, ${ratio.toFixed(3)})`);
                    }
                }

                if (type === 'recent' && this.recentPanelMode === 'history') {
                    const id = `${itemData.t}-${itemData.g}-${itemData.n}`;
                    if (this.historySelected.has(id)) {
                        btn.classList.add(`${CONFIG.UI_PREFIX}-history-selected`);
                    }

                    const histLeftDiv = document.createElement('div');
                    histLeftDiv.style.cssText = 'display:flex;align-items:center;gap:0.5rem;overflow:hidden;';

                    const histRemoveBtn = document.createElement('button');
                    histRemoveBtn.className = `${CONFIG.UI_PREFIX}-queue-remove`;
                    histRemoveBtn.dataset.id = id;
                    histRemoveBtn.textContent = '✕';
                    const histNameSpan = document.createElement('span');
                    histNameSpan.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
                    histNameSpan.textContent = itemData.n;

                    histLeftDiv.appendChild(histRemoveBtn);
                    histLeftDiv.appendChild(histNameSpan);

                    const histBadge = document.createElement('span');
                    histBadge.className = `${CONFIG.UI_PREFIX}-badge accent`;
                    histBadge.style.flexShrink = '0';
                    histBadge.textContent = itemData.g;

                    const histRightWrapper = document.createElement('div');
                    histRightWrapper.style.cssText = 'display:flex;align-items:center;gap:0.15rem;flex-shrink:0;';
                    histRightWrapper.appendChild(histBadge);
                    histRightWrapper.appendChild(this._createSidePanelGlobeBtn(this._sidePanelLinkTarget(type, itemData)));

                    btn.appendChild(histLeftDiv);
                    btn.appendChild(histRightWrapper);
                } else {
                    const isTrendingGroupMode = type === 'trending' && this.sidePanels.trending.viewMode === 'group';
                    const nameSpan = document.createElement('span');
                    nameSpan.textContent = isTrendingGroupMode ? itemData.g : itemData.n;
                    const isInCart = !isTrendingGroupMode && this.isMultiSelectMode &&
                        this.cart.some(c => c.g === itemData.g && c.n === itemData.n);
                    if (isInCart) btn.classList.add(`${CONFIG.UI_PREFIX}-item-selected`);

                    let badgeText, badgeClass;
                    if (isTrendingGroupMode) {
                        badgeText = `${itemData.count}x`;
                        badgeClass = `${CONFIG.UI_PREFIX}-badge accent`;
                    } else {
                        badgeText = type !== 'recent' ? `${itemData.count}x • ${itemData.g}` : itemData.g;
                        badgeClass = type !== 'recent' ? `${CONFIG.UI_PREFIX}-badge accent ${CONFIG.UI_PREFIX}-badge-actionable` : `${CONFIG.UI_PREFIX}-badge ${CONFIG.UI_PREFIX}-badge-actionable`;
                    }
                    const badgeSpan = document.createElement('span');
                    badgeSpan.className = badgeClass;
                    badgeSpan.textContent = badgeText;
                    if (!isTrendingGroupMode) badgeSpan.title = `View ${itemData.g}`;

                    if (type === 'trending' && typeof itemData.score === 'number') {
                        btn.title = `Trending score: ${itemData.score.toFixed(2)}`;
                    }

                    const rightWrapper = document.createElement('div');
                    rightWrapper.style.display = 'flex';
                    rightWrapper.style.alignItems = 'center';
                    rightWrapper.style.gap = '0.15rem';

                    if (isInCart) {
                        const check = document.createElement('span');
                        check.className = `${CONFIG.UI_PREFIX}-cart-check`;
                        check.textContent = '✓';
                        rightWrapper.appendChild(check);
                    }

                    rightWrapper.appendChild(badgeSpan);
                    rightWrapper.appendChild(this._createSidePanelGlobeBtn(this._sidePanelLinkTarget(type, itemData)));
                    btn.appendChild(nameSpan);
                    btn.appendChild(rightWrapper);
                }

                fragment.appendChild(btn);
            }
            panelObj.inner.appendChild(fragment);
        },

        createRecentHistoryPanel() {
            const panel = document.createElement('div');
            panel.id = `${CONFIG.UI_PREFIX}-left-panel`;
            panel.className = `${CONFIG.UI_PREFIX}-panel ${CONFIG.UI_PREFIX}-side left`;

            const header = document.createElement('div');
            header.className = `${CONFIG.UI_PREFIX}-header`;

            const leftGroup = document.createElement('div');
            leftGroup.className = `${CONFIG.UI_PREFIX}-header-left`;
            leftGroup.style.flexDirection = 'column';
            leftGroup.style.alignItems = 'flex-start';
            leftGroup.style.gap = '0';

            const title = document.createElement('h2');
            title.className = `${CONFIG.UI_PREFIX}-icon-title`;
            const setTitle = (iconPathD, text) => {
                title.replaceChildren();
                const icon = this._createSVG(iconPathD);
                icon.classList.add(`${CONFIG.UI_PREFIX}-icon-title-svg`);
                title.appendChild(icon);
                title.appendChild(document.createTextNode(text));
            };
            setTitle(ICONS.recent, 'Recent');

            const subtitle = document.createElement('div');
            subtitle.id = `${CONFIG.UI_PREFIX}-sync-time`;
            subtitle.className = `${CONFIG.UI_PREFIX}-history-subtitle`;
            leftGroup.appendChild(title);
            leftGroup.appendChild(subtitle);
            const rightGroup = document.createElement('div');
            rightGroup.className = `${CONFIG.UI_PREFIX}-header-right`;

            const toggleBtn = document.createElement('div');
            toggleBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            Utils.makeFocusable(toggleBtn);
            toggleBtn.title = "View Raw History";
            toggleBtn.appendChild(this._createSVG(ICONS.history));
            this.historyToggleBtn = toggleBtn;
            toggleBtn.onclick = () => {
                this.recentPanelMode = this.recentPanelMode === 'recent' ? 'history' : 'recent';
                this.historySelected.clear();

                if (this.recentPanelMode === 'history') {
                    setTitle(ICONS.history, 'Raw History');
                    subtitle.style.display = 'block';
                    toggleBtn.replaceChildren();
                    toggleBtn.appendChild(this._createSVG(ICONS.recent));
                    toggleBtn.title = "View Recent";
                    footer.style.display = 'flex';
                } else {
                    setTitle(ICONS.recent, 'Recent');
                    subtitle.style.display = 'none';
                    toggleBtn.replaceChildren();
                    toggleBtn.appendChild(this._createSVG(ICONS.history));
                    toggleBtn.title = "View Raw History";
                    footer.style.display = 'none';
                }

                this.refreshSidePanels();
                this.updateHistoryDeleteBtn();
            };

            rightGroup.appendChild(toggleBtn);
            rightGroup.appendChild(this._createPanelCloseBtn('recent'));
            header.appendChild(leftGroup);
            header.appendChild(rightGroup);
            panel.appendChild(header);

            const wrapper = document.createElement('div');
            wrapper.className = `${CONFIG.UI_PREFIX}-list-wrapper`;

            const list = document.createElement('div');
            list.className = `${CONFIG.UI_PREFIX}-list`;
            const inner = document.createElement('div');
            inner.className = `${CONFIG.UI_PREFIX}-list-inner`;

            list.appendChild(inner);
            wrapper.appendChild(list);

            this.sidePanels['recent'].wrapper = wrapper;
            this.sidePanels['recent'].container = list;
            this.sidePanels['recent'].inner = inner;
            list.addEventListener('scroll', () => {
                requestAnimationFrame(() => this._renderSidePanelVirtual('recent'));
            });
            inner.addEventListener('click', (e) => {
                const globeBtn = e.target.closest(`.${CONFIG.UI_PREFIX}-sidepanel-globe-btn`);
                if (globeBtn) {
                    e.stopPropagation();
                    const index = parseInt(globeBtn.closest(`.${CONFIG.UI_PREFIX}-item`).dataset.index, 10);
                    const itemData = this.sidePanels.recent.data[index];
                    const target = this._sidePanelLinkTarget('recent', itemData);
                    if (target.isGroup) this._openGroupLinksInMainPanel(target.name);
                    else this._openMemberLinksInMainPanel(itemData.g, itemData.n);
                    return;
                }

                if (this.recentPanelMode === 'history') {
                    const removeBtn = e.target.closest(`.${CONFIG.UI_PREFIX}-queue-remove`);
                    const itemEl = e.target.closest(`.${CONFIG.UI_PREFIX}-item`);

                    if (removeBtn || itemEl) {
                        e.stopPropagation();
                        let id;
                        if (removeBtn) {
                            id = removeBtn.dataset.id;
                        } else {
                            const index = parseInt(itemEl.dataset.index, 10);
                            const itemData = this.sidePanels.recent.data[index];
                            id = `${itemData.t}-${itemData.g}-${itemData.n}`;
                        }

                        if (this.historySelected.has(id)) {
                            this.historySelected.delete(id);
                        } else {
                            this.historySelected.add(id);
                        }
                        this._renderSidePanelVirtual('recent');
                        this.updateHistoryDeleteBtn();
                    }
                    return;
                }

                const badge = e.target.closest(`.${CONFIG.UI_PREFIX}-badge-actionable`);
                if (badge) {
                    e.stopPropagation();
                    const index = parseInt(badge.closest(`.${CONFIG.UI_PREFIX}-item`).dataset.index, 10);
                    const itemData = this.sidePanels['recent'].data[index];
                    this._openGroupInMainPanel(itemData.g);
                    return;
                }

                const itemEl = e.target.closest(`.${CONFIG.UI_PREFIX}-item`);
                if (itemEl) {
                    const index = parseInt(itemEl.dataset.index, 10);
                    const itemData = this.sidePanels['recent'].data[index];

                    this._startMultiSelectOnCtrl(e);
                    if (this.isMultiSelectMode) {
                        const idx = this.cart.findIndex(c => c.g === itemData.g && c.n === itemData.n);
                        if (idx === -1) {
                            this.cart.push({ g: itemData.g, n: itemData.n });
                        } else {
                            this.cart.splice(idx, 1);
                        }
                        this.renderCart();
                    } else {
                        this._activateSidePanelMember(itemData.g, itemData.n);
                    }
                }
            });
            panel.appendChild(wrapper);

            const footer = document.createElement('div');
            footer.className = `${CONFIG.UI_PREFIX}-panel-footer`;

            const deleteBtn = document.createElement('button');
            deleteBtn.id = `${CONFIG.UI_PREFIX}-history-delete-btn`;
            deleteBtn.className = `${CONFIG.UI_PREFIX}-history-delete-btn`;
            deleteBtn.textContent = 'Delete Selected';
            deleteBtn.disabled = true;

            deleteBtn.onclick = () => {
                if (this.historySelected.size === 0) return;
                Storage.deleteRawHistory(this.historySelected);
                this.historySelected.clear();
                this.updateHistoryDeleteBtn();
                this.refreshSidePanels();
            };

            footer.appendChild(deleteBtn);
            panel.appendChild(footer);

            return panel;
        },

        _createPanelCloseBtn(panelId) {
            const closeBtn = document.createElement('div');
            closeBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            closeBtn.appendChild(this._createSVG(ICONS.close));
            closeBtn.title = "Close";
            closeBtn.setAttribute('tabindex', '0');
            closeBtn.setAttribute('role', 'button');
            closeBtn.setAttribute('aria-label', 'Close panel');
            closeBtn.onclick = () => this.closeMenu();
            closeBtn.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.closeMenu(); }
            });
            if (panelId) {
                if (!this._carousel.closeButtons) this._carousel.closeButtons = {};
                this._carousel.closeButtons[panelId] = closeBtn;
            }
            return closeBtn;
        },

        _createFeaturedTriggerBtn() {
            const btn = document.createElement('div');
            btn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            btn.appendChild(this._createSVG(ICONS.dice, '0 0 24 24', 'evenodd'));
            btn.title = "Featured Member";
            btn.setAttribute('tabindex', '0');
            btn.setAttribute('role', 'button');
            btn.setAttribute('aria-expanded', 'false');
            btn.setAttribute('aria-label', 'Show featured member');
            const trigger = (e) => {
                e.stopPropagation();
                this._toggleFeaturedSection(btn);
            };
            btn.onclick = trigger;
            btn.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); trigger(e); }
            });
            this._featuredTriggerBtnEl = btn;
            return btn;
        },

        // Builds the collapsed accordion shell that sits inline inside the
        // Trending panel itself (between the header and the list), so it can
        // only ever push that panel's own content — never overlap anything else.
        _createFeaturedSection() {
            const section = document.createElement('div');
            section.className = `${CONFIG.UI_PREFIX}-featured-section`;

            const inner = document.createElement('div');
            inner.className = `${CONFIG.UI_PREFIX}-featured-section-inner`;

            const card = document.createElement('div');
            card.className = `${CONFIG.UI_PREFIX}-featured-card`;

            inner.appendChild(card);
            section.appendChild(inner);

            this._featuredSectionEl = section;
            this._featuredCardEl = card;
            return section;
        },

        _toggleFeaturedSection(triggerBtn) {
            const section = this._featuredSectionEl;
            if (!section) return;
            const openClass = `${CONFIG.UI_PREFIX}-featured-section-open`;
            if (section.classList.contains(openClass)) {
                this._collapseFeaturedSection();
                return;
            }
            section.classList.add(openClass);
            triggerBtn.setAttribute('aria-expanded', 'true');
            triggerBtn.classList.add(`${CONFIG.UI_PREFIX}-icon-btn-active`);
            this._renderFeaturedCardContent();
        },

        _collapseFeaturedSection() {
            if (!this._featuredSectionEl) return;
            this._featuredSectionEl.classList.remove(`${CONFIG.UI_PREFIX}-featured-section-open`);
            if (this._featuredTriggerBtnEl) {
                this._featuredTriggerBtnEl.setAttribute('aria-expanded', 'false');
                this._featuredTriggerBtnEl.classList.remove(`${CONFIG.UI_PREFIX}-icon-btn-active`);
            }
        },

        // Called by Featured._setupCrossTabSync() when another tab rerolls
        // the pick, so an already-open section reflects it immediately.
        onFeaturedRemoteUpdate() {
            if (this._featuredSectionEl && this._featuredSectionEl.classList.contains(`${CONFIG.UI_PREFIX}-featured-section-open`)) {
                this._renderFeaturedCardContent();
            }
        },

        _renderFeaturedEmptyState(card, message) {
            const empty = document.createElement('div');
            empty.className = `${CONFIG.UI_PREFIX}-featured-empty`;
            empty.textContent = message;
            card.appendChild(empty);
        },

        // Shows the winning member's ticket count and draw odds so the pick
        // reads as a transparent weighted lottery rather than a black box.
        // Absent on entries persisted before this feature existed (no
        // tickets/totalTickets recorded yet) — degrades to no badge instead
        // of showing misleading "0/0" data.
        _createFeaturedTicketBadge(entry) {
            if (!entry || !entry.tickets || !entry.totalTickets) return null;

            const badge = document.createElement('span');
            badge.className = `${CONFIG.UI_PREFIX}-badge accent ${CONFIG.UI_PREFIX}-featured-ticket-badge`;
            const odds = ((entry.tickets / entry.totalTickets) * 100).toFixed(1);

            // SVG icon instead of an emoji, consistent with every other icon
            // in this script; fill: currentColor lets it inherit the badge's
            // accent text color automatically instead of needing its own.
            const ticketIcon = this._createSVG(ICONS.ticket);
            ticketIcon.classList.add(`${CONFIG.UI_PREFIX}-featured-ticket-badge-svg`);
            badge.appendChild(ticketIcon);
            badge.appendChild(document.createTextNode(`${entry.tickets} · ${odds}%`));

            badge.title = `Won with ${entry.tickets} of ${entry.totalTickets} total lottery tickets`;
            return badge;
        },

        _renderFeaturedCardContent() {
            const card = this._featuredCardEl;
            if (!card) return;
            card.replaceChildren();

            const { entry, reason } = Featured.resolveForDisplay();
            if (reason === 'empty') {
                this._renderFeaturedEmptyState(card, 'Add idols to your database first.');
                return;
            }
            if (reason === 'error' || !entry) {
                this._renderFeaturedEmptyState(card, 'Could not pick a member. Please try again.');
                return;
            }

            const header = document.createElement('div');
            header.className = `${CONFIG.UI_PREFIX}-featured-card-header`;

            const label = document.createElement('div');
            label.className = `${CONFIG.UI_PREFIX}-featured-label`;
            label.textContent = 'Featured Member';

            const rerollBtn = document.createElement('div');
            rerollBtn.className = `${CONFIG.UI_PREFIX}-icon-btn ${CONFIG.UI_PREFIX}-featured-reroll-btn`;
            rerollBtn.appendChild(this._createSVG(ICONS.sync));
            rerollBtn.title = "Reroll";
            rerollBtn.setAttribute('tabindex', '0');
            rerollBtn.setAttribute('role', 'button');
            rerollBtn.setAttribute('aria-label', 'Reroll featured member');
            const doReroll = () => {
                if (Date.now() < (this._featuredRerollCooldownUntil || 0)) return;
                this._featuredRerollCooldownUntil = Date.now() + CONFIG.FEATURED_REROLL_COOLDOWN_MS;
                Featured.reroll();
                this._renderFeaturedCardContent();
                // _renderFeaturedCardContent() just replaced this entire card's
                // DOM (including this very button), so the spin class must
                // be applied to the freshly rendered button, not this stale,
                // now-detached one — otherwise nothing visible happens.
                const freshRerollBtn = this._featuredCardEl
                    ? this._featuredCardEl.querySelector(`.${CONFIG.UI_PREFIX}-featured-reroll-btn`)
                    : null;
                if (freshRerollBtn) {
                    freshRerollBtn.classList.add(`${CONFIG.UI_PREFIX}-spin`);
                    setTimeout(() => freshRerollBtn.classList.remove(`${CONFIG.UI_PREFIX}-spin`), 1000);
                }
            };
            rerollBtn.onclick = doReroll;
            rerollBtn.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doReroll(); }
            });
            this._applyFeaturedRerollCooldownState(rerollBtn);

            header.appendChild(label);

            const name = document.createElement('span');
            name.className = `${CONFIG.UI_PREFIX}-featured-name ${CONFIG.UI_PREFIX}-featured-name-actionable`;
            name.textContent = entry.n;
            name.title = `View ${entry.n}'s links`;
            name.setAttribute('tabindex', '0');
            name.setAttribute('role', 'button');
            const goToMemberLinks = () => this._openMemberLinksInMainPanel(entry.g, entry.n);
            name.onclick = goToMemberLinks;
            name.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goToMemberLinks(); }
            });

            const metaRow = document.createElement('div');
            metaRow.className = `${CONFIG.UI_PREFIX}-featured-meta-row`;

            const groupBadge = document.createElement('span');
            groupBadge.className = `${CONFIG.UI_PREFIX}-badge accent ${CONFIG.UI_PREFIX}-badge-actionable ${CONFIG.UI_PREFIX}-featured-group-badge`;
            groupBadge.textContent = entry.g;
            groupBadge.title = `View ${entry.g}`;
            groupBadge.setAttribute('tabindex', '0');
            groupBadge.setAttribute('role', 'button');
            // Navigates the main panel to this group without collapsing the
            // Featured accordion — the person should be able to glance at the
            // group/member and jump to it while the card stays open.
            const goToGroup = () => this._openGroupInMainPanel(entry.g);
            groupBadge.onclick = goToGroup;
            groupBadge.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goToGroup(); }
            });

            metaRow.appendChild(groupBadge);
            const ticketBadge = this._createFeaturedTicketBadge(entry);
            if (ticketBadge) metaRow.appendChild(ticketBadge);

            // Static full-width bar kept purely for visual weight under the
            // card — the feature it used to track (cooldown countdown) no
            // longer exists now that a pick is permanent until rerolled.
            const progressTrack = document.createElement('div');
            progressTrack.className = `${CONFIG.UI_PREFIX}-featured-progress-track`;
            const progressFill = document.createElement('div');
            progressFill.className = `${CONFIG.UI_PREFIX}-featured-progress-fill`;
            progressTrack.appendChild(progressFill);

            card.appendChild(header);
            card.appendChild(name);
            card.appendChild(metaRow);
            card.appendChild(progressTrack);
            card.appendChild(rerollBtn);
        },

        // Visually disables the reroll button for whatever cooldown time remains
        // (covers both the freshly-clicked button and the freshly re-rendered
        // one after reroll), then re-enables it automatically on expiry.
        _applyFeaturedRerollCooldownState(btn) {
            const remaining = (this._featuredRerollCooldownUntil || 0) - Date.now();
            if (remaining <= 0) return;

            btn.classList.add('reroll-cooldown');
            btn.setAttribute('aria-disabled', 'true');
            setTimeout(() => {
                if (!btn.isConnected) return;
                btn.classList.remove('reroll-cooldown');
                btn.removeAttribute('aria-disabled');
            }, remaining);
        },

        _updatePanelCloseButtonVisibility() {
            if (!this._carousel.closeButtons) return;
            const showAll = this._carousel.isActive;
            Object.values(this._carousel.closeButtons).forEach(btn => {
                btn.style.display = showAll ? '' : 'none';
            });
        },

        _createIconTitle(iconPathD, text) {
            const h2 = document.createElement('h2');
            h2.className = `${CONFIG.UI_PREFIX}-icon-title`;
            const icon = this._createSVG(iconPathD);
            icon.classList.add(`${CONFIG.UI_PREFIX}-icon-title-svg`);
            h2.appendChild(icon);
            h2.appendChild(document.createTextNode(text));
            return h2;
        },

        createSidePanel(title, customClass, type, iconPathD) {
            const panel = document.createElement('div');
            panel.className = `${CONFIG.UI_PREFIX}-panel ${CONFIG.UI_PREFIX}-side ${customClass}`;

            const header = document.createElement('div');
            header.className = `${CONFIG.UI_PREFIX}-header`;
            const h2 = iconPathD ? this._createIconTitle(iconPathD, title) : document.createElement('h2');
            if (!iconPathD) h2.textContent = title;
            header.appendChild(h2);

            const rightGroup = document.createElement('div');
            rightGroup.className = `${CONFIG.UI_PREFIX}-header-right`;
            if (type === 'trending' && CONFIG.FEATURED_ENABLED) {
                rightGroup.appendChild(this._createFeaturedTriggerBtn());
            }
            rightGroup.appendChild(this._createPanelCloseBtn(type));
            header.appendChild(rightGroup);

            panel.appendChild(header);
            if (type === 'trending' && CONFIG.FEATURED_ENABLED) {
                panel.appendChild(this._createFeaturedSection());
                // Collapsed by default — the trigger button (or Alt+F)
                // expands it. Content is still pre-rendered so it's ready
                // the instant it's opened.
                this._renderFeaturedCardContent();
            }
            if (type === 'trending') {
                panel.appendChild(this._createTrendingViewToggle());
            }

            const wrapper = document.createElement('div');
            wrapper.className = `${CONFIG.UI_PREFIX}-list-wrapper`;
            const list = document.createElement('div');
            list.className = `${CONFIG.UI_PREFIX}-list`;

            const inner = document.createElement('div');
            inner.className = `${CONFIG.UI_PREFIX}-list-inner`;

            list.appendChild(inner);
            wrapper.appendChild(list);

            this.sidePanels[type].wrapper = wrapper;
            this.sidePanels[type].container = list;
            this.sidePanels[type].inner = inner;
            list.addEventListener('scroll', () => {
                requestAnimationFrame(() => this._renderSidePanelVirtual(type));
            });
            inner.addEventListener('click', (e) => {
                const globeBtn = e.target.closest(`.${CONFIG.UI_PREFIX}-sidepanel-globe-btn`);
                if (globeBtn) {
                    e.stopPropagation();
                    const index = parseInt(globeBtn.closest(`.${CONFIG.UI_PREFIX}-item`).dataset.index, 10);
                    const itemData = this.sidePanels[type].data[index];
                    const target = this._sidePanelLinkTarget(type, itemData);
                    if (target.isGroup) this._openGroupLinksInMainPanel(target.name);
                    else this._openMemberLinksInMainPanel(itemData.g, itemData.n);
                    return;
                }

                const badge = e.target.closest(`.${CONFIG.UI_PREFIX}-badge-actionable`);
                if (badge) {
                    e.stopPropagation();
                    const index = parseInt(badge.closest(`.${CONFIG.UI_PREFIX}-item`).dataset.index, 10);
                    const itemData = this.sidePanels[type].data[index];
                    this._openGroupInMainPanel(itemData.g);
                    return;
                }

                const itemEl = e.target.closest(`.${CONFIG.UI_PREFIX}-item`);
                if (itemEl) {
                    const index = parseInt(itemEl.dataset.index, 10);
                    const itemData = this.sidePanels[type].data[index];

                    if (type === 'trending' && this.sidePanels.trending.viewMode === 'group') {
                        this._openGroupInMainPanel(itemData.g);
                        return;
                    }

                    this._startMultiSelectOnCtrl(e);
                    if (this.isMultiSelectMode) {
                        const idx = this.cart.findIndex(c => c.g === itemData.g && c.n === itemData.n);
                        if (idx === -1) {
                            this.cart.push({ g: itemData.g, n: itemData.n });
                        } else {
                            this.cart.splice(idx, 1);
                        }
                        this.renderCart();
                    } else {
                        this._activateSidePanelMember(itemData.g, itemData.n);
                    }
                }
            });
            panel.appendChild(wrapper);
            return panel;
        },

        _createTrendingViewToggle() {
            const switchLabel = document.createElement('label');
            switchLabel.className = `${CONFIG.UI_PREFIX}-trending-switch`;

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.className = `${CONFIG.UI_PREFIX}-trending-switch-checkbox`;
            checkbox.setAttribute('role', 'switch');
            checkbox.setAttribute('aria-label', 'Toggle between member and group view');
            checkbox.checked = this.sidePanels.trending.viewMode === 'group';

            const track = document.createElement('span');
            track.className = `${CONFIG.UI_PREFIX}-trending-switch-track`;
            const labels = document.createElement('span');
            labels.className = `${CONFIG.UI_PREFIX}-trending-switch-labels`;
            labels.setAttribute('aria-hidden', 'true');

            const memberLabel = document.createElement('span');
            memberLabel.className = `${CONFIG.UI_PREFIX}-trending-switch-member`;
            memberLabel.textContent = 'MEMBER';
            const groupLabel = document.createElement('span');
            groupLabel.className = `${CONFIG.UI_PREFIX}-trending-switch-group`;
            groupLabel.textContent = 'GROUP';

            const thumb = document.createElement('span');
            thumb.className = `${CONFIG.UI_PREFIX}-trending-switch-thumb`;

            labels.append(memberLabel, groupLabel);
            track.append(labels, thumb);
            switchLabel.append(checkbox, track);

            const switchMode = (nextMode) => {
                const trendingState = this.sidePanels.trending;
                if (trendingState.viewMode === nextMode) return;

                if (trendingState.container) {
                    trendingState.scrollPositions[trendingState.viewMode] = trendingState.container.scrollTop;
                }

                trendingState.viewMode = nextMode;
                requestAnimationFrame(() => {
                    this.refreshSidePanels();
                    if (trendingState.container) {
                        trendingState.container.scrollTop = trendingState.scrollPositions[nextMode] || 0;
                        this._renderSidePanelVirtual('trending');
                    }
                });
            };

            checkbox.addEventListener('change', () => {
                switchMode(checkbox.checked ? 'group' : 'member');
            });
            this._trendingViewToggleCheckbox = checkbox;
            return switchLabel;
        },

        _openGroupInMainPanel(group) {
            this.selectedGroup = group;
            this.currentView = 'members';
            this._previousGroupsSearch = this.searchInput ? this.searchInput.value : '';
            if (this.searchInput) this.searchInput.value = '';

            requestAnimationFrame(() => this.updateListData(''));

            this._glowMainPanel();

            if (this._carousel.isActive && this._carousel.currentId !== 'main') {
                this._carouselGoTo('main');
            }
        },

        // Opens a group's own Links view directly in the main panel — the
        // group-level counterpart to _openMemberLinksInMainPanel(), used by
        // the Recent/Trending/History row globe icons when the row
        // represents a group rather than a member (Trending's Group mode).
        _openGroupLinksInMainPanel(group) {
            this._enterLinksView(`group::${group}`, group);

            this._glowMainPanel();

            if (this._carousel.isActive && this._carousel.currentId !== 'main') {
                this._carouselGoTo('main');
            }
        },

        // Opens a specific member's Links view directly in the main panel —
        // used by the Featured card's member name so a click jumps straight to
        // "View Links" instead of requiring a group drill-down first.
        // Extracts the group from a "member::{group}::{member}" link target
        // ID for display in the links header. Returns null for group-level
        // link targets ("group::{group}") since no badge is needed there.
        _getMemberLinkTargetGroup() {
            if (!this.currentLinkTargetId || !this.currentLinkTargetId.startsWith('member::')) return null;
            const parts = this.currentLinkTargetId.split('::');
            return parts.length >= 2 ? parts[1] : null;
        },

        // A member row clicked in Recent or Trending: save the current media
        // under that member, or — in directory mode, where there is nothing
        // to save — open that member's links, the same as clicking the name.
        _activateSidePanelMember(group, name) {
            if (this.isBrowseOnly) this._openMemberLinksInMainPanel(group, name);
            else Downloader.executeIdolSave(group, name);
        },

        _openMemberLinksInMainPanel(group, member) {
            this._enterLinksView(`member::${group}::${member}`, member);

            this._glowMainPanel();

            if (this._carousel.isActive && this._carousel.currentId !== 'main') {
                this._carouselGoTo('main');
            }
        },

        // Single entry point for switching into the Links view — every
        // trigger (member name, group globe button, per-row globe icon)
        // funnels through here so the Comments accordion always gets
        // reloaded for the new target, instead of each call site needing to
        // remember to do it separately.
        _enterLinksView(targetId, title) {
            this.currentLinkTargetId = targetId;
            this.currentLinkTitle = title;
            this._previousLinksView = this.currentView;
            this._previousLinksSearch = this.searchInput ? this.searchInput.value : '';
            this.currentView = 'links';
            this.isLinkFormActive = false;
            this.activeLinkIndex = -1;
            this._loadCommentsForCurrentTarget();
            this.updateVisibility();
            this.renderLinks();
        },

        // Shared border-glow feedback used whenever a click elsewhere in the
        // app jumps the main panel to a new group/member/links view.
        _glowMainPanel() {
            const mainContainer = this._carousel.panelEls ? this._carousel.panelEls.main : null;
            const mainPanelBox = mainContainer ? mainContainer.querySelector(`.${CONFIG.UI_PREFIX}-panel`) : null;
            if (!mainPanelBox) return;
            const glowClass = `${CONFIG.UI_PREFIX}-panel-glow`;
            mainPanelBox.classList.remove(glowClass);
            void mainPanelBox.offsetWidth;
            mainPanelBox.classList.add(glowClass);
            mainPanelBox.addEventListener('animationend', () => {
                mainPanelBox.classList.remove(glowClass);
            }, { once: true });
        },

        // Called after a remote Database change (cross-tab listener or
        // background poll) so groups/members/links reflect the update live,
        // the same way refreshSidePanels() does for History.
        refreshDatabaseView() {
            if (!this.overlay) return;
            if (this.currentView === 'groups' || this.currentView === 'members') {
                // preserveScroll + selectFirst: false — this fires from a
                // background poll, not a user action, so it must refresh the
                // list in place without yanking the scroll position OR the
                // user's current highlighted item back to the top.
                this.updateListData(this.searchInput ? this.searchInput.value.toLowerCase().trim() : '', { preserveScroll: true, selectFirst: false });
            } else if (this.currentView === 'links') {
                this.renderLinks();
            }
        },

        refreshSidePanels() {
            this.renderQuickSaves();
            if (!this.overlay) return;
            if (this.recentPanelMode === 'history') {
                this.sidePanels.recent.data = Storage.getRawHistory();
            } else {
                this.sidePanels.recent.data = Storage.getRecentStats();
            }

            this.sidePanels.trending.data = this.sidePanels.trending.viewMode === 'group'
                ? Storage.getGroupTrendingStats()
                : Storage.getTrendingStats();
            this._renderSidePanelVirtual('recent');
            this._renderSidePanelVirtual('trending');
            this.updateSyncTimeUI();
        },

        _reRenderAllPanels() {
            if (this._pendingRenderFrame !== null) {
                cancelAnimationFrame(this._pendingRenderFrame);
            }
            this._pendingRenderFrame = requestAnimationFrame(() => {
                this._pendingRenderFrame = null;
                this.renderVirtualList();
                this._renderSidePanelVirtual('recent');
                this._renderSidePanelVirtual('trending');
            });
        },

        get currentConfigState() {
            if (!this.configInputs) return {};
            return {
                token: this.configInputs.token.value.trim()
            };
        },

        hasUnsavedChanges() {
            if (!this.initialConfigState || !this.configInputs) return false;
            return JSON.stringify(this.currentConfigState) !== JSON.stringify(this.initialConfigState);
        },

        exitMultiSelectMode() {
            this._carouselOnMultiSelectDeactivate();

            this.isMultiSelectMode = false;
            this.cart = [];

            if (this.cartContainer && this.cartContainer.classList.contains('active')) {
                this.cartContainer.classList.remove('active');
            }

            if (this.multiSelectBtn) {
                this.multiSelectBtn.title = "Select Multiple Members";
                this.multiSelectBtn.replaceChildren();
                this.multiSelectBtn.appendChild(this._createSVG(ICONS.checklist));
                this.multiSelectBtn.style.borderColor = '';
                const svg = this.multiSelectBtn.querySelector('svg');
                if (svg) svg.style.fill = 'var(--tm-text-main)';
                this.multiSelectBtn.classList.remove(`${CONFIG.UI_PREFIX}-multi-active`);
            }
            if (this.stdSaveBtn) {
                this.stdSaveBtn.disabled = false;
            }

            this._reRenderAllPanels();
        },

        _renderCartVirtual() {
            if (!this.cartList || !this.cartListInner) return;
            const totalItems = this.cart.length;
            const countEl = document.getElementById(`${CONFIG.UI_PREFIX}-cart-count`);
            if (countEl) countEl.textContent = totalItems;
            if (this.cartSaveBtn) {
                this.cartSaveBtn.disabled = totalItems === 0;
            }
            this._carouselUpdatePill();
            if (totalItems === 0) {
                this.cartListInner.style.height = '100%';
                this.cartListInner.textContent = '';
                const emptyState = document.createElement('div');
                emptyState.className = `${CONFIG.UI_PREFIX}-empty-state`;
                emptyState.textContent = 'No members selected.';
                this.cartListInner.appendChild(emptyState);
                return;
            }

            const itemHeight = CONFIG.VIRTUAL_ITEM_HEIGHT;
            this.cartListInner.style.height = this._virtualInnerHeight(totalItems);

            const scrollTop = this.cartList.scrollTop;
            const contHeight = this.cachedCartHeight || 400;
            const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - 5);
            const endIndex = Math.min(totalItems, Math.floor((scrollTop + contHeight) / itemHeight) + 5);
            this.cartListInner.textContent = '';
            const fragment = document.createDocumentFragment();

            for (let i = startIndex; i < endIndex; i++) {
                const item = this.cart[i];
                const el = document.createElement('div');
                el.className = `${CONFIG.UI_PREFIX}-queue-item`;
                el.style.transform = `translate3d(0, ${i * itemHeight}px, 0)`;
                const cartLeftDiv = document.createElement('div');
                cartLeftDiv.style.cssText = 'display:flex;align-items:center;gap:0.5rem;overflow:hidden;';

                const cartRemoveBtn = document.createElement('button');
                cartRemoveBtn.className = `${CONFIG.UI_PREFIX}-queue-remove`;
                cartRemoveBtn.dataset.index = i;
                cartRemoveBtn.textContent = '✕';
                const cartNameSpan = document.createElement('span');
                cartNameSpan.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
                cartNameSpan.textContent = item.n;

                cartLeftDiv.appendChild(cartRemoveBtn);
                cartLeftDiv.appendChild(cartNameSpan);

                const cartBadge = document.createElement('span');
                cartBadge.className = `${CONFIG.UI_PREFIX}-badge accent`;
                cartBadge.style.flexShrink = '0';
                cartBadge.textContent = item.g;

                el.appendChild(cartLeftDiv);
                el.appendChild(cartBadge);
                fragment.appendChild(el);
            }
            this.cartListInner.appendChild(fragment);
        },

        renderCart() {
            this._renderCartVirtual();
            this._reRenderAllPanels();
        },

        createMainPanel() {
            const container = document.createElement('div');
            container.className = `${CONFIG.UI_PREFIX}-main-container`;
            const panel = document.createElement('div');
            panel.className = `${CONFIG.UI_PREFIX}-panel ${CONFIG.UI_PREFIX}-main`;

            // --- Header ---
            const header = document.createElement('div');
            header.className = `${CONFIG.UI_PREFIX}-header`;

            const leftGroup = document.createElement('div');
            leftGroup.className = `${CONFIG.UI_PREFIX}-header-left`;

            this.headerBackBtn = document.createElement('div');
            this.headerBackBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            Utils.makeFocusable(this.headerBackBtn);
            this.headerBackBtn.appendChild(this._createSVG(ICONS.back));
            this.headerBackBtn.title = "Back";
            this.headerBackBtn.onclick = (e) => {
                e.stopPropagation();
                if (this.currentView === 'diagnostics') {
                    this.currentView = this._previousView || 'config';
                    this._previousView = null;
                } else if (this.currentView === 'config') {
                    if (this.hasUnsavedChanges() && !confirm("You have unsaved changes. Discard them?")) return;
                    this.currentView = this.selectedGroup ? 'members' : 'groups';
                } else if (this.currentView === 'links') {
                    if (this.isLinkFormActive) {
                        this.isLinkFormActive = false;
                    } else {
                        // Restore exactly where we came from — a 'groups'-view
                        // search result showing a member's globe icon must
                        // return to 'groups' (with that search intact), not
                        // always jump to 'members' just because the link
                        // target happened to be a member.
                        this.currentView = this._previousLinksView || 'groups';
                        const restoreSearch = this._previousLinksSearch || '';
                        if (this.searchInput) this.searchInput.value = restoreSearch;
                        this.updateListData(restoreSearch.toLowerCase().trim());
                        this._previousLinksView = null;
                        this._previousLinksSearch = null;
                    }
                } else if (this.currentView === 'members') {
                    this.currentView = 'groups';
                    this.selectedGroup = null;
                    const restoreSearch = this._previousGroupsSearch || '';
                    this.searchInput.value = restoreSearch;
                    this.updateListData(restoreSearch.toLowerCase().trim());
                    this._previousGroupsSearch = null;
                }
                this.updateVisibility();
                if (this.currentView === 'links') this.renderLinks();
            };
            leftGroup.appendChild(this.headerBackBtn);

            this.headerTitle = document.createElement('h2');
            this.headerTitle.className = `${CONFIG.UI_PREFIX}-icon-title`;
            leftGroup.appendChild(this.headerTitle);

            const rightGroup = document.createElement('div');
            rightGroup.className = `${CONFIG.UI_PREFIX}-header-right`;

            this.headerAddLinkBtn = document.createElement('div');
            this.headerAddLinkBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            Utils.makeFocusable(this.headerAddLinkBtn);
            this.headerAddLinkBtn.title = "Add New Link";
            this.headerAddLinkBtn.appendChild(this._createSVG(ICONS.plus));
            this.headerAddLinkBtn.style.display = 'none';
            this.headerAddLinkBtn.onclick = () => {
                this.isLinkFormActive = true;
                this.editLinkIndex = null;
                this.linkUrlInput.value = '';
                this.linkTextInput.value = '';
                this.linkNotesInput.value = '';
                this.linkUrlInput.dispatchEvent(new Event('input', { bubbles: true }));
                this.linkTextInput.dispatchEvent(new Event('input', { bubbles: true }));
                this.linkNotesInput.dispatchEvent(new Event('input', { bubbles: true }));
                this.refreshLinkTitleSuggestions();
                this.updateVisibility();
            };
            rightGroup.appendChild(this.headerAddLinkBtn);

            // Only surfaces while drilled into a group's member list — lets
            // the group's own Links be opened without first backing out to
            // the groups list and using its row's globe icon instead.
            this.headerGroupLinksBtn = document.createElement('div');
            this.headerGroupLinksBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            Utils.makeFocusable(this.headerGroupLinksBtn);
            this.headerGroupLinksBtn.title = "View Links";
            this.headerGroupLinksBtn.appendChild(this._createSVG(ICONS.globe));
            this.headerGroupLinksBtn.style.display = 'none';
            this.headerGroupLinksBtn.onclick = () => {
                if (!this.selectedGroup) return;
                this._enterLinksView(`group::${this.selectedGroup}`, this.selectedGroup);
            };
            rightGroup.appendChild(this.headerGroupLinksBtn);

            rightGroup.appendChild(this._createPanelCloseBtn());

            header.appendChild(leftGroup);
            header.appendChild(rightGroup);
            panel.appendChild(header);

            // --- Config View Architecture ---
            this.configContainer = document.createElement('div');
            this.configContainer.className = `${CONFIG.UI_PREFIX}-config-wrapper`;

            const configBody = document.createElement('div');
            configBody.className = `${CONFIG.UI_PREFIX}-config-body`;

            const configFooter = document.createElement('div');
            configFooter.className = `${CONFIG.UI_PREFIX}-config-footer`;
            const createSettingsField = (labelTxt, inputType, inputId, defaultVal, placeholder) => {
                const field = document.createElement('div');
                field.className = `${CONFIG.UI_PREFIX}-settings-field`;
                const input = document.createElement('input');
                input.type = inputType;
                input.className = `${CONFIG.UI_PREFIX}-settings-input`;
                input.placeholder = placeholder || '';
                input.value = GM_getValue(inputId, defaultVal);
                const clearWrapper = Utils.attachClearButton(input);
                field.appendChild(clearWrapper);
                return { fieldWrapper: field, inputElement: input, clearWrapper };
            };

            // --- Credentials ---
            const credentialsGroup = this._createSettingsSectionGroup(
                'Credentials', 'Your GitHub Personal Access Token, used to sync data to your GitHub repo.'
            );
            const token = createSettingsField('Token', 'password', `${CONFIG.STORAGE_PREFIX}_github_token`, '', 'github_pat_...');

            this.configInputs = { token: token.inputElement };

            // Token lock — a saved, working token starts locked to prevent
            // accidental edits; an empty (or not-yet-validated) token starts
            // unlocked. The icon toggles either direction on click.
            const tokenLockBtn = document.createElement('button');
            tokenLockBtn.type = 'button';
            tokenLockBtn.className = `${CONFIG.UI_PREFIX}-input-lock-btn`;
            tokenLockBtn.tabIndex = -1;
            token.clearWrapper.appendChild(tokenLockBtn);
            this._tokenLockBtn = tokenLockBtn;
            tokenLockBtn.onclick = (e) => {
                e.stopPropagation();
                this._setTokenLocked(!this.configInputs.token.readOnly, { focus: true });
            };
            this._setTokenLocked(token.inputElement.value.trim() !== '' && CloudAPI.isValid());

            const saveConfigBtn = document.createElement('button');
            saveConfigBtn.className = `${CONFIG.UI_PREFIX}-settings-save-btn`;
            saveConfigBtn.textContent = 'Save Configuration';
            saveConfigBtn.onclick = () => {
                GM_setValue(`${CONFIG.STORAGE_PREFIX}_github_token`, this.configInputs.token.value.trim());
                this.initialConfigState = this.currentConfigState;
                CloudAPI.loadConfig();
                this._setTokenLocked(this.configInputs.token.value.trim() !== '' && CloudAPI.isValid());
                this.showToast('Configurations saved. Re-synchronizing environments...');
                this.currentView = 'groups';
                if (CloudAPI.isValid()) {
                    const dot = this.configBtn.querySelector(`.${CONFIG.UI_PREFIX}-notification-dot`);
                    if (dot) dot.remove();
                }
                Storage.fetchCloudBackground(true).catch(e => Logger.warn(`History sync did not finish: ${e.message}`));
                Database.init().then(() => {
                    this.updateListData('');
                    this.updateVisibility();
                });
            };

            this.configInputs.token.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); saveConfigBtn.click(); }
            });

            credentialsGroup.appendChild(token.fieldWrapper);
            configBody.appendChild(credentialsGroup);

            // --- Save Button ---
            configBody.appendChild(this._createButtonSettings());

            // --- Keyboard Shortcuts ---
            const resetAllShortcutsBtn = document.createElement('button');
            resetAllShortcutsBtn.type = 'button';
            resetAllShortcutsBtn.className = `${CONFIG.UI_PREFIX}-settings-section-action`;
            resetAllShortcutsBtn.textContent = 'Reset All';
            resetAllShortcutsBtn.onclick = () => {
                if (!confirm('Reset all keyboard shortcuts to their defaults?')) return;
                Shortcuts.resetAll();
                this._renderShortcutList();
            };
            const shortcutsGroup = this._createSettingsSectionGroup(
                'Keyboard Shortcuts',
                'Click a key combo, then press a new key to rebind it. Escape cancels.',
                resetAllShortcutsBtn
            );
            this._shortcutListEl = document.createElement('div');
            this._shortcutListEl.className = `${CONFIG.UI_PREFIX}-shortcut-list`;
            shortcutsGroup.appendChild(this._shortcutListEl);
            this._renderShortcutList();
            configBody.appendChild(shortcutsGroup);

            // --- Backup ---
            const backupGroup = this._createSettingsSectionGroup(
                'Backup', 'A local file backup of your database and history — independent of GitHub.'
            );

            const backupRow = document.createElement('div');
            backupRow.style.display = 'flex';
            backupRow.style.gap = '0.5rem';

            const exportBtn = document.createElement('button');
            exportBtn.className = `${CONFIG.UI_PREFIX}-settings-utility-btn`;
            exportBtn.style.flex = '1';
            exportBtn.textContent = 'Export Backup';
            exportBtn.onclick = () => this._exportLocalBackup(exportBtn);

            const importBtn = document.createElement('button');
            importBtn.className = `${CONFIG.UI_PREFIX}-settings-utility-btn`;
            importBtn.style.flex = '1';
            importBtn.textContent = 'Import Backup';

            const importFileInput = document.createElement('input');
            importFileInput.type = 'file';
            importFileInput.accept = 'application/json';
            importFileInput.style.display = 'none';
            importFileInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                if (file) this._importLocalBackup(file, importBtn);
                importFileInput.value = '';
            });
            importBtn.onclick = () => importFileInput.click();

            backupRow.appendChild(exportBtn);
            backupRow.appendChild(importBtn);
            backupRow.appendChild(importFileInput);
            backupGroup.appendChild(backupRow);
            configBody.appendChild(backupGroup);

            // --- Maintenance ---
            const maintenanceGroup = this._createSettingsSectionGroup(
                'Maintenance',
                'Clear Local History wipes only this device\'s local copy — GitHub is untouched, and the next automatic sync repopulates it. Reset Database from Cloud makes this device\'s database match GitHub.'
            );

            const clearHistoryBtn = document.createElement('button');
            clearHistoryBtn.className = `${CONFIG.UI_PREFIX}-settings-utility-btn`;
            clearHistoryBtn.textContent = 'Clear Local History';
            clearHistoryBtn.onclick = () => {
                if (!confirm('This clears the local history cache on this device only. Continue?')) return;
                Storage.clearLocalHistory();
                this.refreshSidePanels();
                this.showToast('Local history cleared.');
            };
            maintenanceGroup.appendChild(clearHistoryBtn);

            const resetDbBtn = document.createElement('button');
            resetDbBtn.className = `${CONFIG.UI_PREFIX}-settings-utility-btn`;
            resetDbBtn.textContent = 'Reset Database from Cloud';
            resetDbBtn.onclick = () => {
                if (!CloudAPI.isValid()) {
                    this.showToast('Configure your credentials in Settings first.', 'error');
                    return;
                }
                if (!confirm('This replaces this device\'s database with the copy on GitHub. Changes from this device that have not uploaded yet are lost. Continue?')) return;
                Database.resetFromCloud()
                    .then(() => {
                        this.updateListData(this.searchInput ? this.searchInput.value.toLowerCase().trim() : '');
                        this.showToast('Database reset from cloud.');
                    })
                    .catch(e => this.showToast(`Reset failed: ${e.message}`, 'error'));
            };
            maintenanceGroup.appendChild(resetDbBtn);

            const diagnosticsBtn = document.createElement('button');
            diagnosticsBtn.className = `${CONFIG.UI_PREFIX}-settings-utility-btn`;
            diagnosticsBtn.textContent = 'View Diagnostics';
            diagnosticsBtn.onclick = () => {
                this._previousView = this.currentView;
                this.currentView = 'diagnostics';
                this._populateDiagnostics();
                this.updateVisibility();
            };
            maintenanceGroup.appendChild(diagnosticsBtn);
            configBody.appendChild(maintenanceGroup);

            configFooter.appendChild(saveConfigBtn);

            this.configContainer.appendChild(configBody);
            this.configContainer.appendChild(configFooter);
            panel.appendChild(this.configContainer);

            // --- Diagnostics View ---
            this.diagnosticsContainer = document.createElement('div');
            this.diagnosticsContainer.className = `${CONFIG.UI_PREFIX}-config-wrapper`;
            this.diagnosticsBody = document.createElement('div');
            this.diagnosticsBody.className = `${CONFIG.UI_PREFIX}-config-body ${CONFIG.UI_PREFIX}-diagnostics-body`;
            this.diagnosticsContainer.appendChild(this.diagnosticsBody);
            panel.appendChild(this.diagnosticsContainer);

            // --- Links View Architecture (mirrors the main list's 3-tier
            // virtualization: outer flex-sized wrapper → middle scrollable
            // container → inner absolute-positioned row content) ---
            this.linksWrapper = document.createElement('div');
            this.linksWrapper.className = `${CONFIG.UI_PREFIX}-links-wrapper`;

            this.linksContainer = document.createElement('div');
            this.linksContainer.className = `${CONFIG.UI_PREFIX}-links-list`;

            this.linksListInner = document.createElement('div');
            this.linksListInner.className = `${CONFIG.UI_PREFIX}-links-list-inner`;

            this.linksContainer.appendChild(this.linksListInner);
            this.linksWrapper.appendChild(this.linksContainer);

            this.linksContainer.addEventListener('scroll', () => {
                requestAnimationFrame(() => this.renderLinks());
            });

            this.linkFormContainer = document.createElement('div');
            this.linkFormContainer.className = `${CONFIG.UI_PREFIX}-link-form`;

            this.linkUrlInput = document.createElement('input');
            this.linkUrlInput.className = `${CONFIG.UI_PREFIX}-settings-input`;
            this.linkUrlInput.placeholder = "URL";
            this.linkUrlInput.type = "url";
            this.linkUrlInput.autocomplete = "off";
            this.linkUrlInput.addEventListener('paste', () => {
                setTimeout(() => this._autofillLinkTitleFromUrl(), 0);
            });

            this.linkTextInput = document.createElement('input');
            this.linkTextInput.className = `${CONFIG.UI_PREFIX}-settings-input`;
            this.linkTextInput.placeholder = "Title";
            this.linkTextInput.autocomplete = "off";

            this.linkNotesInput = document.createElement('input');
            this.linkNotesInput.className = `${CONFIG.UI_PREFIX}-settings-input`;
            this.linkNotesInput.placeholder = "Notes";
            this.linkNotesInput.autocomplete = "off";

            this.linkSaveBtn = document.createElement('button');
            this.linkSaveBtn.className = `${CONFIG.UI_PREFIX}-settings-save-btn`;
            this.linkSaveBtn.textContent = 'Save Link';
            this.linkSaveBtn.onclick = () => {
                if (!CloudAPI.isValid()) {
                    this.showToast('Configure your credentials in Settings first to save links.', 'error');
                    return;
                }
                const u = this.linkUrlInput.value.trim();
                const t = this.linkTextInput.value.trim();
                const n = this.linkNotesInput.value.trim();
                if (!u || !t) {
                    this.showToast('URL and Title are required.', 'error');
                    return;
                }
                const duplicate = Database.findDuplicateLink(this.currentLinkTargetId, u, this.editLinkIndex === null ? -1 : this.editLinkIndex);
                if (duplicate) {
                    this.showToast(`That link is already saved here${duplicate.t ? ` as "${duplicate.t}"` : ''}.`, 'error');
                    return;
                }
                if (this.editLinkIndex !== null) {
                    Database.editLink(this.currentLinkTargetId, this.editLinkIndex, u, t, n);
                } else {
                    Database.addLink(this.currentLinkTargetId, u, t, n);
                }
                this.triggerCloudSync();
                this.isLinkFormActive = false;
                this.updateVisibility();
                this.renderLinks();
                this.refreshLinkTitleSuggestions();
            };

            this.linkFormContainer.appendChild(Utils.attachClearButton(this.linkUrlInput, {
                onPaste: (inputEl) => this.pasteFromClipboard(inputEl)
            }));

            // Custom suggestions dropdown — a native <input list="..."> datalist
            // draws its own browser dropdown-arrow affordance that only
            // Chromium/WebKit lets us hide (via ::-webkit-calendar-picker-indicator);
            // Firefox has no equivalent hook, so it always shows the triangle.
            // Building the list ourselves guarantees identical, arrow-free
            // rendering in every browser.
            const titleWrapper = Utils.attachClearButton(this.linkTextInput);
            this.linkTitleSuggestionsEl = document.createElement('div');
            this.linkTitleSuggestionsEl.className = `${CONFIG.UI_PREFIX}-suggestions-dropdown`;
            this.linkTitleSuggestionsEl.setAttribute('role', 'listbox');
            this.linkTitleSuggestionsEl.style.display = 'none';
            titleWrapper.appendChild(this.linkTitleSuggestionsEl);
            this.linkFormContainer.appendChild(titleWrapper);

            this.linkTextInput.addEventListener('input', () => this._renderLinkTitleSuggestions(this.linkTextInput.value));
            this.linkTextInput.addEventListener('input', () => this._autofillNotesForGenericTitle());
            this.linkTextInput.addEventListener('focus', () => this._renderLinkTitleSuggestions(this.linkTextInput.value));
            this.linkTextInput.addEventListener('blur', () => this._hideLinkTitleSuggestions());
            this.linkTextInput.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') this._hideLinkTitleSuggestions();
            });

            this.linkFormContainer.appendChild(Utils.attachClearButton(this.linkNotesInput));
            this.linkFormContainer.appendChild(this.linkSaveBtn);

            // Enter key mapping for quick save — matches the same pattern
            // already used for the token/retention fields elsewhere.
            [this.linkUrlInput, this.linkTextInput, this.linkNotesInput].forEach(input => {
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        this.linkSaveBtn.click();
                    }
                });
            });

            panel.appendChild(this._createCommentsAccordion());
            panel.appendChild(this.linksWrapper);
            panel.appendChild(this.linkFormContainer);

            // --- Search & Contextual Toolbar ---
            this.searchContainer = document.createElement('div');
            this.searchContainer.className = `${CONFIG.UI_PREFIX}-search-container`;

            this.searchInput = document.createElement('input');
            this.searchInput.className = `${CONFIG.UI_PREFIX}-search-input`;
            this.searchInput.placeholder = CONFIG.SEARCH_PLACEHOLDER_FOCUSED;
            this.searchInput.addEventListener('focus', () => {
                this.searchInput.placeholder = CONFIG.SEARCH_PLACEHOLDER_FOCUSED;
            });
            this.searchInput.addEventListener('blur', () => {
                this.searchInput.placeholder = CONFIG.SEARCH_PLACEHOLDER_UNFOCUSED;
            });

            this.multiSelectBtn = document.createElement('div');
            this.multiSelectBtn.className = `${CONFIG.UI_PREFIX}-icon-btn ${CONFIG.UI_PREFIX}-multiselect-btn`;
            Utils.makeFocusable(this.multiSelectBtn);
            this.multiSelectBtn.title = "Select Multiple Members";
            this.multiSelectBtn.appendChild(this._createSVG(ICONS.checklist));
            this.multiSelectBtn.onclick = () => {
                if (this.isBrowseOnly) return;
                if (!this.isMultiSelectMode) {
                    this.isMultiSelectMode = true;
                    this.multiSelectBtn.title = "Cancel Selection";
                    this.multiSelectBtn.replaceChildren();
                    this.multiSelectBtn.appendChild(this._createSVG(ICONS.close));
                    this.multiSelectBtn.style.borderColor = 'var(--tm-danger)';
                    this.multiSelectBtn.querySelector('svg').style.fill = 'var(--tm-danger)';

                    this.cart = [];
                    this.renderCart();
                    if (this.cartContainer && !this.cartContainer.classList.contains('active')) {
                        void this.cartContainer.offsetWidth;
                        this.cartContainer.classList.add('active');
                    }
                    if (this.stdSaveBtn) this.stdSaveBtn.disabled = true;
                    this._carouselOnMultiSelectActivate();
                    this.updateVisibility();
                } else {
                    this.exitMultiSelectMode();
                }
            };

            this.editBtn = document.createElement('div');
            this.editBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            Utils.makeFocusable(this.editBtn);
            this.editBtn.appendChild(this._createSVG(ICONS.edit));
            this.editBtn.title = "Manage Database";
            this.editBtn.onclick = () => {
                if (!CloudAPI.isValid()) {
                    this.showToast('Configure your credentials in Settings first to enable Manage Database mode.', 'error');
                    if (this.currentView !== 'config') {
                        this.currentView = 'config';
                        this.initialConfigState = this.currentConfigState;
                    }
                    this.updateVisibility();
                    return;
                }
                this.isManageMode = !this.isManageMode;
                this.updateVisibility();
                this.renderVirtualList();
                if (this.isManageMode && this.manageInput) {
                    requestAnimationFrame(() => this.manageInput.focus());
                }
            };

            this.searchContainer.appendChild(Utils.attachClearButton(this.searchInput));
            this.searchContainer.appendChild(this.multiSelectBtn);
            this.searchContainer.appendChild(this.editBtn);
            panel.appendChild(this.searchContainer);

            // --- Manage Bar ---
            this.manageBarContainer = document.createElement('div');
            this.manageBarContainer.className = `${CONFIG.UI_PREFIX}-manage-bar`;
            this.manageInput = document.createElement('input');
            this.manageInput.className = `${CONFIG.UI_PREFIX}-manage-input`;
            this.manageInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.manageBtn.click();
                }
            });

            this.manageBtn = document.createElement('button');
            this.manageBtn.className = `${CONFIG.UI_PREFIX}-manage-add-btn`;
            this.manageBtn.onclick = () => {
                if (this.manageBtn.disabled) return;
                const val = this.manageInput.value.trim();
                if (!val) return;

                let success = false;
                if (this.currentView === 'groups') {
                    success = Database.addGroup(val);
                } else if (this.currentView === 'members') {
                    success = Database.addMember(this.selectedGroup, val);
                }

                if (success) {
                    this.manageInput.value = '';
                    this.updateListData(this.searchInput.value.toLowerCase().trim());
                    this.triggerCloudSync();
                } else {
                    this.showToast('Element empty or already exists.', 'error');
                }
            };
            this.manageBarContainer.appendChild(Utils.attachClearButton(this.manageInput));
            this.manageBarContainer.appendChild(this.manageBtn);
            panel.appendChild(this.manageBarContainer);

            // --- List View Wrapper Architecture ---
            this.mainListWrapper = document.createElement('div');
            this.mainListWrapper.className = `${CONFIG.UI_PREFIX}-list-wrapper`;

            this.listContainer = document.createElement('div');
            this.listContainer.className = `${CONFIG.UI_PREFIX}-list`;

            this.listInner = document.createElement('div');
            this.listInner.className = `${CONFIG.UI_PREFIX}-list-inner`;
            this.listContainer.appendChild(this.listInner);

            this.mainListWrapper.appendChild(this.listContainer);
            this.listContainer.addEventListener('scroll', () => {
                requestAnimationFrame(() => this.renderVirtualList());
            });

            this.listInner.addEventListener('click', (e) => {
                const badge = e.target.closest(`.${CONFIG.UI_PREFIX}-badge-actionable`);
                if (badge) {
                    e.stopPropagation();
                    const index = parseInt(badge.closest(`.${CONFIG.UI_PREFIX}-item`).dataset.index, 10);
                    const itemData = this.currentListData[index];
                    this.selectedGroup = itemData.group;
                    this.currentView = 'members';
                    this._previousGroupsSearch = this.searchInput ? this.searchInput.value : '';
                    this.searchInput.value = '';
                    this.updateListData('');
                    return;
                }

                const delBtn = e.target.closest(`.${CONFIG.UI_PREFIX}-delete-btn`);
                if (delBtn) {
                    e.stopPropagation();
                    const index = parseInt(delBtn.dataset.index, 10);
                    this._deleteListItem(this.currentListData[index]);
                    return;
                }

                const editBtn = e.target.closest(`.${CONFIG.UI_PREFIX}-edit-item-btn`);
                if (editBtn) {
                    e.stopPropagation();
                    const index = parseInt(editBtn.dataset.index, 10);
                    this._editListItem(this.currentListData[index]);
                    return;
                }

                const itemEl = e.target.closest(`.${CONFIG.UI_PREFIX}-item`);
                if (!itemEl) return;
                const index = parseInt(itemEl.dataset.index, 10);
                if (!isNaN(index) && this.currentListData[index]) {
                    this.handleItemClick(this.currentListData[index], e);
                }
            });

            // Arrow-key/Enter list navigation for the search box is now
            // handled uniformly by the central document-level nav listener
            // (see render()'s _navKeydownHandler) — no dedicated listener
            // needed here anymore.
            this.searchInput.oninput = Utils.debounce((e) => {
                this.updateListData(e.target.value.toLowerCase().trim(), { jumpToMain: true });
            }, 150);

            // --- Footer ---
            this.footer = document.createElement('div');
            this.footer.className = `${CONFIG.UI_PREFIX}-footer`;

            this.footerMainRow = document.createElement('div');
            this.footerMainRow.style.display = 'flex';
            this.footerMainRow.style.gap = '0.5rem';
            this.footerMainRow.style.width = '100%';
            this.footerMainRow.style.alignItems = 'center';
            const footerLeftControls = document.createElement('div');
            footerLeftControls.style.display = 'flex';
            footerLeftControls.style.gap = '0.5rem';
            footerLeftControls.style.alignItems = 'center';

            this.syncBtn = document.createElement('div');
            this.syncBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            Utils.makeFocusable(this.syncBtn);
            this.syncBtn.appendChild(this._createSVG(ICONS.sync));
            this.syncBtn.title = "Force Manual Sync";
            this.syncBtn.onclick = () => {
                if (!CloudAPI.isValid()) {
                    this.showToast('Configure your credentials in Settings first.', 'error');
                    return;
                }
                this.syncBtn.classList.add(`${CONFIG.UI_PREFIX}-spin`);
                this.showToast('Forcing manual synchronization...', 'syncing');

                Promise.all([
                    Storage.fetchCloudBackground(true),
                    Database.init()
                ]).then(() => {
                    this.syncBtn.classList.remove(`${CONFIG.UI_PREFIX}-spin`);
                    this.showToast('Manual sync complete.', 'success');
                }).catch((e) => {
                    this.syncBtn.classList.remove(`${CONFIG.UI_PREFIX}-spin`);
                    this.showToast(`Sync failed: ${e.message}`, 'error');
                });
            };

            this.configBtn = document.createElement('div');
            this.configBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
            Utils.makeFocusable(this.configBtn);
            this.configBtn.style.position = 'relative';
            this.configBtn.appendChild(this._createSVG(ICONS.config));
            this.configBtn.title = "Settings";
            this.configBtn.onclick = () => {
                if (this.currentView === 'config') {
                    if (this.hasUnsavedChanges() && !confirm("You have unsaved changes. Discard them?")) return;
                    this.currentView = this.selectedGroup ? 'members' : 'groups';
                } else {
                    this.currentView = 'config';
                    this.initialConfigState = this.currentConfigState;
                }
                this.updateVisibility();
            };

            if (!CloudAPI.isValid()) {
                const configWarningDot = document.createElement('div');
                configWarningDot.className = `${CONFIG.UI_PREFIX}-notification-dot`;
                this.configBtn.appendChild(configWarningDot);
            }

            footerLeftControls.appendChild(this.configBtn);
            footerLeftControls.appendChild(this.syncBtn);
            const btnRow = document.createElement('div');
            btnRow.className = `${CONFIG.UI_PREFIX}-btn-row`;

            this.stdSaveBtn = document.createElement('button');
            this.stdSaveBtn.className = `${CONFIG.UI_PREFIX}-action-btn`;
            this.stdSaveBtn.innerText = "Standard";
            this.stdSaveBtn.title = "Save with the original file name";
            this.stdSaveBtn.onclick = () => {
                if (this.isMultiSelectMode) return;
                Downloader.executeStandardSave();
            };

            this.customBtn = document.createElement('button');
            this.customBtn.className = `${CONFIG.UI_PREFIX}-action-btn`;
            this.customBtn.innerText = "Custom";
            this.customBtn.title = "Specify a custom file name";

            btnRow.appendChild(this.stdSaveBtn);
            btnRow.appendChild(this.customBtn);
            this.zipModeBtn = document.createElement('button');
            this.zipModeBtn.type = 'button';
            this.zipModeBtn.className = `${CONFIG.UI_PREFIX}-action-btn ${CONFIG.UI_PREFIX}-zip-toggle`;
            this.zipModeBtn.appendChild(ZipDock._icon('1.5rem'));
            this.zipModeBtn.onclick = () => ZipQueue.toggle();
            btnRow.appendChild(this.zipModeBtn);
            ZipDock.syncToggle(this.zipModeBtn);
            this.footerMainRow.appendChild(footerLeftControls);
            this.footerMainRow.appendChild(btnRow);

            const customWrapper = document.createElement('div');
            customWrapper.className = `${CONFIG.UI_PREFIX}-custom-wrapper`;

            const customNameInput = document.createElement('input');
            customNameInput.className = `${CONFIG.UI_PREFIX}-custom-input`;
            customNameInput.type = 'text';
            customNameInput.placeholder = 'Enter custom name...';

            const customCancelBtn = document.createElement('button');
            customCancelBtn.className = `${CONFIG.UI_PREFIX}-custom-cancel`;
            customCancelBtn.innerText = 'Cancel';

            const customConfirmBtn = document.createElement('button');
            customConfirmBtn.className = `${CONFIG.UI_PREFIX}-custom-confirm`;
            customConfirmBtn.innerText = 'Save';

            customWrapper.appendChild(Utils.attachClearButton(customNameInput));
            customWrapper.appendChild(customCancelBtn);
            customWrapper.appendChild(customConfirmBtn);

            this.footer.appendChild(this.footerMainRow);
            this.footer.appendChild(customWrapper);
            const resetCustomInput = () => {
                customWrapper.style.display = 'none';
                this.footerMainRow.style.display = 'flex';
                customNameInput.value = '';
            };

            const submitCustomSave = () => {
                const customName = customNameInput.value.trim();
                if (customName) {
                    Downloader.executeCustomSave(customName, this.isMultiSelectMode ? this.cart : null);
                    if (this.isMultiSelectMode) this.exitMultiSelectMode();
                } else {
                    customNameInput.focus();
                }
            };
            this.customBtn.onclick = () => {
                this.footerMainRow.style.display = 'none';
                customWrapper.style.display = 'flex';
                requestAnimationFrame(() => customNameInput.focus());
            };

            customCancelBtn.onclick = resetCustomInput;
            customConfirmBtn.onclick = submitCustomSave;
            customNameInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    submitCustomSave();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    resetCustomInput();
                    this.searchInput.focus();
                }
            });
            panel.appendChild(this.mainListWrapper);
            panel.appendChild(this.footer);
            container.appendChild(panel);

            return container;
        },

        updateVisibility() {
            if (this.diagnosticsContainer) this.diagnosticsContainer.style.display = 'none';
            if (this.configContainer) this.configContainer.style.display = 'none';
            if (this.searchContainer) this.searchContainer.style.display = 'none';
            if (this.mainListWrapper) this.mainListWrapper.style.display = 'none';
            if (this.footer) this.footer.style.display = 'none';
            if (this.manageBarContainer) this.manageBarContainer.style.display = 'none';
            if (this.linksWrapper) this.linksWrapper.style.display = 'none';
            if (this._commentsAccordionEl) this._commentsAccordionEl.style.display = 'none';
            if (this.linkFormContainer) this.linkFormContainer.style.display = 'none';
            if (this.headerAddLinkBtn) this.headerAddLinkBtn.style.display = 'none';
            if (this.headerGroupLinksBtn) this.headerGroupLinksBtn.style.display = 'none';

            if (this.currentView === 'diagnostics') {
                this.headerTitle.replaceChildren();
                this.headerTitle.textContent = 'Diagnostics';
                this.headerBackBtn.style.display = 'flex';
                this.diagnosticsContainer.style.display = 'flex';
            } else if (this.currentView === 'config') {
                this.headerTitle.replaceChildren();
                this.headerTitle.textContent = 'Settings';
                this.headerBackBtn.style.display = 'flex';
                this.configContainer.style.display = 'flex';
                if (this.configInputs && this.configInputs.token) {
                    const tokenVal = this.configInputs.token.value.trim();
                    this._setTokenLocked(tokenVal !== '' && CloudAPI.isValid());
                    if (!tokenVal) {
                        requestAnimationFrame(() => this.configInputs.token.focus());
                    }
                }
            } else if (this.currentView === 'links') {
                this.headerBackBtn.style.display = 'flex';
                if (this.isLinkFormActive) {
                    this.headerTitle.replaceChildren();
                    this.headerTitle.textContent = this.editLinkIndex !== null ? 'Edit Link' : 'Add Link';
                    this.linkFormContainer.style.display = 'flex';
                    requestAnimationFrame(() => {
                        if (this.linkUrlInput) this.linkUrlInput.focus();
                    });
                } else {
                    this.headerTitle.replaceChildren();
                    const icon = this._createSVG(ICONS.link);
                    icon.classList.add(`${CONFIG.UI_PREFIX}-icon-title-svg`);
                    this.headerTitle.appendChild(icon);
                    this.headerTitle.appendChild(document.createTextNode(this.currentLinkTitle));
                    const targetGroup = this._getMemberLinkTargetGroup();
                    if (targetGroup) {
                        const groupBadge = document.createElement('span');
                        groupBadge.className = `${CONFIG.UI_PREFIX}-badge accent ${CONFIG.UI_PREFIX}-header-title-group-badge`;
                        groupBadge.textContent = targetGroup;
                        this.headerTitle.appendChild(groupBadge);
                    }
                    this.linksWrapper.style.display = 'flex';
                    if (this._commentsAccordionEl) this._commentsAccordionEl.style.display = 'flex';
                    this.headerAddLinkBtn.style.display = 'flex';
                }
            } else {
                this.searchContainer.style.display = 'flex';
                this.mainListWrapper.style.display = 'flex';
                this.footer.style.display = 'flex';

                if (this.currentView === 'groups') {
                    this.headerTitle.replaceChildren();
                    const dbIcon = this._createSVG(ICONS.database);
                    dbIcon.classList.add(`${CONFIG.UI_PREFIX}-icon-title-svg`);
                    this.headerTitle.appendChild(dbIcon);
                    this.headerTitle.appendChild(document.createTextNode('Database'));
                    this.headerBackBtn.style.display = 'none';
                } else {
                    this.headerTitle.replaceChildren();
                    this.headerTitle.textContent = this.selectedGroup;
                    this.headerBackBtn.style.display = 'flex';
                    if (this.headerGroupLinksBtn) this.headerGroupLinksBtn.style.display = 'flex';
                }

                if (this.isManageMode) {
                    this.manageBarContainer.style.display = 'flex';
                    this.manageInput.placeholder = this.currentView === 'groups' ? 'Enter new group name...' : 'Enter new member name...';
                    this.manageBtn.textContent = this.currentView === 'groups' ? 'Add Group' : 'Add Member';
                    if (this.editBtn) this.editBtn.classList.add(`${CONFIG.UI_PREFIX}-icon-btn-active`);
                } else {
                    this.manageBarContainer.style.display = 'none';
                    if (this.editBtn) this.editBtn.classList.remove(`${CONFIG.UI_PREFIX}-icon-btn-active`);
                }
            }
        },

        // Runs right after a URL is pasted into the Link URL field.
        // - If the pasted value is a bare email address, converts it to a
        //   mailto: link, sets Title to "Email", copies the address into
        //   Notes, and focuses Notes.
        // - Otherwise, strips any query string/fragment (tracking params,
        //   share-link junk) and trailing slash from the URL, then checks
        //   whether the domain matches a Title already saved in the
        //   database (case-insensitively, via the alias map). On a match,
        //   autofills that exact Title and jumps focus to Notes; otherwise
        //   leaves Title blank and jumps focus there so the user can type
        //   a new one.
        _autofillLinkTitleFromUrl() {
            if (!this.linkUrlInput || !this.linkTextInput || !this.linkNotesInput) return;

            const rawValue = this.linkUrlInput.value.trim();
            if (!rawValue) return;

            if (Utils.isEmailAddress(rawValue)) {
                this._autofillLinkFieldsForEmail(rawValue);
                return;
            }

            // Sites on the exception list (e.g. a search-results page whose
            // query string IS the content) are kept exactly as pasted —
            // every other domain still gets its query/fragment/trailing
            // slash stripped as before.
            // A link pasted without "https://" must still match the list.
            const hostname = Utils.extractHostname(/^[a-z][a-z0-9+.-]*:\/\//i.test(rawValue) ? rawValue : `https://${rawValue}`);
            const isCleanupExempt = hostname && CONFIG.LINK_CLEANUP_EXCEPTION_DOMAINS.includes(hostname);
            const normalizedUrl = isCleanupExempt
                ? rawValue
                : Utils.stripTrailingSlash(Utils.stripQueryAndFragment(rawValue));
            if (normalizedUrl !== this.linkUrlInput.value) {
                this.linkUrlInput.value = normalizedUrl;
                this.linkUrlInput.dispatchEvent(new Event('input', { bubbles: true }));
            }

            const domain = Utils.extractDomainName(normalizedUrl);
            if (!domain) { this.linkTextInput.focus(); return; }

            const aliasedDomain = CONFIG.LINK_TITLE_DOMAIN_ALIASES[domain.toLowerCase()] || domain;
            const knownTitles = Database.getAllLinkTitles();
            const match = knownTitles.find(title => title.toLowerCase() === aliasedDomain.toLowerCase());

            if (match) {
                this.linkTextInput.value = match;
                this.linkTextInput.dispatchEvent(new Event('input', { bubbles: true }));

                // Auto-suggest Notes from the URL's first path segment
                // (e.g. a social handle like "@username") — only for a
                // recognized domain, and only while Notes is still blank,
                // so a later paste/edit never clobbers something the user
                // already typed in themselves. For an unrecognized domain,
                // Notes is deliberately left blank here instead — see
                // _autofillNotesForGenericTitle(), which fills it with the
                // full URL once the user sets Title to "Links"/"Website".
                if (!this.linkNotesInput.value.trim()) {
                    const firstSegment = Utils.extractFirstPathSegment(normalizedUrl);
                    if (firstSegment) {
                        this.linkNotesInput.value = firstSegment;
                        this.linkNotesInput.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                }

                this.linkNotesInput.focus();
            } else {
                this.linkTextInput.focus();
            }
        },

        // When Title is set to a generic word (typed, or picked from the
        // suggestion dropdown) — typically because the pasted URL's domain
        // wasn't recognized, leaving Title blank — auto-fill Notes from the
        // URL. "Website" gets just the domain (e.g. "testsite123.gg");
        // "Links" gets the full URL minus protocol (e.g.
        // "testsite123.gg/johndoe") — see CONFIG.GENERIC_LINK_TITLES for
        // which word maps to which. Only ever touches Notes while it's
        // still blank, so it never clobbers something the user already
        // typed in themselves.
        _autofillNotesForGenericTitle() {
            if (!this.linkTextInput || !this.linkUrlInput || !this.linkNotesInput) return;
            if (this.linkNotesInput.value.trim()) return;

            const titleVal = this.linkTextInput.value.trim().toLowerCase();
            const mode = CONFIG.GENERIC_LINK_TITLES[titleVal];
            if (!mode) return;

            const urlVal = this.linkUrlInput.value.trim();
            if (!urlVal) return;

            let noteValue;
            if (mode === 'domain') {
                const urlWithProtocol = urlVal.startsWith('http') ? urlVal : `https://${urlVal}`;
                noteValue = Utils.extractHostname(urlWithProtocol);
            } else {
                noteValue = Utils.stripProtocol(urlVal);
            }
            if (!noteValue) return;

            this.linkNotesInput.value = noteValue;
            this.linkNotesInput.dispatchEvent(new Event('input', { bubbles: true }));
        },

        // Converts a bare pasted email address into a full mailto: link
        // entry, autofilling all three link fields and focusing Notes.
        _autofillLinkFieldsForEmail(email) {
            this.linkUrlInput.value = `mailto:${email}`;
            this.linkUrlInput.dispatchEvent(new Event('input', { bubbles: true }));

            this.linkTextInput.value = 'Email';
            this.linkTextInput.dispatchEvent(new Event('input', { bubbles: true }));

            this.linkNotesInput.value = email;
            this.linkNotesInput.dispatchEvent(new Event('input', { bubbles: true }));

            this.linkNotesInput.focus();
        },

        // Reads the clipboard's current text into the given input. Feature-detects
        // the Clipboard API first (older browsers / insecure contexts won't have
        // it) and reports any failure — denied permission, empty clipboard, etc. —
        // as a human-readable toast rather than a silent no-op.
        async pasteFromClipboard(inputEl) {
            if (!navigator.clipboard || !navigator.clipboard.readText) {
                this.showToast('Clipboard access is not available in this browser.', 'error');
                return;
            }
            try {
                const text = await navigator.clipboard.readText();
                if (!text) {
                    this.showToast('Clipboard is empty.', 'error');
                    return;
                }
                inputEl.value = text.trim();
                inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                if (inputEl === this.linkUrlInput) {
                    this._autofillLinkTitleFromUrl();
                } else {
                    inputEl.focus();
                }
            } catch (err) {
                Logger.error('Clipboard read failed', err);
                this.showToast('Could not read from clipboard. Check browser permissions.', 'error');
            }
        },

        // Re-caches the distinct list of Titles already saved across the
        // link database, so suggestions never go stale between Add/Edit
        // Link sessions. If the dropdown happens to be open when this runs
        // (e.g. right after a save), its visible list is refreshed too.
        refreshLinkTitleSuggestions() {
            this._linkTitleSuggestionsData = Database.getAllLinkTitles();
            if (this.linkTitleSuggestionsEl && this.linkTitleSuggestionsEl.style.display !== 'none') {
                this._renderLinkTitleSuggestions(this.linkTextInput.value);
            }
        },

        // Filters the cached Title list against the current input value and
        // renders it as a custom dropdown (see the comment where this field
        // is built for why a native <datalist> isn't used instead).
        _renderLinkTitleSuggestions(filterValue) {
            if (!this.linkTitleSuggestionsEl) return;
            if (document.activeElement !== this.linkTextInput) {
                this._hideLinkTitleSuggestions();
                return;
            }
            const query = (filterValue || '').trim().toLowerCase();
            const all = this._linkTitleSuggestionsData || [];
            const matches = query ? all.filter(title => title.toLowerCase().includes(query)) : all;

            if (matches.length === 0) {
                this._hideLinkTitleSuggestions();
                return;
            }

            this.linkTitleSuggestionsEl.replaceChildren();
            const fragment = document.createDocumentFragment();
            matches.forEach(title => {
                const option = document.createElement('button');
                option.type = 'button';
                option.className = `${CONFIG.UI_PREFIX}-suggestion-item`;
                option.textContent = title;
                option.setAttribute('role', 'option');
                option.tabIndex = -1;
                // mousedown (not click) fires before the input's blur event,
                // so the dropdown doesn't hide itself out from under the click.
                option.addEventListener('mousedown', (e) => {
                    e.preventDefault();
                    this.linkTextInput.value = title;
                    this.linkTextInput.dispatchEvent(new Event('input', { bubbles: true }));
                    this._hideLinkTitleSuggestions();
                });
                fragment.appendChild(option);
            });
            this.linkTitleSuggestionsEl.appendChild(fragment);
            this.linkTitleSuggestionsEl.style.display = 'block';
        },

        _hideLinkTitleSuggestions() {
            if (this.linkTitleSuggestionsEl) this.linkTitleSuggestionsEl.style.display = 'none';
        },

        // Builds the collapsed Comments accordion shell — a per-group/member
        // free-text note, fully independent of Links. Sits as a fixed
        // element above the virtualized links list (mirrors how the
        // Featured section sits above the Trending list) so the accordion
        // never has to fight the links list's fixed-slot virtualization
        // math; flexbox + the existing ResizeObserver on linksWrapper
        // naturally resize the list underneath as this accordion opens/
        // closes, with zero extra recalculation code needed. Expansion
        // itself uses a fixed max-height rather than growing to fit
        // content, so that resize is always a known, predictable amount —
        // overflow is handled by the textarea's own internal scroll.
        _createCommentsAccordion() {
            const wrapper = document.createElement('div');
            wrapper.className = `${CONFIG.UI_PREFIX}-comments-accordion`;

            const header = document.createElement('div');
            header.className = `${CONFIG.UI_PREFIX}-comments-header`;
            header.setAttribute('tabindex', '0');
            header.setAttribute('role', 'button');
            header.setAttribute('aria-expanded', 'false');
            header.setAttribute('aria-label', 'Toggle comments');

            const label = document.createElement('span');
            label.className = `${CONFIG.UI_PREFIX}-comments-label`;
            label.textContent = 'Comments';

            const chevron = this._createSVG(ICONS.chevronDown);
            chevron.classList.add(`${CONFIG.UI_PREFIX}-comments-chevron`);

            header.appendChild(label);
            header.appendChild(chevron);

            const body = document.createElement('div');
            body.className = `${CONFIG.UI_PREFIX}-comments-body`;

            const textarea = document.createElement('textarea');
            textarea.className = `${CONFIG.UI_PREFIX}-comments-textarea`;
            textarea.placeholder = 'Add a comment...';
            textarea.maxLength = CONFIG.COMMENT_MAX_LENGTH;
            textarea.setAttribute('aria-label', 'Comment text');

            body.appendChild(textarea);

            const toggleOpen = () => {
                const isOpen = wrapper.classList.toggle(`${CONFIG.UI_PREFIX}-comments-open`);
                header.setAttribute('aria-expanded', String(isOpen));
            };
            header.onclick = toggleOpen;
            header.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleOpen(); }
            });

            // Debounced auto-save — persists a short while after typing
            // stops rather than on every keystroke, so switching members
            // rapidly can't spam the cloud API. savingForId is captured here
            // (not read live from this.currentLinkTargetId when the timer
            // fires) so a save already in flight always lands on the target
            // it was actually typed for, even after navigating elsewhere.
            textarea.addEventListener('input', () => {
                this._updateCommentsFilledState(textarea.value);
                const savingForId = this.currentLinkTargetId;
                const text = textarea.value;
                clearTimeout(this._commentsSaveTimeout);
                this._pendingCommentSave = () => {
                    Database.setComment(savingForId, text);
                    this.triggerCloudSync();
                };
                this._commentsSaveTimeout = setTimeout(() => {
                    this._flushPendingCommentSave();
                }, CONFIG.COMMENT_SAVE_DEBOUNCE_MS);
            });

            wrapper.appendChild(header);
            wrapper.appendChild(body);

            this._commentsAccordionEl = wrapper;
            this._commentsHeaderEl = header;
            this._commentsTextareaEl = textarea;
            return wrapper;
        },

        // Toggles the pink accent-filled styling based on whether the
        // comment currently has content — called both on load and on every
        // keystroke so the collapsed header stays in sync live.
        _updateCommentsFilledState(text) {
            if (!this._commentsHeaderEl) return;
            const trimmed = (text || '').trim();
            const filledClass = `${CONFIG.UI_PREFIX}-comments-header-filled`;
            this._commentsHeaderEl.classList.toggle(filledClass, !!trimmed);
        },

        // Immediately saves whatever comment edit is still pending from a
        // debounce timer, instead of letting it get silently dropped by a
        // clearTimeout — called whenever we're about to leave the comment
        // that edit belongs to (switching target, or closing the panel).
        _flushPendingCommentSave() {
            clearTimeout(this._commentsSaveTimeout);
            if (this._pendingCommentSave) {
                const save = this._pendingCommentSave;
                this._pendingCommentSave = null;
                save();
            }
        },

        // Loads the current target's comment into the textarea, collapses
        // the accordion, and flushes any pending debounced save from
        // whatever the previous target was — critical so rapidly switching
        // members can't lose an in-progress edit.
        _loadCommentsForCurrentTarget() {
            if (!this._commentsAccordionEl || !this._commentsTextareaEl) return;
            this._flushPendingCommentSave();
            this._commentsAccordionEl.classList.remove(`${CONFIG.UI_PREFIX}-comments-open`);
            if (this._commentsHeaderEl) this._commentsHeaderEl.setAttribute('aria-expanded', 'false');

            const text = Database.getComment(this.currentLinkTargetId);
            this._commentsTextareaEl.value = text;
            this._updateCommentsFilledState(text);
        },

        renderLinks() {
            if (!this.linksContainer || !this.linksListInner) return;
            const rawLinks = Database.getLinks(this.currentLinkTargetId);

            if (rawLinks.length === 0) {
                this.currentLinksData = [];
                this.activeLinkIndex = -1;
                this.linksListInner.style.height = '100%';
                this.linksListInner.textContent = '';
                const empty = document.createElement('div');
                empty.className = `${CONFIG.UI_PREFIX}-links-empty-state`;
                empty.textContent = 'No links added yet.';
                this.linksListInner.appendChild(empty);
                return;
            }

            // Sort a copy for display, but keep each entry's original array
            // index attached — editLink()/deleteLink() take a raw index into
            // the underlying (unsorted) array, so sorting the array itself
            // and using the sorted position would silently edit/delete the
            // wrong link.
            const sortedLinks = rawLinks
                .map((link, originalIndex) => ({ ...link, _originalIndex: originalIndex }))
                .sort((a, b) => a.t.localeCompare(b.t, undefined, { sensitivity: 'base' }));
            this.currentLinksData = sortedLinks;

            // Preserve the current keyboard highlight across re-renders
            // (e.g. after a background sync) instead of forcing it back to
            // the top — only clamp if the list shrank out from under it.
            if (this.activeLinkIndex >= sortedLinks.length) {
                this.activeLinkIndex = sortedLinks.length > 0 ? sortedLinks.length - 1 : -1;
            }

            // Same fixed-slot virtualization as the main list: only the
            // rows currently in (or near) the visible viewport are actually
            // rendered, each placed via transform at its fixed slot position.
            const itemHeight = CONFIG.VIRTUAL_ITEM_HEIGHT;
            const totalItems = sortedLinks.length;
            this.linksListInner.style.height = this._virtualInnerHeight(totalItems);

            const scrollTop = this.linksContainer.scrollTop;
            const containerHeight = this.linksCachedHeight || 400;
            const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - 5);
            const endIndex = Math.min(totalItems, Math.floor((scrollTop + containerHeight) / itemHeight) + 5);

            this.linksListInner.textContent = '';
            const fragment = document.createDocumentFragment();

            for (let i = startIndex; i < endIndex; i++) {
                const link = sortedLinks[i];
                const idx = link._originalIndex;

                const row = document.createElement('div');
                row.className = `${CONFIG.UI_PREFIX}-link-item ${i === this.activeLinkIndex ? 'active-focus' : ''}`;
                row.style.transform = `translate3d(0, ${i * itemHeight}px, 0)`;
                row.dataset.linkIndex = i;

                const linkText = document.createElement('a');
                linkText.className = `${CONFIG.UI_PREFIX}-link-text`;
                linkText.href = link.u.startsWith('http') ? link.u : `https://${link.u}`;
                linkText.target = "_blank";
                linkText.rel = "noopener noreferrer";
                linkText.textContent = link.n ? `${link.t}: ${link.n}` : link.t;
                linkText.title = link.u;

                const actions = document.createElement('div');
                actions.className = `${CONFIG.UI_PREFIX}-link-actions`;

                const editBtn = document.createElement('button');
                editBtn.className = `${CONFIG.UI_PREFIX}-edit-item-btn`;
                editBtn.appendChild(this._createSVG(ICONS.edit));
                editBtn.onclick = (e) => {
                    e.stopPropagation();
                    this._startEditLink(idx, link);
                };

                const delBtn = document.createElement('button');
                delBtn.className = `${CONFIG.UI_PREFIX}-delete-btn`;
                delBtn.appendChild(this._createSVG(ICONS.trash));
                delBtn.onclick = (e) => {
                    e.stopPropagation();
                    this._confirmDeleteLink(idx, link);
                };

                actions.appendChild(editBtn);
                actions.appendChild(delBtn);

                row.appendChild(linkText);
                row.appendChild(actions);
                fragment.appendChild(row);
            }
            this.linksListInner.appendChild(fragment);
        },

        // Shared by the row's edit icon (mouse) and the Alt+E keyboard
        // shortcut so both paths stay in sync with zero duplicated logic.
        _startEditLink(idx, link) {
            this.editLinkIndex = idx;
            this.isLinkFormActive = true;
            this.linkUrlInput.value = link.u;
            this.linkTextInput.value = link.t;
            this.linkNotesInput.value = link.n || '';
            this.linkUrlInput.dispatchEvent(new Event('input', { bubbles: true }));
            this.linkTextInput.dispatchEvent(new Event('input', { bubbles: true }));
            this.linkNotesInput.dispatchEvent(new Event('input', { bubbles: true }));
            this.refreshLinkTitleSuggestions();
            this.updateVisibility();
        },

        // Shared by the row's delete icon (mouse) and the Delete-key
        // keyboard shortcut so both paths stay in sync with zero duplicated
        // logic.
        _confirmDeleteLink(idx, link) {
            if (!confirm(`Delete link: ${link.t}?`)) return;
            Database.deleteLink(this.currentLinkTargetId, idx);
            this.triggerCloudSync();
            this.renderLinks();
            this.refreshLinkTitleSuggestions();
        },

        // Height of a virtual list's scrollable area. Every list is shown
        // in a window that is a whole number of rows minus
        // VIRTUAL_LIST_CLIP_SAFETY_PX tall (see the ResizeObserver), so the
        // scrollable area is made that much shorter than its rows too. That
        // puts the END of the scroll range exactly on a row boundary, like
        // the start: the mouse wheel moves 100px (two whole rows) per notch,
        // so every stop then leaves each row in a slot another row already
        // occupied, and scrolling reads as the text changing while the
        // panels stay put. With the full row height, the last stop was
        // always 2px off the grid and every panel visibly jumped 2px there.
        // The last row ends 8px before its slot does, so it is never cut.
        _virtualInnerHeight(totalItems) {
            return `${totalItems * CONFIG.VIRTUAL_ITEM_HEIGHT - CONFIG.VIRTUAL_LIST_CLIP_SAFETY_PX}px`;
        },

        // Keyboard version of the same rule: when moving the highlight down
        // needs a scroll, land on a whole-row position instead of one that
        // leaves the rows 2px off the grid (itemBottom - containerHeight
        // always ends in those 2px because of the clip safety).
        _rowGridScrollTopForBottom(itemBottom, containerHeight) {
            const itemHeight = CONFIG.VIRTUAL_ITEM_HEIGHT;
            return Math.floor((itemBottom - containerHeight) / itemHeight) * itemHeight;
        },

        // Mirrors adjustScrollToActive() for the links list's own scroll
        // container and index.
        adjustLinksScrollToActive() {
            if (this.activeLinkIndex < 0) return;
            const itemHeight = CONFIG.VIRTUAL_ITEM_HEIGHT;
            const itemTop = this.activeLinkIndex * itemHeight;
            const itemBottom = itemTop + itemHeight;

            const scrollTop = this.linksContainer.scrollTop;
            const containerHeight = this.linksCachedHeight || 400;

            if (itemTop < scrollTop) {
                this.linksContainer.scrollTop = itemTop;
            } else if (itemBottom > scrollTop + containerHeight) {
                this.linksContainer.scrollTop = this._rowGridScrollTopForBottom(itemBottom, containerHeight);
            }

            this.renderLinks();
        },

        // Drives the Comments toggle shortcut: expand+focus from collapsed,
        // focus if expanded-but-unfocused, collapse if expanded-and-focused.
        _handleCommentsHotkey() {
            if (!this._commentsAccordionEl || !this._commentsTextareaEl || !this._commentsHeaderEl) return;
            const openClass = `${CONFIG.UI_PREFIX}-comments-open`;
            const isOpen = this._commentsAccordionEl.classList.contains(openClass);
            const isTextareaFocused = document.activeElement === this._commentsTextareaEl;

            if (!isOpen) {
                this._commentsAccordionEl.classList.add(openClass);
                this._commentsHeaderEl.setAttribute('aria-expanded', 'true');
                this._commentsTextareaEl.focus();
            } else if (!isTextareaFocused) {
                this._commentsTextareaEl.focus();
            } else {
                this._commentsAccordionEl.classList.remove(openClass);
                this._commentsHeaderEl.setAttribute('aria-expanded', 'false');
                this._commentsTextareaEl.blur();
            }
        },

        updateListData(searchVal, { jumpToMain = false, preserveScroll = false, selectFirst = true } = {}) {
            this.currentListData = [];
            const isSearch = searchVal.length > 0;

            if (this.currentView === 'groups') {
                Database.sortedGroups.forEach(gName => {
                    const groupNameMatches = !isSearch || gName.toLowerCase().includes(searchVal);
                    const groupId = `group::${gName}`;
                    const groupMetaMatches = isSearch && (Database.linksMatchSearch(groupId, searchVal) || Database.commentMatchesSearch(groupId, searchVal));
                    if (groupNameMatches || groupMetaMatches) {
                        this.currentListData.push({ type: 'group', group: gName, label: gName, badge: 'Group' });
                    }
                    if (isSearch) {
                        Database.data[gName].forEach(mName => {
                            const memberNameMatches = mName.toLowerCase().includes(searchVal);
                            const memberId = `member::${gName}::${mName}`;
                            const memberMetaMatches = Database.linksMatchSearch(memberId, searchVal) || Database.commentMatchesSearch(memberId, searchVal);
                            if (memberNameMatches || memberMetaMatches) {
                                this.currentListData.push({ type: 'member', group: gName, member: mName, label: mName, badge: gName });
                            }
                        });
                    }
                });
            } else if (this.currentView === 'members') {
                if (Database.data[this.selectedGroup]) {
                    Database.data[this.selectedGroup].forEach(mName => {
                        const memberNameMatches = !isSearch || mName.toLowerCase().includes(searchVal);
                        const memberId = `member::${this.selectedGroup}::${mName}`;
                        const memberMetaMatches = isSearch && (Database.linksMatchSearch(memberId, searchVal) || Database.commentMatchesSearch(memberId, searchVal));
                        if (memberNameMatches || memberMetaMatches) {
                            this.currentListData.push({ type: 'member', group: this.selectedGroup, member: mName, label: mName, badge: '' });
                        }
                    });
                }
            }

            if (selectFirst) {
                this.activeIndex = this.currentListData.length > 0 ? 0 : -1;
            } else if (this.activeIndex >= this.currentListData.length) {
                // List shrank (or is now empty) — clamp to the new last
                // item instead of leaving a stale, out-of-range index.
                this.activeIndex = this.currentListData.length > 0 ? this.currentListData.length - 1 : -1;
            }
            if (!preserveScroll) this.listContainer.scrollTop = 0;
            this.updateVisibility();
            this.renderVirtualList();

            if (jumpToMain && this._carousel.isActive && this._carousel.currentId !== 'main') {
                this._carouselGoTo('main');
            }
        },

        renderVirtualList() {
            if (!this.listContainer || !this.listInner || this.currentView === 'config' || this.currentView === 'links') return;
            if (Database.isLoading) {
                this.listInner.style.height = '100%';
                this.listInner.textContent = '';
                const emptyState = document.createElement('div');
                emptyState.className = `${CONFIG.UI_PREFIX}-empty-state`;
                emptyState.textContent = 'Loading database parameters...';
                this.listInner.appendChild(emptyState);
                return;
            }

            const totalItems = this.currentListData.length;
            if (totalItems === 0) {
                this.listInner.style.height = '100%';
                this.listInner.textContent = '';
                const emptyState = document.createElement('div');
                emptyState.className = `${CONFIG.UI_PREFIX}-empty-state`;
                emptyState.textContent = 'No matching database profiles tracked.';
                this.listInner.appendChild(emptyState);
                return;
            }

            const itemHeight = CONFIG.VIRTUAL_ITEM_HEIGHT;
            this.listInner.style.height = this._virtualInnerHeight(totalItems);

            const scrollTop = this.listContainer.scrollTop;
            const containerHeight = this.cachedContainerHeight || 400;
            const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - 5);
            const endIndex = Math.min(totalItems, Math.floor((scrollTop + containerHeight) / itemHeight) + 5);
            this.listInner.textContent = '';
            const fragment = document.createDocumentFragment();

            // Computed once per render pass, not per row — the list is
            // virtualized and rows get rebuilt constantly during scroll, so
            // this must stay O(1) per row rather than re-scanning history
            // for every visible item.
            let memberScoreData = null, groupScoreData = null;
            if (CONFIG.TRENDING_BORDER_ENABLED) {
                memberScoreData = Storage.getMemberScoreMap();
                groupScoreData = Storage.getGroupScoreMap();
            }

            for (let i = startIndex; i < endIndex; i++) {
                const itemData = this.currentListData[i];
                const btn = document.createElement('div');

                btn.className = `${CONFIG.UI_PREFIX}-item ${i === this.activeIndex ? 'active-focus' : ''}`;
                btn.style.transform = `translate3d(0, ${i * itemHeight}px, 0)`;
                btn.dataset.index = i;

                if (CONFIG.TRENDING_BORDER_ENABLED) {
                    const scoreData = itemData.type === 'member' ? memberScoreData : groupScoreData;
                    const scoreId = itemData.type === 'member' ? `${itemData.group}|${itemData.member}` : itemData.group;
                    const score = scoreData.map.get(scoreId) || 0;
                    const ratio = scoreData.max > 0 ? Math.min(1, score / scoreData.max) : 0;
                    if (ratio > 0) {
                        btn.style.setProperty(`--${CONFIG.UI_PREFIX}-trending-tint`, `rgba(${Utils.hexToRgb(CONFIG.MAIN_ACCENT_HEX)}, ${ratio.toFixed(3)})`);
                    }
                }

                const isInCart = this.isMultiSelectMode &&
                    itemData.type === 'member' &&
                    this.cart.some(c => c.g === itemData.group && c.n === itemData.member);
                if (isInCart) btn.classList.add(`${CONFIG.UI_PREFIX}-item-selected`);

                const nameSpan = document.createElement('span');
                nameSpan.textContent = itemData.label;
                btn.appendChild(nameSpan);

                const rightWrapper = document.createElement('div');
                rightWrapper.style.display = 'flex';
                rightWrapper.style.alignItems = 'center';
                rightWrapper.style.gap = '0.15rem';

                if (isInCart) {
                    const check = document.createElement('span');
                    check.className = `${CONFIG.UI_PREFIX}-cart-check`;
                    check.textContent = '✓';
                    rightWrapper.appendChild(check);
                }

                if (itemData.badge) {
                    const badgeSpan = document.createElement('span');
                    badgeSpan.className = `${CONFIG.UI_PREFIX}-badge`;
                    badgeSpan.textContent = itemData.badge;

                    if (itemData.type === 'member' && this.currentView === 'groups') {
                        badgeSpan.classList.add(`${CONFIG.UI_PREFIX}-badge-actionable`);
                        badgeSpan.title = `View ${itemData.group}`;
                        badgeSpan.onclick = (e) => {
                            e.stopPropagation();
                            this._activateMemberGroupBadge(itemData);
                        };
                    }

                    rightWrapper.appendChild(badgeSpan);
                }

                const globeBtn = document.createElement('button');
                globeBtn.className = `${CONFIG.UI_PREFIX}-icon-btn`;
                globeBtn.style.background = 'transparent';
                globeBtn.style.border = 'none';
                globeBtn.style.padding = '0.3rem';
                globeBtn.title = "View Links";
                const globeSvg = this._createSVG(ICONS.globe);
                globeSvg.style.width = '1.1rem'; globeSvg.style.height = '1.1rem';
                globeBtn.appendChild(globeSvg);

                const globeLinkId = itemData.type === 'group' ? `group::${itemData.group}` : `member::${itemData.group}::${itemData.member}`;
                const hasLinks = Database.getLinks(globeLinkId).length > 0;
                const hasComment = Database.getComment(globeLinkId).length > 0;
                const hasContent = hasLinks || hasComment;
                // Dimmer when empty — the icon itself signals "nothing here yet"
                // rather than looking identical whether or not there's content.
                globeSvg.style.fill = hasContent ? 'var(--tm-text-muted)' : 'var(--tm-text-dark)';
                globeSvg.style.opacity = hasContent ? '1' : '0.5';

                // No background hover — icon-only feedback, matching the request
                globeBtn.onmouseover = () => { globeSvg.style.fill = 'var(--tm-text-main)'; globeSvg.style.opacity = '1'; };
                globeBtn.onmouseout = () => {
                    globeSvg.style.fill = hasContent ? 'var(--tm-text-muted)' : 'var(--tm-text-dark)';
                    globeSvg.style.opacity = hasContent ? '1' : '0.5';
                };

                globeBtn.onclick = (e) => {
                    e.stopPropagation();
                    // Remember exactly where we came from — inferring it from
                    // the link ID prefix (group:: vs member::) was wrong when
                    // a member's globe icon is clicked from a 'groups'-view
                    // search result rather than an actual 'members' drill-down.
                    // _enterLinksView captures this.currentView before switching.
                    this._enterLinksView(globeLinkId, itemData.type === 'group' ? itemData.group : itemData.member);
                };
                rightWrapper.appendChild(globeBtn);

                if (this.isManageMode) {
                    if (this.editItemBtnTemplate) {
                        const editBtn = this.editItemBtnTemplate.cloneNode(true);
                        editBtn.dataset.index = i;
                        rightWrapper.appendChild(editBtn);
                    }
                    if (this.deleteBtnTemplate) {
                        const delBtn = this.deleteBtnTemplate.cloneNode(true);
                        delBtn.dataset.index = i;
                        rightWrapper.appendChild(delBtn);
                    }
                }

                btn.appendChild(rightWrapper);
                fragment.appendChild(btn);
            }
            this.listInner.appendChild(fragment);
        },

        adjustScrollToActive() {
            if (this.activeIndex < 0) return;
            const itemHeight = CONFIG.VIRTUAL_ITEM_HEIGHT;
            const itemTop = this.activeIndex * itemHeight;
            const itemBottom = itemTop + itemHeight;

            const scrollTop = this.listContainer.scrollTop;
            const containerHeight = this.cachedContainerHeight;

            if (itemTop < scrollTop) {
                this.listContainer.scrollTop = itemTop;
            } else if (itemBottom > scrollTop + containerHeight) {
                this.listContainer.scrollTop = this._rowGridScrollTopForBottom(itemBottom, containerHeight);
            }

            this.renderVirtualList();
        },

        // Shared by the row's delete icon (mouse) and the Delete-key
        // keyboard shortcut (while Manage Database mode is on) so both paths stay in
        // sync with zero duplicated logic.
        _deleteListItem(itemData) {
            if (!itemData) return;
            if (itemData.type === 'group') {
                if (confirm(`Confirm complete destruction of group data and profiles connected to: "${itemData.group}"?`)) {
                    if (Database.deleteGroup(itemData.group)) {
                        this.updateListData(this.searchInput.value.toLowerCase().trim());
                        this.triggerCloudSync();
                    }
                }
            } else if (itemData.type === 'member') {
                if (confirm(`Confirm target detachment and deletion of profile structural reference: "${itemData.member}"?`)) {
                     if (Database.deleteMember(itemData.group, itemData.member)) {
                        this.updateListData(this.searchInput.value.toLowerCase().trim());
                        this.triggerCloudSync();
                    }
                }
            }
        },

        // Shared by the row's edit icon (mouse) and the Alt+E keyboard
        // shortcut (while Manage Database mode is on) so both paths stay in sync with
        // zero duplicated logic.
        _editListItem(itemData) {
            if (!itemData) return;
            if (itemData.type === 'group') {
                const newName = prompt(`Rename group "${itemData.group}":`, itemData.group);
                if (newName && newName.trim() !== itemData.group) {
                    if (Database.renameGroup(itemData.group, newName)) {
                        Storage.renameGroupHistory(itemData.group, newName.trim());
                        this.updateListData(this.searchInput.value.toLowerCase().trim());
                        this.triggerCloudSync();
                    } else {
                        this.showToast('Invalid name or group already exists.', 'error');
                    }
                }
            } else if (itemData.type === 'member') {
                const newName = prompt(`Rename member "${itemData.member}":`, itemData.member);
                if (newName && newName.trim() !== itemData.member) {
                    if (Database.renameMember(itemData.group, itemData.member, newName)) {
                        Storage.renameMemberHistory(itemData.group, itemData.member, newName.trim());
                        this.updateListData(this.searchInput.value.toLowerCase().trim());
                        this.triggerCloudSync();
                    } else {
                        this.showToast('Invalid name or member already exists.', 'error');
                    }
                }
            }
        },

        // Shared by a member row's group badge (mouse click) and the Alt+G
        // keyboard shortcut — jumps into that member's group. Only ever
        // called for member rows shown while browsing the top-level groups
        // list (the only place the badge is actionable).
        _activateMemberGroupBadge(itemData) {
            if (!itemData || itemData.type !== 'member') return;
            this.selectedGroup = itemData.group;
            this.currentView = 'members';
            this._previousGroupsSearch = this.searchInput ? this.searchInput.value : '';
            if (this.searchInput) this.searchInput.value = '';
            this.updateListData('');
        },

        // Locks (readOnly) or unlocks the Settings token field and syncs the
        // lock/unlock icon + corner-slot visibility to match. Locking
        // prevents accidental edits to a saved, working token; the icon is
        // the only way back in to change it.
        _setTokenLocked(locked, { focus = false } = {}) {
            if (!this.configInputs || !this.configInputs.token) return;
            const input = this.configInputs.token;
            input.readOnly = locked;
            if (input.parentElement) {
                input.parentElement.classList.toggle(`${CONFIG.UI_PREFIX}-locked`, locked);
            }
            if (this._tokenLockBtn) {
                this._tokenLockBtn.replaceChildren(this._createSVG(locked ? ICONS.lock : ICONS.unlock));
                this._tokenLockBtn.title = locked ? 'Unlock to edit' : 'Lock';
            }
            if (focus) requestAnimationFrame(() => input.focus());
        },

        // Builds one uniform Settings section: an uppercase header (with
        // optional tooltip and a right-aligned action like "Reset All"),
        // wrapped in a group that owns the spacing/divider to the next
        // section. This is the single header style used everywhere in
        // Settings — the whole point of the redesign was to stop Token's
        // label from looking like a different UI than Backup/Maintenance.
        _createSettingsSectionGroup(title, tooltipText, actionEl) {
            const group = document.createElement('div');
            group.className = `${CONFIG.UI_PREFIX}-settings-section-group`;

            const header = document.createElement('div');
            header.className = `${CONFIG.UI_PREFIX}-settings-section-header`;

            const label = document.createElement('div');
            label.className = `${CONFIG.UI_PREFIX}-settings-section`;
            label.appendChild(document.createTextNode(title));
            if (tooltipText) label.appendChild(Utils.createInfoTooltip(tooltipText));
            header.appendChild(label);
            if (actionEl) header.appendChild(actionEl);

            group.appendChild(header);
            return group;
        },

        // Applied the moment they are clicked, so they sit outside the
        // Save Settings button and its unsaved-changes check.
        _createButtonSettings() {
            const section = this._createSettingsSectionGroup(
                'Save Button', 'How the floating Save button moves and what it shows. Changes apply immediately.'
            );
            const prefs = ButtonPrefs.get();
            const addChoice = (type, labelText, checked, onSelect) => {
                const label = document.createElement('label');
                label.className = `${CONFIG.UI_PREFIX}-settings-choice`;
                const input = document.createElement('input');
                input.type = type;
                input.name = `${CONFIG.UI_PREFIX}-fab-motion`;
                input.checked = checked;
                input.addEventListener('change', () => onSelect(input.checked));
                label.append(input, document.createTextNode(labelText));
                section.appendChild(label);
            };

            addChoice('radio', 'Fade teleport: fades out and reappears in the new corner',
                prefs.motion === 'fade', () => ButtonPrefs.set({ motion: 'fade' }));
            addChoice('radio', 'Glide: slides along the screen edges',
                prefs.motion === 'glide', () => ButtonPrefs.set({ motion: 'glide' }));
            addChoice('checkbox', `Show my last ${CONFIG.QUICK_SAVE_COUNT} saves beside the button`,
                prefs.showRecent, showRecent => ButtonPrefs.set({ showRecent }));
            return section;
        },

        _formatShortcutKey(entry) {
            return `${entry.modifiers || 'Alt'} + ${(Shortcuts.get(entry.id) || '').toUpperCase()}`;
        },

        // Rebuilds the entire Keyboard Shortcuts list from SHORTCUT_REGISTRY
        // + current Shortcuts state, grouped by category with a sub-header
        // per group. Called after any change (rebind, per-row reset, reset
        // all) — cheap enough at 16 rows that a full rebuild is simpler
        // than patching individual rows.
        _renderShortcutList() {
            if (!this._shortcutListEl) return;
            this._shortcutListEl.replaceChildren();

            let lastCategory = null;
            for (const entry of SHORTCUT_REGISTRY) {
                if (entry.category !== lastCategory) {
                    lastCategory = entry.category;
                    const categoryLabel = document.createElement('div');
                    categoryLabel.className = `${CONFIG.UI_PREFIX}-shortcut-category`;
                    categoryLabel.textContent = entry.category;
                    this._shortcutListEl.appendChild(categoryLabel);
                }
                this._shortcutListEl.appendChild(this._createShortcutRow(entry));
            }
        },

        _createShortcutRow(entry) {
            const wrapper = document.createElement('div');

            const row = document.createElement('div');
            row.className = `${CONFIG.UI_PREFIX}-shortcut-row`;

            const label = document.createElement('div');
            label.className = `${CONFIG.UI_PREFIX}-shortcut-label`;
            label.textContent = entry.label;

            const controls = document.createElement('div');
            controls.className = `${CONFIG.UI_PREFIX}-shortcut-controls`;

            const keybindBtn = document.createElement('button');
            keybindBtn.type = 'button';
            keybindBtn.className = `${CONFIG.UI_PREFIX}-shortcut-keybind`;
            keybindBtn.textContent = this._formatShortcutKey(entry);
            keybindBtn.title = 'Click, then press a key to rebind';

            const resetBtn = document.createElement('button');
            resetBtn.type = 'button';
            resetBtn.className = `${CONFIG.UI_PREFIX}-shortcut-reset-btn`;
            resetBtn.title = 'Reset to default';
            resetBtn.appendChild(this._createSVG(ICONS.reset));
            resetBtn.disabled = !Shortcuts.isOverridden(entry.id);
            resetBtn.onclick = () => {
                Shortcuts.reset(entry.id);
                this._renderShortcutList();
            };

            const errorMsg = document.createElement('div');
            errorMsg.className = `${CONFIG.UI_PREFIX}-shortcut-error-msg`;

            keybindBtn.onclick = () => this._startShortcutCapture(entry, keybindBtn, row, errorMsg);

            controls.appendChild(resetBtn);
            controls.appendChild(keybindBtn);
            row.appendChild(label);
            row.appendChild(controls);
            wrapper.appendChild(row);
            wrapper.appendChild(errorMsg);
            return wrapper;
        },

        // Puts one shortcut row into "listening" mode: the next keypress
        // either becomes its new binding (if valid and non-conflicting) or
        // is rejected in place with an inline error — the previous binding
        // is never touched on failure, per the "block, don't override"
        // conflict policy. Escape cancels without changing anything.
        _startShortcutCapture(entry, keybindBtn, rowEl, errorMsgEl) {
            if (this._isCapturingShortcut) return;
            this._isCapturingShortcut = true;
            keybindBtn.textContent = 'Press a key…';
            keybindBtn.classList.add(`${CONFIG.UI_PREFIX}-listening`);
            rowEl.classList.remove(`${CONFIG.UI_PREFIX}-shortcut-row-error`);
            errorMsgEl.classList.remove(`${CONFIG.UI_PREFIX}-visible`);
            errorMsgEl.textContent = '';

            const restoreLabel = () => {
                keybindBtn.textContent = this._formatShortcutKey(entry);
                keybindBtn.classList.remove(`${CONFIG.UI_PREFIX}-listening`);
            };
            const cleanup = () => {
                this._isCapturingShortcut = false;
                document.removeEventListener('keydown', captureHandler, true);
            };

            const captureHandler = (e) => {
                e.preventDefault();
                e.stopPropagation();

                if (e.key === 'Escape') {
                    cleanup();
                    restoreLabel();
                    return;
                }
                // Only a single printable letter/digit is accepted, matching
                // the Alt+<letter> pattern every rebindable shortcut uses —
                // anything else (modifier keys alone, arrows, Tab, etc.)
                // just keeps listening.
                if (!/^[a-z0-9]$/i.test(e.key)) return;

                cleanup();
                const result = Shortcuts.set(entry.id, e.key);

                if (result.ok) {
                    this._renderShortcutList();
                    return;
                }

                restoreLabel();
                const conflictEntry = SHORTCUT_REGISTRY.find(s => s.id === result.conflictId);
                errorMsgEl.textContent = result.invalid
                    ? "That key can't be used for a shortcut."
                    : `${(entry.modifiers || 'Alt').replace(/ /g, '')}+${e.key.toUpperCase()} is already used by "${conflictEntry ? conflictEntry.label : 'another shortcut'}".`;
                errorMsgEl.classList.add(`${CONFIG.UI_PREFIX}-visible`);
                rowEl.classList.add(`${CONFIG.UI_PREFIX}-shortcut-row-error`);
            };

            document.addEventListener('keydown', captureHandler, true);
        },

        // Windows-style: Ctrl+click (Cmd on macOS) on a member starts
        // multi-select. The click then carries on and selects that member.
        _startMultiSelectOnCtrl(e) {
            if (!e || !(e.ctrlKey || e.metaKey)) return;
            if (this.isMultiSelectMode || this.isBrowseOnly || this.isManageMode) return;
            if (this.multiSelectBtn) this.multiSelectBtn.onclick();
        },

        handleItemClick(itemData, event) {
            if (itemData.type === 'group') {
                this.selectedGroup = itemData.group;
                this.currentView = 'members';
                this._previousGroupsSearch = this.searchInput ? this.searchInput.value : '';
                this.searchInput.value = '';
                this.updateListData('');
            } else {
                this._startMultiSelectOnCtrl(event);
                if (this.isMultiSelectMode) {
                    const idx = this.cart.findIndex(c => c.g === itemData.group && c.n === itemData.member);
                    if (idx === -1) {
                        this.cart.push({ g: itemData.group, n: itemData.member });
                    } else {
                        this.cart.splice(idx, 1);
                    }
                    this.renderCart();
                } else if (this.isBrowseOnly) {
                    this._enterLinksView(`member::${itemData.group}::${itemData.member}`, itemData.member);
                } else {
                    Downloader.executeIdolSave(itemData.group, itemData.member);
                }
            }
        },

        _populateDiagnostics() {
            if (!this.diagnosticsBody) return;
            this.diagnosticsBody.replaceChildren();

            const addRow = (label, value) => {
                const row = document.createElement('div');
                row.className = `${CONFIG.UI_PREFIX}-diagnostics-row`;
                const labelEl = document.createElement('span');
                labelEl.className = `${CONFIG.UI_PREFIX}-diagnostics-label`;
                labelEl.textContent = label;
                const valueEl = document.createElement('span');
                valueEl.className = `${CONFIG.UI_PREFIX}-diagnostics-value`;
                valueEl.textContent = value;
                row.appendChild(labelEl);
                row.appendChild(valueEl);
                this.diagnosticsBody.appendChild(row);
            };

            const addSectionTitle = (text) => {
                const title = document.createElement('div');
                title.className = `${CONFIG.UI_PREFIX}-diagnostics-section`;
                title.textContent = text;
                this.diagnosticsBody.appendChild(title);
            };

            let version = 'unknown';
            try {
                if (typeof GM_info !== 'undefined' && GM_info.script) version = GM_info.script.version;
            } catch (e) {}

            const lastSync = GM_getValue(`${CONFIG.UI_PREFIX}_last_sync_time`, 0);
            const groupCount = Object.keys(Database.data || {}).length;
            const memberCount = Object.values(Database.data || {}).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
            const historyCount = (Storage._cache || []).length;
            const historySizeBytes = JSON.stringify(Storage._cache || []).length;

            addSectionTitle('Script');
            addRow('Version', version);
            addRow('Cloud connected', CloudAPI.isValid() ? 'Yes' : 'No (token not configured)');
            addRow('Last cloud sync', lastSync ? Utils.timeAgo(lastSync) : 'Never');

            addSectionTitle('Storage Summary');
            addRow('Database groups', String(groupCount));
            addRow('Database members', String(memberCount));
            addRow('History entries', String(historyCount));
            addRow('History size (local)', Utils.formatBytes(historySizeBytes));
            addRow('History sync status', Storage._lastSyncError || 'OK');
            addRow('Database sync status', Database._lastSyncError || 'OK');

            addSectionTitle('Recent Issues');
            if (Logger._recentIssues.length === 0) {
                addRow('Status', 'No warnings or errors logged this session.');
            } else {
                Logger._recentIssues.forEach(issue => {
                    addRow(`[${issue.level}] ${Utils.timeAgo(issue.timestamp)}`, issue.msg);
                });
            }
        },

        _exportLocalBackup(btn) {
            try {
                const payload = {
                    exportedAt: new Date().toISOString(),
                    scriptVersion: GM_info && GM_info.script ? GM_info.script.version : 'unknown',
                    database: Database.data,
                    history: Storage._cache
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const stamp = new Date().toISOString().slice(0, 10);

                GM_download({
                    url,
                    name: `xiv-media-downloader-backup-${stamp}.json`,
                    saveAs: true,
                    onload: () => URL.revokeObjectURL(url),
                    onerror: () => {
                        URL.revokeObjectURL(url);
                        this.showToast('Export failed — check download permissions.', 'error');
                    }
                });
                this.showToast('Backup exported.');
            } catch (e) {
                Logger.warn('[UI] Export backup failed.', e);
                this.showToast('Export failed — see console for details.', 'error');
            }
        },

        async _importLocalBackup(file, btn) {
            let parsed;
            try {
                const text = await file.text();
                parsed = JSON.parse(text);
            } catch (e) {
                this.showToast('That file isn\'t valid JSON.', 'error');
                return;
            }

            if (!parsed || typeof parsed !== 'object' ||
                typeof parsed.database !== 'object' || parsed.database === null ||
                !Array.isArray(parsed.history)) {
                this.showToast('That file doesn\'t look like a Xiv Media Downloader backup.', 'error');
                return;
            }

            if (!confirm('This replaces your current database and history with the backup file\'s contents, then pushes the result to GitHub. Continue?')) {
                return;
            }

            try {
                btn.disabled = true;
                btn.textContent = 'Importing...';

                Database.data = parsed.database;
                Storage._cache = parsed.history;
                GM_setValue(CONFIG.STORAGE_KEY, JSON.stringify(Storage._cache));
                Database.setCache(Database.data);
                if (CloudAPI.isValid()) {
                    await Database.saveCloud();
                    await Storage.saveCloud();
                }

                this.updateListData(this.searchInput ? this.searchInput.value.toLowerCase().trim() : '');
                this.refreshSidePanels();
                this.showToast('Backup imported successfully.');
            } catch (e) {
                Logger.warn('[UI] Import backup failed.', e);
                this.showToast('Import failed partway — check your connection and try again.', 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Import Backup';
            }
        },

        async triggerCloudSync() {
            if (!CloudAPI.isValid() || CloudAPI.isRateLimited()) return;
            this.updateCloudStatus('syncing');
            try {
                await Database.saveCloud();
                this.updateCloudStatus('success');
            } catch (e) {
                Logger.error('Cloud synchronization transaction failure exception', e);
                this.updateCloudStatus('error', e.message);
            }
        },

        updateCloudStatus(status, message = '') {
            let text = '';
            let type = 'info';

            if (status === 'syncing') {
                text = 'Committing changes to cloud...';
                type = 'syncing';
            } else if (status === 'success') {
                text = 'Successfully synced to cloud.';
                type = 'success';
            } else if (status === 'error') {
                text = `Sync failed: ${message}`;
                type = 'error';
            }

            if (text) this.showToast(text, type);
            if (this.manageInput && this.manageBtn) {
                const isSyncing = (status === 'syncing');
                this.manageInput.disabled = isSyncing;
                this.manageBtn.disabled = isSyncing;
                this.manageInput.style.opacity = isSyncing ? '0.5' : '1';
                this.manageBtn.style.opacity = isSyncing ? '0.5' : '1';
                this.manageBtn.style.cursor = isSyncing ? 'wait' : 'pointer';
            }
        },

        render() {
            // render() also re-runs while the overlay is open, so only the
            // very first call may record what the page had before us.
            if (!this.overlay) this._previousBodyOverflow = document.body.style.overflow;
            if (this.overlay) this.overlay.remove();
            this.overlay = document.createElement('div');
            this.overlay.id = `${CONFIG.UI_PREFIX}-overlay`;
            this.overlay.classList.toggle(`${CONFIG.UI_PREFIX}-browse-only`, this.isBrowseOnly);

            // Directory mode runs on other people's pages, which often have
            // their own keyboard shortcuts (arrows, letters). Once a key has
            // reached the overlay's own handlers, keep it from also bubbling
            // up to the page's handlers. Best effort: a page that listens in
            // the capture phase on window still sees it first.
            if (this.isBrowseOnly) {
                ['keydown', 'keyup', 'keypress'].forEach(type => {
                    this.overlay.addEventListener(type, (event) => event.stopPropagation());
                });
            }

            // Tab is disabled entirely for now rather than per-element
            // tabindex="-1" — the panel rebuilds huge numbers of elements
            // constantly (virtualized lists), so tagging each one individually
            // would need re-application on every render pass. A single
            // capture-phase listener on the overlay root is simpler, catches
            // every element (existing or future) with zero maintenance, and
            // is meant to be temporary: a dedicated keyboard-nav scheme is
            // planned, at which point this gets replaced rather than layered
            // under it.
            //
            // Exception: the add/edit link form is a genuine multi-field
            // form (URL → Title → Notes → Save), so Tab is left alone while
            // it's open instead of trapping the user in the first field.
            this.overlay.addEventListener('keydown', (e) => {
                if (e.key === 'Tab' && !this.isLinkFormActive) e.preventDefault();
            }, true);

            // Keyboard shortcuts ('/' to refocus search, Backspace for back,
            // ArrowUp/Down/Enter to drive the highlighted item, Delete +
            // the links-view Alt+ shortcuts) live on `document` rather than
            // the overlay: blurring the search box moves focus to <body>,
            // which sits OUTSIDE the overlay's subtree, so an overlay-scoped
            // listener would never see the resulting keydown events. Handler
            // is stored so it can be detached in closeMenu() instead of
            // stacking a new one on every reopen.
            if (this._navKeydownHandler) document.removeEventListener('keydown', this._navKeydownHandler, true);

            this._navKeydownHandler = (e) => {
                if (!this.overlay) return;
                if (this._isCapturingShortcut) return;

                const focusedEl = document.activeElement;
                // Any real text field — used to gate '/' and Backspace,
                // which would otherwise interfere with normal typing/
                // editing in whichever field is focused.
                const isAnyTextField = focusedEl &&
                    (focusedEl.tagName === 'INPUT' || focusedEl.tagName === 'TEXTAREA');
                // Every other shortcut (Alt+ combos, Arrow-key list nav,
                // Delete, Enter-to-select) works the same regardless of
                // which textbox — if any — currently has focus: search box,
                // Manage Database input, link form fields, all of it. The one
                // exception is the comments textarea, since it's the single
                // genuinely multi-line field in the panel where ArrowUp/
                // ArrowDown has real, expected meaning (moving between
                // lines of typed text) — that one still gets to keep native
                // behavior.
                const isMultilineTextField = focusedEl === this._commentsTextareaEl;

                // --- Recent panel shortcuts ---
                if (e.altKey && e.key.toLowerCase() === Shortcuts.get('HISTORY_TOGGLE') &&
                    this._isPanelVisible('recent')) {
                    e.preventDefault();
                    if (this.historyToggleBtn) this.historyToggleBtn.click();
                    return;
                }

                // --- Trending panel shortcuts ---
                if (e.altKey && this._isPanelVisible('trending')) {
                    if (e.key.toLowerCase() === Shortcuts.get('FEATURED_TOGGLE')) {
                        e.preventDefault();
                        if (this._featuredTriggerBtnEl) this._featuredTriggerBtnEl.click();
                        return;
                    }
                    if (e.key.toLowerCase() === Shortcuts.get('TRENDING_VIEW_TOGGLE')) {
                        e.preventDefault();
                        if (this._trendingViewToggleCheckbox) {
                            this._trendingViewToggleCheckbox.checked = !this._trendingViewToggleCheckbox.checked;
                            this._trendingViewToggleCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                        return;
                    }
                    if (e.key.toLowerCase() === Shortcuts.get('REROLL')) {
                        // Only meaningful while the Featured card is actually
                        // open — it's collapsed by default and the reroll
                        // button doesn't exist/isn't visible until then.
                        const openClass = `${CONFIG.UI_PREFIX}-featured-section-open`;
                        const isOpen = this._featuredSectionEl &&
                            this._featuredSectionEl.classList.contains(openClass);
                        const rerollBtn = isOpen && this._featuredCardEl
                            ? this._featuredCardEl.querySelector(`.${CONFIG.UI_PREFIX}-featured-reroll-btn`)
                            : null;
                        if (rerollBtn && rerollBtn.getAttribute('aria-disabled') !== 'true') {
                            e.preventDefault();
                            rerollBtn.click();
                        }
                        return;
                    }
                }

                // --- Everything else below lives inside the 'main' panel
                // (search box, list, links, save/settings/sync/Manage Database controls).
                // If carousel mode is currently showing 'recent' or
                // 'trending' instead, none of it is visible/relevant, so
                // bail before any of it can fire on an unseen panel.
                if (!this._isMainPanelVisible()) return;

                if (e.key === CONFIG.KEY_FOCUS_SEARCH && !isAnyTextField) {
                    e.preventDefault();
                    if (this.searchInput) this.searchInput.focus();
                    return;
                }

                // Backspace-as-back — works wherever the back button is
                // currently visible. A real text field swallows a plain
                // Backspace (normal character deletion); holding Ctrl
                // overrides that and forces navigation back regardless.
                if (e.key === CONFIG.KEY_BACK) {
                    if (isAnyTextField && !e[CONFIG.KEY_BACK_FORCE_MODIFIER]) return;
                    if (!this.headerBackBtn || this.headerBackBtn.style.display === 'none') return;
                    e.preventDefault();
                    this.headerBackBtn.click();
                    return;
                }

                // Standard/Custom Save, Select Multiple, Cloud Config, Force
                // Sync, Manage Database toggle — every one of these buttons lives in the
                // searchContainer/footer, which is only ever shown for the
                // groups/members browsing view (hidden during links/config/
                // diagnostics), so guard on that rather than firing
                // unconditionally and clicking a button the user can't
                // currently see.
                if (e.altKey &&
                    (this.currentView === 'groups' || this.currentView === 'members')) {
                    if (e.key.toLowerCase() === Shortcuts.get('STANDARD_SAVE')) {
                        e.preventDefault();
                        if (this.stdSaveBtn && !this.stdSaveBtn.disabled) this.stdSaveBtn.click();
                        return;
                    }
                    if (e.key.toLowerCase() === Shortcuts.get('CUSTOM_SAVE')) {
                        e.preventDefault();
                        if (this.customBtn && !this.customBtn.disabled) this.customBtn.click();
                        return;
                    }
                    if (e.key.toLowerCase() === Shortcuts.get('MULTISELECT_TOGGLE')) {
                        e.preventDefault();
                        if (this.multiSelectBtn) this.multiSelectBtn.click();
                        return;
                    }
                    if (e.key.toLowerCase() === Shortcuts.get('SETTINGS')) {
                        e.preventDefault();
                        if (this.configBtn) this.configBtn.click();
                        return;
                    }
                    if (e.key.toLowerCase() === Shortcuts.get('FORCE_SYNC')) {
                        e.preventDefault();
                        if (this.syncBtn) this.syncBtn.click();
                        return;
                    }
                    if (e.key.toLowerCase() === Shortcuts.get('MANAGE_TOGGLE')) {
                        e.preventDefault();
                        if (this.editBtn) this.editBtn.click();
                        return;
                    }
                    // View Links (header button, beside the back button) —
                    // only exists while drilled into a group's member list.
                    if (e.key.toLowerCase() === Shortcuts.get('GROUP_LINKS') && this.currentView === 'members') {
                        e.preventDefault();
                        if (this.headerGroupLinksBtn) this.headerGroupLinksBtn.click();
                        return;
                    }
                    // View Links for the currently highlighted list item —
                    // the same target its own row globe icon would open.
                    if (e.key.toLowerCase() === Shortcuts.get('ITEM_LINKS')) {
                        const itemData = this.currentListData[this.activeIndex];
                        if (itemData) {
                            e.preventDefault();
                            const linkId = itemData.type === 'group'
                                ? `group::${itemData.group}`
                                : `member::${itemData.group}::${itemData.member}`;
                            this._enterLinksView(linkId, itemData.type === 'group' ? itemData.group : itemData.member);
                        }
                        return;
                    }
                    // Activates the highlighted member's group badge — only
                    // meaningful for a member row while browsing the
                    // top-level groups list (the only place the badge is
                    // actionable at all; see _activateMemberGroupBadge()).
                    if (e.key.toLowerCase() === Shortcuts.get('GROUP_BADGE')) {
                        const itemData = this.currentListData[this.activeIndex];
                        if (itemData && itemData.type === 'member' && this.currentView === 'groups') {
                            e.preventDefault();
                            this._activateMemberGroupBadge(itemData);
                        }
                        return;
                    }
                    // Edit the highlighted list item — only while Manage Database mode
                    // is on (the row's edit icon only exists then either).
                    if (e.key.toLowerCase() === Shortcuts.get('EDIT') && this.isManageMode) {
                        const itemData = this.currentListData[this.activeIndex];
                        if (itemData) {
                            e.preventDefault();
                            this._editListItem(itemData);
                        }
                        return;
                    }
                }

                // The Comments toggle shortcut deliberately bypasses the
                // general text-field gate below — it must still work while
                // the comments textarea itself is focused (that's how it
                // collapses again), just not while some *other* field is
                // being typed into.
                const isBlockingTextField = isAnyTextField && focusedEl !== this._commentsTextareaEl;
                if (e.altKey && e.key.toLowerCase() === Shortcuts.get('TOGGLE_COMMENTS') &&
                    this.currentView === 'links' && !this.isLinkFormActive &&
                    !isBlockingTextField) {
                    e.preventDefault();
                    this._handleCommentsHotkey();
                    return;
                }

                if (e.altKey && this.currentView === 'links' && !this.isLinkFormActive) {
                    if (e.key.toLowerCase() === Shortcuts.get('ADD_LINK')) {
                        e.preventDefault();
                        if (this.headerAddLinkBtn) this.headerAddLinkBtn.click();
                        return;
                    }
                    if (e.key.toLowerCase() === Shortcuts.get('EDIT')) {
                        const link = this.currentLinksData[this.activeLinkIndex];
                        if (!link) return;
                        e.preventDefault();
                        this._startEditLink(link._originalIndex, link);
                        return;
                    }
                }

                // Delete removes the currently highlighted link, or (while
                // Manage Database mode is on) the currently highlighted list item —
                // works from any textbox (search, Manage Database input, link form
                // fields), same as everything else here. Only the comments
                // textarea is still protected, since Delete there is real
                // text editing.
                if (e.key === CONFIG.KEY_DELETE_ITEM) {
                    if (isMultilineTextField) return;
                    if (this.currentView === 'links' && !this.isLinkFormActive) {
                        const link = this.currentLinksData[this.activeLinkIndex];
                        if (!link) return;
                        e.preventDefault();
                        this._confirmDeleteLink(link._originalIndex, link);
                        return;
                    }
                    if (this.isManageMode && (this.currentView === 'groups' || this.currentView === 'members')) {
                        const itemData = this.currentListData[this.activeIndex];
                        if (!itemData) return;
                        e.preventDefault();
                        this._deleteListItem(itemData);
                        return;
                    }
                    return;
                }

                if (e.key !== CONFIG.KEY_LIST_DOWN && e.key !== CONFIG.KEY_LIST_UP && e.key !== CONFIG.KEY_ACTIVATE) return;
                if (isMultilineTextField) return; // comments textarea keeps native line-navigation

                // Link-row navigation — a separate data source/container
                // from the main groups/members list below.
                if (this.currentView === 'links' && !this.isLinkFormActive) {
                    if (e.key === CONFIG.KEY_ACTIVATE) {
                        // Don't hijack Enter from a legitimately focused
                        // button (back button, Comments header, a row's own
                        // edit/delete icons) — only claim it once nothing
                        // but the list itself holds focus.
                        if (focusedEl && focusedEl !== document.body) return;
                        const link = this.currentLinksData[this.activeLinkIndex];
                        if (!link) return;
                        e.preventDefault();
                        const url = link.u.startsWith('http') ? link.u : `https://${link.u}`;
                        window.open(url, '_blank', 'noopener,noreferrer');
                        return;
                    }

                    e.preventDefault();
                    if (focusedEl && focusedEl !== document.body) focusedEl.blur();
                    if (this.currentLinksData.length === 0) return;

                    if (e.key === CONFIG.KEY_LIST_DOWN) {
                        this.activeLinkIndex = Math.min(this.activeLinkIndex + 1, this.currentLinksData.length - 1);
                    } else {
                        this.activeLinkIndex = Math.max(0, this.activeLinkIndex - 1);
                    }
                    this.adjustLinksScrollToActive();
                    return;
                }

                if (e.key === CONFIG.KEY_ACTIVATE) {
                    // Don't hijack Enter from a legitimately focused BUTTON
                    // (back button, Comments accordion, a link row's edit/
                    // delete icons, etc.) — those own their own Enter/Space
                    // activation. The Manage Database input also keeps its own Enter
                    // (submits Add) via its dedicated listener. Every other
                    // text field, including the search box, selects the
                    // highlighted item like it always has.
                    if (focusedEl === this.manageInput) return;
                    if (focusedEl && focusedEl !== document.body && !isAnyTextField) return;
                    if (this.currentView !== 'groups' && this.currentView !== 'members') return;
                    if (this.currentListData.length === 0) return;
                    e.preventDefault();
                    const activeItem = this.currentListData[this.activeIndex];
                    if (activeItem) this.handleItemClick(activeItem);
                    return;
                }

                // ArrowUp/ArrowDown exist solely to move the highlighted list
                // item — never let them land or linger on an unrelated
                // button, accordion header, or link row the way Tab does.
                e.preventDefault();
                if (focusedEl && focusedEl !== document.body) focusedEl.blur();
                if (this.currentView !== 'groups' && this.currentView !== 'members') return;
                if (this.currentListData.length === 0) return;

                if (e.key === CONFIG.KEY_LIST_DOWN) {
                    this.activeIndex = Math.min(this.activeIndex + 1, this.currentListData.length - 1);
                } else {
                    this.activeIndex = Math.max(0, this.activeIndex - 1);
                }
                this.adjustScrollToActive();
            };

            document.addEventListener('keydown', this._navKeydownHandler, true);


            document.body.style.overflow = 'hidden';
            const layoutWrapper = document.createElement('div');
            layoutWrapper.className = `${CONFIG.UI_PREFIX}-layout`;

            // Determine carousel vs default mode BEFORE this ever gets
            // appended to the DOM (and therefore painted) — previously this
            // was only decided by _carouselInit()/_carouselUpdateMode(),
            // which ran AFTER the overlay was already visible in default
            // mode, causing a brief flash of the wrong layout on narrow
            // viewports before it snapped to carousel a moment later.
            // Setting isActive here too means _carouselUpdateMode()'s later
            // call sees shouldBeCarousel === wasActive and takes its fast
            // no-transition path, instead of running its 180ms cross-fade
            // (which is meant for genuine live resizes of an already-open
            // panel, not the very first paint).
            const shouldStartInCarousel = window.innerWidth <= CONFIG.CAROUSEL_BREAKPOINT_PX;
            if (shouldStartInCarousel) {
                layoutWrapper.classList.add(`${CONFIG.UI_PREFIX}-carousel`);
            }
            this._carousel.isActive = shouldStartInCarousel;

            if (typeof ResizeObserver !== 'undefined') {
                this.resizeObserver = new ResizeObserver(entries => {
                    if (this._pendingResizeFrame !== null) {
                        cancelAnimationFrame(this._pendingResizeFrame);
                    }

                    let needsMain = false, needsRecent = false, needsTrending = false, needsCart = false, needsLinks = false;

                    for (let entry of entries) {
                        const h = entry.contentRect.height;
                        const rawSnapped = Math.floor(h / CONFIG.VIRTUAL_ITEM_HEIGHT) * CONFIG.VIRTUAL_ITEM_HEIGHT;
                        const snappedHeight = rawSnapped - CONFIG.VIRTUAL_LIST_CLIP_SAFETY_PX;
                        const finalHeight = Math.max(CONFIG.VIRTUAL_ITEM_HEIGHT, snappedHeight);
                        if (entry.target === this.mainListWrapper) {
                            this.listContainer.style.height = `${finalHeight}px`;
                            this.cachedContainerHeight = finalHeight;
                            needsMain = true;
                        } else if (entry.target === this.sidePanels.recent.wrapper) {
                            this.sidePanels.recent.container.style.height = `${finalHeight}px`;
                            this.sidePanels.recent.cachedHeight = finalHeight;
                            needsRecent = true;
                        } else if (entry.target === this.sidePanels.trending.wrapper) {
                            this.sidePanels.trending.container.style.height = `${finalHeight}px`;
                            this.sidePanels.trending.cachedHeight = finalHeight;
                            needsTrending = true;
                        } else if (entry.target === this.cartListWrapper) {
                            this.cartList.style.height = `${finalHeight}px`;
                            this.cachedCartHeight = finalHeight;
                            needsCart = true;
                        } else if (entry.target === this.linksWrapper) {
                            this.linksContainer.style.height = `${finalHeight}px`;
                            this.linksCachedHeight = finalHeight;
                            needsLinks = true;
                        }
                    }

                    this._pendingResizeFrame = requestAnimationFrame(() => {
                        this._pendingResizeFrame = null;
                        if (needsMain)   this.renderVirtualList();
                        if (needsRecent) this._renderSidePanelVirtual('recent');
                        if (needsTrending) this._renderSidePanelVirtual('trending');
                        if (needsCart)   this._renderCartVirtual();
                        if (needsLinks)  this.renderLinks();
                    });
                });
            }

            this.cartContainer = document.createElement('div');
            this.cartContainer.id = `${CONFIG.UI_PREFIX}-queue`;
            this.cartContainer.className = `${CONFIG.UI_PREFIX}-panel ${CONFIG.UI_PREFIX}-cart-panel`;
            this.cartContainer.style.order = '0';

            const cartHeader = document.createElement('div');
            cartHeader.className = `${CONFIG.UI_PREFIX}-header`;
            cartHeader.style.justifyContent = 'space-between';
            cartHeader.style.marginBottom = '1rem';

            const cartTitle = document.createElement('h2');
            cartTitle.className = `${CONFIG.UI_PREFIX}-icon-title`;
            cartTitle.style.margin = '0';
            cartTitle.style.fontSize = '1rem';
            cartTitle.style.whiteSpace = 'nowrap';
            const cartTitleIcon = this._createSVG(ICONS.inbox);
            cartTitleIcon.classList.add(`${CONFIG.UI_PREFIX}-icon-title-svg`);
            cartTitle.appendChild(cartTitleIcon);
            cartTitle.appendChild(document.createTextNode('Queue ('));
            const cartCountSpan = document.createElement('span');
            cartCountSpan.id = `${CONFIG.UI_PREFIX}-cart-count`;
            cartCountSpan.textContent = '0';
            cartTitle.appendChild(cartCountSpan);
            cartTitle.appendChild(document.createTextNode(')'));
            const btnGroup = document.createElement('div');
            btnGroup.style.display = 'flex';
            btnGroup.style.alignItems = 'center';
            btnGroup.style.gap = '0.5rem';

            const cartCancelBtn = document.createElement('button');
            cartCancelBtn.className = `${CONFIG.UI_PREFIX}-cancel-btn`;
            cartCancelBtn.style.color = 'var(--tm-danger)';
            cartCancelBtn.style.borderColor = 'var(--tm-danger)';
            cartCancelBtn.style.background = 'rgba(229, 115, 115, 0.1)';
            cartCancelBtn.textContent = 'Cancel';
            cartCancelBtn.onclick = () => this.exitMultiSelectMode();
            const cartClearBtn = document.createElement('button');
            cartClearBtn.className = `${CONFIG.UI_PREFIX}-cancel-btn`;
            cartClearBtn.textContent = 'Clear';
            cartClearBtn.onclick = () => {
                this.cart = [];
                this.renderCart();
            };

            btnGroup.appendChild(cartCancelBtn);
            btnGroup.appendChild(cartClearBtn);
            btnGroup.appendChild(this._createPanelCloseBtn('queue'));
            cartHeader.appendChild(cartTitle);
            cartHeader.appendChild(btnGroup);

            const listWrapper = document.createElement('div');
            listWrapper.className = `${CONFIG.UI_PREFIX}-list-wrapper`;
            this.cartListWrapper = listWrapper;

            this.cartList = document.createElement('div');
            this.cartList.id = `${CONFIG.UI_PREFIX}-cart-list`;
            this.cartList.className = `${CONFIG.UI_PREFIX}-list`;

            this.cartListInner = document.createElement('div');
            this.cartListInner.className = `${CONFIG.UI_PREFIX}-list-inner`;

            this.cartList.appendChild(this.cartListInner);
            this.cartList.addEventListener('scroll', () => {
                requestAnimationFrame(() => this._renderCartVirtual());
            });
            this.cartListInner.addEventListener('click', (e) => {
                const removeBtn = e.target.closest(`.${CONFIG.UI_PREFIX}-queue-remove`);
                if (removeBtn) {
                    const idx = parseInt(removeBtn.dataset.index, 10);
                    this.cart.splice(idx, 1);
                    this.renderCart();
                }
            });
            listWrapper.appendChild(this.cartList);
            this.cartContainer.appendChild(cartHeader);
            this.cartContainer.appendChild(listWrapper);

            const cartFooter = document.createElement('div');
            cartFooter.className = `${CONFIG.UI_PREFIX}-footer`;
            cartFooter.style.marginTop = 'auto';
            cartFooter.style.paddingTop = '1rem';
            this.cartSaveBtn = document.createElement('button');
            this.cartSaveBtn.className = `${CONFIG.UI_PREFIX}-settings-save-btn`;
            this.cartSaveBtn.textContent = ZipQueue.editingId ? 'Update Queue Item' : (ZipQueue.isOn() ? 'Add to ZIP' : 'Save Selection');
            this.cartSaveBtn.disabled = true;
            this.cartSaveBtn.onclick = () => {
                if (this.cart.length > 0) {
                    Downloader.executeBatchSave(this.cart);
                    this.exitMultiSelectMode();
                }
            };

            cartFooter.appendChild(this.cartSaveBtn);
            this.cartContainer.appendChild(cartFooter);

            const carouselTrack = document.createElement('div');
            carouselTrack.className = `${CONFIG.UI_PREFIX}-carousel-track`;

            carouselTrack.appendChild(this.cartContainer);
            const recentPanelEl = this.createRecentHistoryPanel();
            carouselTrack.appendChild(recentPanelEl);

            const mainPanelEl = this.createMainPanel();

            const queuePill = document.createElement('button');
            queuePill.className = `${CONFIG.UI_PREFIX}-queue-pill`;
            queuePill.setAttribute('aria-label', 'View queue');
            queuePill.onclick = () => this._carouselGoTo('queue');
            const pillArrow = this._createSVG('M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z');
            const pillLabel = document.createElement('span');
            pillLabel.className = `${CONFIG.UI_PREFIX}-queue-pill-label`;
            pillLabel.textContent = '0 items in queue';
            queuePill.appendChild(pillArrow);
            queuePill.appendChild(pillLabel);
            const innerPanel = mainPanelEl.querySelector(`.${CONFIG.UI_PREFIX}-main`);
            if (innerPanel && this.footer && this.footer.parentNode === innerPanel) {
                innerPanel.insertBefore(queuePill, this.footer);
            } else {
                mainPanelEl.appendChild(queuePill);
            }
            this._carousel.pillEl = queuePill;

            carouselTrack.appendChild(mainPanelEl);
            const trendingPanelEl = this.createSidePanel('Trending', 'right', 'trending', ICONS.flame);
            carouselTrack.appendChild(trendingPanelEl);

            const arrowPrev = this._buildCarouselArrow('prev');
            const arrowNext = this._buildCarouselArrow('next');
            const dotsEl    = this._buildCarouselDots();

            const carouselClip = document.createElement('div');
            carouselClip.className = `${CONFIG.UI_PREFIX}-carousel-clip`;
            carouselClip.appendChild(carouselTrack);

            layoutWrapper.appendChild(carouselClip);
            layoutWrapper.appendChild(arrowPrev);
            layoutWrapper.appendChild(arrowNext);
            layoutWrapper.appendChild(dotsEl);
            this._carousel.clip      = carouselClip;
            this._carousel.track     = carouselTrack;
            this._carousel.layoutEl  = layoutWrapper;
            this._carousel.arrowPrev = arrowPrev;
            this._carousel.arrowNext = arrowNext;
            this._carousel.dotsEl    = dotsEl;
            this._carousel.panelEls  = {
                queue:  this.cartContainer,
                recent: recentPanelEl,
                main:   mainPanelEl,
                trending: trendingPanelEl,
            };
            if (this.resizeObserver) {
                if (this.mainListWrapper) this.resizeObserver.observe(this.mainListWrapper);
                if (this.sidePanels.recent.wrapper) this.resizeObserver.observe(this.sidePanels.recent.wrapper);
                if (this.sidePanels.trending.wrapper) this.resizeObserver.observe(this.sidePanels.trending.wrapper);
                if (this.cartListWrapper) this.resizeObserver.observe(this.cartListWrapper);
                if (this.linksWrapper) this.resizeObserver.observe(this.linksWrapper);
            }

            this.overlay.appendChild(layoutWrapper);
            document.body.appendChild(this.overlay);
            this.updateListData('', { selectFirst: false });
            this.refreshSidePanels();

            this._carouselInit();
            setTimeout(() => { if (this.searchInput) this.searchInput.focus(); }, 50);
        },

        // browseOnly: open as a directory (no saving). Set by the hotkey on
        // pages that are not media files; media pages always open normally.
        async showMenu({ browseOnly = false } = {}) {
            if (this.overlay) return;
            this.isBrowseOnly = browseOnly;
            if (CloudAPI.isValid() && !CloudAPI.isRateLimited()) {
                Storage.fetchCloudBackground(true).catch(e => Logger.warn(`History sync did not finish: ${e.message}`));
                Database.fetchCloudBackground(true).catch(e => Logger.warn(`Database sync did not finish: ${e.message}`));
            }

            if (!Database.isLoaded) {
                document.body.style.cursor = 'wait';
                await Database.waitForLoad();
                document.body.style.cursor = '';
                if (this.overlay) return;
            }

            this.activeIndex = -1;
            this.currentView = 'groups';
            this.isManageMode = false;
            this.isMultiSelectMode = false;
            this.cart = [];
            this.historySelected.clear();
            this.recentPanelMode = 'recent';

            this.render();
            SaveDock.close();
            // Fold the queue panel away so it never covers the picker.
            ZipDock._open = false;
            ZipDock.refresh();
            if (browseOnly) {
                this.showToast('Directory mode: pick a name to see their links. Nothing is saved from here.', 'info');
            }
            this.syncInterval = setInterval(() => {
                if (CloudAPI.isValid() && !CloudAPI.isRateLimited()) {
                    // Unforced: respects the standard throttle. A sync while
                    // the panel is open is safe, since it merges with edits
                    // made here instead of replacing them. The one-off fetch
                    // on menu open (above) is forced to catch up immediately.
                    Storage.fetchCloudBackground();
                    Database.fetchCloudBackground();
                }
            }, CONFIG.CLOUD_MENU_POLL_MS);
            this.syncTimeInterval = setInterval(() => {
                if (this.recentPanelMode === 'history') {
                    this.updateSyncTimeUI();
                }
            }, 15000);
        },

        closeMenu() {
            if (this.overlay && this.currentView === 'config' && this.hasUnsavedChanges()) {
                if (!confirm("You have unsaved changes. Discard them?")) return;
            }
            this._flushPendingCommentSave();
            if (this.overlay) {
                this.exitMultiSelectMode();
                const editing = ZipQueue.editingId;
                if (editing) queueMicrotask(() => { if (ZipQueue.editingId === editing) ZipQueue.cancelEdit(); });
                this.overlay.remove();
                this.overlay = null;
                document.body.style.overflow = this._previousBodyOverflow || '';

                if (this._navKeydownHandler) {
                    document.removeEventListener('keydown', this._navKeydownHandler, true);
                    this._navKeydownHandler = null;
                }

                if (this.resizeObserver) {
                    this.resizeObserver.disconnect();
                }
                if (this.syncInterval) {
                    clearInterval(this.syncInterval);
                    this.syncInterval = null;
                }
                if (this.syncTimeInterval) {
                    clearInterval(this.syncTimeInterval);
                    this.syncTimeInterval = null;
                }
                if (this._pendingRenderFrame !== null) {
                    cancelAnimationFrame(this._pendingRenderFrame);
                    this._pendingRenderFrame = null;
                }
                if (this._pendingResizeFrame !== null) {
                    cancelAnimationFrame(this._pendingResizeFrame);
                    this._pendingResizeFrame = null;
                }
                this._carouselDestroy();
            }
        }
    };

    // =========================================================
    // CORE APPLICATION MODULE
    // =========================================================
    const App = {
        isSilentMode: false,   // true on every page that is not a media file
        _uiStarted: false,

        init() {
            if (window.__XivMediaDlInitialized) return;
            window.__XivMediaDlInitialized = true;

            this.isSilentMode = !this.isDirectMediaPage();

            CloudAPI.loadConfig();
            Storage.init(this.isSilentMode);
            Shortcuts.init();
            this.bindOpenDirectoryHotkey();

            if (this.isSilentMode) {
                Logger.info('Initialized Silent Cloud Worker v36.8');
                return;
            }

            this.startUI({ isMediaPage: true });
            Logger.info('Initialized Xiv Media Downloader v36.8');
        },

        isDirectMediaPage() {
            const type = document.contentType || '';
            return type.startsWith('image/') || type.startsWith('video/');
        },

        // Builds everything the overlay needs. Media pages do it at load,
        // together with the floating button, Ctrl+S and the background
        // poll. Any other page does it only the first time the directory
        // hotkey is used, so pages where it is never used stay untouched.
        startUI({ isMediaPage }) {
            if (this._uiStarted) return;
            this._uiStarted = true;

            UI.initTemplates();
            UI.injectGlobals({ withFab: isMediaPage });
            UI.injectStyles();
            this.bindOverlayKeys();
            Database.init();
            if (CONFIG.FEATURED_ENABLED) Featured.init();
            if (!isMediaPage) return;

            this.bindMediaPageEvents();
            ZipDock.init();
            SaveLedger.sweepStale();

            setInterval(() => {
                if (document.visibilityState === 'visible' && !UI.overlay) {
                    Storage.fetchCloudBackground();
                    Database.fetchCloudBackground();
                }
            }, CONFIG.CLOUD_HISTORY_THROTTLE_MS);
        },

        _isTypingTarget(el) {
            return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
        },

        // Alt+Shift+<key> on any page. Ignored while typing in a text field
        // (on macOS the chord would otherwise insert a special character),
        // while the overlay is already open, and on key auto-repeat.
        bindOpenDirectoryHotkey() {
            window.addEventListener('keydown', (e) => {
                if (!Shortcuts.matchesOpenDirectory(e) || e.repeat || UI.overlay) return;
                if (this._isTypingTarget(e.target)) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                this.openDirectory();
            }, true);
        },

        // A media page opens the same overlay as the floating button. Any
        // other page has nothing to save, so it opens in directory mode.
        openDirectory() {
            const browseOnly = this.isSilentMode;
            this.startUI({ isMediaPage: !browseOnly });
            UI.showMenu({ browseOnly }).catch(e => Logger.error('Could not open the directory', e));
        },

        // Closing and carousel keys while the overlay is open.
        bindOverlayKeys() {
            window.addEventListener('keydown', (e) => {
                if (!UI.overlay) return;
                if (e.key === 'Escape') {
                    UI.closeMenu();
                    return;
                }
                if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
                    !e.target.matches('input, textarea, [contenteditable]')) {
                    e.preventDefault();
                    if (e.key === 'ArrowLeft') UI._carouselPrev();
                    else                       UI._carouselNext();
                }
            }, true);
        },

        // Only media pages: the floating button follows the cursor, and
        // Ctrl+S (the browser's own Save shortcut on a media file) opens the
        // overlay instead. Cloud pulls when the tab returns to view are set
        // up by Database.setupForegroundPull().
        bindMediaPageEvents() {
            document.addEventListener('mousemove', (e) => {
                if (UI.overlay) return;
                if (!UI.fabTicking) {
                    window.requestAnimationFrame(() => {
                        UI.updateFABPosition(e.clientX, e.clientY);
                        UI.fabTicking = false;
                    });
                    UI.fabTicking = true;
                }
            });

            window.addEventListener('keydown', (e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    UI.showMenu();
                }
            }, true);
        }
    };

    App.init();

})();
