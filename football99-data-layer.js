(() => {
  'use strict';

  const SUPABASE_URL = 'https://wwfjyatbyozwcupkklir.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_wlt99ysOK2ljRjprhve2wA_gjy92g4c';

  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json'
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function mergeFields(original, changes) {
    const result = clone(original || {});

    for (const [key, value] of Object.entries(changes || {})) {
      if (
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        result[key] &&
        typeof result[key] === 'object' &&
        !Array.isArray(result[key])
      ) {
        result[key] = mergeFields(result[key], value);
      } else {
        result[key] = clone(value);
      }
    }

    return result;
  }

  function normalize(value) {
    return String(value || '')
      .trim()
      .toLocaleLowerCase()
      .replace(/\s+/g, '-');
  }

  function recordId(record, section, teamId = '') {
    if (section === 'teams') {
      return String(record.id || normalize(record.name || record.nameFa));
    }

    if (section === 'players') {
      return String(
        record.id ||
        record.playerId ||
        `${teamId}:${normalize(record.name || record.nameFa || record.fullName)}`
      );
    }

    if (section === 'news') {
      return String(
        record.id ||
        record.url ||
        record.link ||
        `${normalize(record.source)}:${normalize(record.title_fa || record.title)}`
      );
    }

    if (section === 'matches') {
      return String(
        record.id ||
        record.apiId ||
        `${record.date}:${normalize(record.home)}:${normalize(record.away)}`
      );
    }

    return String(record.id || normalize(record.name));
  }

  function applyRecord(record, section, overrides, teamId = '') {
    if (!record || typeof record !== 'object') return record;

    const id = recordId(record, section, teamId);
    const changes = overrides[id];

    return changes
      ? mergeFields(record, changes)
      : record;
  }

  function applyOverrides(data, section, overrides = {}) {
    const result = clone(data);

    if (Array.isArray(result)) {
      return result.map(item =>
        applyRecord(item, section, overrides)
      );
    }

    if (!result || typeof result !== 'object') return result;

    if (section === 'teams' && result.leagues) {
      for (const [slug, league] of Object.entries(result.leagues)) {
        league.teams = (league.teams || []).map(team => {
          const id = String(team.id || `${slug}:${normalize(team.name || team.nameFa)}`);

          const updated = applyRecord(
            team,
            'teams',
            overrides
          );

          updated.players = (updated.players || []).map(player =>
            applyRecord(player, 'players', overrides, id)
          );

          return updated;
        });
      }

      return result;
    }

    if (Array.isArray(result.news)) {
      result.news = applyOverrides(result.news, 'news', overrides);
      return result;
    }

    if (Array.isArray(result.items)) {
      result.items = result.items.map(item =>
        applyRecord(item, section, overrides)
      );
      return result;
    }

    return result;
  }

  async function loadSection(section) {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/site_content?id=eq.${encodeURIComponent(section)}&select=content,manual_overrides`,
      { headers, cache: 'no-store' }
    );

    if (!response.ok) {
      throw new Error(`Supabase ${section}: HTTP ${response.status}`);
    }

    const rows = await response.json();

    if (!rows.length) return null;

    return {
      content: rows[0].content,
      data: applyOverrides(
        rows[0].content,
        section,
        rows[0].manual_overrides || {}
      )
    };
  }

  window.F99DataLayer = Object.freeze({
    loadSection,
    applyOverrides,
    mergeFields
  });
})();
