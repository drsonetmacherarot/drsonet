/**
 * ডাঃ সনেট মাছের আড়ৎ — ওয়েবসাইট থেকে গুগল শিটে একমুখী কপি।
 * শিটে কিছু লিখবেন না; প্রতি সিঙ্কে ওয়েবসাইটের তথ্য দিয়ে সারিগুলো আপডেট হয়।
 * প্রথম ৭টি ট্যাব ওয়েবসাইটের পেজের মতো হিসাব (আয় ব্যয়, ম্যানাজার, অগ্রিম খাতা, দাগ, দাগ খতিয়ান,
 * সাপ্লাইয়ার, সাপ্লাইয়ার খতিয়ান); "ডাটা - …" ট্যাবগুলো ডাটাবেসের প্রতিটি সারির কপি।
 * সেটআপ: README.md দেখুন (Script Properties-এ SYNC_TOKEN দিন, তারপর মেনু থেকে
 * "প্রতি ১ মিনিটে চালু করুন")।
 */
var SYNC_URL = "https://drsonetmacherarot.site/api/sheet-sync";
var BATCH = 1000;
var TIME_LIMIT_MS = 4.5 * 60 * 1000;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("আড়ৎ সিঙ্ক")
    .addItem("এখনই সিঙ্ক", "syncNow")
    .addItem("প্রতি ১ মিনিটে চালু করুন", "installTrigger")
    .addItem("সব নতুন করে আনুন", "resyncAll")
    .addToUi();
}

/** Runs syncNow every minute (replaces an earlier schedule). */
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "syncNow") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("syncNow").timeBased().everyMinutes(1).create();
  syncNow();
}

/** Forgets what was copied and copies every row again (tabs are kept, rows are updated). */
function resyncAll() {
  PropertiesService.getScriptProperties().deleteProperty("STATE");
  syncNow();
}

function syncNow() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty("SYNC_TOKEN");
    if (!token) throw new Error("Script Properties-এ SYNC_TOKEN দেওয়া হয়নি");
    var url = props.getProperty("SYNC_URL") || SYNC_URL;
    var state = JSON.parse(props.getProperty("STATE") || '{"cursors":{},"deletedCursor":0}');
    var ack = [];
    var changed = !state.reportsBuilt;
    var started = Date.now();
    for (var round = 0; round < 100; round++) {
      var res = callSite(url, token, {
        cursors: state.cursors,
        deletedCursor: state.deletedCursor,
        archiveAck: ack,
        limit: BATCH,
      });
      ack = [];
      var more = false;
      var titles = {};
      res.tables.forEach(function (t) {
        titles[t.table] = t.title;
        if (t.rows.length) {
          upsertRows(t.title, t.headers, t.rows);
          changed = true;
        }
        state.cursors[t.table] = t.cursor;
        more = more || t.more;
      });
      if (res.deleted.rows.length) {
        deleteRows(res.deleted.rows, titles);
        changed = true;
      }
      state.deletedCursor = res.deleted.cursor;
      more = more || res.deleted.more;
      if (res.archive.rows.length) {
        appendArchive(res.archive.title, res.archive.headers, res.archive.rows);
        // The site deletes these old কার্যক্রম lines only after this confirmation.
        ack = res.archive.rows.map(function (r) {
          return String(r[0]);
        });
        more = true;
      }
      props.setProperty("STATE", JSON.stringify(state));
      props.setProperty("LAST_SYNC", new Date().toISOString());
      if (!more || Date.now() - started > TIME_LIMIT_MS) break;
    }
    if (ack.length) {
      callSite(url, token, { cursors: state.cursors, deletedCursor: state.deletedCursor, archiveAck: ack, limit: 1 });
    }
    // The page tabs (আয় ব্যয়, ম্যানাজার, দাগ …) are rebuilt whole, only when something changed.
    if (changed) {
      callSite(url, token, { reports: true }).reports.forEach(function (r, i) {
        writeReport(r.title, r.headers, r.rows, i);
      });
      state.reportsBuilt = true;
      props.setProperty("STATE", JSON.stringify(state));
    }
  } finally {
    lock.releaseLock();
  }
}

function callSite(url, token, body) {
  var response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + token },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  var code = response.getResponseCode();
  var text = response.getContentText();
  if (code !== 200) throw new Error("ওয়েবসাইট উত্তর দিয়েছে " + code + ": " + text.slice(0, 200));
  return JSON.parse(text);
}

function sheetFor(title, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(title);
  if (!sh) {
    sh = ss.insertSheet(title);
    sh.setFrozenRows(1);
  }
  if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
  sh.getRange("A:A").setNumberFormat("@");
  sh.hideColumns(1);
  return sh;
}

function keyIndex(sh) {
  var last = sh.getLastRow();
  var index = {};
  if (last > 1) {
    sh.getRange(2, 1, last - 1, 1)
      .getValues()
      .forEach(function (r, i) {
        index[String(r[0])] = i + 2;
      });
  }
  return index;
}

/** Updates rows whose key is already in the tab and appends the rest. */
function upsertRows(title, headers, rows) {
  var sh = sheetFor(title, headers);
  var last = Math.max(sh.getLastRow(), 1);
  var index = keyIndex(sh);
  var updates = [];
  var appends = [];
  rows.forEach(function (r) {
    var at = index[String(r[0])];
    if (at) updates.push([at, r]);
    else {
      index[String(r[0])] = last + 1 + appends.length;
      appends.push(r);
    }
  });
  if (updates.length > 200) {
    var block = sh.getRange(2, 1, last - 1, headers.length).getValues();
    updates.forEach(function (u) {
      block[u[0] - 2] = u[1];
    });
    sh.getRange(2, 1, block.length, headers.length).setValues(block);
  } else {
    updates.forEach(function (u) {
      sh.getRange(u[0], 1, 1, headers.length).setValues([u[1]]);
    });
  }
  if (appends.length) sh.getRange(last + 1, 1, appends.length, headers.length).setValues(appends);
}

function deleteRows(list, titles) {
  var byTitle = {};
  list.forEach(function (d) {
    var title = titles[d.table];
    if (!title) return;
    (byTitle[title] = byTitle[title] || []).push(String(d.key));
  });
  Object.keys(byTitle).forEach(function (title) {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(title);
    if (!sh) return;
    var index = keyIndex(sh);
    byTitle[title]
      .map(function (k) {
        return index[k];
      })
      .filter(function (at) {
        return at;
      })
      .sort(function (a, b) {
        return b - a;
      })
      .forEach(function (at) {
        sh.deleteRow(at);
      });
  });
}

/** Appends old কার্যক্রম lines once (a line already in the tab is not added again). */
function appendArchive(title, headers, rows) {
  var sh = sheetFor(title, headers);
  var index = keyIndex(sh);
  var fresh = rows.filter(function (r) {
    return !index[String(r[0])];
  });
  if (fresh.length) sh.getRange(Math.max(sh.getLastRow(), 1) + 1, 1, fresh.length, headers.length).setValues(fresh);
}

/** Replaces a page tab's contents; new page tabs are placed first, in the website's order. */
function writeReport(title, headers, rows, position) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(title);
  if (!sh) {
    sh = ss.insertSheet(title, position);
    sh.setFrozenRows(1);
    sh.setFrozenColumns(1);
  }
  var width = headers.length;
  if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
  if (sh.getMaxRows() < rows.length + 1) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
  sh.clearContents();
  headers.forEach(function (h, i) {
    // Dates and phone numbers stay as written (no date guessing, no lost leading 0).
    if (h === "তারিখ" || h === "ফোন") sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat("@");
  });
  sh.getRange(1, 1, 1, width).setValues([headers]).setFontWeight("bold");
  if (rows.length) sh.getRange(2, 1, rows.length, width).setValues(rows);
}
