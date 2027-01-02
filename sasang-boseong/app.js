/* ============================================================================
   사상권 보성회 · 실시간 공유 웹앱 (2027-01-02)
   - 설치 없이 링크로 바로 사용 · PIN(2027) 잠금 · Supabase 실시간 공유 화이트보드
   - PIN 잠금 해제 후에만 Supabase 에서 연락처(전화번호)를 불러옵니다.
   - 공개 HTML/JS 에는 개인 휴대폰 번호가 한 개도 들어 있지 않습니다.
   ============================================================================ */
(function () {
'use strict';

/* ---------------- 0. 저장소·공통 도우미 ---------------- */
var LS = window.localStorage, SS = window.sessionStorage, PFX = 'bw_';
function lsGet(k, d) { try { var v = LS.getItem(PFX + k); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { LS.setItem(PFX + k, v); } catch (e) {} }
function lsDel(k) { try { LS.removeItem(PFX + k); } catch (e) {} }
function jget(k, d) { var v = lsGet(k, null); if (v == null) return d; try { var o = JSON.parse(v); return o == null ? d : o; } catch (e) { return d; } }
function jset(k, v) { lsSet(k, JSON.stringify(v)); }
function ssGet(k, d) { try { var v = SS.getItem(PFX + k); return v == null ? d : v; } catch (e) { return d; } }
function ssSet(k, v) { try { SS.setItem(PFX + k, v); } catch (e) {} }
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
  });
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function keyOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function dateOf(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function todayKey() {
  if (window.__BW_TODAY__) return window.__BW_TODAY__;
  var m = /[?&]d=(\d{4}-\d{2}-\d{2})/.exec(location.search || '');
  if (m) return m[1];
  return keyOf(new Date());
}
function addDays(k, n) { var d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); }
function dowOf(k) { return dateOf(k).getDay(); }
function fmtDateKR(k) { var d = dateOf(k); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ')'; }
function fmtDateShort(k) { var d = dateOf(k); return (d.getMonth() + 1) + '.' + d.getDate() + ' (' + WD[d.getDay()] + ')'; }
function fmtDateDot(k) { var d = dateOf(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ')'; }
function sameName(a, b) { return String(a || '').replace(/\s/g, '') === String(b || '').replace(/\s/g, '') && String(b || '').trim() !== ''; }
function digits(s) { return String(s || '').replace(/[^0-9+]/g, ''); }
function fmtPhone(v) {
  var d = String(v || '').replace(/[^0-9]/g, '');
  if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  return String(v || '').trim();
}
function enc(s) { return encodeURIComponent(String(s == null ? '' : s)); }
var toastTimer = null;
function toast(msg) {
  var t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
}
function showCopyFallback(text, okMsg) {
  state.sheet = { type: 'copy', text: text, msg: okMsg || '' };
  renderSheet(); $('sheet').hidden = false; document.body.classList.add('locked');
  var ca = $('copyArea'); if (ca) { try { ca.focus(); ca.select(); } catch (e) {} }
}
function copyText(text, okMsg) {
  var s = String(text == null ? '' : text);
  if (!s) { toast('복사할 내용이 없습니다'); return; }
  function fallback() { showCopyFallback(s, okMsg); }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(s).then(function () { toast(okMsg || '복사했습니다'); }, fallback);
    } else fallback();
  } catch (e) { fallback(); }
}

/* ---------------- 1. 기준 자료 ---------------- */
var WD = ['일', '월', '화', '수', '목', '금', '토'];
var SB_URL = 'https://fhyclytxwuvjnguurtry.supabase.co';
var SB_KEY = 'sb_publishable_t8R_MhRRjDkc_rMzM3k4DA_rIhBHFHF';
var PIN_HASH = '0aad8d30ab0820f9b07030f2320cce065f8ee39fc034ff4400485e1982c90a8e';
var VAPID_PUBLIC_KEY = 'BIVjQIf2GGBdC5ZO4tqmsJAxQB08wt12diWeYQOrC1K6HQOwKPN-3-F-D-CCG8pjAJo3x9GiVoznTZaOgW0WpgE';
var PUSH_FN = SB_URL + '/functions/v1/send-push-boseong';
var FEED_URL = 'https://synapse-123.github.io/argocdtestk/sasang-boseong-feed/feed.json';

var SLOTS = {
  weekday: { label: '평일', full: '평일 (19:30~23:00)', time: '19:30~23:00' },
  day: { label: '주간', full: '주간', time: '' },
  night: { label: '야간', full: '야간', time: '' }
};
var SLOT_KEYS = ['weekday', 'day', 'night'];
var WEEKDAY_SLOTS = ['weekday'];
var WEEKEND_SLOTS = ['day', 'night'];
var CHECK_ITEMS = [
  { id: 'card_in', label: '카드키 수령' },
  { id: 'card_out', label: '카드키 우편함 반납' },
  { id: 'door', label: '1층 주차장문 열쇠로 잠금 (버튼 X)' },
  { id: 'window', label: '3층 중강당 앞 좌측 창문 닫힘' },
  { id: 'lights', label: '냉난방 · 조명 소등' }
];
var KEYROOMS = ['대강당', '중강당', '소강당', '사자후실', '서원실', '승리실', '평화실', '행복실', '응접실', '회의실'];
var REP_TYPES = { 'in': '출근 보고', 'out': '퇴실·마감 보고', issue: '특이사항 보고', handover: '교대·인계 요청' };
var CTC_GROUPS = {
  1: '그룹1 · 중앙·전국 보고선',
  2: '그룹2 · 위원회·각부 보고선',
  3: '그룹3 · 부산4방면·사상권 보고선',
  9: '회관 비상 연락 (사무직원 · 권반장)'
};
var MEMBERS2026 = (window.BW_DATA && window.BW_DATA.members) || [];
var SEED_SHIFTS = (window.BW_DATA && window.BW_DATA.seedShifts) || [];
var NOTE_STATUS = { before: '읽기 전', during: '연찬 중', done: '완료' };

/* 자료실 연찬 항목 — 누르면 연찬 노트 시트가 열립니다 (질문만 주고 글은 직접 쓰도록) */
var STUDY_ITEMS = [
  { id: 'libStory', key: 'story', title: '4단계 스토리 — 왜 보성회인가', sum: '엄호에서 출발해 기원과 대화로 나를 단련하고 세계광포의 반석을 놓는 4단계 이야기입니다.', q: ['① 왜 보성회를 해야 하는가 — 오늘 나에게 가장 와닿은 문장은?', '② 엄호의 세 가지 사명(세심한 점검 · 친절한 응대 · 동지를 향한 마음) 중 오늘 더 새겨야 할 것은?', '③ 근무를 통해 나의 어떤 점을 단련할 것인가?', '④ 세계광포로 이어지는 나의 한 걸음은 무엇인가?'] },
  { id: 'fiveCard', key: 'five', title: '영원의 5지침', sum: '신념 · 노력 · 인내 · 보은 · 승리의 사람 — 엄호부원회에서 함께 낭독하는 보성회의 영원한 지침입니다.', q: ['다섯 지침 중 오늘 내가 새겨야 할 하나는 무엇인가?', '최근 그 지침을 실천했던 순간은 언제였나?', '이번 주 근무에서 어떻게 살릴 것인가?'] },
  { id: 'libMag2026', key: 'mag2026', title: '보성회 매거진 6 · 8 · 12월호 핵심', sum: '2026년 6 · 8 · 12월호의 기치 · 도전과제 · 2027년 테마와 이달의 미션을 정리한 자료입니다.', q: ['2027년 테마를 내 말로 한 문장으로 적어 보자.', '12월호 이달의 미션(창제 · 활동 · 연찬) 중 나의 도전 과제는?', '이번 주 우호 대화 · 희망 절복 대상은 누구인가?'] },
  { id: 'libAssign', key: 'assign', title: '제14기 선발공문 · 활동 강조사항 1~6', sum: '2027년 신시대 제14기 보성회 선발공문과 「보성회 활동 시 강조할 사항들」 1~6입니다.', q: ['선발공문에서 나에게 주어진 사명은 무엇인가?', '강조사항 1~6 중 지금 가장 실천이 필요한 항목은?', '「도전 50가지 기원문」에 오늘 꼭 넣을 제목은?'] },
  { id: 'libEomho', key: 'eomho', title: '「신·인간혁명」 제24권 〈엄호〉 1~53', sum: '소설 「신·인간혁명」 제24권 〈엄호〉 1~53장 요약입니다.', q: ['오늘 읽은 장에서 밑줄 긋고 싶은 구절은?', '엄호의 현장에서 나의 자세는 어떤가?', '실천으로 옮길 한 가지는?'] },
  { id: 'libTrain', key: 'train', title: '제주연수 소감문 · 엄호부원회', sum: '보성회 제주연수 소감문과 엄호부원회 자료입니다.', q: ['연수에서 다짐했던 것은 무엇인가?', '지금까지 지켜온 것과 다시 세울 것은?', '다짐을 함께 나눌 동지는 누구인가?'] },
  { id: 'libCeremony', key: 'ceremony', title: '1월 엄호부원회 식순', sum: '1월 엄호부원회 식순 자료입니다.', q: ['오늘 부원회에서 나눌 나의 체험은?', '함께 기원할 대상은 누구인가?', '부원회 후 바로 실천할 한 가지는?'] },
  { id: 'libMag', key: 'mag', title: '보성회 매거진 1 · 2 · 4월호 핵심', sum: '2026년 1 · 2 · 4월호 보성회 매거진 핵심 정리입니다.', q: ['가장 기억에 남는 문장은?', '지금의 나에게 필요한 도전은?', '한 주 동안 실천할 한 가지는?'] },
  { id: 'libTeach', key: 'teach', title: '기초교학 · 연찬 자료', sum: '기초교학 · 연찬 자료 요약입니다.', q: ['새로 알게 된 교학은?', '생활에서 어떻게 실천할 것인가?', '함께 나눌 사람은 누구인가?'] },
  { id: 'libCriteria', key: 'criteria', title: '사상권 절복기준과 재입회 안내', sum: '사상권 절복기준과 재입회 안내 자료입니다.', q: ['절복 · 재입회 안내에서 챙겨야 할 점은?', '주변에 안내가 필요한 사람은?'] },
  { id: 'libOX', key: 'ox', title: '기초교학 OX 퀴즈 10문항', sum: '[5월_슬기로운 불법철학Ⅱ] 기초교학 OX 퀴즈 10문항입니다.', q: ['틀린 문항의 해설에서 새로 알게 된 점은?', '오늘 실천에 옮길 교학은?'] },
  { id: 'libAudio', key: 'audio', title: '보성회가 「영예의 보성회」', sum: '매거진 2월호에 소개된 한국SGI 보성회가 음원입니다.', q: ['보성회가를 들으며 떠오른 다짐은?', '가장 기억할 가사는?'] },
  { id: 'libAbout', key: 'about', title: '보성회 소개', sum: '신시대 제13기 보성회 소개와 스승 지침입니다.', q: ['스승 지침 중 마음에 새길 문장은?', '보성회의 자긍심을 어디서 느끼는가?'] },
  { id: 'libStudy', key: 'today', title: '오늘의 보성회 연찬 (교학 한 구절)', sum: '오늘의 교학 한 구절과 연찬 완료 기록입니다.', q: ['오늘 구절에서 밑줄 긋고 싶은 곳은?', '나의 연찬은?', '실천 다짐 한 가지는?'] }
];
var STUDY_BY_ID = {};
STUDY_ITEMS.forEach(function (it) { STUDY_BY_ID[it.id] = it; });

/* ---------------- 2. 상태 ---------------- */
var DB = { shifts: {}, avail: {}, swaps: [], members: [], contacts: [], notes: {} };
var MODE = 'local';       /* 'live' = Supabase 실시간 연결됨 / 'local' = 이 기기에만 저장 */
var LAST_SYNC = '';
var PENDING = [];
var pollTimer = null;
var feedCache = null;
var state = {
  tab: ssGet('tab', 'today'),
  chkDate: ssGet('chk_date', todayKey()),
  viewY: 0, viewM: 0,
  myName: lsGet('my_name', ''),
  sheet: null,
  hoSig: '',
  confirmDel: null,
  unlocked: false
};
var rep = null;
var oxState = { order: null, idx: 0, answers: [] };
var pollBusy = false;

/* ---------------- 3. 날짜·근무 칸 도우미 ---------------- */
function isWeekend(k) { var w = dowOf(k); return w === 0 || w === 6; }
function slotsFor(k) { return isWeekend(k) ? WEEKEND_SLOTS : WEEKDAY_SLOTS; }
function defaultSlot(k) {
  var s = slotsFor(k);
  if (s.length === 1) return s[0];
  return (new Date().getHours() < 15 && k === todayKey()) ? 'day' : 'day';
}
function shiftRow(k, slot) { return DB.shifts[k + '|' + slot] || null; }
function entries(k, slot) {
  var r = shiftRow(k, slot);
  return (r && Array.isArray(r.names)) ? r.names : [];
}
function namesOnly(k, slot) { return entries(k, slot).map(function (e) { return e.n; }); }
function namesOfDay(k) {
  var out = [];
  slotsFor(k).forEach(function (sl) { namesOnly(k, sl).forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); }); });
  return out;
}
function dateMemo(k) {
  var out = '';
  slotsFor(k).forEach(function (sl) { var r = shiftRow(k, sl); if (r && r.memo && !out) out = r.memo; });
  return out;
}
function allShiftsFlat() {
  var keys = Object.keys(DB.shifts).sort();
  return keys.map(function (k) { return DB.shifts[k]; });
}

/* ---------------- 4. 데이터 초기화 / 저장 ---------------- */
function seedShifts() {
  var s = {};
  SEED_SHIFTS.forEach(function (r) { s[r.date + '|' + r.slot] = { date: r.date, slot: r.slot, names: r.names.map(function (x) { return { n: x.n, q: x.q || '' }; }), memo: '', updated_by: '화이트보드 사진' }; });
  return s;
}
function initLocalDB() {
  var s = jget('shifts', null);
  if (!s || typeof s !== 'object' || !Object.keys(s).length) { s = seedShifts(); jset('shifts', s); }
  DB.shifts = s;
  var av = jget('avail', {}); DB.avail = (av && typeof av === 'object') ? av : {};
  var sw = jget('swaps', []); DB.swaps = Array.isArray(sw) ? sw : [];
  var nt = jget('notes', {}); DB.notes = (nt && typeof nt === 'object') ? nt : {};
  DB.members = MEMBERS2026.map(function (m) { return { name: m.n, role: m.r, org: m.d, phone: '' }; });
  DB.contacts = [];
  var p = jget('pending', []); PENDING = Array.isArray(p) ? p : [];
}
function persistLocal() {
  jset('shifts', DB.shifts); jset('avail', DB.avail); jset('swaps', DB.swaps); jset('notes', DB.notes); jset('pending', PENDING);
}
function queuePending(table, row, onConflict) {
  PENDING.push({ table: table, row: row, onConflict: onConflict || '', ts: Date.now() });
  persistLocal();
}

/* ---------------- 5. Supabase REST ---------------- */
function sbHeaders(extra) {
  var h = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };
  if (extra) for (var k in extra) h[k] = extra[k];
  return h;
}
function sbReq(method, path, body, prefer) {
  var h = sbHeaders(prefer ? { Prefer: prefer } : null);
  return fetch(SB_URL + '/rest/v1/' + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok) {
          var err = new Error((j && (j.message || j.error_description || j.msg)) || ('HTTP ' + r.status));
          err.status = r.status; err.code = j && j.code; throw err;
        }
        return j;
      });
    });
}
function normNames(names) {
  var arr = names;
  if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch (e) { arr = []; } }
  if (!Array.isArray(arr)) return [];
  return arr.map(function (x) {
    if (typeof x === 'string') return { n: x, q: '' };
    if (x && x.n) return { n: String(x.n), q: x.q ? String(x.q) : '' };
    if (x && x.name) return { n: String(x.name), q: x.q ? String(x.q) : '' };
    return null;
  }).filter(Boolean);
}
function rowsToShifts(rows) {
  var m = {};
  (rows || []).forEach(function (r) {
    var nm = normNames(r.names);
    if (!nm.length && !r.memo) return;
    m[r.date + '|' + r.slot] = { date: r.date, slot: r.slot, names: nm, memo: r.memo || '', updated_by: r.updated_by || '', updated_at: r.updated_at || '' };
  });
  return m;
}
function rowsToAvail(rows) {
  var m = {};
  (rows || []).forEach(function (r) { if (r && r.member && r.date && (r.status === 'ok' || r.status === 'no')) m[r.member + '|' + r.date] = r.status; });
  return m;
}
function rowsToNotes(rows) {
  var m = {};
  (rows || []).forEach(function (r) {
    if (!r || !r.item_key) return;
    m[r.item_key + '|' + (r.author || '')] = { item_key: r.item_key, author: r.author || '', item_title: r.item_title || '', underline: r.underline || '', reflection: r.reflection || '', practice: r.practice || '', status: r.status || 'before', updated_at: r.updated_at || '' };
  });
  return m;
}

function fetchAll(opts) {
  var quiet = opts && opts.quiet;
  return Promise.all([
    sbReq('GET', 'boseong_shifts?select=date,slot,names,memo,updated_by,updated_at'),
    sbReq('GET', 'boseong_availability?select=member,date,status'),
    sbReq('GET', 'boseong_swap_requests?select=*&order=created_at.desc'),
    sbReq('GET', 'boseong_members?select=*&order=sort.asc'),
    sbReq('GET', 'boseong_contacts?select=*&order=sort.asc'),
    sbReq('GET', 'boseong_study_notes?select=*')
  ]).then(function (res) {
    var sigBefore = dbSig();
    MODE = 'live';
    DB.shifts = rowsToShifts(res[0]);
    if (!Object.keys(DB.shifts).length) DB.shifts = seedShifts(); /* SQL 직후 시드는 있지만 비었을 때만 로컬 시드 유지 */
    DB.avail = rowsToAvail(res[1]);
    DB.swaps = Array.isArray(res[2]) ? res[2] : [];
    DB.members = (res[3] && res[3].length) ? res[3].map(function (m) { return { name: m.name, role: m.role || '', org: m.org || '', phone: m.phone || '', note: m.note || '', sort: m.sort || 0 }; }) : DB.members;
    DB.contacts = Array.isArray(res[4]) ? res[4] : [];
    DB.notes = rowsToNotes(res[5]);
    LAST_SYNC = new Date().toTimeString().slice(0, 8);
    persistLocal();
    var sigAfter = dbSig();
    if (!quiet) renderSyncBadge();
    if (sigBefore !== sigAfter || !quiet) { renderSyncBadge(); renderCurrentTab(); }
    return true;
  }).catch(function (e) {
    if (MODE === 'live') {
      LAST_SYNC = '';
      renderSyncBadge(e);
    }
    return false;
  });
}
function dbSig() {
  try {
    return JSON.stringify([DB.shifts, DB.avail, DB.swaps.map(function (s) { return [s.id, s.status]; }), DB.members.length, DB.contacts.length, DB.notes]);
  } catch (e) { return ''; }
}
function detectLive() {
  return sbReq('GET', 'boseong_shifts?select=date&limit=1').then(function () { return true; }).catch(function () { return false; });
}
function refreshFromServer(quiet) {
  if (pollBusy) return Promise.resolve(false);
  pollBusy = true;
  return fetchAll({ quiet: quiet }).then(function (ok) {
    pollBusy = false;
    if (ok) flushPending();
    if (!ok) renderSyncBadge();
    return ok;
  });
}
function flushPending() {
  if (!PENDING.length || MODE !== 'live') return;
  var item = PENDING[0];
  var pr;
  if (item.op === 'delete') pr = sbReq('DELETE', item.path);
  else pr = sbReq('POST', item.table + (item.onConflict ? ('?on_conflict=' + item.onConflict) : ''), item.row, 'resolution=merge-duplicates,return=minimal');
  pr.then(function () { PENDING.shift(); persistLocal(); if (PENDING.length) flushPending(); })
    .catch(function () { /* 다음 주기에 다시 */ });
}
function liveWrite(pr, queueItem, okMsg) {
  if (MODE !== 'live') return Promise.resolve(false);
  return pr.then(function () { if (okMsg) toast(okMsg); return true; })
    .catch(function (e) {
      if (queueItem) queuePending(queueItem.table, queueItem.row, queueItem.onConflict);
      toast('실시간 저장이 지연됐습니다 — 잠시 후 자동으로 다시 저장됩니다');
      return false;
    });
}

/* ---------------- 6. 쓰기 동작 ---------------- */
function writeShift(date, slot, names, memo) {
  var key = date + '|' + slot;
  var row = { date: date, slot: slot, names: names, memo: memo == null ? ((shiftRow(date, slot) || {}).memo || '') : memo, updated_by: state.myName || '', updated_at: new Date().toISOString() };
  if (names.length || row.memo) DB.shifts[key] = row; else delete DB.shifts[key];
  persistLocal();
  if (MODE === 'live') {
    if (names.length || row.memo) liveWrite(sbReq('POST', 'boseong_shifts?on_conflict=date,slot', row, 'resolution=merge-duplicates,return=minimal'), { table: 'boseong_shifts', row: row, onConflict: 'date,slot' });
    else liveWrite(sbReq('DELETE', 'boseong_shifts?date=eq.' + date + '&slot=eq.' + slot), { op: 'delete', path: 'boseong_shifts?date=eq.' + date + '&slot=eq.' + slot });
  }
  afterChange();
}
function writeDateMemo(date, memo) {
  var slots = slotsFor(date);
  slots.forEach(function (slot) {
    var r = shiftRow(date, slot);
    if (r || memo) writeShift(date, slot, r ? r.names : [], memo);
  });
}
function setAvail(member, date, status) {
  var key = member + '|' + date;
  if (status === 'ok' || status === 'no') DB.avail[key] = status; else delete DB.avail[key];
  persistLocal();
  if (MODE === 'live') {
    if (status === 'ok' || status === 'no') {
      var row = { member: member, date: date, status: status, updated_at: new Date().toISOString() };
      liveWrite(sbReq('POST', 'boseong_availability?on_conflict=member,date', row, 'resolution=merge-duplicates,return=minimal'), { table: 'boseong_availability', row: row, onConflict: 'member,date' });
    } else {
      liveWrite(sbReq('DELETE', 'boseong_availability?member=eq.' + enc(member) + '&date=eq.' + date), { op: 'delete', path: 'boseong_availability?member=eq.' + enc(member) + '&date=eq.' + date });
    }
  }
  afterChange();
}
function cycleAvail(member, date) {
  var cur = DB.avail[member + '|' + date] || '';
  var next = cur === '' ? 'ok' : (cur === 'ok' ? 'no' : '');
  setAvail(member, date, next || null);
  return next;
}
function availFor(date) {
  var out = [];
  Object.keys(DB.avail).forEach(function (key) {
    var i = key.lastIndexOf('|'); if (i < 0) return;
    var m = key.slice(0, i), d = key.slice(i + 1);
    if (d === date) out.push({ name: m, status: DB.avail[key] });
  });
  out.sort(function (a, b) {
    if (a.status !== b.status) return a.status === 'ok' ? -1 : 1;
    return a.name.localeCompare(b.name, 'ko');
  });
  return out;
}
function addSwap(date, slot, requester, names, message) {
  var row = { date: date, slot: slot || '', requester: requester || '', names: names || [], message: message || '', status: 'open', created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  if (MODE === 'live') {
    return sbReq('POST', 'boseong_swap_requests', row, 'return=minimal')
      .then(function () { return refreshFromServer(false); })
      .catch(function () { queuePending('boseong_swap_requests', row, ''); toast('요청은 접수됐지만 전송이 지연됐습니다 — 잠시 후 자동 반영됩니다'); });
  }
  row.id = 'l' + Date.now();
  DB.swaps.unshift(row); persistLocal(); afterChange();
  return Promise.resolve();
}
function finishSwap(id) {
  var it = null; DB.swaps.forEach(function (s) { if (String(s.id) === String(id)) it = s; });
  if (!it) return;
  if (String(id).charAt(0) === 'l') { it.status = 'done'; persistLocal(); afterChange(); return; }
  it.status = 'done'; persistLocal(); afterChange();
  liveWrite(sbReq('PATCH', 'boseong_swap_requests?id=eq.' + enc(id), { status: 'done', updated_at: new Date().toISOString() }, 'return=minimal'), null);
}
function deleteSwap(id) {
  DB.swaps = DB.swaps.filter(function (s) { return String(s.id) !== String(id); });
  persistLocal(); afterChange();
  if (MODE === 'live' && String(id).charAt(0) !== 'l') liveWrite(sbReq('DELETE', 'boseong_swap_requests?id=eq.' + enc(id)), { op: 'delete', path: 'boseong_swap_requests?id=eq.' + enc(id) });
}
function saveNote(itemKey, author, fields) {
  var key = itemKey + '|' + (author || '');
  var row = { item_key: itemKey, author: author || '', item_title: fields.item_title || '', underline: fields.underline || '', reflection: fields.reflection || '', practice: fields.practice || '', status: fields.status || 'before', updated_at: new Date().toISOString() };
  DB.notes[key] = row; persistLocal();
  if (MODE === 'live') liveWrite(sbReq('POST', 'boseong_study_notes?on_conflict=item_key,author', row, 'resolution=merge-duplicates,return=minimal'), { table: 'boseong_study_notes', row: row, onConflict: 'item_key,author' }, '연찬 노트를 저장했습니다');
  else toast('연찬 노트를 이 기기에 저장했습니다');
  return row;
}
function memberByName(name) {
  for (var i = 0; i < DB.members.length; i++) if (sameName(DB.members[i].name, name)) return DB.members[i];
  return null;
}
function memberPhone(name) { var m = memberByName(name); return (m && m.phone) ? m.phone : ''; }
function contactPhone(nameOrRole) { /* 연락처(신체제·회관 비상)에서 이름으로 찾기 */ return ''; }

/* ---------------- 7. 탭·렌더 공통 ---------------- */
function afterChange() {
  renderSyncBadge();
  renderCurrentTab();
}
function renderCurrentTab() {
  if (state.tab === 'today') renderToday();
  else if (state.tab === 'roster') renderRoster();
  else if (state.tab === 'report') renderReport();
  else if (state.tab === 'library') renderLibrary();
}
function showTab(t, silent) {
  if (['today', 'roster', 'report', 'library'].indexOf(t) < 0) t = 'today';
  state.tab = t; ssSet('tab', t);
  var panels = document.querySelectorAll('.panel');
  for (var i = 0; i < panels.length; i++) panels[i].hidden = panels[i].id !== 'panel-' + t;
  var tabs = document.querySelectorAll('.tab');
  for (var j = 0; j < tabs.length; j++) {
    var on = tabs[j].getAttribute('data-tab') === t;
    tabs[j].classList.toggle('on', on);
    tabs[j].setAttribute('aria-selected', on ? 'true' : 'false');
  }
  if (!silent) renderCurrentTab();
  try { window.scrollTo(0, 0); } catch (e) {}
}
function renderSyncBadge(err) {
  var el = $('syncBadge'); if (!el) return;
  el.classList.remove('live', 'wait');
  if (MODE === 'live' && !err) {
    el.classList.add('live');
    el.textContent = '● 실시간 동기화 중' + (LAST_SYNC ? ' · ' + LAST_SYNC : '');
  } else if (MODE === 'live' && err) {
    el.classList.add('wait');
    el.textContent = '● 연결이 흔들림 — 다시 연결 중';
  } else {
    el.classList.add('wait');
    el.textContent = '실시간 DB 연결 대기 (SQL 1회 적용 필요)';
  }
}

/* ---------------- 8. 탭 1 · 오늘·점검 ---------------- */
function renderToday() {
  renderHero();
  renderHandover();
  renderQuote();
  renderChecklist();
  renderMemo();
  renderFeed();
}
function renderHero() {
  var k = todayKey();
  if ($('heroDate')) $('heroDate').textContent = fmtDateKR(k);
  var d = dateOf(k);
  var rows = '';
  var any = false;
  slotsFor(k).forEach(function (sl) {
    var es = entries(k, sl);
    if (es.length) any = true;
    var flag = es.some(function (e) { return e.q; });
    rows += '<div class="h-duty-i"><span class="tag">' + SLOTS[sl].label + '</span><b>' + (es.length ? esc(es.map(function (e) { return e.n; }).join(', ')) : '아직 미정') + '</b>'
      + (flag ? ' <span class="wb-q">확인 필요</span>' : '')
      + (SLOTS[sl].time ? '<span class="h-duty-s">' + esc(SLOTS[sl].time) + '</span>' : '') + '</div>';
  });
  if ($('heroBig')) $('heroBig').textContent = any ? '오늘의 보성회 근무' : '오늘은 아직 근무자가 없습니다';
  if ($('heroSub')) $('heroSub').textContent = d.getDay() === 0 ? '일요일 — 다음 2일(월·화) 담당자에게 연락하는 날' : fmtDateShort(k).replace(/[()]/g, '').trim() + ' 근무';
  if ($('heroDuty')) $('heroDuty').innerHTML = rows + '<button type="button" class="h-duty-b" data-act="openDay" data-date="' + k + '">근무표에서 오늘 바꾸기</button>';
}
function handoverText() {
  var today = todayKey();
  var from = state.myName || '보성회 근무자';
  var L = [];
  L.push('안녕하세요, 사상권 보성회입니다.');
  L.push('오늘(' + fmtDateShort(today) + ') 근무자 ' + from + '입니다.');
  L.push('');
  [addDays(today, 1), addDays(today, 2)].forEach(function (k) {
    var parts = [];
    slotsFor(k).forEach(function (sl) {
      var ns = namesOnly(k, sl);
      if (ns.length) parts.push(SLOTS[sl].label + ' ' + ns.join(', '));
    });
    L.push('· ' + fmtDateKR(k) + ' — ' + (parts.length ? parts.join(' / ') : '아직 미정'));
  });
  L.push('');
  L.push('회관 점검 상태: 이상 무');
  L.push('인수인계드릴 사항: ');
  L.push('편한 시간에 연락 부탁드립니다. 감사합니다.');
  return L.join('\n');
}
function nextTwoPhones() {
  var today = todayKey(), out = [];
  [addDays(today, 1), addDays(today, 2)].forEach(function (k) {
    slotsFor(k).forEach(function (sl) { entries(k, sl).forEach(function (e) { var p = memberPhone(e.n); if (p && out.indexOf(p) < 0) out.push(p); }); });
  });
  return out;
}
function renderHandover() {
  var card = $('handoverCard'); if (!card) return;
  var today = todayKey(), d = dateOf(today), isSun = d.getDay() === 0;
  card.classList.toggle('sun', isSun);
  var days = [addDays(today, 1), addDays(today, 2)];
  var sig = JSON.stringify(days.map(function (k) { return [k, slotsFor(k).map(function (sl) { return entries(k, sl).map(function (e) { return e.n; }); })]; }));
  if ($('handoverTag')) $('handoverTag').textContent = isSun ? '오늘은 일요일' : '다음 2일';
  if ($('handoverHint')) $('handoverHint').textContent = isSun
    ? '오늘은 일요일입니다. 보통 일요일 담당자가 이틀 담당자(월·화)에게 문자하거나 전화로 인계합니다.'
    : '보통 일요일 담당자가 이틀 담당자(월·화)에게 문자·전화로 인계합니다. 오늘도 내일·모레 근무자에게 바로 연락할 수 있습니다.';
  var html = '';
  days.forEach(function (k, idx) {
    var dd = dateOf(k);
    var tag = idx === 0 ? '내일' : '모레';
    var extra = dd.getDay() === 1 ? ' <span class="tag">월요일</span>' : (dd.getDay() === 2 ? ' <span class="tag">화요일</span>' : '');
    html += '<div class="ho-day"><div class="ho-day-t">' + esc(fmtDateShort(k)) + ' <span class="tag warn">' + tag + '</span>' + extra + '</div><div class="ho-rows">';
    slotsFor(k).forEach(function (sl) {
      var es = entries(k, sl);
      if (!es.length) {
        html += '<div class="ho-row"><span class="ho-slot">' + SLOTS[sl].label + '</span><span class="ho-empty">아직 미정</span><button type="button" class="btn fill sm" data-act="openDay" data-date="' + k + '">가능한 사람 찾기</button></div>';
        return;
      }
      es.forEach(function (e, ei) {
        var ph = memberPhone(e.n);
        html += '<div class="ho-row"><span class="ho-slot">' + (ei === 0 ? SLOTS[sl].label : '') + '</span><span class="ho-name">' + esc(e.n) + (e.q ? '<small>' + esc(e.q) + '</small>' : '') + '</span>';
        if (ph) html += '<span class="ho-btns"><a class="btn fill sm ho-tel" href="tel:' + digits(ph) + '" aria-label="' + esc(e.n) + ' 전화">📞</a><a class="btn key sm ho-sms" data-phone="' + esc(ph) + '" href="#" aria-label="' + esc(e.n) + ' 문자">💬 문자</a></span>';
        else html += '<span class="ho-empty">연락처 없음</span>';
        html += '</div>';
      });
    });
    html += '</div></div>';
  });
  if ($('handoverDays')) $('handoverDays').innerHTML = html;
  /* 문구: 다음 2일 근무가 바뀌면 새로 만들고, 사용자가 쓰는 중이면 건드리지 않는다 */
  var ta = $('handoverMsg');
  if (ta && (sig !== state.hoSig) && document.activeElement !== ta) {
    state.hoSig = sig;
    ta.value = handoverText();
  }
  updateHandoverLinks();
  if ($('handoverNote')) {
    if (MODE === 'live') $('handoverNote').textContent = nextTwoPhones().length ? '📞💬 번호는 실시간 DB에서 불러온 연락처입니다.' : '다음 2일 근무자 중 연락처가 있는 사람이 아직 없습니다. (2026 왕성회 명단에 번호가 있는 분만 연결됩니다)';
    else $('handoverNote').textContent = '실시간 DB 연결 전에는 전화번호가 표시되지 않습니다. 「실시간 연결 안내」를 눌러 SQL을 한 번 적용해 주세요. 지금은 문구 복사로 보내실 수 있습니다.';
  }
}
function updateHandoverLinks() {
  var ta = $('handoverMsg'); var msg = ta ? ta.value : '';
  var links = document.querySelectorAll('#handoverDays a.ho-sms');
  for (var i = 0; i < links.length; i++) {
    var ph = links[i].getAttribute('data-phone');
    if (ph) links[i].setAttribute('href', 'sms:' + digits(ph) + '?body=' + enc(msg));
  }
  var main = $('handoverSms');
  if (main) {
    var phones = nextTwoPhones();
    if (phones.length) {
      main.setAttribute('href', 'sms:' + phones.map(digits).join(',') + '?body=' + enc(msg));
      main.classList.remove('off');
    } else {
      main.setAttribute('href', '#');
      main.classList.add('off');
    }
  }
}
function renderQuote() {
  var tk = todayKey();
  var n = Math.floor(dateOf(tk).getTime() / 86400000);
  var len = (typeof QUOTES !== 'undefined' && QUOTES.length) ? QUOTES.length : 0;
  if (!len) return;
  var qi = ((n % len) + len) % len;
  var q = QUOTES[qi];
  if ($('quoteIdx')) $('quoteIdx').textContent = (qi + 1) + ' / ' + len;
  if ($('quoteText')) $('quoteText').textContent = q.t;
  if ($('quoteSrc')) $('quoteSrc').textContent = q.s || '';
  if ($('libQuoteText')) $('libQuoteText').textContent = q.t;
  if ($('libQuoteSrc')) $('libQuoteSrc').textContent = q.s || '';
  var on = studyOn(tk);
  if ($('studyBtn')) $('studyBtn').textContent = on ? '오늘 연찬 완료 ✓' : '오늘 연찬 완료';
  if ($('libStudyBtn')) $('libStudyBtn').textContent = on ? '오늘 연찬 완료 ✓' : '오늘 연찬 완료';
  var txt = '이번 달 연찬 ' + studyCountMonth() + '일 · 오늘 ' + (on ? '완료 ✓' : '아직');
  if ($('studyStat')) $('studyStat').textContent = txt;
  if ($('libStudyStat')) $('libStudyStat').textContent = txt;
}
function studyOn(k) { return lsGet('study_' + k, '') === '1'; }
function studyCountMonth() {
  var ym = todayKey().slice(0, 7), c = 0;
  try { for (var i = 0; i < LS.length; i++) { var key = LS.key(i); if (key && key.indexOf(PFX + 'study_' + ym) === 0 && LS.getItem(key) === '1') c++; } } catch (e) {}
  return c;
}
function toggleStudy() {
  var k = todayKey();
  if (studyOn(k)) lsDel('study_' + k); else lsSet('study_' + k, '1');
  renderQuote();
  toast(studyOn(k) ? '오늘 연찬 완료로 표시했습니다' : '오늘 연찬 완료 표시를 해제했습니다');
}
function chkGet(k, id) { return lsGet('chk_' + k + '_' + id, '') === '1'; }
function chkSet(k, id, on) { if (on) lsSet('chk_' + k + '_' + id, '1'); else lsDel('chk_' + k + '_' + id); }
function chkCount(k) { var n = 0; CHECK_ITEMS.forEach(function (c) { if (chkGet(k, c.id)) n++; }); return n; }
function renderChecklist() {
  var k = state.chkDate;
  if ($('chkDate') && $('chkDate').value !== k) $('chkDate').value = k;
  var boxes = document.querySelectorAll('#chkList input[data-chk]');
  for (var i = 0; i < boxes.length; i++) boxes[i].checked = chkGet(k, boxes[i].getAttribute('data-chk'));
  if ($('chkMemo') && document.activeElement !== $('chkMemo')) $('chkMemo').value = lsGet('chk_' + k + '_memo', '');
  if ($('chkProgress')) $('chkProgress').textContent = chkCount(k) + ' / ' + CHECK_ITEMS.length + ' 완료';
  if ($('chkResetConfirm')) $('chkResetConfirm').hidden = true;
  if ($('chkResetBtn')) $('chkResetBtn').hidden = false;
  renderPatrol(); renderJournal();
}
function doResetChk() {
  var k = state.chkDate;
  CHECK_ITEMS.forEach(function (c) { lsDel('chk_' + k + '_' + c.id); });
  lsDel('chk_' + k + '_memo');
  renderChecklist(); renderReport();
  toast('이 날짜의 체크와 메모를 초기화했습니다');
}
function patrolGet(k, id) { return lsGet('patrol_' + k + '_' + id, '') === '1'; }
function patrolSet(k, id, on) { if (on) lsSet('patrol_' + k + '_' + id, '1'); else lsDel('patrol_' + k + '_' + id); }
function patrolCount(k) { var n = 0; PATROL.forEach(function (p) { if (patrolGet(k, p.id)) n++; }); return n; }
function renderPatrol() {
  var k = state.chkDate;
  var h = '';
  PATROL.forEach(function (p) {
    var on = patrolGet(k, p.id);
    h += '<label class="patrol-row"><input class="chk" type="checkbox" data-patrol="' + p.id + '"' + (on ? ' checked' : '') + '>'
      + '<span class="patrol-num">' + p.n + '</span>'
      + '<span class="patrol-txt"><b>' + esc(p.t) + '</b>' + esc(p.p) + '<span>' + esc(p.r) + '</span></span></label>';
  });
  if ($('patrolList')) $('patrolList').innerHTML = h;
  var c = patrolCount(k);
  if ($('patrolCnt')) $('patrolCnt').textContent = c + ' / ' + PATROL.length;
  if ($('patrolProg')) $('patrolProg').textContent = fmtDateKR(k) + ' 순찰 체크 ' + c + ' / ' + PATROL.length;
  if ($('patrolDateTxt')) $('patrolDateTxt').textContent = fmtDateShort(k);
  if ($('patrolResetConfirm')) $('patrolResetConfirm').hidden = true;
  if ($('patrolResetBtn')) $('patrolResetBtn').hidden = false;
}
function doPatrolReset() {
  var k = state.chkDate;
  PATROL.forEach(function (p) { lsDel('patrol_' + k + '_' + p.id); });
  [1, 2].forEach(function (id) { lsDel('patrol_' + k + '_' + id); });
  renderPatrol();
  toast('순찰 체크를 초기화했습니다');
}
function keyGet(k, room) { return lsGet('sa_' + k + '_key_' + room, ''); }
function keySet(k, room, v) { if (v) lsSet('sa_' + k + '_key_' + room, v); else lsDel('sa_' + k + '_key_' + room); }
function renderJournal() {
  var k = state.chkDate;
  var h = '';
  KEYROOMS.forEach(function (r) {
    var v = keyGet(k, r);
    h += '<div class="key-item"><span>' + r + '</span><div class="key-seg">'
      + '<button type="button" class="key-btn' + (v === 'y' ? ' on' : '') + '" data-act="setKey" data-room="' + r + '" data-v="y" aria-label="' + r + ' 열쇠 있음">유</button>'
      + '<button type="button" class="key-btn' + (v === 'n' ? ' on' : '') + '" data-act="setKey" data-room="' + r + '" data-v="n" aria-label="' + r + ' 열쇠 없음">무</button>'
      + '</div></div>';
  });
  if ($('keyGrid')) $('keyGrid').innerHTML = h;
  if ($('saDateTxt')) $('saDateTxt').textContent = fmtDateShort(k);
  if ($('saEvent') && document.activeElement !== $('saEvent')) $('saEvent').value = lsGet('sa_' + k + '_event', '');
  if ($('saNote') && document.activeElement !== $('saNote')) $('saNote').value = lsGet('sa_' + k + '_note', '');
}
function renderMemo() {
  if ($('hallMemo') && document.activeElement !== $('hallMemo')) $('hallMemo').value = lsGet('hallmemo_' + state.chkDate, '');
}

/* ---------------- 9. 최신 자료(feed.json) ---------------- */
function safeUrl(u) { var s = String(u || '').trim(); return /^https?:\/\//i.test(s) ? s : ''; }
function loadFeed() {
  return fetch(FEED_URL + '?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (j) { if (j && typeof j === 'object') { feedCache = j; jset('feed', j); renderFeed(); } })
    .catch(function () {
      var c = jget('feed', null);
      if (!c) { try { c = JSON.parse(LS.getItem('boseong_live_feed') || 'null'); } catch (e) { c = null; } }
      if (c) { feedCache = c; renderFeed(); }
    });
}
function feedData() { if (!feedCache) feedCache = jget('feed', null); return feedCache; }
function renderFeed() {
  var f = feedData();
  var hasDaily = !!(f && f.daily && (f.daily.title || f.daily.url));
  var items = (f && Array.isArray(f.items)) ? f.items.filter(function (x) { return x && (x.title || x.url); }) : [];
  var upd = f && f.updated_at ? String(f.updated_at) : '';
  var dEl = $('liveDaily'), iEl = $('liveDailyItems'), mEl = $('liveDailyMeta');
  if (dEl) {
    if (hasDaily) {
      var d = f.daily, du = safeUrl(d.url);
      dEl.innerHTML = '<div class="live-daily"><div class="live-src">오늘의 나날이 다달이</div><div class="live-daily-t">' + esc(d.title || '') + '</div>'
        + '<div class="live-meta">' + (d.date ? '<span>' + esc(d.date) + '</span>' : '') + (du ? '<a href="' + esc(du) + '" target="_blank" rel="noopener">원문 보기 ↗</a>' : '') + '</div></div>';
    } else {
      dEl.innerHTML = '<div class="live-daily"><div class="live-src">오늘의 나날이 다달이</div><div class="live-daily-t">오늘의 지침이 아직 들어오지 않았습니다.</div><p class="hint" style="margin:6px 0 0">매일 아침 07:30에 한국SGI·화광신문 최신 자료가 자동으로 채워집니다.</p></div>';
    }
  }
  if (iEl) {
    if (items.length) {
      var ih = '<div class="live-list">';
      items.slice(0, 2).forEach(function (it) { ih += feedItemHTML(it); });
      iEl.innerHTML = ih + '</div>';
    } else iEl.innerHTML = '';
  }
  if (mEl) {
    var bits = [];
    if (upd) bits.push('갱신 기준일 ' + esc(upd));
    if (items.length) bits.push('최신 자료 ' + items.length + '건');
    mEl.innerHTML = bits.join(' · ');
  }
  var fb = $('libFeedBody'), fd = $('libFeedDaily'), fm = $('libFeedMeta'), fh = $('libFeedHint');
  if (fm) fm.innerHTML = '<span>갱신 기준일: <b>' + esc(upd || '아직 갱신 전') + '</b></span>' + (items.length ? '<span>· 최신 자료 ' + items.length + '건</span>' : '');
  if (fd) {
    if (hasDaily) {
      var d2 = f.daily, du2 = safeUrl(d2.url);
      fd.innerHTML = '<div class="live-daily" style="margin-top:8px"><div class="live-src">오늘의 나날이 다달이</div><div class="live-daily-t">' + esc(d2.title || '') + '</div>'
        + '<div class="live-meta">' + (d2.date ? '<span>' + esc(d2.date) + '</span>' : '') + (du2 ? '<a href="' + esc(du2) + '" target="_blank" rel="noopener">원문 보기 ↗</a>' : '') + '</div></div>';
    } else fd.innerHTML = '';
  }
  if (fb) {
    if (items.length) fb.innerHTML = items.map(feedItemHTML).join('');
    else fb.innerHTML = '<div class="live-daily"><div class="live-daily-t" style="font-size:14.5px">아직 받은 최신 자료가 없습니다.</div><p class="hint" style="margin:6px 0 0">매일 아침 07:30에 한국SGI·화광신문 최신 자료가 이 자리에 자동으로 올라옵니다.</p></div>';
  }
  if (fh) fh.textContent = '항목을 누르면 한국SGI·화광신문 원문으로 이동합니다. 매일 오전 7시 30분 자동 갱신.';
}
function feedItemHTML(it) {
  var u = safeUrl(it.url);
  var inner = '<span class="live-src">' + esc(it.source || '한국SGI') + (it.date ? ' · ' + esc(it.date) : '') + '</span>'
    + '<span class="live-t">' + esc(it.title || '') + (u ? ' <span class="arrow">↗</span>' : '') + '</span>'
    + (it.summary ? '<span class="live-sum">' + esc(it.summary) + '</span>' : '');
  return u ? '<a class="live-item" href="' + esc(u) + '" target="_blank" rel="noopener">' + inner + '</a>' : '<div class="live-item">' + inner + '</div>';
}

/* ---------------- 10. 탭 2 · 근무표 (실시간 화이트보드) ---------------- */
function renderRoster() {
  renderBoard(); renderMyAvail(); renderSwaps(); renderMemberList(); renderPushStatus();
}
function renderBoard() {
  var y = state.viewY, m = state.viewM;
  if ($('boardTitle')) $('boardTitle').textContent = y + '년 ' + (m + 1) + '월 · 왕성회 근무표';
  var first = new Date(y, m, 1).getDay();
  var dim = new Date(y, m + 1, 0).getDate();
  var openSwaps = {};
  DB.swaps.forEach(function (s) { if (s.status !== 'done' && s.date) openSwaps[s.date.slice(0, 10)] = 1; });
  var html = '', b, d;
  for (b = 0; b < first; b++) html += '<div class="wb-cell blank" aria-hidden="true"></div>';
  var my = state.myName;
  for (d = 1; d <= dim; d++) {
    var k = y + '-' + pad2(m + 1) + '-' + pad2(d), dow = new Date(y, m, d).getDay();
    var cls = 'wb-cell' + (dow === 0 ? ' sun' : '') + (dow === 6 ? ' sat' : '') + (k === todayKey() ? ' today' : '');
    if (my) {
      var hit = false;
      namesOfDay(k).forEach(function (n) { if (sameName(n, my)) hit = true; });
      if (hit) cls += ' mine';
    }
    html += '<button type="button" class="' + cls + '" data-act="openDay" data-date="' + k + '" aria-label="' + esc(fmtDateKR(k)) + ' 근무표 편집">';
    html += '<span class="wb-n">' + d + '</span>';
    if (openSwaps[k]) html += '<span class="wb-swap" title="대체 요청">🔄</span>';
    slotsFor(k).forEach(function (sl) {
      var es = entries(k, sl);
      var rowCls = sl;
      var lab = SLOTS[sl].label;
      if (!es.length) html += '<span class="wb-row ' + rowCls + ' empty"><i>' + lab + '</i><b>—</b></span>';
      else html += '<span class="wb-row ' + rowCls + '"><i>' + lab + '</i><b>' + es.map(function (e) { return esc(e.n) + (e.q ? '<span class="wb-q">확인</span>' : ''); }).join(', ') + '</b></span>';
    });
    html += '</button>';
  }
  if ($('boardGrid')) $('boardGrid').innerHTML = html;
  /* 이 달 배정 현황 */
  if ($('boardMeta')) {
    var cnt = 0, uniq = {};
    for (d = 1; d <= dim; d++) {
      var kk = y + '-' + pad2(m + 1) + '-' + pad2(d);
      namesOfDay(kk).forEach(function (n) { cnt++; uniq[n] = 1; });
    }
    var bits = ['배정 ' + cnt + '명 · ' + Object.keys(uniq).length + '명 참여'];
    if (MODE === 'live') bits.push('● 실시간 동기화');
    else bits.push('이 기기에만 저장 중');
    $('boardMeta').innerHTML = bits.map(esc).join(' · ');
  }
  if ($('boardHint')) $('boardHint').textContent = '칸을 누르면 그 날 근무자를 고치거나, 2026 왕성회 명단에서 골라 넣고, 가능한 사람을 확인할 수 있습니다. ' + (MODE === 'live' ? '변경은 저장되는 즉시 다른 사람 화면에도 반영됩니다.' : '지금은 실시간 DB 연결 전이라 이 기기에만 저장됩니다.');
}
function renderMyAvail() {
  var y = state.viewY, m = state.viewM, dim = new Date(y, m + 1, 0).getDate();
  var my = state.myName;
  if ($('myName') && document.activeElement !== $('myName')) $('myName').value = my;
  if ($('myAvailMonthLbl')) $('myAvailMonthLbl').textContent = (m + 1) + '월 날짜 — 누를 때마다 가능 → 불가 → 해제';
  var g = '', okc = 0, noc = 0;
  for (var d = 1; d <= dim; d++) {
    var k = y + '-' + pad2(m + 1) + '-' + pad2(d);
    var st = my ? (DB.avail[my + '|' + k] || '') : '';
    if (st === 'ok') okc++; if (st === 'no') noc++;
    g += '<button type="button" class="av-btn ' + st + '" data-act="toggleAvail" data-date="' + k + '" aria-label="' + esc(fmtDateShort(k)) + ' 가능 표시">' + d + '</button>';
  }
  if ($('myAvailGrid')) $('myAvailGrid').innerHTML = g;
  if ($('myAvailStat')) $('myAvailStat').textContent = my ? (my + '님 — 이 달 가능 ' + okc + '일 · 불가 ' + noc + '일') : '이름을 입력하면 날짜 표시가 켜집니다.';
}
function renderSwaps() {
  var box = $('swapList'); if (!box) return;
  var list = DB.swaps.slice().sort(function (a, b) { if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1; return String(b.created_at || '').localeCompare(String(a.created_at || '')); });
  var open = list.filter(function (s) { return s.status !== 'done'; }).length;
  if ($('swapCount')) $('swapCount').textContent = open + '건 진행';
  if (!list.length) { box.innerHTML = '<p class="empty">아직 등록된 변경·대체 요청이 없습니다. 근무표에서 날짜를 눌러 만들어 보세요.</p>'; return; }
  var h = '';
  list.forEach(function (s) {
    var d = String(s.date || '').slice(0, 10);
    var sl = s.slot ? SLOTS[s.slot] : null;
    var nm = normNames(s.names).map(function (x) { return x.n; });
    var av = availFor(d).filter(function (a) { return a.status === 'ok'; });
    h += '<div class="swap-item"><div class="swap-top">' + (s.status === 'done' ? '<span class="tag">완료</span>' : '<span class="tag warn">요청 중</span>')
      + esc(fmtDateShort(d)) + (sl ? ' · ' + sl.label : '') + (nm.length ? ' · ' + esc(nm.join(', ')) : '') + '</div>'
      + '<p class="swap-msg">' + esc(s.message || '') + '</p>'
      + '<div class="who-total">가능 표시 ' + av.length + '명' + (s.requester ? ' · 요청 ' + esc(s.requester) : '') + '</div>'
      + '<div class="swap-btns">'
      + '<button type="button" class="btn fill sm" data-act="openDay" data-date="' + d + '">근무표에서 보기</button>'
      + (s.status === 'done' ? '' : '<button type="button" class="btn fill sm" data-act="doneSwap" data-id="' + esc(s.id) + '">✔ 완료 처리</button>')
      + '<button type="button" class="btn danger sm" data-act="delSwap" data-id="' + esc(s.id) + '">삭제</button>'
      + '</div></div>';
  });
  box.innerHTML = h;
}
function renderMemberList() {
  var box = $('memberList'); if (!box) return;
  var q = $('memberSearch') ? String($('memberSearch').value || '').trim().toLowerCase() : '';
  var list = DB.members.length ? DB.members : MEMBERS2026.map(function (m) { return { name: m.n, role: m.r, org: m.d, phone: '' }; });
  var shown = 0, h = '';
  list.forEach(function (m) {
    var hay = (m.name + ' ' + (m.role || '') + ' ' + (m.org || '') + ' ' + (m.phone || '')).toLowerCase();
    if (q && hay.indexOf(q) < 0) return;
    shown++;
    h += '<div class="mem-row"><div class="mem-n">' + esc(m.name) + '<small>' + esc(m.role || '') + '</small></div>'
      + '<div class="mem-s">' + esc(m.org || '') + '</div>';
    if (m.phone) h += '<div class="mem-b"><a class="btn fill" href="tel:' + digits(m.phone) + '" aria-label="' + esc(m.name) + ' 전화">📞</a><a class="btn fill ctc-sms" data-phone="' + esc(m.phone) + '" href="sms:' + digits(m.phone) + '" aria-label="' + esc(m.name) + ' 문자">💬</a></div>';
    h += '</div>';
  });
  box.innerHTML = shown ? h : '<p class="empty">검색 결과가 없습니다.</p>';
  if ($('memberCount')) $('memberCount').textContent = shown + '명';
}

/* ---------------- 11. 탭 3 · 문자보고 ---------------- */
function loadRep() {
  var d = jget('rep', null) || {};
  var date = /^\d{4}-\d{2}-\d{2}$/.test(d.date || '') ? d.date : todayKey();
  var slots = slotsFor(date);
  var slot = slots.indexOf(d.slot) >= 0 ? d.slot : defaultSlot(date);
  return { type: REP_TYPES[d.type] ? d.type : 'in', date: date, slot: slot, name: d.name != null ? String(d.name) : state.myName, ok: d.ok !== false, note: d.note || '' };
}
function saveRep() { if (rep) jset('rep', rep); }
function repText() {
  var checks = {};
  var boxes = document.querySelectorAll('#repChecks input[data-chk]');
  for (var i = 0; i < boxes.length; i++) checks[boxes[i].getAttribute('data-chk')] = boxes[i].checked;
  return buildReportText({ type: rep.type, dateKey: rep.date, slot: rep.slot, name: rep.name, ok: rep.type === 'issue' ? false : rep.ok, note: rep.note, checks: checks });
}
function buildReportText(o) {
  var title = REP_TYPES[o.type] || REP_TYPES['in'];
  var slot = SLOTS[o.slot] || SLOTS.weekday;
  var name = (o.name || '').trim() || '(이름 미입력)';
  var note = (o.note || '').trim();
  var ok = o.type === 'issue' ? false : !!o.ok;
  var cks = [];
  CHECK_ITEMS.forEach(function (c) { if (o.checks && o.checks[c.id]) cks.push(c.label); });
  var L = [];
  L.push('[사상권 보성회 · ' + title + ']');
  L.push('일시: ' + fmtDateKR(o.dateKey) + ' ' + slot.full);
  L.push((o.type === 'handover' ? '인계 근무자: ' : '근무자: ') + name);
  var parts = [];
  slotsFor(o.dateKey).forEach(function (sl) {
    var ns = namesOnly(o.dateKey, sl);
    parts.push(SLOTS[sl].label + ' ' + (ns.length ? ns.join(', ') : '미정'));
  });
  L.push('근무표: ' + parts.join(' / '));
  L.push('회관 상태: ' + (ok ? '이상 무' : '특이사항 있음'));
  if (o.type === 'issue' || !ok) L.push('내용: ' + (note || '(내용 미입력)'));
  else if (note) L.push('메모: ' + note);
  if (o.type === 'out') {
    L.push('퇴실 확인:');
    if (cks.length) cks.forEach(function (l) { L.push('· ' + l); }); else L.push('· 확인 항목 없음');
    if (ok) L.push('특이사항: 없음');
    L.push('고생하셨습니다.');
  } else if (o.type === 'handover') {
    L.push('인계 사항:');
    if (cks.length) cks.forEach(function (l) { L.push('· ' + l); }); else L.push('· 확인 항목 없음');
    L.push('교대 준비 부탁드립니다.');
  } else {
    L.push('확인: ' + (cks.length ? cks.join(' · ') : '없음'));
    if (o.type !== 'issue' && ok) L.push('특이사항: 없음');
    if (o.type === 'in') L.push('근무 시작하겠습니다.');
  }
  return L.join('\n');
}
function renderReport() {
  if (!rep) rep = loadRep();
  if (!document.querySelector('#panel-report')) return;
  var btns = document.querySelectorAll('#repType .seg-btn');
  for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-type') === rep.type);
  if ($('repDate')) $('repDate').value = rep.date;
  var slots = slotsFor(rep.date);
  if (slots.indexOf(rep.slot) < 0) rep.slot = defaultSlot(rep.date);
  var sel = $('repSlot');
  if (sel) {
    sel.innerHTML = slots.map(function (sl) { return '<option value="' + sl + '"' + (sl === rep.slot ? ' selected' : '') + '>' + SLOTS[sl].full + '</option>'; }).join('');
    sel.value = rep.slot;
  }
  if ($('repName') && document.activeElement !== $('repName')) $('repName').value = rep.name;
  if ($('repNote') && document.activeElement !== $('repNote')) $('repNote').value = rep.note;
  if ($('repDutyHint')) {
    var ps = [];
    slotsFor(rep.date).forEach(function (sl) { var ns = namesOnly(rep.date, sl); ps.push(SLOTS[sl].label + ' ' + (ns.length ? ns.join(', ') : '미정')); });
    $('repDutyHint').textContent = '그 날 근무표: ' + ps.join(' / ');
  }
  var okBtns = document.querySelectorAll('#repOk .seg-btn');
  for (var j = 0; j < okBtns.length; j++) {
    var v = okBtns[j].getAttribute('data-ok') === '1';
    okBtns[j].classList.toggle('on', rep.type === 'issue' ? !v : (v === rep.ok));
  }
  var boxes = document.querySelectorAll('#repChecks input[data-chk]');
  for (var b = 0; b < boxes.length; b++) boxes[b].checked = chkGet(rep.date, boxes[b].getAttribute('data-chk'));
  renderContacts();
  updateReport();
}
function getSel() { var a = null; try { a = JSON.parse(ssGet('sel', '[]')); } catch (e) {} return Array.isArray(a) ? a : []; }
function setSel(a) { ssSet('sel', JSON.stringify(a)); }
function selectedContacts() { var sel = getSel(); return DB.contacts.filter(function (c) { return sel.indexOf(c.id) >= 0; }); }
function renderRepTo() {
  var el = $('repTo'); if (!el) return;
  var sel = selectedContacts();
  if (!sel.length) { el.innerHTML = '<span class="hint" style="margin:0">아래 연락처에서 받는 사람을 체크하세요. 체크한 분에게 문자·전화가 연결됩니다.</span>'; return; }
  el.innerHTML = sel.map(function (c) {
    return '<span class="to-chip">' + esc(c.name) + ' <em>' + esc(c.role) + '</em><button type="button" class="to-x" data-act="deselCtc" data-id="' + esc(c.id) + '" aria-label="' + esc(c.name) + ' 선택 해제">✕</button></span>';
  }).join('');
}
function updateReport() {
  if (!rep) return;
  var txt = repText();
  if ($('repPreview')) $('repPreview').textContent = txt;
  var sel = selectedContacts();
  var nums = [];
  sel.forEach(function (c) { if (c.phone) nums.push(c.phone); });
  var sms = $('repSms'), call = $('repCall');
  if (sms && call) {
    if (nums.length) {
      sms.setAttribute('href', 'sms:' + nums.map(digits).join(',') + '?body=' + enc(txt));
      sms.classList.remove('off');
      call.setAttribute('href', 'tel:' + digits(nums[0]));
      call.classList.remove('off');
    } else {
      sms.setAttribute('href', '#contacts'); sms.classList.add('off');
      call.setAttribute('href', '#contacts'); call.classList.add('off');
    }
  }
  var links = document.querySelectorAll('a.ctc-sms');
  for (var i = 0; i < links.length; i++) { var ph = links[i].getAttribute('data-phone'); if (ph) links[i].setAttribute('href', 'sms:' + digits(ph) + '?body=' + enc(txt)); }
  renderRepTo();
}
function ctcMatches(c, q) {
  q = String(q || '').trim().toLowerCase(); if (!q) return true;
  if (((c.name || '') + ' ' + (c.role || '') + ' ' + (c.phone || '') + ' ' + (c.note || '')).toLowerCase().indexOf(q) >= 0) return true;
  var qd = q.replace(/[^0-9]/g, '');
  return !!(qd && digits(c.phone).indexOf(qd) >= 0);
}
function renderContacts() {
  var notice = $('ctcNotice'), box = $('ctcList'); if (!box) return;
  var list = DB.contacts || [];
  if (!list.length) {
    if (notice) notice.innerHTML = '<div class="av-none">🔒 실시간 DB 연결 전에는 연락처가 표시되지 않습니다. <button type="button" class="btn fill sm" data-act="openSql" style="margin-left:6px">실시간 연결 안내</button></div>';
    box.innerHTML = '';
    if ($('ctcCount')) $('ctcCount').textContent = '대기';
    return;
  }
  if (notice) notice.innerHTML = '';
  var q = $('ctcSearch') ? $('ctcSearch').value : '';
  var sel = getSel();
  var txt = rep ? repText() : '';
  var shown = 0, html = '';
  [1, 2, 3, 9].forEach(function (g) {
    var items = list.filter(function (c) { return +c.grp === g && ctcMatches(c, q); });
    if (!items.length) return;
    html += '<div class="ctc-grp-h"><span>' + esc(CTC_GROUPS[g] || ('그룹 ' + g)) + '</span><span>' + items.length + '명</span></div>';
    items.forEach(function (c) {
      shown++;
      var checked = sel.indexOf(c.id) >= 0;
      var hasPhone = !!(c.phone && digits(c.phone));
      html += '<div class="ctc" data-id="' + esc(c.id) + '">'
        + '<label class="ctc-pick"><span class="ctc-name">' + esc(c.name) + ' <em>' + esc(c.role) + '</em></span>'
        + '<input type="checkbox" class="chk" data-ctcsel="' + esc(c.id) + '"' + (checked ? ' checked' : '') + ' aria-label="' + esc(c.name) + ' 보고 대상 선택"></label>'
        + '<div class="ctc-phone">' + (c.phone ? esc(c.phone) : '번호 없음') + '</div>'
        + (c.note ? '<p class="ctc-note">' + esc(c.note) + '</p>' : '')
        + '<div class="ctc-btns">'
        + (hasPhone ? '<a class="btn sm fill" href="tel:' + digits(c.phone) + '">📞 전화</a>' : '')
        + (hasPhone ? '<a class="btn sm fill ctc-sms" href="sms:' + digits(c.phone) + '?body=' + enc(txt) + '" data-phone="' + esc(c.phone) + '">💬 문자</a>' : '')
        + (hasPhone ? '<button type="button" class="btn sm fill" data-act="copyPhone" data-phone="' + esc(c.phone) + '">번호 복사</button>' : '')
        + '</div></div>';
    });
  });
  if (!shown) html = '<p class="empty">검색 결과가 없습니다.</p>';
  box.innerHTML = html;
  if ($('ctcCount')) $('ctcCount').textContent = list.length + '명';
}
function toggleSel(id, on) {
  var sel = getSel(), i = sel.indexOf(id);
  if (on && i < 0) sel.push(id);
  if (!on && i >= 0) sel.splice(i, 1);
  setSel(sel); updateReport();
}

/* ---------------- 12. 탭 4 · 자료실 (OX · 결의 · 연찬 노트) ---------------- */
function oxInit(order) { oxState.order = order || OX.map(function (_, i) { return i; }); oxState.idx = 0; oxState.answers = []; }
function renderOX() {
  var body = $('oxBody'); if (!body) return;
  if (!oxState.order) oxInit();
  var order = oxState.order;
  if (oxState.idx >= order.length) {
    var correct = 0, wrong = [];
    oxState.answers.forEach(function (a, i) { if (a && a.correct) correct++; else wrong.push(order[i]); });
    var h0 = '<div class="ox-result"><div class="ox-score">' + correct + ' <span>/ ' + order.length + ' 정답</span></div>';
    h0 += '<p class="hint">' + (correct === order.length ? '전부 맞혔습니다! 교학 실력 최고입니다.' : ('다시 볼 문항 ' + wrong.length + '개가 있습니다.')) + '</p><div class="s-actions">';
    if (wrong.length) h0 += '<button type="button" class="btn key" data-act="oxRetryWrong">오답 다시 풀기</button>';
    h0 += '<button type="button" class="btn fill" data-act="oxRestart">처음부터</button></div></div>';
    body.innerHTML = h0; return;
  }
  var qi = order[oxState.idx], q = OX[qi], last = oxState.answers[oxState.idx];
  var h = '<div class="ox-head"><span class="ox-num">Q' + (oxState.idx + 1) + ' <span>/ ' + order.length + '</span></span></div>';
  h += '<p class="ox-q">' + esc(q.q) + '</p>';
  if (!last) {
    h += '<div class="ox-btns"><button type="button" class="ox-btn" data-act="oxAnswer" data-v="1" aria-label="O">O</button><button type="button" class="ox-btn" data-act="oxAnswer" data-v="0" aria-label="X">X</button></div>';
  } else {
    h += '<div class="ox-res ' + (last.correct ? 'ok' : 'bad') + '">' + (last.correct ? '정답입니다!' : ('아쉬워요 — 정답은 ' + (q.a ? 'O' : 'X'))) + '<span>내 답: ' + (last.pick ? 'O' : 'X') + '</span></div>';
    h += '<div class="ox-exp"><b>해설</b><p>' + esc(q.e) + '</p></div>';
    h += '<div class="s-actions"><button type="button" class="btn key" data-act="oxNext">' + (oxState.idx + 1 >= order.length ? '결과 보기' : '다음 문제') + '</button></div>';
  }
  body.innerHTML = h;
}
function oxAnswer(v) {
  var qi = oxState.order[oxState.idx], q = OX[qi], pick = v === '1';
  oxState.answers[oxState.idx] = { pick: pick, correct: pick === q.a };
  renderOX();
}
function renderVow() {
  var tk = todayKey();
  if ($('vowInput') && document.activeElement !== $('vowInput')) $('vowInput').value = lsGet('vow_' + tk, '');
  var idx = jget('vow_index', []); if (!Array.isArray(idx)) idx = [];
  var ym = tk.slice(0, 7);
  var monthCount = idx.filter(function (k) { return String(k).slice(0, 7) === ym; }).length;
  if ($('vowStat')) $('vowStat').textContent = '이번 달 ' + monthCount + '일 기록 · 총 ' + idx.length + '일';
  var h = '';
  idx.slice(0, 12).forEach(function (k) { var t = lsGet('vow_' + k, ''); if (t) h += '<div class="vow-item"><b>' + fmtDateShort(k) + '</b>' + esc(t) + '</div>'; });
  if ($('vowList')) $('vowList').innerHTML = h;
}
function saveVow() {
  var tk = todayKey(), v = String(($('vowInput') || {}).value || '').trim();
  if (!v) { toast('결의를 한 줄 입력하세요'); return; }
  lsSet('vow_' + tk, v);
  var idx = jget('vow_index', []); if (!Array.isArray(idx)) idx = [];
  if (idx.indexOf(tk) < 0) { idx.unshift(tk); jset('vow_index', idx); }
  renderVow(); toast('오늘의 결의를 저장했습니다');
}
function noteFor(itemKey, author) { return DB.notes[itemKey + '|' + (author || '')] || null; }
function renderNotesCard() {
  var card = $('studyHub') || $('libNotesCard');
  if (!card) {
    var libFeed = $('libFeed'); if (!libFeed) return;
    card = document.createElement('section');
    card.className = 'card'; card.id = 'libNotesCard'; card.setAttribute('aria-label', '내 연찬 노트');
    libFeed.parentNode.insertBefore(card, libFeed.nextSibling);
  }
  var author = state.myName || '';
  var list = [];
  Object.keys(DB.notes).forEach(function (k) { if ((DB.notes[k].author || '') === author) list.push(DB.notes[k]); });
  list.sort(function (a, b) { return String(b.updated_at || '').localeCompare(String(a.updated_at || '')); });
  var doneN = list.filter(function (n) { return n.status === 'done'; }).length;
  var h = '<h2 data-act="openEomho" data-sec="" title="눌러서 〈엄호〉 1~53 장 바로 읽기" style="cursor:pointer">✍️ 내 연찬 노트 <span class="cnt">' + list.length + '건 · 완료 ' + doneN + '</span> <span class="hub-go" aria-hidden="true">📖 엄호의 장 바로 읽기 ›</span></h2>';
  h += '<p class="hint">제목이나 아래 <b>연찬 노트</b> 버튼을 누르면 <b>〈엄호〉 1~53 장</b>이 이어 읽던 곳에서 바로 열립니다.' + (author ? '' : ' (근무표 탭에서 내 이름을 넣으면 이름별로 저장됩니다)') + '</p>';
  h += '<div class="s-actions" style="margin:0 0 10px"><button type="button" class="btn key sm" data-act="openEomho" data-sec="">📖 연찬 노트 · 〈엄호〉 1~53 바로 읽기</button></div>';
  if (list.length) {
    list.slice(0, 20).forEach(function (n) {
      var it = null; STUDY_ITEMS.forEach(function (x) { if (x.key === n.item_key) it = x; });
      var emNum = 0;
      if (!it && String(n.item_key).indexOf('eomho_sec_') === 0) { emNum = parseInt(String(n.item_key).slice(10), 10); var emN = eomhoByNum(emNum); if (emN) it = { title: emN.title + ' — ' + emN.sub }; }
      h += '<div class="sn-card"' + (emNum ? ' data-act="openEomho" data-sec="' + emNum + '" style="cursor:pointer" title="눌러서 엄호 ' + emNum + ' 장 열기"' : '') + '><b>' + esc((it ? it.title : n.item_key) + ' · ' + (NOTE_STATUS[n.status] || '읽기 전')) + (n.updated_at ? ' · ' + esc(String(n.updated_at).slice(0, 10)) : '') + '</b>'
        + (n.underline ? '<p>밑줄: ' + esc(n.underline) + '</p>' : '') + (n.reflection ? '<p>연찬: ' + esc(n.reflection) + '</p>' : '') + (n.practice ? '<p>다짐: ' + esc(n.practice) + '</p>' : '')
        + '</div>';
    });
  } else h += '<p class="empty">아직 저장한 연찬 노트가 없습니다.</p>';
  card.innerHTML = h;
}
function injectStudyButtons() {
  STUDY_ITEMS.forEach(function (it) {
    var el = $(it.id); if (!el) return;
    var h2 = el.querySelector('h2'); if (!h2) return;
    if (h2.getAttribute('data-act') !== 'openStudy') {
      h2.setAttribute('data-act', 'openStudy');
      h2.setAttribute('data-key', it.id);
      h2.setAttribute('title', '눌러서 연찬 노트 쓰기');
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn key sm study-btn';
      btn.setAttribute('data-act', 'openStudy'); btn.setAttribute('data-key', it.id);
      btn.textContent = '✍️ 연찬 노트';
      h2.appendChild(btn);
    }
  });
}
function renderLibrary() {
  injectStudyButtons();
  renderQuote(); renderOX(); renderVow(); renderFeed(); renderNotesCard();
  updateEomhoEntry();
}

/* ---------------- 13. 아래 시트 ---------------- */
function closeSheet() {
  state.sheet = null;
  var sh = $('sheet'); if (sh) sh.hidden = true;
  document.body.classList.remove('locked');
}
function openSheetObj(obj) {
  state.sheet = obj;
  renderSheet();
  $('sheet').hidden = false;
  document.body.classList.add('locked');
  var sc = document.querySelector('.sheet-card'); if (sc) sc.scrollTop = 0;
}
function renderSheet() {
  var s = state.sheet; if (!s) return;
  var t = $('sheetTitle'), sub = $('sheetSub'), b = $('sheetBody');
  if (s.type === 'copy') {
    t.textContent = '복사용 문구'; sub.textContent = '길게 눌러 전체 선택 → 복사';
    b.innerHTML = '<textarea class="inp" id="copyArea" rows="10" readonly>' + esc(s.text) + '</textarea>'
      + '<div class="s-actions"><button type="button" class="btn key" data-act="doCopyArea">📋 복사</button><button type="button" class="btn fill" data-act="closeSheet">닫기</button></div>';
    return;
  }
  if (s.type === 'day') { renderDaySheet(); return; }
  if (s.type === 'swap') { renderSwapSheet(); return; }
  if (s.type === 'study') { renderStudySheet(); return; }
  if (s.type === 'eomho') { renderEomhoSheet(); return; }
  if (s.type === 'sql') { renderSqlSheet(); return; }
  if (s.type === 'push') { renderPushSheet(); return; }
}
function openDaySheet(date) {
  var slots = slotsFor(date);
  openSheetObj({ type: 'day', date: date, slot: slots[0], pickQ: '' });
}
function openSwapSheet(date, slot) {
  var sl = slot || '';
  if (!sl) { var ss = slotsFor(date); sl = ss[0]; }
  openSheetObj({ type: 'swap', date: date, slot: sl, msg: swapText(date, sl), picked: {}, edited: false });
}
function swapText(date, slot) {
  var names = slot ? namesOnly(date, slot) : namesOfDay(date);
  var lab = slot ? SLOTS[slot].label + ' ' : '';
  return '[사상권 보성회] ' + fmtDateShort(date) + ' ' + lab + '근무' + (names.length ? '(' + names.join(', ') + ')' : '') + ' 대체 근무 가능하신 분 계신가요?\n가능하시면 연락 부탁드립니다. 🙏';
}
function pickCandidates() {
  var seen = {}, out = [];
  DB.members.forEach(function (m) { if (m.name && !seen[m.name]) { seen[m.name] = 1; out.push(m.name); } });
  if (!out.length) MEMBERS2026.forEach(function (m) { if (m.n && !seen[m.n]) { seen[m.n] = 1; out.push(m.n); } });
  allShiftsFlat().forEach(function (r) { (r.names || []).forEach(function (e) { if (e.n && !seen[e.n]) { seen[e.n] = 1; out.push(e.n); } }); });
  return out;
}
function renderDaySheet() {
  var s = state.sheet; if (!s || s.type !== 'day') return;
  var k = s.date, slots = slotsFor(k);
  if (slots.indexOf(s.slot) < 0) s.slot = slots[0];
  $('sheetTitle').textContent = fmtDateKR(k);
  $('sheetSub').textContent = slots.length > 1 ? '주말·공휴일 — 주간 / 야간' : '평일 근무 19:30~23:00';
  var h = '<div class="day-slots">';
  slots.forEach(function (sl) {
    var es = entries(k, sl);
    h += '<div class="day-slot"><div class="day-slot-h">' + SLOTS[sl].label + ' <span>' + (es.length ? es.length + '명' : '배정 없음') + '</span></div>';
    if (es.length) {
      es.forEach(function (e, idx) {
        h += '<div class="day-name"><b>' + esc(e.n) + '</b>' + (e.q ? '<span class="wb-q">' + esc(e.q) + '</span>' : '')
          + '<button type="button" class="rm" data-act="dayRemove" data-slot="' + sl + '" data-idx="' + idx + '" aria-label="' + esc(e.n) + ' 빼기">✕</button></div>';
      });
    } else h += '<div class="day-none">아직 배정된 근무자가 없습니다.</div>';
    h += '<div class="day-add"><input class="inp" id="dayAdd_' + sl + '" data-dayadd="' + sl + '" type="text" maxlength="20" placeholder="이름 직접 입력" autocomplete="off" enterkeyhint="done">'
      + '<button type="button" class="btn key" data-act="dayAdd" data-slot="' + sl + '">＋ 추가</button></div>';
    h += '</div>';
  });
  h += '</div>';

  /* 2026 왕성회 명단에서 고르기 */
  h += '<div class="lbl">2026 왕성회 명단에서 고르기 — 넣을 칸: ';
  if (slots.length > 1) {
    h += '<span class="seg" style="display:inline-flex;margin-left:4px;vertical-align:middle">'
      + slots.map(function (sl) { return '<button type="button" class="seg-btn' + (s.slot === sl ? ' on' : '') + '" data-act="daySlot" data-v="' + sl + '" style="min-height:36px;padding:4px 10px;font-size:12.5px">' + SLOTS[sl].label + '</button>'; }).join('') + '</span>';
  } else h += '<b>' + SLOTS[slots[0]].label + '</b>';
  h += '</div>';
  h += '<input class="inp" id="dayPickSearch" type="search" placeholder="이름 검색" autocomplete="off" value="' + esc(s.pickQ || '') + '">';
  var cur = namesOnly(k, s.slot);
  var q = String(s.pickQ || '').trim().toLowerCase();
  var list = pickCandidates().filter(function (n) { return !q || n.toLowerCase().indexOf(q) >= 0; });
  h += '<div class="pick-list" id="dayPickList">';
  list.forEach(function (n) {
    var added = cur.indexOf(n) >= 0;
    h += '<button type="button" class="chip' + (added ? ' added' : '') + '" data-act="dayPick" data-name="' + esc(n) + '">' + esc(n) + '<span class="x">' + (added ? '✓' : '＋') + '</span></button>';
  });
  h += '</div>';

  /* 이 날 메모 */
  h += '<label class="lbl" for="dayMemo">이 날 메모 (예: 공휴일 · 동계 우호주간)</label>'
    + '<div class="day-add"><input class="inp" id="dayMemo" type="text" maxlength="80" value="' + esc(dateMemo(k)) + '" placeholder="메모 (선택)"><button type="button" class="btn fill" data-act="saveDayMemo">저장</button></div>';

  /* 이 날 가능한 사람 */
  h += '<div class="sub-head"><b>🙋 이 날 가능한 사람</b></div>';
  var av = availFor(k);
  if (av.length) {
    av.forEach(function (a) {
      var ph = memberPhone(a.name);
      h += '<div class="avail-line"><b>' + esc(a.name) + '</b><span class="avail-tag ' + a.status + '">' + (a.status === 'ok' ? '가능' : '불가') + '</span>';
      if (ph) h += '<span class="ho-btns"><a class="btn fill sm" href="tel:' + digits(ph) + '">📞</a><a class="btn key sm ho-sms" data-phone="' + esc(ph) + '" href="sms:' + digits(ph) + '">💬</a></span>';
      h += '</div>';
    });
  } else h += '<div class="av-none">아직 이 날 가능으로 표시한 사람이 없습니다.</div>';

  /* 내 표시 */
  if (state.myName) {
    var mine = DB.avail[state.myName + '|' + k] || '';
    h += '<div class="avail-line"><b>내 표시 (' + esc(state.myName) + ')</b>'
      + '<div class="seg" style="margin-left:auto">'
      + '<button type="button" class="seg-btn' + (mine === 'ok' ? ' on ok' : '') + '" data-act="dayMyAvail" data-v="ok">가능</button>'
      + '<button type="button" class="seg-btn' + (mine === 'no' ? ' on no' : '') + '" data-act="dayMyAvail" data-v="no">불가</button>'
      + '<button type="button" class="seg-btn' + (!mine ? ' on' : '') + '" data-act="dayMyAvail" data-v="none">해제</button>'
      + '</div></div>';
  } else h += '<p class="hint" style="margin:8px 0 0">「근무표」 탭에서 내 이름을 입력하면 이 날 가능 표시를 할 수 있습니다.</p>';

  h += '<div class="s-actions">'
    + '<button type="button" class="btn key" data-act="openSwap" data-date="' + k + '" data-slot="' + s.slot + '">🔄 근무 변경·대체 요청</button>'
    + '<button type="button" class="btn fill" data-act="closeSheet">닫기</button>'
    + '</div>'
    + '<p class="hint" style="margin:8px 0 0">이름 추가·빼기는 누르는 즉시 저장되어 다른 사람 화면에도 반영됩니다' + (MODE === 'live' ? '.' : ' (지금은 이 기기에만 저장 — 실시간 연결 전).') + '</p>';
  $('sheetBody').innerHTML = h;
  /* 현재 보고 있는 근무표 달과 다르면 맞춰 둔다 */
  var ty = +k.slice(0, 4), tm = +k.slice(5, 7) - 1;
  if (ty !== state.viewY || tm !== state.viewM) { state.viewY = ty; state.viewM = tm; renderBoard(); renderMyAvail(); }
}
function renderSwapSheet() {
  var s = state.sheet; if (!s || s.type !== 'swap') return;
  var k = s.date;
  $('sheetTitle').textContent = '🔄 근무 변경 · 대체 요청';
  $('sheetSub').textContent = fmtDateKR(k) + ' · ' + (s.slot ? SLOTS[s.slot].label : '하루 전체') + (s.slot && namesOnly(k, s.slot).length ? ' (' + namesOnly(k, s.slot).join(', ') + ')' : '');
  if (slotsFor(k).indexOf(s.slot) < 0 && s.slot) s.slot = slotsFor(k)[0];
  var av = availFor(k);
  var okList = av.filter(function (a) { return a.status === 'ok'; });
  var noList = av.filter(function (a) { return a.status === 'no'; });
  var h = '';
  h += '<div class="lbl">어느 근무를 바꿀까요?</div><div class="seg sn-status" role="group" aria-label="바꿀 근무">';
  slotsFor(k).forEach(function (sl) { h += '<button type="button" class="seg-btn' + (s.slot === sl ? ' on' : '') + '" data-act="swapSlot" data-v="' + sl + '">' + SLOTS[sl].label + '</button>'; });
  if (slotsFor(k).length > 1) h += '<button type="button" class="seg-btn' + (!s.slot ? ' on' : '') + '" data-act="swapSlot" data-v="">하루 전체</button>';
  h += '</div>';
  h += '<div class="sub-head"><b>가능으로 표시한 사람</b><span class="cnt">' + okList.length + '명</span></div>';
  if (okList.length) {
    okList.forEach(function (a) {
      var ph = memberPhone(a.name);
      var checked = !!s.picked[a.name];
      h += '<div class="avail-line"><label class="ctc-pick" style="min-height:40px;gap:6px"><input type="checkbox" class="chk" data-swap-pick="' + esc(a.name) + '"' + (checked ? ' checked' : '') + ' aria-label="' + esc(a.name) + ' 단체 문자 대상"><b>' + esc(a.name) + '</b></label><span class="avail-tag ok">가능</span>';
      if (ph) h += '<span class="ho-btns"><a class="btn fill sm" href="tel:' + digits(ph) + '">📞</a><a class="btn key sm swap-one-sms" data-phone="' + esc(ph) + '" href="sms:' + digits(ph) + '">💬</a></span>';
      else h += '<span class="ho-empty">연락처 없음</span>';
      h += '</div>';
    });
  } else h += '<div class="av-none">아직 이 날 가능으로 표시한 사람이 없습니다. 아래 문구를 카톡·문자로 공유해 보세요.</div>';
  if (noList.length) h += '<p class="hint" style="margin:6px 0 0">불가 표시: ' + esc(noList.map(function (a) { return a.name; }).join(', ')) + '</p>';

  h += '<label class="lbl" for="swapMsg">보낼 문구</label><textarea class="inp" id="swapMsg" rows="4">' + esc(s.msg) + '</textarea>';
  h += '<div class="s-actions">'
    + '<a class="btn key" id="swapSms" href="#">💬 가능한 사람에게 단체 문자</a>'
    + '<button type="button" class="btn fill" data-act="copySwap">📋 카톡 공유 문구 복사</button>'
    + '<button type="button" class="btn fill" data-act="pushSwap">🔔 웹 푸시 보내기</button>'
    + '<button type="button" class="btn key" data-act="submitSwap">📤 대체 요청 등록</button>'
    + '<button type="button" class="btn fill" data-act="closeSheet">닫기</button>'
    + '</div>'
    + '<p class="hint" style="margin:8px 0 0">' + (MODE === 'live' ? '등록한 요청은 「근무표」 탭의 요청 목록에 모이고, 모두의 화면에 나타납니다.' : '지금은 실시간 DB 연결 전이라 등록한 요청이 이 기기에만 보입니다.') + ' 체크한 가능한 사람에게는 단체 문자로 한 번에 보낼 수 있습니다(기기에 따라 수신자가 나뉘지 않을 수 있음).</p>';
  $('sheetBody').innerHTML = h;
  updateSwapLinks();
}
function updateSwapLinks() {
  var s = state.sheet; if (!s || s.type !== 'swap') return;
  var msgEl = $('swapMsg'); var msg = msgEl ? msgEl.value : s.msg;
  s.msg = msg;
  var picks = document.querySelectorAll('[data-swap-pick]');
  var nums = [];
  for (var i = 0; i < picks.length; i++) {
    if (picks[i].checked) { var ph = memberPhone(picks[i].getAttribute('data-swap-pick')); if (ph) nums.push(ph); }
  }
  var main = $('swapSms');
  if (main) {
    if (nums.length) { main.setAttribute('href', 'sms:' + nums.map(digits).join(',') + '?body=' + enc(msg)); main.classList.remove('off'); }
    else { main.setAttribute('href', '#'); main.classList.add('off'); }
  }
  var ones = document.querySelectorAll('#sheetBody a.swap-one-sms');
  for (var j = 0; j < ones.length; j++) { var p = ones[j].getAttribute('data-phone'); if (p) ones[j].setAttribute('href', 'sms:' + digits(p) + '?body=' + enc(msg)); }
}
function openStudySheet(id) {
  /* 2027-01-02 저녁: "연찬노트 누르면 엄호의 장이 나오게" — 〈엄호〉 카드·오늘의 연찬 노트의 연찬 노트 버튼은
     요약 시트 대신 〈엄호〉 1~53 목차 리더(이어 읽던 절 / 엄호 1)로 바로 연다. */
  if (id === 'libEomho' || id === 'libStudy') { openEomhoReader(); return; }
  var it = STUDY_BY_ID[id]; if (!it) return;
  var author = state.myName || '';
  var note = noteFor(it.key, author) || { underline: '', reflection: '', practice: '', status: 'before', updated_at: '' };
  openSheetObj({ type: 'study', id: id, author: author, note: { underline: note.underline || '', reflection: note.reflection || '', practice: note.practice || '', status: note.status || 'before', updated_at: note.updated_at || '' } });
}
function renderStudySheet() {
  var s = state.sheet; if (!s || s.type !== 'study') return;
  var it = STUDY_BY_ID[s.id]; if (!it) return;
  var n = s.note;
  $('sheetTitle').textContent = '✍️ 연찬 노트';
  $('sheetSub').textContent = it.title;
  var h = '<div class="sn-sum">' + esc(it.sum) + '</div>';
  h += '<div class="sn-guide"><b>함께 생각해 볼 질문</b><ol>' + it.q.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>';
  h += '<label class="lbl" for="snAuthor">이름 (사람별로 따로 저장됩니다)</label><input class="inp" id="snAuthor" type="text" maxlength="20" value="' + esc(s.author) + '" placeholder="예: 김정국" autocomplete="off">';
  h += '<div class="lbl">연찬 상태</div><div class="seg sn-status" role="group" aria-label="연찬 상태">'
    + ['before', 'during', 'done'].map(function (v) { return '<button type="button" class="seg-btn' + (n.status === v ? ' on' : '') + '" data-act="snStatus" data-v="' + v + '">' + NOTE_STATUS[v] + '</button>'; }).join('') + '</div>';
  h += '<label class="lbl" for="snUnderline">밑줄 구절</label><textarea class="inp" id="snUnderline" rows="2" placeholder="오늘 마음에 남은 구절을 그대로 적어 주세요">' + esc(n.underline) + '</textarea>';
  h += '<label class="lbl" for="snReflect">나의 연찬</label><textarea class="inp" id="snReflect" rows="3" placeholder="질문을 보며 나의 생각을 직접 적어 주세요">' + esc(n.reflection) + '</textarea>';
  h += '<label class="lbl" for="snPractice">실천 다짐</label><textarea class="inp" id="snPractice" rows="2" placeholder="오늘 한 가지 실천">' + esc(n.practice) + '</textarea>';
  h += '<div class="s-actions">'
    + '<button type="button" class="btn key" data-act="saveStudy">💾 저장</button>'
    + '<button type="button" class="btn fill" data-act="copyStudy">📋 카톡 공유 복사</button>'
    + '<button type="button" class="btn fill" data-act="closeSheet">닫기</button>'
    + '</div>'
    + '<p class="sn-saved" id="snSaved">' + (n.updated_at ? '마지막 저장: ' + esc(String(n.updated_at).replace('T', ' ').slice(0, 16)) : '아직 저장 전입니다.') + '</p>';
  $('sheetBody').innerHTML = h;
}
function studySheetNote() {
  var s = state.sheet; var it = STUDY_BY_ID[s.id];
  return {
    item_title: it ? it.title : '',
    underline: ($('snUnderline') || {}).value || '',
    reflection: ($('snReflect') || {}).value || '',
    practice: ($('snPractice') || {}).value || '',
    status: s.note.status || 'before'
  };
}
function studyShareText() {
  var s = state.sheet; var it = STUDY_BY_ID[s.id]; var n = studySheetNote();
  var L = ['✍️ 연찬 노트 — ' + it.title];
  if (n.status) L.push('상태: ' + (NOTE_STATUS[n.status] || n.status));
  if (s.author) L.push('이름: ' + s.author);
  if (n.underline) L.push('밑줄 구절: ' + n.underline);
  if (n.reflection) L.push('나의 연찬: ' + n.reflection);
  if (n.practice) L.push('실천 다짐: ' + n.practice);
  return L.join('\n');
}
/* ---------------- 12-b. 〈엄호〉 1~53 목차 · 핵심 요점 · 연찬 노트 (공유 웹앱 — 저작권 안전) ----------------
   공개 GitHub 페이지에는 원문 전문을 싣지 않습니다. 절별 주제 · 우리 말 요약 · 가이드 질문만 담고,
   연찬 노트는 기존 테이블(boseong_study_notes)에 eomho_sec_01 ~ eomho_sec_53 키로 사람별 저장됩니다. */
var EOMHO = (window.BW_EOMHO || []);
var EOMHO_TOTAL = EOMHO.length;
var EOMHO_RANGES = [[1, 10], [11, 20], [21, 30], [31, 40], [41, 53]];
var EOMHO_SIZES = [['s', '작게'], ['m', '보통'], ['l', '크게']];
function eomhoKey(n) { return 'eomho_sec_' + (n < 10 ? '0' : '') + n; }
function eomhoByNum(n) { for (var i = 0; i < EOMHO.length; i++) if (EOMHO[i].num === n) return EOMHO[i]; return null; }
function eomhoRangeOf(n) { for (var i = 0; i < EOMHO_RANGES.length; i++) if (n >= EOMHO_RANGES[i][0] && n <= EOMHO_RANGES[i][1]) return i; return 0; }
function eomhoNoteState(note) {
  if (!note) return 'none';
  if (note.status === 'done') return 'done';
  if (note.status === 'during' || note.underline || note.reflection || note.practice) return 'draft';
  return 'none';
}
function eomhoStats(author) {
  var done = 0, started = 0;
  for (var i = 1; i <= EOMHO_TOTAL; i++) {
    var st = eomhoNoteState(noteFor(eomhoKey(i), author));
    if (st === 'done') done++;
    if (st !== 'none') started++;
  }
  return { done: done, started: started };
}
function eomhoNextNum(author) {
  for (var i = 1; i <= EOMHO_TOTAL; i++) { if (eomhoNoteState(noteFor(eomhoKey(i), author)) !== 'done') return i; }
  return 1;
}
function eomhoResumeNum(author) {
  /* 마지막으로 열어 본 절(아직 연찬 완료 전)이 있으면 그 절에서 이어 읽기, 아니면 다음 미완료 절 */
  var last = parseInt(lsGet('eomho_last', ''), 10);
  if (last >= 1 && last <= EOMHO_TOTAL && eomhoNoteState(noteFor(eomhoKey(last), author)) !== 'done') return last;
  return eomhoNextNum(author);
}
function updateEomhoEntry() {
  var st = eomhoStats(state.myName || '');
  var pct = EOMHO_TOTAL ? Math.round(st.done / EOMHO_TOTAL * 100) : 0;
  var el = document.querySelector('#eomhoEntry .em-entry-prog');
  if (el) el.textContent = '연찬 완료 ' + st.done + ' / ' + EOMHO_TOTAL + ' · 읽은 절 ' + st.started + ' / ' + EOMHO_TOTAL;
  var bar = document.querySelector('#eomhoEntry .em-entry-bar i');
  if (bar) bar.style.width = pct + '%';
}
function openEomhoReader(n) {
  if (!EOMHO_TOTAL) return;
  n = parseInt(n, 10);
  var author = state.myName || '';
  if (!(n >= 1 && n <= EOMHO_TOTAL)) n = eomhoResumeNum(author);
  lsSet('eomho_last', String(n));
  var rec = noteFor(eomhoKey(n), author) || {};
  var sz = lsGet('eomho_fs', 'm'); if (sz !== 's' && sz !== 'm' && sz !== 'l') sz = 'm';
  openSheetObj({ type: 'eomho', num: n, range: eomhoRangeOf(n), size: sz, author: author,
    note: { underline: rec.underline || '', reflection: rec.reflection || '', practice: rec.practice || '', status: rec.status || 'before', updated_at: rec.updated_at || '' } });
}
function emSyncDom() {
  var s = state.sheet; if (!s || s.type !== 'eomho') return;
  if ($('emUnderline')) s.note.underline = $('emUnderline').value;
  if ($('emReflect')) s.note.reflection = $('emReflect').value;
  if ($('emPractice')) s.note.practice = $('emPractice').value;
  if ($('emAuthor')) s.author = String($('emAuthor').value || '').trim().slice(0, 20);
}
function emGo(n) {
  var s = state.sheet; if (!s || s.type !== 'eomho') return;
  n = parseInt(n, 10); if (!(n >= 1 && n <= EOMHO_TOTAL)) return;
  emSyncDom();
  lsSet('eomho_last', String(n));
  var rec = noteFor(eomhoKey(n), s.author) || {};
  s.num = n; s.range = eomhoRangeOf(n);
  s.note = { underline: rec.underline || '', reflection: rec.reflection || '', practice: rec.practice || '', status: rec.status || 'before', updated_at: rec.updated_at || '' };
  renderEomhoSheet();
  var sc = document.querySelector('.sheet-card'); if (sc) sc.scrollTop = 0;
}
function emSaveNote(silent) {
  var s = state.sheet; if (!s || s.type !== 'eomho') return;
  emSyncDom();
  var sec = eomhoByNum(s.num); if (!sec) return;
  var n = s.note;
  var saved = saveNote(eomhoKey(s.num), s.author, { item_title: sec.title + ' — ' + sec.sub, underline: n.underline || '', reflection: n.reflection || '', practice: n.practice || '', status: n.status || 'before' });
  n.updated_at = saved.updated_at;
  if ($('emSaved')) $('emSaved').textContent = '마지막 저장: ' + new Date().toTimeString().slice(0, 5) + ' ✓';
  updateEomhoEntry(); renderNotesCard();
  if (!silent) return saved;
}
function emShareText() {
  var s = state.sheet; if (!s || s.type !== 'eomho') return '';
  emSyncDom();
  var sec = eomhoByNum(s.num); if (!sec) return '';
  var n = s.note;
  var L = ['✍️ 연찬 노트 — ' + sec.title + ' — ' + sec.sub];
  L.push('상태: ' + (NOTE_STATUS[n.status] || n.status || '읽기 전'));
  if (s.author) L.push('이름: ' + s.author);
  if (n.underline) L.push('밑줄 구절: ' + n.underline);
  if (n.reflection) L.push('나의 연찬: ' + n.reflection);
  if (n.practice) L.push('실천 다짐: ' + n.practice);
  return L.join('\n');
}
function renderEomhoSheet() {
  var s = state.sheet; if (!s || s.type !== 'eomho') return;
  var sec = eomhoByNum(s.num); if (!sec) return;
  var st = eomhoStats(s.author);
  var pct = EOMHO_TOTAL ? Math.round(st.done / EOMHO_TOTAL * 100) : 0;
  var n = s.note;
  $('sheetTitle').textContent = '📖 〈엄호〉 1~53 목차 · 핵심 요점 · 연찬';
  $('sheetSub').textContent = '소설 「신·인간혁명」 제24권 · 절별 요약과 질문으로 읽는 순차 연찬';
  var h = '';
  h += '<div class="em-top">';
  h += '<div class="em-top-row"><div class="em-top-n">엄호 ' + sec.num + ' <small>/ ' + EOMHO_TOTAL + '</small></div><span style="font-size:12px;font-weight:800;color:var(--quiet)">내 연찬집 p.' + sec.page + '</span></div>';
  h += '<div class="em-prog-t"><span>연찬 완료 ' + st.done + ' / ' + EOMHO_TOTAL + '</span><span>읽은 절 ' + st.started + ' / ' + EOMHO_TOTAL + '</span></div>';
  h += '<div class="em-prog"><i style="width:' + pct + '%"></i></div>';
  h += '<div class="em-ranges" role="group" aria-label="구간 이동">';
  for (var i = 0; i < EOMHO_RANGES.length; i++) {
    var r = EOMHO_RANGES[i];
    h += '<button type="button" class="em-range' + (s.range === i ? ' on' : '') + '" data-act="emRange" data-v="' + i + '" aria-pressed="' + (s.range === i ? 'true' : 'false') + '">' + r[0] + '~' + r[1] + '</button>';
  }
  h += '</div>';
  var rg = EOMHO_RANGES[s.range] || EOMHO_RANGES[0];
  h += '<div class="em-nums" aria-label="절 선택">';
  for (var k = rg[0]; k <= rg[1]; k++) {
    var kst = eomhoNoteState(noteFor(eomhoKey(k), s.author));
    h += '<button type="button" class="em-num' + (kst === 'done' ? ' done' : (kst === 'draft' ? ' draft' : '')) + (k === sec.num ? ' on' : '') + '" data-act="emGo" data-v="' + k + '" aria-label="엄호 ' + k + '" aria-current="' + (k === sec.num ? 'true' : 'false') + '">' + k + '</button>';
  }
  h += '</div></div>';
  h += '<div class="em-fs" role="group" aria-label="글자 크기">';
  for (var q = 0; q < EOMHO_SIZES.length; q++) {
    var on = (s.size || 'm') === EOMHO_SIZES[q][0];
    h += '<button type="button" class="em-fs-b' + (on ? ' on' : '') + '" data-act="emSize" data-v="' + EOMHO_SIZES[q][0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + EOMHO_SIZES[q][1] + '</button>';
  }
  h += '</div>';
  h += '<div class="em-fs-' + (s.size || 'm') + '">';
  h += '<div class="em-sec">';
  h += '<div class="em-sec-meta"><span class="em-sec-n">' + esc(sec.title) + '</span><span class="em-sec-page">내 연찬집 p.' + sec.page + '</span></div>';
  h += '<h3 class="em-sec-sub">' + esc(sec.sub) + '</h3>';
  h += '<p class="em-sec-sum"><b>핵심 요점</b> — ' + esc(sec.summary) + '</p>';
  h += '<div class="em-src">※ 이 공유 웹앱에는 원문 전문을 싣지 않습니다. 절별 주제 요약과 가이드 질문만 담았으며, 본문은 개인 미니앱(〈엄호〉 1~53 순서대로 읽기)의 연찬집 판독본에서 읽습니다.</div>';
  h += '</div>';
  h += '<div class="study-guide em-guide"><div class="study-guide-h">✏️ 엄호 ' + sec.num + ' 연찬 가이드 질문</div><ol><li>' + esc(sec.guide_q) + '</li></ol></div>';
  h += '<label class="lbl" for="emAuthor">이름 (사람별로 따로 저장 · 실시간 동기화)</label><input class="inp" id="emAuthor" type="text" maxlength="20" value="' + esc(s.author) + '" placeholder="예: 김정국" autocomplete="off">';
  h += '<div class="lbl">연찬 상태</div><div class="seg study-seg em-seg" role="group" aria-label="연찬 상태">';
  ['before', 'during', 'done'].forEach(function (v) { h += '<button type="button" class="seg-btn' + (n.status === v ? ' on' : '') + '" data-act="emStatus" data-v="' + v + '" aria-pressed="' + (n.status === v ? 'true' : 'false') + '">' + NOTE_STATUS[v] + '</button>'; });
  h += '</div>';
  h += '<label class="lbl" for="emUnderline">밑줄 구절</label><textarea class="inp" id="emUnderline" rows="2" placeholder="마음에 남은 구절을 적어 주세요">' + esc(n.underline) + '</textarea>';
  h += '<label class="lbl" for="emReflect">나의 연찬</label><textarea class="inp" id="emReflect" rows="4" placeholder="이 절의 요약과 질문을 보며 나의 생각을 적어 주세요">' + esc(n.reflection) + '</textarea>';
  h += '<label class="lbl" for="emPractice">실천 다짐</label><textarea class="inp" id="emPractice" rows="2" placeholder="오늘 한 가지 실천">' + esc(n.practice) + '</textarea>';
  h += '<div class="s-actions"><button type="button" class="btn key" data-act="emSave">💾 저장</button><button type="button" class="btn fill" data-act="emCopy">📋 카톡 공유 복사</button></div>';
  h += '<p class="sn-saved" id="emSaved">' + (n.updated_at ? '마지막 저장: ' + esc(String(n.updated_at).replace('T', ' ').slice(0, 16)) : '아직 저장 전입니다.') + '</p>';
  h += '</div>';
  h += '<div class="em-nav">';
  h += '<button type="button" class="btn fill" data-act="emGo" data-v="' + (sec.num - 1) + '"' + (sec.num <= 1 ? ' disabled' : '') + '>← 이전' + (sec.num > 1 ? ' (' + (sec.num - 1) + ')' : '') + '</button>';
  h += '<button type="button" class="btn key" data-act="emGo" data-v="' + (sec.num + 1) + '"' + (sec.num >= EOMHO_TOTAL ? ' disabled' : '') + '>' + (sec.num < EOMHO_TOTAL ? '다음 (' + (sec.num + 1) + ') ' : '') + '→</button>';
  h += '</div>';
  $('sheetBody').innerHTML = h;
}

function renderSqlSheet() {
  $('sheetTitle').textContent = '실시간 연결 안내';
  $('sheetSub').textContent = MODE === 'live' ? '지금 실시간 동기화 중입니다' : 'SQL을 한 번 적용하면 켜집니다';
  var h = '';
  if (MODE === 'live') {
    h += '<div class="sn-sum">● 실시간 DB에 연결되어 있습니다' + (LAST_SYNC ? ' (마지막 동기화 ' + esc(LAST_SYNC) + ')' : '') + '.<br>근무표 · 가능한 날 · 대체 요청 · 연락처 · 연찬 노트 · 알림 구독이 모두 Supabase에 저장됩니다.</div>';
  } else {
    h += '<div class="sn-sum"><b>지금은 이 기기에만 저장 중</b>입니다.<br>실시간 공유(다른 사람 화면에 바로 반영 · 연락처 표시)를 켜려면 아래 SQL을 Supabase에 한 번만 적용해 주세요.</div>';
    h += '<div class="sn-guide"><b>적용 순서 (약 2분)</b><ol>'
      + '<li>supabase.com/dashboard 에서 프로젝트 <b>sasang-namjabu-2027</b> 를 엽니다.</li>'
      + '<li>왼쪽 <b>SQL Editor</b> → <b>New query</b>.</li>'
      + '<li>채팅으로 받은 <b>supabase_boseong.sql</b> 파일 내용을 전체 복사해 붙여넣고 <b>Run</b>.</li>'
      + '<li>아래 <b>다시 연결 확인</b>을 누르면 이 화면이 「● 실시간 동기화 중」으로 바뀝니다.</li>'
      + '</ol></div>';
    h += '<p class="hint" style="margin:8px 0 0">· 새 테이블은 boseong_ 접두사만 만들며 sasang-2027 테이블은 건드리지 않습니다.<br>· SQL 파일에는 실명 연락처가 들어 있으니 GitHub 등 공개된 곳에는 올리지 마세요.</p>';
  }
  h += '<div class="s-actions"><button type="button" class="btn key" data-act="recheckLive">🔄 다시 연결 확인</button><button type="button" class="btn fill" data-act="closeSheet">닫기</button></div>';
  $('sheetBody').innerHTML = h;
}
function renderPushSheet() {
  $('sheetTitle').textContent = '🔔 웹 푸시 알림';
  $('sheetSub').textContent = '무료 웹 푸시 (앱 설치 없이도 홈 화면 추가 가능)';
  var granted = (typeof Notification !== 'undefined' && Notification.permission === 'granted');
  var h = '<div class="sn-sum">'
    + '① 아래 <b>이 기기에서 알림 받기</b>를 누르면 이 기기가 구독을 등록합니다.<br>'
    + '② 근무 변경·대체 요청 화면의 <b>🔔 웹 푸시 보내기</b>로 구독한 사람에게 알림을 보냅니다.<br>'
    + '③ 보내기(발송 함수 send-push-boseong)는 Supabase Edge Function 을 한 번 배포해야 동작합니다.'
    + '</div>';
  h += '<p class="hint" style="margin:8px 0 0">현재 이 기기 알림 권한: <b>' + (granted ? '허용됨' : (typeof Notification === 'undefined' ? '지원 안 함' : Notification.permission)) + '</b> · 실시간 DB: <b>' + (MODE === 'live' ? '연결됨' : '대기') + '</b></p>';
  h += '<label class="lbl" for="pushHook">발송 함수 주소 (비워 두면 기본값)</label><input class="inp" id="pushHook" type="text" value="' + esc(lsGet('push_hook', '')) + '" placeholder="' + esc(PUSH_FN) + '" autocomplete="off">';
  h += '<label class="lbl" for="pushSecret">관리 비밀값 (x-push-secret)</label><input class="inp" id="pushSecret" type="password" value="' + esc(lsGet('push_secret', '')) + '" placeholder="Edge Function 시크릿과 같은 값" autocomplete="off">';
  h += '<div class="s-actions"><button type="button" class="btn fill" data-act="savePushCfg">발송 설정 저장</button></div>';
  h += '<div class="s-actions"><button type="button" class="btn key" data-act="subscribePushNow">🔔 이 기기에서 알림 받기</button><button type="button" class="btn fill" data-act="closeSheet">닫기</button></div>';
  $('sheetBody').innerHTML = h;
}

/* ---------------- 14. 웹 푸시 ---------------- */
function urlBase64ToUint8Array(base64String) {
  var padding = '='.repeat((4 - base64String.length % 4) % 4);
  var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  var raw = window.atob(base64);
  var out = new Uint8Array(raw.length);
  for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
function renderPushStatus() {
  var el = $('pushStatus'); if (!el) return;
  var perm = (typeof Notification !== 'undefined') ? Notification.permission : 'unsupported';
  var bits = ['알림 권한: ' + (perm === 'granted' ? '허용됨' : perm === 'denied' ? '차단됨' : perm === 'unsupported' ? '지원 안 함' : '아직 묻지 않음')];
  bits.push('실시간 DB: ' + (MODE === 'live' ? '연결됨' : '대기'));
  el.textContent = bits.join(' · ') + ' — 근무 변경·대체 요청 알림을 이 기기로 받을 수 있습니다.';
}
function subscribePush() {
  if (typeof Notification === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    toast('이 브라우저는 웹 푸시를 지원하지 않습니다');
    return;
  }
  Notification.requestPermission().then(function (perm) {
    if (perm !== 'granted') { toast('알림 권한을 허용해 주세요'); renderPushStatus(); return; }
    return navigator.serviceWorker.register('./sw.js').then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) { return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }); });
    }).then(function (sub) {
      var j = sub.toJSON ? sub.toJSON() : {};
      var p256 = (j.keys && j.keys.p256dh) || '', auth = (j.keys && j.keys.auth) || '';
      var row = { endpoint: j.endpoint || sub.endpoint, p256dh: p256, auth: auth, member: state.myName || '', created_at: new Date().toISOString() };
      if (MODE === 'live') {
        return sbReq('POST', 'boseong_push_subs?on_conflict=endpoint', row, 'resolution=merge-duplicates,return=minimal')
          .then(function () { toast('이 기기를 알림 구독에 등록했습니다'); renderPushStatus(); })
          .catch(function () { toast('구독 저장 실패 — 잠시 후 다시 시도해 주세요'); });
      }
      lsSet('push_sub', JSON.stringify(row));
      toast('알림 권한 허용됨 — 실시간 DB 연결 후 구독이 저장됩니다');
      renderPushStatus();
    });
  }).catch(function (e) {
    toast('알림 설정을 마치지 못했습니다: ' + String(e && e.message ? e.message : e).slice(0, 60));
  });
}
function sendPushNow(title, body) {
  if (MODE !== 'live') { openSheetObj({ type: 'sql' }); return; }
  var hook = lsGet('push_hook', '') || PUSH_FN;
  var secret = lsGet('push_secret', '');
  if (!secret) { openSheetObj({ type: 'push' }); toast('웹 푸시 발송 서버(send-push-boseong)가 아직 설정되지 않았습니다 — 지금은 문자·카톡으로 알려 주세요'); return; }
  fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-push-secret': secret }, body: JSON.stringify({ kind: 'boseong', title: title, body: body, url: './index.html', tag: 'boseong' }) })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json().catch(function () { return {}; }); })
    .then(function (j) { toast('웹 푸시를 보냈습니다' + (j && j.sent != null ? ' (' + j.sent + '명)' : '')); })
    .catch(function (e) { toast('웹 푸시 발송 실패 — 문자·카톡을 사용해 주세요'); });
}

/* ---------------- 15. 오늘 탭 - 문구·링크 ---------------- */
function updateHandoverMsgFromBoard() { /* renderHandover 안에서 처리 */ }

/* ---------------- 16. 이벤트 ---------------- */
function onDocClick(e) {
  var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
  if (!el) {
    var tab0 = e.target && e.target.closest ? e.target.closest('.tab') : null;
    if (tab0) { showTab(tab0.getAttribute('data-tab')); return; }
    return;
  }
  var act = el.getAttribute('data-act');
  var s = state.sheet;

  /* 링크형 버튼이 꺼져 있을 때 안내 */
  if (act === 'closeSheet') { closeSheet(); return; }
  if (el.tagName === 'A' && el.classList.contains('off') && (el.id === 'handoverSms' || el.id === 'repSms' || el.id === 'repCall' || el.id === 'swapSms')) {
    if (e.preventDefault) e.preventDefault();
    if (el.id === 'handoverSms') toast(MODE === 'live' ? '다음 2일 근무자 중 연락처가 있는 사람이 없습니다 — 문구를 복사해 보내 주세요' : '실시간 DB 연결 후 번호가 표시됩니다 — 지금은 문구 복사로 보내 주세요');
    else if (el.id === 'swapSms') toast('가능으로 표시·체크한 사람 중 번호가 있는 사람이 없습니다');
    else toast('연락처에서 받는 사람을 먼저 체크하세요');
    return;
  }
  /* data-act 있는 일반 링크(전화·문자)는 기본 동작 */
  if (el.tagName === 'A') return;

  switch (act) {
    case 'lockApp': lockApp(); break;
    case 'refreshSync': manualRefresh(); break;
    case 'recheckLive': manualRefresh(); break;
    case 'openSql': openSheetObj({ type: 'sql' }); break;
    case 'openPushInfo': openSheetObj({ type: 'push' }); break;
    case 'subscribePush': case 'subscribePushNow': subscribePush(); break;
    case 'savePushCfg': {
      lsSet('push_hook', String(($('pushHook') || {}).value || '').trim());
      lsSet('push_secret', String(($('pushSecret') || {}).value || '').trim());
      toast('발송 설정을 이 기기에 저장했습니다');
      break;
    }

    /* 탭 이동 */
    case 'gotoLibrary': showTab('library'); if ($('libStory') && $('libStory').scrollIntoView) $('libStory').scrollIntoView({ block: 'start' }); break;
    case 'gotoLibraryFeed': showTab('library'); if ($('libFeed') && $('libFeed').scrollIntoView) $('libFeed').scrollIntoView({ block: 'start' }); break;

    /* 오늘 탭 */
    case 'toggleStudy': toggleStudy(); break;
    case 'copyHandover': copyText(($('handoverMsg') || {}).value || '', '인계 문구를 복사했습니다 — 카톡에 붙여넣어 보내세요'); break;
    case 'regenHandover': if ($('handoverMsg')) $('handoverMsg').value = handoverText(); updateHandoverLinks(); toast('문구를 다시 만들었습니다'); break;
    case 'setKey': toggleKey(el.getAttribute('data-room'), el.getAttribute('data-v')); break;
    case 'askReset': $('chkResetConfirm').hidden = false; $('chkResetBtn').hidden = true; break;
    case 'cancelReset': $('chkResetConfirm').hidden = true; $('chkResetBtn').hidden = false; break;
    case 'doReset': doResetChk(); break;
    case 'askPatrolReset': $('patrolResetConfirm').hidden = false; $('patrolResetBtn').hidden = true; break;
    case 'cancelPatrolReset': $('patrolResetConfirm').hidden = true; $('patrolResetBtn').hidden = false; break;
    case 'doPatrolReset': doPatrolReset(); break;

    /* 근무표 */
    case 'prevMonth': shiftMonth(-1); break;
    case 'nextMonth': shiftMonth(1); break;
    case 'openDay': openDaySheet(el.getAttribute('data-date')); break;
    case 'toggleAvail': {
      if (!state.myName) { toast('먼저 「내 이름」을 입력해 주세요'); if ($('myName')) $('myName').focus(); break; }
      var nv = cycleAvail(state.myName, el.getAttribute('data-date'));
      toast(nv === 'ok' ? fmtDateShort(el.getAttribute('data-date')) + ' 가능으로 표시' : nv === 'no' ? fmtDateShort(el.getAttribute('data-date')) + ' 불가로 표시' : '표시를 해제했습니다');
      break;
    }
    case 'availDow': {
      if (!state.myName) { toast('먼저 「내 이름」을 입력해 주세요'); if ($('myName')) $('myName').focus(); break; }
      var dw = +el.getAttribute('data-dow');
      var yy = state.viewY, mm = state.viewM, dim = new Date(yy, mm + 1, 0).getDate(), cc = 0;
      for (var dd = 1; dd <= dim; dd++) { var kk = yy + '-' + pad2(mm + 1) + '-' + pad2(dd); if (new Date(yy, mm, dd).getDay() === dw) { setAvail(state.myName, kk, 'ok'); cc++; } }
      toast((dw === 6 ? '토요일 ' : '일요일 ') + cc + '일을 가능으로 표시했습니다');
      break;
    }
    case 'availClearMonth': {
      if (!state.myName) break;
      var y2 = state.viewY, m2 = state.viewM, dim2 = new Date(y2, m2 + 1, 0).getDate();
      for (var d2 = 1; d2 <= dim2; d2++) { var k2 = y2 + '-' + pad2(m2 + 1) + '-' + pad2(d2); if (DB.avail[state.myName + '|' + k2]) setAvail(state.myName, k2, null); }
      toast('이 달 표시를 지웠습니다');
      break;
    }
    case 'doneSwap': finishSwap(el.getAttribute('data-id')); toast('완료로 처리했습니다'); break;
    case 'delSwap': deleteSwap(el.getAttribute('data-id')); toast('요청을 삭제했습니다'); break;

    /* 날짜 시트 */
    case 'daySlot': if (s && s.type === 'day') { s.slot = el.getAttribute('data-v'); renderDaySheet(); } break;
    case 'dayRemove': if (s && s.type === 'day') {
      var slotR = el.getAttribute('data-slot'), idxR = +el.getAttribute('data-idx');
      var arr = entries(s.date, slotR).slice();
      var removed = arr.splice(idxR, 1);
      writeShift(s.date, slotR, arr, null);
      renderDaySheet();
      toast((removed[0] ? removed[0].n + ' ' : '') + '뺐습니다');
    } break;
    case 'dayAdd': if (s && s.type === 'day') {
      var slotA = el.getAttribute('data-slot');
      var inp = $('dayAdd_' + slotA);
      var nm = String(inp ? inp.value : '').trim();
      if (!nm) { toast('이름을 입력해 주세요'); if (inp) inp.focus(); break; }
      if (nm.length > 20) nm = nm.slice(0, 20);
      var a = entries(s.date, slotA).slice();
      if (a.some(function (x) { return sameName(x.n, nm); })) { toast('이미 들어 있는 이름입니다'); break; }
      a.push({ n: nm, q: '' });
      writeShift(s.date, slotA, a, null);
      if (inp) inp.value = '';
      renderDaySheet(); toast(nm + ' 님을 ' + SLOTS[slotA].label + '에 넣었습니다');
    } break;
    case 'dayPick': if (s && s.type === 'day') {
      var nm2 = el.getAttribute('data-name'); var slotP = s.slot;
      var cur = entries(s.date, slotP).slice();
      var at = -1; cur.forEach(function (x, i) { if (sameName(x.n, nm2)) at = i; });
      if (at >= 0) { cur.splice(at, 1); writeShift(s.date, slotP, cur, null); toast(nm2 + ' 님을 뺐습니다'); }
      else { cur.push({ n: nm2, q: '' }); writeShift(s.date, slotP, cur, null); toast(nm2 + ' 님을 ' + SLOTS[slotP].label + '에 넣었습니다'); }
      renderDaySheet();
    } break;
    case 'saveDayMemo': if (s && s.type === 'day') {
      var mv = String(($('dayMemo') || {}).value || '').trim().slice(0, 80);
      writeDateMemo(s.date, mv); renderDaySheet(); toast(mv ? '메모를 저장했습니다' : '메모를 지웠습니다');
    } break;
    case 'dayMyAvail': if (s && s.type === 'day') {
      if (!state.myName) break;
      var vv = el.getAttribute('data-v');
      setAvail(state.myName, s.date, vv === 'none' ? null : vv);
      renderDaySheet();
      toast(vv === 'ok' ? '이 날 가능으로 표시했습니다' : vv === 'no' ? '이 날 불가로 표시했습니다' : '표시를 해제했습니다');
    } break;
    case 'openSwap': openSwapSheet(el.getAttribute('data-date'), el.getAttribute('data-slot') || ''); break;

    /* 대체 요청 시트 */
    case 'swapSlot': if (s && s.type === 'swap') {
      s.slot = el.getAttribute('data-v') || '';
      if (!s.edited) s.msg = swapText(s.date, s.slot);
      renderSwapSheet();
    } break;
    case 'copySwap': if (s && s.type === 'swap') copyText(($('swapMsg') || {}).value || s.msg, '대체 요청 문구를 복사했습니다 — 카톡방에 붙여넣어 주세요'); break;
    case 'pushSwap': if (s && s.type === 'swap') {
      var msgP = ($('swapMsg') || {}).value || s.msg;
      sendPushNow('🔄 보성회 근무 대체 요청', msgP);
    } break;
    case 'submitSwap': if (s && s.type === 'swap') {
      var msgS = ($('swapMsg') || {}).value || s.msg;
      var req = state.myName || '';
      addSwap(s.date, s.slot, req, namesOnly(s.date, s.slot), msgS).then(function () {
        closeSheet(); toast(MODE === 'live' ? '대체 요청을 등록했습니다 — 모두의 근무표에 표시됩니다' : '대체 요청을 이 기기에 등록했습니다');
      });
    } break;

    /* 문자보고 */
    case 'copyReport': copyText(rep ? repText() : '', '보고 문구를 복사했습니다'); break;
    case 'deselCtc': { var id0 = el.getAttribute('data-id'); setSel(getSel().filter(function (x) { return x !== id0; })); renderContacts(); updateReport(); } break;
    case 'copyPhone': copyText(el.getAttribute('data-phone'), '전화번호를 복사했습니다'); break;

    /* 연찬 노트 */
    case 'openStudy': openStudySheet(el.getAttribute('data-key')); break;
    case 'snStatus': if (s && s.type === 'study') { s.note.status = el.getAttribute('data-v'); renderStudySheet(); } break;
    case 'saveStudy': if (s && s.type === 'study') {
      var author = String(($('snAuthor') || {}).value || '').trim().slice(0, 20);
      s.author = author;
      var saved = saveNote(STUDY_BY_ID[s.id].key, author, studySheetNote());
      s.note.updated_at = saved.updated_at;
      if ($('snSaved')) $('snSaved').textContent = '마지막 저장: ' + new Date().toTimeString().slice(0, 5) + ' ✓';
      renderNotesCard();
    } break;
    case 'copyStudy': if (s && s.type === 'study') copyText(studyShareText(), '연찬 노트를 복사했습니다 — 카톡에 붙여넣어 나눠 보세요'); break;

    /* 〈엄호〉 1~53 목차 · 핵심 요점 · 연찬 (공유 웹앱 — 저작권 안전) */
    case 'openEomho': if (e && e.preventDefault) e.preventDefault(); openEomhoReader(el.getAttribute('data-sec')); break;
    case 'emGo': emGo(el.getAttribute('data-v')); break;
    case 'emRange': if (s && s.type === 'eomho') { emSyncDom(); s.range = parseInt(el.getAttribute('data-v'), 10) || 0; renderEomhoSheet(); } break;
    case 'emSize': if (s && s.type === 'eomho') {
      emSyncDom();
      var szE = el.getAttribute('data-v'); if (szE !== 's' && szE !== 'm' && szE !== 'l') szE = 'm';
      s.size = szE; lsSet('eomho_fs', szE);
      var scE = document.querySelector('.sheet-card'); var topE = scE ? scE.scrollTop : 0;
      renderEomhoSheet(); if (scE) scE.scrollTop = topE;
    } break;
    case 'emStatus': if (s && s.type === 'eomho') {
      emSyncDom(); s.note.status = el.getAttribute('data-v') || 'before';
      emSaveNote(); renderEomhoSheet();
    } break;
    case 'emSave': if (s && s.type === 'eomho') { emSaveNote(); } break;
    case 'emCopy': if (s && s.type === 'eomho') { emSyncDom(); copyText(emShareText(), '연찬 노트를 복사했습니다 — 카톡에 붙여넣어 나눠 보세요'); } break;

    /* OX */
    case 'oxAnswer': oxAnswer(el.getAttribute('data-v')); break;
    case 'oxNext': oxState.idx++; renderOX(); break;
    case 'oxRestart': oxInit(); renderOX(); break;
    case 'oxRetryWrong': {
      var wrongIdx = [];
      oxState.order.forEach(function (qi, k3) { var a3 = oxState.answers[k3]; if (!a3 || !a3.correct) wrongIdx.push(qi); });
      oxInit(wrongIdx.length ? wrongIdx : null); renderOX();
    } break;
    case 'saveVow': saveVow(); break;
    case 'doCopyArea': { var ca = $('copyArea'); if (ca) { try { ca.select(); document.execCommand('copy'); toast('복사했습니다'); } catch (err) { toast('길게 눌러 복사해 주세요'); } } } break;
    default: break;
  }
}
function onDocInput(e) {
  var t = e.target; if (!t) return;
  if (t.id === 'handoverMsg') { updateHandoverLinks(); return; }
  if (t.id === 'hallMemo') { lsSet('hallmemo_' + state.chkDate, t.value); return; }
  if (t.id === 'saEvent') { lsSet('sa_' + state.chkDate + '_event', t.value); return; }
  if (t.id === 'saNote') { lsSet('sa_' + state.chkDate + '_note', t.value); return; }
  if (t.id === 'chkMemo') { lsSet('chk_' + state.chkDate + '_memo', t.value); return; }
  if (t.id === 'repNote') { if (rep) { rep.note = t.value; saveRep(); updateReport(); } return; }
  if (t.id === 'repName') { if (rep) { rep.name = t.value; saveRep(); updateReport(); } return; }
  if (t.id === 'myName') { state.myName = t.value.trim(); lsSet('my_name', state.myName); renderBoard(); renderMyAvail(); renderNotesCard(); return; }
  if (t.id === 'ctcSearch') { renderContacts(); return; }
  if (t.id === 'emUnderline' || t.id === 'emReflect' || t.id === 'emPractice' || t.id === 'emAuthor') { if (state.sheet && state.sheet.type === 'eomho') emSyncDom(); return; }
  if (t.id === 'memberSearch') { renderMemberList(); return; }
  if (t.id === 'swapMsg') { if (state.sheet && state.sheet.type === 'swap') state.sheet.edited = true; updateSwapLinks(); return; }
  if (t.id === 'dayPickSearch') { if (state.sheet && state.sheet.type === 'day') { state.sheet.pickQ = t.value; var pos = t.selectionStart; renderDaySheet(); var s2 = $('dayPickSearch'); if (s2) { try { s2.focus(); s2.setSelectionRange(pos, pos); } catch (err) {} } } return; }
  if (t.id === 'snAuthor') { if (state.sheet && state.sheet.type === 'study') { var a = t.value.trim(); state.sheet.author = a; var ex = noteFor(STUDY_BY_ID[state.sheet.id].key, a); if (ex) { state.sheet.note = { underline: ex.underline || '', reflection: ex.reflection || '', practice: ex.practice || '', status: ex.status || 'before', updated_at: ex.updated_at || '' }; var cur = studySheetNote(); state.sheet.note.underline = cur.underline; state.sheet.note.reflection = cur.reflection; state.sheet.note.practice = cur.practice; } } return; }
  if (t.id === 'snUnderline' || t.id === 'snReflect' || t.id === 'snPractice') { return; }
}
function onDocChange(e) {
  var t = e.target; if (!t) return;
  if (t.hasAttribute && t.hasAttribute('data-chk') && t.closest('#chkList')) {
    var k = state.chkDate; chkSet(k, t.getAttribute('data-chk'), t.checked);
    if ($('chkProgress')) $('chkProgress').textContent = chkCount(k) + ' / ' + CHECK_ITEMS.length + ' 완료';
    if (rep && rep.date === k) renderReport();
    return;
  }
  if (t.hasAttribute && t.hasAttribute('data-chk') && t.closest('#repChecks')) {
    if (rep) { chkSet(rep.date, t.getAttribute('data-chk'), t.checked); updateReport(); if (rep.date === state.chkDate) renderChecklist(); }
    return;
  }
  if (t.hasAttribute && t.hasAttribute('data-patrol')) { patrolSet(state.chkDate, t.getAttribute('data-patrol'), t.checked); renderPatrol(); return; }
  if (t.hasAttribute && t.hasAttribute('data-ctcsel')) { toggleSel(t.getAttribute('data-ctcsel'), t.checked); if (!t.checked) renderContacts(); return; }
  if (t.hasAttribute && t.hasAttribute('data-swap-pick')) { if (state.sheet && state.sheet.type === 'swap') { state.sheet.picked[t.getAttribute('data-swap-pick')] = t.checked; updateSwapLinks(); } return; }
  if (t.id === 'chkDate') { state.chkDate = t.value || todayKey(); ssSet('chk_date', state.chkDate); renderChecklist(); renderMemo(); return; }
  if (t.id === 'repDate') { if (rep) { rep.date = t.value || todayKey(); var sl = slotsFor(rep.date); if (sl.indexOf(rep.slot) < 0) rep.slot = defaultSlot(rep.date); saveRep(); renderReport(); } return; }
  if (t.id === 'repSlot') { if (rep) { rep.slot = t.value; saveRep(); renderReport(); } return; }
  if (t.id === 'crewDate' || t.id === 'crewSlot') return;
  if (t.id === 'snAuthor') { // on blur: refresh author from note
    return;
  }
}
function onDocKeydown(e) {
  var t = e.target; if (!t) return;
  if (e.key === 'Enter' && t.getAttribute && t.getAttribute('data-dayadd')) {
    e.preventDefault();
    var slot = t.getAttribute('data-dayadd');
    var btn = document.querySelector('#sheetBody [data-act="dayAdd"][data-slot="' + slot + '"]');
    if (btn) btn.click();
    return;
  }
  if (t.id === 'dayPickSearch') return;
}
function toggleKey(room, v) {
  var k = state.chkDate, cur = keyGet(k, room);
  keySet(k, room, cur === v ? '' : v);
  renderJournal();
}
function shiftMonth(delta) {
  var d = new Date(state.viewY, state.viewM + delta, 1);
  state.viewY = d.getFullYear(); state.viewM = d.getMonth();
  renderBoard(); renderMyAvail();
}
function manualRefresh() {
  toast(MODE === 'live' ? '새로 고치는 중…' : '실시간 연결을 확인하는 중…');
  if (MODE === 'live') { refreshFromServer(false).then(function (ok) { if (ok) toast('최신 내용으로 맞췄습니다'); else toast('연결이 되지 않습니다 — 잠시 후 다시 시도해 주세요'); }); return; }
  detectLive().then(function (ok) {
    if (ok) return refreshFromServer(false).then(function () { toast('● 실시간 동기화가 켜졌습니다'); if (state.sheet && state.sheet.type === 'sql') renderSheet(); });
    toast('아직 실시간 DB가 준비되지 않았습니다 — SQL 1회 적용이 필요합니다');
  });
}

/* ---------------- 17. PIN 잠금 ---------------- */
var pinBuf = '';
var pinChecking = false;
function sha256Hex(str) {
  if (window.crypto && window.crypto.subtle && window.TextEncoder) {
    var data = new TextEncoder().encode(str);
    return window.crypto.subtle.digest('SHA-256', data).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('00' + b.toString(16)).slice(-2); }).join('');
    });
  }
  /* crypto.subtle 이 없는 환경(구형·비보안 컨텍스트)용 대체 확인 */
  return Promise.resolve('fallback:' + window.btoa(str));
}
function renderDots() {
  var dots = document.querySelectorAll('#lockDots i');
  for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i < pinBuf.length);
}
function showLock(msg, bad) {
  $('lockScreen').hidden = false;
  $('appRoot').hidden = true;
  document.body.classList.remove('locked');
  pinBuf = ''; renderDots();
  var m = $('lockMsg'); m.textContent = msg || 'PIN 4자리를 눌러 주세요'; m.classList.toggle('bad', !!bad);
}
function lockApp() {
  lsDel('lock_ok');
  state.unlocked = false;
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  closeSheet();
  showLock('잠갔습니다 — PIN 4자리를 눌러 주세요');
}
function tryPin() {
  if (pinBuf.length < 4 || pinChecking) return;
  pinChecking = true;
  var input = pinBuf;
  sha256Hex('sasang-boseong:' + input).then(function (hex) {
    pinChecking = false;
    var ok = (hex === PIN_HASH) || (PIN_HASH === 'fallback:' && input === '2027' && false);
    if (ok) {
      lsSet('lock_ok', PIN_HASH);
      $('lockScreen').hidden = true;
      unlockApp();
    } else {
      var m = $('lockMsg'); m.textContent = 'PIN이 맞지 않습니다. 다시 눌러 주세요'; m.classList.add('bad');
      pinBuf = ''; renderDots();
    }
  }).catch(function () { pinChecking = false; pinBuf = ''; renderDots(); });
}
function keypadPress(key) {
  if (pinChecking) return;
  if (key === 'del') { pinBuf = pinBuf.slice(0, -1); renderDots(); return; }
  if (!/^[0-9]$/.test(key)) return;
  if (pinBuf.length >= 4) return;
  pinBuf += key; renderDots();
  if (pinBuf.length === 4) tryPin();
}

/* ---------------- 18. 시작 ---------------- */
function unlockApp() {
  state.unlocked = true;
  $('appRoot').hidden = false;
  document.body.classList.remove('locked');
  var now = new Date();
  state.viewY = now.getFullYear(); state.viewM = now.getMonth();
  /* ?d=YYYY-MM-DD 로 들어오면 그 달을 보여 준다 */
  var qd = todayKey();
  state.viewY = +qd.slice(0, 4); state.viewM = +qd.slice(5, 7) - 1;
  state.chkDate = todayKey();
  if (!state.myName) state.myName = lsGet('my_name', '');
  rep = loadRep();
  if ($('topDate')) $('topDate').textContent = fmtDateShort(todayKey()).replace(/[()]/g, '').trim();
  injectStudyButtons();
  updateEomhoEntry();
  showTab(state.tab, true);
  renderSyncBadge();
  renderToday();
  renderSyncBadge();
  /* 실시간 연결: 먼저 테이블 존재 확인 → 있으면 바로 불러오기 */
  detectLive().then(function (ok) {
    if (ok) return refreshFromServer(false).then(function () { startPoll(); flushPending(); });
    startPoll();
  });
  loadFeed();
}
function startPoll() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(function () {
    if (document.hidden) return;
    refreshFromServer(true);
  }, 4000);
}
function init() {
  initLocalDB();
  /* 이벤트 */
  document.addEventListener('click', onDocClick);
  document.addEventListener('input', onDocInput);
  document.addEventListener('change', onDocChange);
  document.addEventListener('keydown', onDocKeydown);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && state.unlocked) { refreshFromServer(true); } });
  window.addEventListener('focus', function () { if (state.unlocked) refreshFromServer(true); });
  var kp = $('keypad');
  if (kp) kp.addEventListener('click', function (e) { var b = e.target.closest('button[data-key]'); if (b) keypadPress(b.getAttribute('data-key')); });
  document.addEventListener('keydown', function (e) {
    if ($('lockScreen').hidden) return;
    if (/^[0-9]$/.test(e.key)) keypadPress(e.key);
    else if (e.key === 'Backspace') keypadPress('del');
  });
  /* 잠금 상태 확인 */
  if (lsGet('lock_ok', '') === PIN_HASH) { $('lockScreen').hidden = true; unlockApp(); }
  else showLock();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
