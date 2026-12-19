// Couple Quest: keeps the app's data in this Google Sheet.
// How to use: Extensions > Apps Script, paste this whole file, save, then
// Deploy > New deployment > Web app, "Execute as: Me", "Who has access: Anyone", and paste the /exec URL in the app.
//
// Tab "data" holds the app's data (do not edit it by hand). Tabs "hearts", "points" and "quests" are
// easy-to-read copies, rewritten after every save.
// The first app that talks to this script sets a secret. After that only that app's secret is accepted.
// To start over with another app: Project Settings > Script Properties > delete "token".

var DATA = "data";
var CHUNK = 40000; // a cell holds at most 50,000 characters

function doGet() {
  return out({ ok: true, app: "couple_quest" });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    return out(handle(JSON.parse(e.postData.contents)));
  } catch (err) {
    return out({ ok: false, err: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function out(x) {
  return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
}

function handle(req) {
  var props = PropertiesService.getScriptProperties();
  var token = String(req.token || "");
  if (!/^[0-9a-f]{32,64}$/.test(token)) return { ok: false, err: "token" };
  var known = props.getProperty("token");
  if (!known) props.setProperty("token", token);
  else if (known !== token) return { ok: false, err: "token" };

  var sh = tab(DATA);
  var ver = Number(sh.getRange(1, 2).getValue()) || 0;
  if (req.op === "get") return { ok: true, ver: ver, data: read(sh) };
  if (req.op === "put") {
    if (Number(req.base) !== ver) return { ok: false, conflict: true, ver: ver };
    var data = String(req.data || "");
    JSON.parse(data); // never store something broken
    write(sh, data, ver + 1);
    try { tables(JSON.parse(data)); } catch (err) { /* the easy-to-read tabs are optional */ }
    return { ok: true, ver: ver + 1 };
  }
  return { ok: false, err: "op" };
}

function tab(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function read(sh) {
  var n = sh.getLastRow() - 3;
  if (n < 1) return "";
  return sh.getRange(4, 1, n, 1).getValues().map(function (r) { return String(r[0]).slice(1); }).join("");
}

function write(sh, data, ver) {
  var parts = [];
  // Each piece starts with "~", so the sheet never reads it as a number or a formula. read() drops it again.
  for (var i = 0; i < data.length; i += CHUNK) parts.push(["~" + data.slice(i, i + CHUNK)]);
  var old = sh.getLastRow();
  if (old >= 4) sh.getRange(4, 1, old - 3, 1).clearContent();
  sh.getRange(1, 1, 3, 2).setValues([["version", ver], ["saved", new Date()], ["data below: do not edit", ""]]);
  if (parts.length) sh.getRange(4, 1, parts.length, 1).setNumberFormat("@").setValues(parts);
}

function table(name, head, rows) {
  var sh = tab(name);
  sh.clearContents();
  var all = [head].concat(rows);
  sh.getRange(1, 1, all.length, head.length).setValues(all);
  sh.setFrozenRows(1);
}

function tables(s) {
  var names = {};
  (s.players || []).forEach(function (p) { names[p.id] = p.name; });
  var who = function (id) { return names[id] || id || ""; };
  var when = function (ms) { return ms ? new Date(ms) : ""; };

  table("hearts", ["when", "from", "to", "note"],
    (s.hearts || []).filter(function (h) { return !h.gone; })
      .map(function (h) { return [when(h.at), who(h.from), who(h.to), h.text || ""]; }));

  var cards = {};
  (s.cards || []).forEach(function (c) { cards[c.id] = c; });
  var points = [];
  (s.sheets || []).forEach(function (x) {
    var c = cards[x.cardId] || {};
    (x.stamps || []).forEach(function (st) { points.push([when(st.at), (c.emoji || "") + " " + (c.title || x.cardId), who(c.owner), who(st.by), st.reason || ""]); });
  });
  table("points", ["when", "card", "owner", "given by", "reason"], points);

  table("quests", ["title", "who does it", "who gives", "repeat", "status"],
    (s.quests || []).map(function (q) { return [(q.emoji || "") + " " + q.title, who(q.doer), who(q.giver), q.repeat, q.status || ""]; }));

  table("chat", ["when", "from", "message", "reactions"],
    (s.chat || []).map(function (m) {
      var re = Object.keys(m.re || {}).map(function (k) { return who(k) + " " + m.re[k]; }).join(", ");
      return [when(m.at), who(m.from), m.sticker ? "[sticker: " + m.sticker + "]" : m.text, re];
    }));
}
