window.NafeaAPI = (() => {
  function cleanBase(url) {
    let u = (url || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'http://' + u;
    return u.replace(/\/+$/, '');
  }

  async function loadXtream(pl) {
    const base = cleanBase(pl.host);
    const u = encodeURIComponent(pl.username);
    const p = encodeURIComponent(pl.password);
    const api = `${base}/player_api.php?username=${u}&password=${p}`;

    const authRes = await fetch(api);
    const auth = await authRes.json();
    if (!auth || !auth.user_info || auth.user_info.auth === 0) {
      throw new Error('Invalid Xtream credentials');
    }

    const getJson = (action) => fetch(`${api}&action=${action}`).then(r => r.json()).catch(() => []);
    const [liveCats, liveList, vodCats, vodList, serCats, serList] = await Promise.all([
      getJson('get_live_categories'),
      getJson('get_live_streams'),
      getJson('get_vod_categories'),
      getJson('get_vod_streams'),
      getJson('get_series_categories'),
      getJson('get_series')
    ]);

    const mapCats = (arr) => {
      const m = {};
      (Array.isArray(arr) ? arr : []).forEach(c => m[String(c.category_id)] = c.category_name);
      return m;
    };

    const lMap = mapCats(liveCats);
    const vMap = mapCats(vodCats);
    const sMap = mapCats(serCats);

    return {
      live: (Array.isArray(liveList) ? liveList : []).map(ch => ({
        id: `live_${ch.stream_id}`, streamId: ch.stream_id, type: 'live',
        name: ch.name || 'Channel', logo: ch.stream_icon || '',
        categoryId: String(ch.category_id || 'uncat'),
        categoryName: lMap[String(ch.category_id)] || 'General', sourceType: 'xtream'
      })),
      movies: (Array.isArray(vodList) ? vodList : []).map(m => ({
        id: `vod_${m.stream_id}`, streamId: m.stream_id, type: 'movies',
        name: m.name || 'Movie', logo: m.stream_icon || '',
        containerExt: m.container_extension || 'mp4',
        categoryId: String(m.category_id || 'uncat'),
        categoryName: vMap[String(m.category_id)] || 'Movies', sourceType: 'xtream'
      })),
      series: (Array.isArray(serList) ? serList : []).map(s => ({
        id: `series_${s.series_id}`, seriesId: s.series_id, type: 'series',
        name: s.name || 'Series', logo: s.cover || '', plot: s.plot || '',
        categoryId: String(s.category_id || 'uncat'),
        categoryName: sMap[String(s.category_id)] || 'Series', sourceType: 'xtream'
      })),
      categories: {
        live: Array.isArray(liveCats) ? liveCats : [],
        movies: Array.isArray(vodCats) ? vodCats : [],
        series: Array.isArray(serCats) ? serCats : []
      }
    };
  }

  async function getSeriesInfo(pl, seriesId) {
    const base = cleanBase(pl.host);
    const u = encodeURIComponent(pl.username);
    const p = encodeURIComponent(pl.password);
    const res = await fetch(`${base}/player_api.php?username=${u}&password=${p}&action=get_series_info&series_id=${seriesId}`);
    return await res.json();
  }

  async function loadM3U(pl) {
    const res = await fetch(pl.url);
    const text = await res.text();
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const live = [], movies = [], series = [];
    const sets = { live: new Set(), movies: new Set(), series: new Set() };
    let meta = null, idx = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (line.startsWith('#EXTINF:')) {
        const logo = (line.match(/tvg-logo="([^"]*)"/i) || [])[1] || '';
        const grp = ((line.match(/group-title="([^"]*)"/i) || [])[1] || 'General').trim() || 'General';
        const comma = line.lastIndexOf(',');
        const name = comma !== -1 ? line.slice(comma + 1).trim() : `Channel ${idx + 1}`;
        meta = { name, logo, categoryName: grp };
      } else if (!line.startsWith('#')) {
        idx++;
        const m = meta || { name: `Stream ${idx}`, logo: '', categoryName: 'General' };
        const low = line.toLowerCase();
        const grpLow = m.categoryName.toLowerCase();
        let type = 'live';
        if (low.includes('/series/') || /series|مسلسل|s\d{2}e\d{2}/i.test(m.name) || /series|مسلسل/i.test(grpLow)) type = 'series';
        else if (low.includes('/movie/') || /\.(mp4|mkv|avi|mov)(\?|$)/i.test(low) || /movie|vod|افلام|أفلام/i.test(grpLow)) type = 'movies';

        const item = {
          id: `m3u_${idx}_${type}`, type: type === 'series' ? 'episode' : type,
          name: m.name, logo: m.logo, categoryId: m.categoryName,
          categoryName: m.categoryName, directUrl: line, sourceType: 'm3u'
        };
        if (type === 'movies') { movies.push(item); sets.movies.add(m.categoryName); }
        else if (type === 'series') { series.push(item); sets.series.add(m.categoryName); }
        else { live.push(item); sets.live.add(m.categoryName); }
        meta = null;
      }
    }

    const toCats = (s) => Array.from(s).map(n => ({ category_id: n, category_name: n }));
    return { live, movies, series, categories: { live: toCats(sets.live), movies: toCats(sets.movies), series: toCats(sets.series) } };
  }

  function buildUrl(item, pl, settings) {
    if (item.directUrl) return item.directUrl;
    const base = cleanBase(pl.host);
    const u = encodeURIComponent(pl.username);
    const p = encodeURIComponent(pl.password);
    if (item.type === 'live') {
      const ext = settings.liveFormat === 'ts' ? 'ts' : 'm3u8';
      return `${base}/live/${u}/${p}/${item.streamId}.${ext}`;
    }
    if (item.type === 'movies') {
      const ext = settings.vodFormat !== 'auto' ? settings.vodFormat : (item.containerExt || 'mp4');
      return `${base}/movie/${u}/${p}/${item.streamId}.${ext}`;
    }
    if (item.type === 'episode') {
      const ext = settings.vodFormat !== 'auto' ? settings.vodFormat : (item.containerExt || 'mp4');
      return `${base}/series/${u}/${p}/${item.streamId}.${ext}`;
    }
    return '';
  }

  return { loadXtream, getSeriesInfo, loadM3U, buildUrl };
})();
