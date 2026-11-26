/* ==========================================================================
   CF Solved Problemset — Logic, Live Codeforces API & Filtering Engine
   ========================================================================== */

(function () {
  'use strict';

  const CF_API_BASE = 'https://codeforces.com/api';

  // Official Codeforces problemset tags (used as baseline + merged with user's solved tags)
  const OFFICIAL_CF_TAGS = [
    '2-sat', 'binary search', 'bitmasks', 'brute force', 'chinese remainder theorem',
    'combinatorics', 'constructive algorithms', 'data structures', 'dfs and similar',
    'divide and conquer', 'dp', 'dsu', 'expression parsing', 'fft', 'flows', 'games',
    'geometry', 'graph matchings', 'graphs', 'greedy', 'hashing', 'implementation',
    'interactive', 'math', 'matrices', 'meet-in-the-middle', 'number theory',
    'probabilities', 'schedules', 'shortest paths', 'sortings', 'string suffix structures',
    'strings', 'ternary search', 'trees', 'two pointers'
  ];

  // Global in-memory cache for problemset global solvedCount (avoids redundant large fetches)
  let problemStatsCache = null;

  // Application State
  const state = {
    handle: '',
    userInfo: null,
    myHandle: '',
    mySolvedKeys: new Set(),
    mySolvedFilter: 'all', // 'all' | 'unsolved' | 'solved'
    isDemo: false,
    allSolvedProblems: [],
    filteredProblems: [],
    selectedTags: [],
    tagLogic: 'AND', // 'AND' | 'OR'
    minRating: null,
    maxRating: null,
    searchQuery: '',
    sortBy: 'solvedTime', // 'solvedTime' | 'solvedCount' | 'accuracy' | 'rating' | 'attempts' | 'problemId'
    sortDir: 'desc',      // 'asc' | 'desc'
    currentPage: 1,
    perPage: 100,
    settings: {
      showTags: true,
      includeUnrated: true,
      includeGym: true
    }
  };

  // DOM References
  const els = {
    handleForm: document.getElementById('handle-form'),
    handleInput: document.getElementById('handle-input'),
    myHandleInput: document.getElementById('my-handle-input'),
    loadBtn: document.getElementById('load-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    themeIcon: document.getElementById('theme-icon'),
    demoBtn: document.getElementById('demo-btn'),
    exportCsvBtn: document.getElementById('export-csv-btn'),
    statusBanner: document.getElementById('status-banner'),
    userBanner: document.getElementById('user-banner'),
    userAvatarWrap: document.getElementById('user-avatar-wrap'),
    userProfileLink: document.getElementById('user-profile-link'),
    userRankBadge: document.getElementById('user-rank-badge'),
    userRatingMeta: document.getElementById('user-rating-meta'),
    kpiTotalSolved: document.getElementById('kpi-total-solved'),
    kpiAvgAccuracy: document.getElementById('kpi-avg-accuracy'),
    kpiFirstTry: document.getElementById('kpi-first-try'),
    kpiAvgRating: document.getElementById('kpi-avg-rating'),
    kpiMyOverlapWrap: document.getElementById('kpi-my-overlap-wrap'),
    kpiMyOverlap: document.getElementById('kpi-my-overlap'),
    kpiMyOverlapLabel: document.getElementById('kpi-my-overlap-label'),
    searchInput: document.getElementById('search-input'),
    resultCount: document.getElementById('result-count'),
    sortSelect: document.getElementById('sort-select'),
    perPageSelect: document.getElementById('per-page-select'),
    activeFiltersBar: document.getElementById('active-filters-bar'),
    tableSubtitle: document.getElementById('table-subtitle'),
    problemsTbody: document.getElementById('problems-tbody'),
    paginationBar: document.getElementById('pagination-bar'),
    minRating: document.getElementById('min-rating'),
    maxRating: document.getElementById('max-rating'),
    tagSelect: document.getElementById('tag-select'),
    selectedTagsContainer: document.getElementById('selected-tags-container'),
    applyFiltersBtn: document.getElementById('apply-filters-btn'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    mySolvedSelect: document.getElementById('my-solved-select'),
    settingHideMySolved: document.getElementById('setting-hide-my-solved'),
    settingShowTags: document.getElementById('setting-show-tags'),
    settingIncludeUnrated: document.getElementById('setting-include-unrated'),
    settingIncludeGym: document.getElementById('setting-include-gym'),
    statMatched: document.getElementById('stat-matched'),
    statAvgRating: document.getElementById('stat-avg-rating'),
    statAvgAcc: document.getElementById('stat-avg-acc'),
    statFirstTry: document.getElementById('stat-first-try'),
    ratingDistBars: document.getElementById('rating-dist-bars')
  };

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(unixSeconds) {
    if (!unixSeconds) return '—';
    const d = new Date(unixSeconds * 1000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatNumber(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return '—';
    return Number(n).toLocaleString();
  }

  function getRatingColorClass(rating) {
    if (rating === null || rating === undefined) return 'r-gray';
    if (rating < 1200) return 'r-gray';
    if (rating < 1400) return 'r-green';
    if (rating < 1600) return 'r-cyan';
    if (rating < 1900) return 'r-blue';
    if (rating < 2100) return 'r-violet';
    if (rating < 2400) return 'r-orange';
    return 'r-red';
  }

  function getRankClass(rank) {
    const r = (rank || '').toLowerCase();
    if (r.includes('legendary')) return 'rank-legendary';
    if (r.includes('grandmaster')) return 'rank-red';
    if (r.includes('master') && !r.includes('candidate')) return 'rank-orange';
    if (r.includes('candidate')) return 'rank-violet';
    if (r.includes('expert')) return 'rank-blue';
    if (r.includes('specialist')) return 'rank-cyan';
    if (r.includes('pupil')) return 'rank-green';
    return 'rank-gray';
  }

  function renderStyledHandle(handle, rank) {
    const cls = getRankClass(rank);
    const safe = escapeHtml(handle);
    if (cls === 'rank-legendary' && safe.length > 0) {
      return `<span class="rank-legendary"><span class="first-letter">${safe[0]}</span>${safe.slice(1)}</span>`;
    }
    return `<span class="${cls}">${safe}</span>`;
  }

  function showStatus(message, type) {
    els.statusBanner.className = `status-banner ${type || 'info'}`;
    els.statusBanner.innerHTML = message;
    els.statusBanner.classList.remove('hidden');
  }

  function hideStatus() {
    els.statusBanner.classList.add('hidden');
  }

  function getProblemUrl(p) {
    if (!p.contestId) return 'https://codeforces.com/problemset';
    if (p.isGym) {
      return `https://codeforces.com/gym/${p.contestId}/problem/${encodeURIComponent(p.index)}`;
    }
    return `https://codeforces.com/problemset/problem/${p.contestId}/${encodeURIComponent(p.index)}`;
  }

  function getSubmissionUrl(p) {
    if (!p.contestId || !p.firstAcSubmissionId) return getProblemUrl(p);
    if (p.isGym) {
      return `https://codeforces.com/gym/${p.contestId}/submission/${p.firstAcSubmissionId}`;
    }
    return `https://codeforces.com/contest/${p.contestId}/submission/${p.firstAcSubmissionId}`;
  }

  /* ------------------------------------------------------------------------
     Codeforces API Fetch & Aggregation
     ------------------------------------------------------------------------ */

  async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errBody = await res.json();
        if (errBody && errBody.comment) detail = errBody.comment;
      } catch (_) {
        // Ignore JSON parse errors on non-200 responses
      }
      throw new Error(detail);
    }
    const data = await res.json();
    if (data.status !== 'OK') {
      throw new Error(data.comment || 'Codeforces API returned FAILED status');
    }
    return data.result;
  }

  async function ensureProblemStats() {
    if (problemStatsCache) return problemStatsCache;
    try {
      const result = await fetchJson(`${CF_API_BASE}/problemset.problems`);
      const map = new Map();
      const problemsByKey = new Map();
      if (Array.isArray(result.problems)) {
        for (const prob of result.problems) {
          if (prob.contestId !== undefined && prob.index !== undefined) {
            problemsByKey.set(`${prob.contestId}-${prob.index}`, prob);
          }
        }
      }
      if (Array.isArray(result.problemStatistics)) {
        for (const st of result.problemStatistics) {
          if (st.contestId !== undefined && st.index !== undefined) {
            const key = `${st.contestId}-${st.index}`;
            const meta = problemsByKey.get(key);
            map.set(key, {
              solvedCount: typeof st.solvedCount === 'number' ? st.solvedCount : null,
              rating: meta && typeof meta.rating === 'number' ? meta.rating : null,
              tags: meta && Array.isArray(meta.tags) ? meta.tags : null
            });
          }
        }
      }
      problemStatsCache = map;
      return map;
    } catch (_) {
      // Non-fatal: still render user's solved problems even if global stats fail
      return new Map();
    }
  }

  function aggregateSolvedProblems(submissions, statsMap) {
    const grouped = new Map();

    for (const sub of submissions) {
      if (!sub || !sub.problem) continue;
      // Ignore in-flight TESTING submissions
      if (sub.verdict === 'TESTING') continue;

      const prob = sub.problem;
      const hasContest = prob.contestId !== undefined && prob.contestId !== null;
      const key = hasContest
        ? `${prob.contestId}-${prob.index}`
        : `${prob.problemsetName || 'other'}-${prob.index || ''}-${prob.name || ''}`;

      let entry = grouped.get(key);
      if (!entry) {
        const globalInfo = hasContest ? statsMap.get(key) : null;
        const rating =
          typeof prob.rating === 'number'
            ? prob.rating
            : globalInfo && typeof globalInfo.rating === 'number'
              ? globalInfo.rating
              : null;
        const tags =
          Array.isArray(prob.tags) && prob.tags.length > 0
            ? prob.tags
            : globalInfo && Array.isArray(globalInfo.tags)
              ? globalInfo.tags
              : [];

        entry = {
          key,
          contestId: hasContest ? Number(prob.contestId) : null,
          index: prob.index || '',
          code: hasContest ? `${prob.contestId}${prob.index || ''}` : (prob.index || '—'),
          name: prob.name || 'Untitled Problem',
          rating,
          tags,
          isGym: hasContest && Number(prob.contestId) >= 100000,
          solvedCount: globalInfo ? globalInfo.solvedCount : null,
          totalAttempts: 0,
          acceptedCount: 0,
          firstSolvedTime: Infinity,
          lastSolvedTime: 0,
          firstAcSubmissionId: null
        };
        grouped.set(key, entry);
      }

      entry.totalAttempts += 1;

      if (sub.verdict === 'OK') {
        entry.acceptedCount += 1;
        const ts = Number(sub.creationTimeSeconds) || 0;
        if (ts < entry.firstSolvedTime) {
          entry.firstSolvedTime = ts;
          entry.firstAcSubmissionId = sub.id || null;
        }
        if (ts > entry.lastSolvedTime) {
          entry.lastSolvedTime = ts;
        }
      }
    }

    const solvedList = [];
    for (const entry of grouped.values()) {
      if (entry.acceptedCount > 0) {
        entry.accuracy = entry.totalAttempts > 0
          ? (entry.acceptedCount / entry.totalAttempts) * 100
          : 0;
        if (!Number.isFinite(entry.firstSolvedTime)) {
          entry.firstSolvedTime = 0;
        }
        solvedList.push(entry);
      }
    }

    return solvedList;
  }

  function extractSolvedKeys(submissions) {
    const keys = new Set();
    for (const sub of submissions) {
      if (!sub || !sub.problem || sub.verdict !== 'OK') continue;
      const prob = sub.problem;
      const hasContest = prob.contestId !== undefined && prob.contestId !== null;
      const key = hasContest
        ? `${prob.contestId}-${prob.index}`
        : `${prob.problemsetName || 'other'}-${prob.index || ''}-${prob.name || ''}`;
      keys.add(key);
    }
    return keys;
  }

  async function loadUser(handle, myHandleArg) {
    const cleanHandle = (handle || '').trim();
    if (!cleanHandle) return;
    const cleanMyHandle = (myHandleArg !== undefined ? myHandleArg : els.myHandleInput.value || '').trim();

    els.handleInput.value = cleanHandle;
    els.myHandleInput.value = cleanMyHandle;
    els.loadBtn.disabled = true;
    els.loadBtn.textContent = 'Loading...';
    const comparingText = cleanMyHandle
      ? ` and comparing with <strong>${escapeHtml(cleanMyHandle)}</strong>`
      : '';
    showStatus(`Fetching solved problems for <strong>${escapeHtml(cleanHandle)}</strong>${comparingText} from Codeforces API...`, 'info');

    try {
      // Fetch target user info & submissions first
      const requests = [
        fetchJson(`${CF_API_BASE}/user.info?handles=${encodeURIComponent(cleanHandle)}`),
        fetchJson(`${CF_API_BASE}/user.status?handle=${encodeURIComponent(cleanHandle)}`)
      ];
      if (cleanMyHandle) {
        requests.push(fetchJson(`${CF_API_BASE}/user.status?handle=${encodeURIComponent(cleanMyHandle)}`));
      }

      const results = await Promise.all(requests);
      const userInfoArr = results[0];
      const submissions = results[1];
      const mySubmissions = cleanMyHandle ? results[2] : null;

      const statsMap = await ensureProblemStats();
      const solved = aggregateSolvedProblems(submissions, statsMap);

      state.handle = userInfoArr[0].handle;
      state.userInfo = userInfoArr[0];
      state.myHandle = cleanMyHandle;
      state.mySolvedKeys = mySubmissions ? extractSolvedKeys(mySubmissions) : new Set();
      state.isDemo = false;
      state.allSolvedProblems = solved;
      state.currentPage = 1;

      try {
        localStorage.setItem('cf_last_handle', state.handle);
        localStorage.setItem('cf_my_handle', state.myHandle);
      } catch (_) {
        // Ignore storage restrictions
      }

      hideStatus();
      populateTagDropdown();
      renderUserBanner();
      applyFiltersAndSort();
    } catch (err) {
      const msg = err && err.message ? err.message : 'Unable to reach Codeforces API.';
      showStatus(
        `Could not load data: ${escapeHtml(msg)}. Check the handle spelling or try again in a few seconds.`,
        'error'
      );
    } finally {
      els.loadBtn.disabled = false;
      els.loadBtn.textContent = 'Load Solved';
    }
  }

  /* ------------------------------------------------------------------------
     Built-In Demo Dataset (for offline preview or instant testing)
     ------------------------------------------------------------------------ */

  function loadDemoData(reasonText) {
    const demoUser = {
      handle: 'demo_coder',
      rating: 1942,
      maxRating: 2015,
      rank: 'candidate master',
      maxRank: 'candidate master',
      avatar: ''
    };

    const demoProblems = [
      { contestId: 1985, index: 'F', name: 'Final Boss', rating: 1500, tags: ['binary search', 'greedy', 'math'], solvedCount: 18420, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1718125200, firstAcSubmissionId: 265301100 },
      { contestId: 1971, index: 'E', name: 'Find the Car', rating: 1500, tags: ['binary search', 'math', 'sortings'], solvedCount: 21340, totalAttempts: 2, acceptedCount: 1, firstSolvedTime: 1715356800, firstAcSubmissionId: 260411220 },
      { contestId: 1955, index: 'D', name: 'Inaccurate Subsequence Search', rating: 1400, tags: ['data structures', 'two pointers'], solvedCount: 19750, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1712592000, firstAcSubmissionId: 255700401 },
      { contestId: 1915, index: 'F', name: 'Greetings', rating: 1500, tags: ['data structures', 'divide and conquer', 'sortings'], solvedCount: 24910, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1703779200, firstAcSubmissionId: 239312000 },
      { contestId: 1881, index: 'F', name: 'Minimum Maximum Distance', rating: 1700, tags: ['dfs and similar', 'dp', 'graphs', 'shortest paths', 'trees'], solvedCount: 10840, totalAttempts: 3, acceptedCount: 1, firstSolvedTime: 1697126400, firstAcSubmissionId: 227841922 },
      { contestId: 1843, index: 'E', name: 'Tracking Segments', rating: 1600, tags: ['binary search', 'brute force', 'data structures', 'two pointers'], solvedCount: 17650, totalAttempts: 2, acceptedCount: 1, firstSolvedTime: 1687276800, firstAcSubmissionId: 210412345 },
      { contestId: 1829, index: 'G', name: 'Hits Different', rating: 1600, tags: ['data structures', 'dp', 'implementation', 'math'], solvedCount: 16210, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1683388800, firstAcSubmissionId: 204811223 },
      { contestId: 1791, index: 'F', name: 'Range Update Point Query', rating: 1500, tags: ['binary search', 'brute force', 'data structures'], solvedCount: 22980, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1675440000, firstAcSubmissionId: 191922331 },
      { contestId: 1742, index: 'G', name: 'Orray', rating: 1500, tags: ['bitmasks', 'brute force', 'greedy', 'math'], solvedCount: 15430, totalAttempts: 4, acceptedCount: 1, firstSolvedTime: 1665676800, firstAcSubmissionId: 175982201 },
      { contestId: 1676, index: 'H2', name: 'Maximum Crossings (Hard Version)', rating: 1500, tags: ['data structures', 'divide and conquer', 'sortings'], solvedCount: 14120, totalAttempts: 2, acceptedCount: 1, firstSolvedTime: 1652198400, firstAcSubmissionId: 156621004 },
      { contestId: 1611, index: 'F', name: 'ATM and Students', rating: 1800, tags: ['binary search', 'data structures', 'two pointers'], solvedCount: 11290, totalAttempts: 3, acceptedCount: 1, firstSolvedTime: 1637856000, firstAcSubmissionId: 136901122 },
      { contestId: 1551, index: 'C', name: 'Interesting Story', rating: 1500, tags: ['greedy', 'sortings', 'strings'], solvedCount: 18990, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1627056000, firstAcSubmissionId: 123456789 },
      { contestId: 1512, index: 'E', name: 'Permutation by Sum', rating: 1600, tags: ['brute force', 'greedy', 'math'], solvedCount: 13440, totalAttempts: 2, acceptedCount: 1, firstSolvedTime: 1618070400, firstAcSubmissionId: 112567890 },
      { contestId: 1472, index: 'E', name: 'Correct Placement', rating: 1700, tags: ['binary search', 'data structures', 'dp', 'sortings', 'two pointers'], solvedCount: 10910, totalAttempts: 5, acceptedCount: 1, firstSolvedTime: 1609776000, firstAcSubmissionId: 103345612 },
      { contestId: 1399, index: 'D', name: 'Binary String To Subsequences', rating: 1500, tags: ['constructive algorithms', 'data structures', 'greedy', 'implementation'], solvedCount: 21780, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1596643200, firstAcSubmissionId: 89012345 },
      { contestId: 1360, index: 'F', name: 'Spy-string', rating: 1700, tags: ['bitmasks', 'brute force', 'constructive algorithms', 'dp', 'hashing', 'strings'], solvedCount: 13870, totalAttempts: 2, acceptedCount: 1, firstSolvedTime: 1590336000, firstAcSubmissionId: 81234567 },
      { contestId: 1285, index: 'D', name: 'Dr. Evil Underscores', rating: 1900, tags: ['bitmasks', 'divide and conquer', 'dp', 'greedy', 'strings', 'trees'], solvedCount: 12110, totalAttempts: 3, acceptedCount: 1, firstSolvedTime: 1578672000, firstAcSubmissionId: 68543210 },
      { contestId: 1187, index: 'E', name: 'Tree Painting', rating: 2100, tags: ['dfs and similar', 'dp', 'trees'], solvedCount: 11430, totalAttempts: 4, acceptedCount: 1, firstSolvedTime: 1561910400, firstAcSubmissionId: 56321098 },
      { contestId: 455, index: 'A', name: 'Boredom', rating: 1500, tags: ['dp'], solvedCount: 68420, totalAttempts: 2, acceptedCount: 2, firstSolvedTime: 1550160000, firstAcSubmissionId: 49901234 },
      { contestId: 4, index: 'A', name: 'Watermelon', rating: 800, tags: ['brute force', 'math'], solvedCount: 412500, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1546300800, firstAcSubmissionId: 47812345 },
      { contestId: 71, index: 'A', name: 'Way Too Long Words', rating: 800, tags: ['strings'], solvedCount: 365200, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1546387200, firstAcSubmissionId: 47851200 },
      { contestId: 231, index: 'A', name: 'Team', rating: 800, tags: ['brute force', 'greedy'], solvedCount: 348900, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1546473600, firstAcSubmissionId: 47910022 },
      { contestId: 580, index: 'C', name: 'Kefa and Park', rating: 1500, tags: ['dfs and similar', 'graphs', 'trees'], solvedCount: 46120, totalAttempts: 2, acceptedCount: 1, firstSolvedTime: 1554048000, firstAcSubmissionId: 52100987 },
      { contestId: 102951, index: 'A', name: 'Maximum Distance', rating: null, tags: ['brute force', 'geometry'], solvedCount: null, totalAttempts: 1, acceptedCount: 1, firstSolvedTime: 1620000000, firstAcSubmissionId: 115001234 }
    ].map((p) => ({
      ...p,
      key: `${p.contestId}-${p.index}`,
      code: `${p.contestId}${p.index}`,
      isGym: p.contestId >= 100000,
      lastSolvedTime: p.firstSolvedTime,
      accuracy: (p.acceptedCount / p.totalAttempts) * 100
    }));

    state.handle = demoUser.handle;
    state.userInfo = demoUser;
    state.myHandle = 'you_demo';
    state.mySolvedKeys = new Set(['1985-F', '1955-D', '1829-G', '1791-F', '1551-C', '455-A', '4-A', '71-A', '231-A']);
    state.isDemo = true;
    state.allSolvedProblems = demoProblems;
    state.currentPage = 1;

    showStatus(
      reasonText || 'Showing <strong>Sample Demo Dataset</strong> (green highlights show problems solved by <strong>you_demo</strong>). Enter a Target CF handle and optionally Your CF handle above, then click <strong>Load Solved</strong>.',
      'warning'
    );

    populateTagDropdown();
    renderUserBanner();
    applyFiltersAndSort();
  }

  /* ------------------------------------------------------------------------
     Filtering, Sorting & Rendering
     ------------------------------------------------------------------------ */

  function populateTagDropdown() {
    const tagCounts = new Map();
    for (const tag of OFFICIAL_CF_TAGS) {
      tagCounts.set(tag, 0);
    }
    for (const p of state.allSolvedProblems) {
      for (const t of p.tags) {
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
    }

    const sortedTags = Array.from(tagCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]));

    const frag = document.createDocumentFragment();
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = '— Choose a tag —';
    frag.appendChild(defaultOpt);

    for (const [tag, count] of sortedTags) {
      if (state.allSolvedProblems.length > 0 && count === 0) continue;
      const opt = document.createElement('option');
      opt.value = tag;
      opt.textContent = `${tag} (${count})`;
      frag.appendChild(opt);
    }

    els.tagSelect.innerHTML = '';
    els.tagSelect.appendChild(frag);
  }

  function renderUserBanner() {
    const u = state.userInfo;
    if (!u) {
      els.userBanner.classList.add('hidden');
      return;
    }

    els.userBanner.classList.remove('hidden');

    // Avatar
    if (u.avatar && !u.avatar.includes('no-avatar') && !state.isDemo) {
      els.userAvatarWrap.innerHTML = `<img src="${escapeHtml(u.avatar)}" alt="${escapeHtml(u.handle)} avatar" />`;
    } else {
      const initials = (u.handle || 'CF').slice(0, 2).toUpperCase();
      els.userAvatarWrap.innerHTML = `<span class="user-avatar-fallback">${escapeHtml(initials)}</span>`;
    }

    els.userProfileLink.href = state.isDemo
      ? 'https://codeforces.com/problemset'
      : `https://codeforces.com/profile/${encodeURIComponent(u.handle)}`;
    els.userProfileLink.innerHTML = renderStyledHandle(u.handle, u.rank);
    els.userRankBadge.textContent = state.isDemo ? `${u.rank} (Demo)` : (u.rank || 'Unrated');

    const ratingStr = u.rating !== undefined ? `Rating: <strong>${u.rating}</strong>` : 'Unrated';
    const maxStr = u.maxRating !== undefined ? ` (max: ${u.maxRank || ''}, ${u.maxRating})` : '';
    els.userRatingMeta.innerHTML = `${ratingStr}${escapeHtml(maxStr)}`;

    // Overall KPIs across all solved problems
    const total = state.allSolvedProblems.length;
    let sumAcc = 0;
    let firstTryCount = 0;
    let ratedSum = 0;
    let ratedCount = 0;

    for (const p of state.allSolvedProblems) {
      sumAcc += p.accuracy;
      if (p.totalAttempts === p.acceptedCount) firstTryCount += 1;
      if (p.rating !== null) {
        ratedSum += p.rating;
        ratedCount += 1;
      }
    }

    els.kpiTotalSolved.textContent = formatNumber(total);
    els.kpiAvgAccuracy.textContent = total > 0 ? `${(sumAcc / total).toFixed(1)}%` : '0%';
    els.kpiFirstTry.textContent = total > 0 ? `${((firstTryCount / total) * 100).toFixed(1)}%` : '0%';
    els.kpiAvgRating.textContent = ratedCount > 0 ? Math.round(ratedSum / ratedCount) : '—';

    if (state.myHandle) {
      let overlap = 0;
      for (const p of state.allSolvedProblems) {
        if (state.mySolvedKeys.has(p.key)) overlap += 1;
      }
      els.kpiMyOverlapWrap.classList.remove('hidden');
      els.kpiMyOverlap.textContent = `${formatNumber(overlap)} / ${formatNumber(total)}`;
      els.kpiMyOverlapLabel.textContent = `Solved by ${state.myHandle}`;
    } else {
      els.kpiMyOverlapWrap.classList.add('hidden');
    }
  }

  function applyFiltersAndSort() {
    const query = state.searchQuery.trim().toLowerCase();
    const minR = state.minRating;
    const maxR = state.maxRating;
    const hasRatingBounds = minR !== null || maxR !== null;
    const tags = state.selectedTags;
    const logic = state.tagLogic;

    const filtered = state.allSolvedProblems.filter((p) => {
      // Gym toggle
      if (!state.settings.includeGym && p.isGym) return false;

      // My solved status filter (when second handle is loaded)
      if (state.myHandle && state.mySolvedFilter !== 'all') {
        const iSolved = state.mySolvedKeys.has(p.key);
        if (state.mySolvedFilter === 'unsolved' && iSolved) return false;
        if (state.mySolvedFilter === 'solved' && !iSolved) return false;
      }

      // Rating filter
      if (p.rating === null) {
        if (hasRatingBounds) return false;
        if (!state.settings.includeUnrated) return false;
      } else {
        if (minR !== null && p.rating < minR) return false;
        if (maxR !== null && p.rating > maxR) return false;
      }

      // Tag filter (AND / OR)
      if (tags.length > 0) {
        if (logic === 'AND') {
          if (!tags.every((t) => p.tags.includes(t))) return false;
        } else {
          if (!tags.some((t) => p.tags.includes(t))) return false;
        }
      }

      // Search by ID or Name
      if (query) {
        const hay = `${p.code} ${p.name}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }

      return true;
    });

    // Sort
    const dir = state.sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      switch (state.sortBy) {
        case 'solvedTime':
          return (a.firstSolvedTime - b.firstSolvedTime) * dir;
        case 'solvedCount': {
          const av = a.solvedCount;
          const bv = b.solvedCount;
          if (av === null && bv === null) return 0;
          if (av === null) return 1;
          if (bv === null) return -1;
          return (av - bv) * dir;
        }
        case 'accuracy': {
          const diff = (a.accuracy - b.accuracy) * dir;
          if (Math.abs(diff) > 0.0001) return diff;
          // Tie-breaker: fewer total attempts is better when sorting desc
          return (a.totalAttempts - b.totalAttempts) * (dir === -1 ? 1 : -1);
        }
        case 'rating': {
          const av = a.rating;
          const bv = b.rating;
          if (av === null && bv === null) return 0;
          if (av === null) return 1;
          if (bv === null) return -1;
          return (av - bv) * dir;
        }
        case 'attempts':
          return (a.totalAttempts - b.totalAttempts) * dir;
        case 'problemId': {
          const cDiff = ((a.contestId || 0) - (b.contestId || 0)) * dir;
          if (cDiff !== 0) return cDiff;
          return a.index.localeCompare(b.index) * dir;
        }
        default:
          return 0;
      }
    });

    state.filteredProblems = filtered;

    const totalPages = Math.max(1, Math.ceil(filtered.length / state.perPage));
    if (state.currentPage > totalPages) state.currentPage = totalPages;

    els.exportCsvBtn.disabled = filtered.length === 0;

    renderSelectedTags();
    renderActiveFiltersBar();
    renderSortIndicators();
    renderTable();
    renderPagination();
    renderSidebarStats();
  }

  function renderSelectedTags() {
    if (state.selectedTags.length === 0) {
      els.selectedTagsContainer.innerHTML = '';
      return;
    }

    els.selectedTagsContainer.innerHTML = state.selectedTags
      .map(
        (tag) =>
          `<span class="selected-tag-chip">${escapeHtml(tag)} <button type="button" data-remove-tag="${escapeHtml(tag)}" aria-label="Remove ${escapeHtml(tag)}">&times;</button></span>`
      )
      .join('');
  }

  function renderActiveFiltersBar() {
    const pills = [];
    if (state.minRating !== null || state.maxRating !== null) {
      const label = `Rating: ${state.minRating ?? '800'}–${state.maxRating ?? '3500'}`;
      pills.push(
        `<span class="active-filter-pill">${escapeHtml(label)} <button type="button" data-clear="rating" aria-label="Clear rating filter">&times;</button></span>`
      );
    }
    if (state.selectedTags.length > 0) {
      pills.push(
        `<span class="active-filter-pill">Tags (${state.tagLogic}): ${escapeHtml(state.selectedTags.join(', '))} <button type="button" data-clear="tags" aria-label="Clear tags filter">&times;</button></span>`
      );
    }
    if (state.myHandle && state.mySolvedFilter !== 'all') {
      const statusLabel = state.mySolvedFilter === 'unsolved'
        ? `Hiding solved by ${state.myHandle}`
        : `Only solved by ${state.myHandle}`;
      pills.push(
        `<span class="active-filter-pill">${escapeHtml(statusLabel)} <button type="button" data-clear="mySolved" aria-label="Clear my solved filter">&times;</button></span>`
      );
    }
    if (state.searchQuery.trim()) {
      pills.push(
        `<span class="active-filter-pill">Search: "${escapeHtml(state.searchQuery.trim())}" <button type="button" data-clear="search" aria-label="Clear search">&times;</button></span>`
      );
    }

    if (pills.length === 0) {
      els.activeFiltersBar.classList.add('hidden');
      els.activeFiltersBar.innerHTML = '';
    } else {
      els.activeFiltersBar.classList.remove('hidden');
      els.activeFiltersBar.innerHTML = `<span class="quick-label">Active filters:</span> ${pills.join('')}`;
    }
  }

  function renderSortIndicators() {
    const headers = document.querySelectorAll('.cf-table thead th.sortable');
    headers.forEach((th) => {
      const ind = th.querySelector('.sort-indicator');
      if (!ind) return;
      if (th.dataset.sort === state.sortBy) {
        ind.textContent = state.sortDir === 'asc' ? '▲' : '▼';
      } else {
        ind.textContent = '';
      }
    });

    const combo = `${state.sortBy}:${state.sortDir}`;
    if (els.sortSelect.value !== combo) {
      els.sortSelect.value = combo;
    }
  }

  function renderTable() {
    const list = state.filteredProblems;
    const total = list.length;
    els.resultCount.textContent = `${formatNumber(total)} problem${total === 1 ? '' : 's'}`;

    const startIdx = (state.currentPage - 1) * state.perPage;
    const endIdx = Math.min(startIdx + state.perPage, total);
    const pageItems = list.slice(startIdx, endIdx);

    els.tableSubtitle.textContent = total > 0
      ? `Showing ${startIdx + 1}–${endIdx} of ${formatNumber(total)}`
      : 'No matches';

    if (pageItems.length === 0) {
      els.problemsTbody.innerHTML = `
        <tr>
          <td colspan="6" class="empty-cell">
            No solved problems match the current filters. Try widening the rating range or switching tags from AND to OR.
          </td>
        </tr>`;
      return;
    }

    const showTags = state.settings.showTags;
    const rowsHtml = pageItems
      .map((p) => {
        const probUrl = getProblemUrl(p);
        const subUrl = getSubmissionUrl(p);
        const ratingHtml =
          p.rating !== null
            ? `<span class="rating-pill ${getRatingColorClass(p.rating)}">${p.rating}</span>`
            : `<span class="rating-pill r-gray">—</span>`;

        const solvedHtml =
          p.solvedCount !== null
            ? `<span class="solved-count-val" title="Total Codeforces users who solved this">👤 &times;${formatNumber(p.solvedCount)}</span>`
            : `<span class="text-muted">—</span>`;

        const accCls = p.accuracy >= 80 ? 'acc-high' : p.accuracy >= 45 ? 'acc-mid' : 'acc-low';
        const accPct = Math.round(p.accuracy);
        const accHtml = `<span class="acc-pill ${accCls}" title="${p.acceptedCount} accepted out of ${p.totalAttempts} submissions">${accPct}% <span class="acc-ratio">(${p.acceptedCount}/${p.totalAttempts})</span></span>`;

        const tagsHtml =
          showTags && p.tags.length > 0
            ? `<div class="problem-tags-row">${p.tags
                .map(
                  (t) =>
                    `<button type="button" class="tag-link" data-add-tag="${escapeHtml(t)}" title="Filter by tag: ${escapeHtml(t)}">${escapeHtml(t)}</button>`
                )
                .join('')}</div>`
            : '';

        const gymBadge = p.isGym ? `<span class="gym-badge">GYM</span>` : '';
        const solvedByMe = Boolean(state.myHandle && state.mySolvedKeys.has(p.key));
        const rowClass = solvedByMe ? ' class="row-solved-by-me"' : '';
        const titleClass = solvedByMe ? 'problem-title-link solved-by-me-box' : 'problem-title-link';
        const mySolvedBadge = solvedByMe
          ? `<span class="my-solved-tag" title="Also solved by ${escapeHtml(state.myHandle)}">✓ Solved</span>`
          : '';

        return `
          <tr${rowClass}>
            <td class="cell-id">
              <a href="${escapeHtml(probUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.code)}</a>
            </td>
            <td>
              <div class="problem-cell-inner">
                <div class="problem-top-line">
                  <a class="${titleClass}" href="${escapeHtml(probUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.name)}</a>
                  ${mySolvedBadge}
                  ${gymBadge}
                </div>
                ${tagsHtml}
              </div>
            </td>
            <td class="cell-rating">${ratingHtml}</td>
            <td class="cell-solved">${solvedHtml}</td>
            <td class="cell-acc">${accHtml}</td>
            <td class="cell-date">
              <a class="sub-date-link" href="${escapeHtml(subUrl)}" target="_blank" rel="noopener noreferrer" title="View first accepted submission on Codeforces">${formatDate(p.firstSolvedTime)}</a>
            </td>
          </tr>`;
      })
      .join('');

    els.problemsTbody.innerHTML = rowsHtml;
  }

  function renderPagination() {
    const total = state.filteredProblems.length;
    const totalPages = Math.max(1, Math.ceil(total / state.perPage));

    if (totalPages <= 1) {
      els.paginationBar.innerHTML = '';
      return;
    }

    const curr = state.currentPage;
    const buttons = [];

    buttons.push(`<button type="button" class="page-btn" data-page="${curr - 1}" ${curr === 1 ? 'disabled' : ''}>← Prev</button>`);

    const pagesToShow = new Set([1, totalPages, curr - 1, curr, curr + 1, curr - 2, curr + 2]);
    const sortedPages = Array.from(pagesToShow)
      .filter((p) => p >= 1 && p <= totalPages)
      .sort((a, b) => a - b);

    let prevP = 0;
    for (const p of sortedPages) {
      if (p - prevP > 1) {
        buttons.push(`<span class="quick-label">…</span>`);
      }
      buttons.push(`<button type="button" class="page-btn ${p === curr ? 'active' : ''}" data-page="${p}">${p}</button>`);
      prevP = p;
    }

    buttons.push(`<button type="button" class="page-btn" data-page="${curr + 1}" ${curr === totalPages ? 'disabled' : ''}>Next →</button>`);

    els.paginationBar.innerHTML = buttons.join('');
  }

  function renderSidebarStats() {
    const list = state.filteredProblems;
    const n = list.length;
    els.statMatched.textContent = formatNumber(n);

    if (n === 0) {
      els.statAvgRating.textContent = '—';
      els.statAvgAcc.textContent = '—';
      els.statFirstTry.textContent = '—';
      els.ratingDistBars.innerHTML = '<span class="quick-label">No matching problems.</span>';
      return;
    }

    let ratedSum = 0;
    let ratedCnt = 0;
    let accSum = 0;
    let firstTry = 0;
    const buckets = new Map();

    for (const p of list) {
      accSum += p.accuracy;
      if (p.totalAttempts === p.acceptedCount) firstTry += 1;
      if (p.rating !== null) {
        ratedSum += p.rating;
        ratedCnt += 1;
        const b = Math.floor(p.rating / 200) * 200;
        buckets.set(b, (buckets.get(b) || 0) + 1);
      }
    }

    els.statAvgRating.textContent = ratedCnt > 0 ? Math.round(ratedSum / ratedCnt) : '—';
    els.statAvgAcc.textContent = `${(accSum / n).toFixed(1)}%`;
    els.statFirstTry.textContent = `${((firstTry / n) * 100).toFixed(0)}%`;

    if (buckets.size === 0) {
      els.ratingDistBars.innerHTML = '<span class="quick-label">Only unrated problems in filter.</span>';
      return;
    }

    const sortedBuckets = Array.from(buckets.entries()).sort((a, b) => a[0] - b[0]);
    const maxCount = Math.max(...sortedBuckets.map(([, c]) => c));

    els.ratingDistBars.innerHTML = sortedBuckets
      .map(([rating, count]) => {
        const pct = Math.max(4, Math.round((count / maxCount) * 100));
        return `
          <div class="dist-row">
            <span class="dist-label">${rating}+</span>
            <div class="dist-track"><div class="dist-fill" style="width:${pct}%"></div></div>
            <span class="dist-count">${count}</span>
          </div>`;
      })
      .join('');
  }

  /* ------------------------------------------------------------------------
     CSV Export
     ------------------------------------------------------------------------ */

  function exportFilteredCsv() {
    if (state.filteredProblems.length === 0) return;
    const headers = ['Problem ID', 'Name', 'Rating', 'Global Solved Count', 'Accuracy (%)', 'AC / Attempts', 'First Solved Date', 'Solved By Me', 'Tags', 'Problem URL'];
    const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const lines = [headers.map(csvEscape).join(',')];
    for (const p of state.filteredProblems) {
      lines.push(
        [
          p.code,
          p.name,
          p.rating ?? 'Unrated',
          p.solvedCount ?? '',
          p.accuracy.toFixed(1),
          `${p.acceptedCount}/${p.totalAttempts}`,
          formatDate(p.firstSolvedTime),
          state.myHandle ? (state.mySolvedKeys.has(p.key) ? 'Yes' : 'No') : '',
          p.tags.join('; '),
          getProblemUrl(p)
        ]
          .map(csvEscape)
          .join(',')
      );
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.handle || 'cf'}_solved_problems.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ------------------------------------------------------------------------
     Event Listeners
     ------------------------------------------------------------------------ */

  function syncInputsToStateAndApply() {
    const minVal = els.minRating.value.trim();
    const maxVal = els.maxRating.value.trim();
    state.minRating = minVal !== '' ? Number(minVal) : null;
    state.maxRating = maxVal !== '' ? Number(maxVal) : null;
    const checkedLogic = document.querySelector('input[name="tag-logic"]:checked');
    state.tagLogic = checkedLogic ? checkedLogic.value : 'AND';
    state.currentPage = 1;
    applyFiltersAndSort();
  }

  function addTagFilter(tag) {
    if (!tag || state.selectedTags.includes(tag)) return;
    state.selectedTags.push(tag);
    state.currentPage = 1;
    applyFiltersAndSort();
  }

  function removeTagFilter(tag) {
    state.selectedTags = state.selectedTags.filter((t) => t !== tag);
    state.currentPage = 1;
    applyFiltersAndSort();
  }

  function bindEvents() {
    // Handle submission
    els.handleForm.addEventListener('submit', (e) => {
      e.preventDefault();
      loadUser(els.handleInput.value, els.myHandleInput.value);
    });

    // Quick handle chips
    document.querySelectorAll('.quick-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadUser(btn.dataset.handle, els.myHandleInput.value);
      });
    });

    // My solved filter dropdown & Settings checkbox (kept in sync)
    els.mySolvedSelect.addEventListener('change', (e) => {
      state.mySolvedFilter = e.target.value;
      els.settingHideMySolved.checked = state.mySolvedFilter === 'unsolved';
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    els.settingHideMySolved.addEventListener('change', (e) => {
      state.mySolvedFilter = e.target.checked ? 'unsolved' : 'all';
      els.mySolvedSelect.value = state.mySolvedFilter;
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    // Demo & CSV
    els.demoBtn.addEventListener('click', () => loadDemoData());
    els.exportCsvBtn.addEventListener('click', exportFilteredCsv);

    // Theme toggle
    els.themeToggle.addEventListener('click', () => {
      const isDark = document.body.classList.toggle('dark-mode');
      els.themeIcon.textContent = isDark ? '☀️' : '🌙';
      try {
        localStorage.setItem('cf_theme', isDark ? 'dark' : 'light');
      } catch (_) {}
    });

    // Search
    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    // Sort select
    els.sortSelect.addEventListener('change', (e) => {
      const [field, dir] = e.target.value.split(':');
      state.sortBy = field;
      state.sortDir = dir;
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    // Clickable table column headers
    document.querySelectorAll('.cf-table thead th.sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const field = th.dataset.sort;
        if (state.sortBy === field) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortBy = field;
          state.sortDir = field === 'problemId' || field === 'solvedCount' || field === 'accuracy' || field === 'solvedTime' ? 'desc' : 'asc';
        }
        state.currentPage = 1;
        applyFiltersAndSort();
      });
    });

    // Per page
    els.perPageSelect.addEventListener('change', (e) => {
      state.perPage = Number(e.target.value) || 100;
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    // Tag dropdown
    els.tagSelect.addEventListener('change', (e) => {
      if (e.target.value) {
        addTagFilter(e.target.value);
        e.target.value = '';
      }
    });

    // Remove tag chip
    els.selectedTagsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-remove-tag]');
      if (btn) removeTagFilter(btn.dataset.removeTag);
    });

    // Tag click inside table
    els.problemsTbody.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-add-tag]');
      if (btn) addTagFilter(btn.dataset.addTag);
    });

    // Tag AND/OR radio
    document.querySelectorAll('input[name="tag-logic"]').forEach((radio) => {
      radio.addEventListener('change', syncInputsToStateAndApply);
    });

    // Rating presets
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        els.minRating.value = btn.dataset.min;
        els.maxRating.value = btn.dataset.max;
        syncInputsToStateAndApply();
      });
    });

    // Apply & Reset filters
    els.applyFiltersBtn.addEventListener('click', syncInputsToStateAndApply);
    els.minRating.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') syncInputsToStateAndApply();
    });
    els.maxRating.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') syncInputsToStateAndApply();
    });

    els.resetFiltersBtn.addEventListener('click', () => {
      els.minRating.value = '';
      els.maxRating.value = '';
      els.searchInput.value = '';
      state.minRating = null;
      state.maxRating = null;
      state.searchQuery = '';
      state.selectedTags = [];
      state.tagLogic = 'AND';
      state.mySolvedFilter = 'all';
      els.mySolvedSelect.value = 'all';
      els.settingHideMySolved.checked = false;
      const andRadio = document.querySelector('input[name="tag-logic"][value="AND"]');
      if (andRadio) andRadio.checked = true;
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    // Active filter bar quick clear
    els.activeFiltersBar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-clear]');
      if (!btn) return;
      const what = btn.dataset.clear;
      if (what === 'rating') {
        els.minRating.value = '';
        els.maxRating.value = '';
        state.minRating = null;
        state.maxRating = null;
      } else if (what === 'tags') {
        state.selectedTags = [];
      } else if (what === 'mySolved') {
        state.mySolvedFilter = 'all';
        els.mySolvedSelect.value = 'all';
        els.settingHideMySolved.checked = false;
      } else if (what === 'search') {
        els.searchInput.value = '';
        state.searchQuery = '';
      }
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    // Settings checkboxes
    els.settingShowTags.addEventListener('change', (e) => {
      state.settings.showTags = e.target.checked;
      renderTable();
    });

    els.settingIncludeUnrated.addEventListener('change', (e) => {
      state.settings.includeUnrated = e.target.checked;
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    els.settingIncludeGym.addEventListener('change', (e) => {
      state.settings.includeGym = e.target.checked;
      state.currentPage = 1;
      applyFiltersAndSort();
    });

    // Pagination clicks
    els.paginationBar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-page]');
      if (!btn || btn.disabled) return;
      state.currentPage = Number(btn.dataset.page);
      renderTable();
      renderPagination();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */

  function init() {
    // Restore saved theme
    try {
      if (localStorage.getItem('cf_theme') === 'dark') {
        document.body.classList.add('dark-mode');
        els.themeIcon.textContent = '☀️';
      }
    } catch (_) {}

    bindEvents();

    // Support ?handle=dominater069&me=tourist URL parameters for shareable GitHub Pages links
    const params = new URLSearchParams(window.location.search);
    const urlHandle = params.get('handle');
    const urlMe = params.get('me');
    let savedHandle = null;
    let savedMe = '';
    try {
      savedHandle = localStorage.getItem('cf_last_handle');
      savedMe = localStorage.getItem('cf_my_handle') || '';
    } catch (_) {}

    if (urlHandle) {
      loadUser(urlHandle, urlMe !== null ? urlMe : savedMe);
    } else if (savedHandle) {
      loadUser(savedHandle, savedMe);
    } else {
      // Open immediately usable with sample dataset; user can click any handle or enter theirs
      loadDemoData();
    }
  }

  init();
})();
