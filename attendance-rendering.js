/**
 * Zenith Fitness attendance portal.
 *
 * Use this as a separate Google Apps Script project or merge the functions into
 * your existing script. The portal view is in attandance.html.
 * If you host the HTML on GitHub Pages, deploy this script as a Web App and put
 * that URL in CONFIG.API_URL inside attandance.html.
 */

const ATTENDANCE_SPREADSHEET_ID = "1P8mvHg8_oBXQXZuP69QeJdy-HgvCk8nxOEy2cMkuAfU";

function doGet(e) {
  const action = String((e && e.parameter && e.parameter.action) || "").trim();

  try {
    if (action === "getAttendanceMembers") {
      return getAttendanceMembers_();
    }

    if (action === "getTodayAttendance") {
      return getTodayAttendance_(e.parameter.date);
    }

    if (action === "debugAttendancePortal") {
      return debugAttendancePortal_();
    }

    return HtmlService
      .createHtmlOutputFromFile("attandance")
      .setTitle("Zenith Attendance")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    return attendanceJson_({
      success: false,
      message: "Attendance request failed",
      error: err && err.message ? err.message : String(err)
    });
  }
}

function doPost(e) {
  const data = e && e.parameter ? e.parameter : {};
  const action = String(data.action || "").trim();

  try {
    if (action === "markAttendance") {
      return markAttendance_(data);
    }

    return attendanceJson_({
      success: false,
      message: "Invalid attendance action"
    });
  } catch (err) {
    return attendanceJson_({
      success: false,
      message: "Attendance save failed",
      error: err && err.message ? err.message : String(err)
    });
  }
}

function getAttendanceMembers_() {
  const ss = getAttendanceSpreadsheet_();
  const configs = getAttendanceMemberSourceConfigs_();
  const membersById = {};

  configs.forEach(function (cfg) {
    const sheet = ss.getSheetByName(cfg.name);
    if (!sheet || sheet.getLastRow() < 2) return;

    const values = sheet.getDataRange().getValues();

    for (let i = 1; i < values.length; i++) {
      const row = values[i];
      const admissionId = String(row[cfg.idCol] || "").trim();
      const name = String(row[cfg.nameCol] || "").trim();
      const endDate = parseAttendanceDate_(row[cfg.endDateCol]);

      if (!admissionId || !name || !endDate) continue;

      const existing = membersById[admissionId];
      if (!existing || endDate > existing.endDateRaw) {
        membersById[admissionId] = {
          admissionId: admissionId,
          name: name,
          endDateRaw: endDate,
          endDate: formatAttendanceDate_(endDate),
          sourceSheet: cfg.name
        };
      }
    }
  });

  const members = Object.values(membersById).sort(function (a, b) {
    return a.name.localeCompare(b.name) || a.admissionId.localeCompare(b.admissionId);
  }).map(function (member) {
    return {
      admissionId: member.admissionId,
      name: member.name,
      endDate: member.endDate,
      sourceSheet: member.sourceSheet
    };
  });

  return attendanceJson_({
    success: true,
    members: members
  });
}

function getTodayAttendance_(dateValue) {
  const sheet = getOrCreateAttendanceSheet_(getAttendanceSpreadsheet_());
  const targetDate = parseAttendanceDate_(dateValue) || new Date();
  const targetKey = formatAttendanceDate_(targetDate);
  const lastRow = sheet.getLastRow();
  const present = [];

  if (lastRow < 2) {
    return attendanceJson_({ success: true, date: targetKey, present: present });
  }

  const values = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
  values.forEach(function (row) {
    if (formatAttendanceDate_(row[0]) !== targetKey) return;
    present.push({
      date: targetKey,
      admissionId: String(row[1] || "").trim(),
      name: String(row[2] || "").trim(),
      endDate: formatAttendanceDate_(row[3]),
      markedAt: row[4] ? formatAttendanceDateTime_(row[4]) : "",
      note: String(row[5] || "")
    });
  });

  return attendanceJson_({
    success: true,
    date: targetKey,
    present: present
  });
}

function markAttendance_(data) {
  const admissionId = String(data.admissionId || "").trim();
  const name = String(data.name || "").trim();
  const endDate = parseAttendanceDate_(data.endDate);
  const attendanceDate = parseAttendanceDate_(data.date) || new Date();
  const note = String(data.note || "").trim();

  if (!admissionId || !name || !endDate) {
    return attendanceJson_({
      success: false,
      message: "Admission ID, name, and end date are required"
    });
  }

  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);

  try {
    const ss = getAttendanceSpreadsheet_();
    const sheet = getOrCreateAttendanceSheet_(ss);
    const attendanceKey = formatAttendanceDate_(attendanceDate);

    const existingRow = findAttendanceRow_(sheet, attendanceKey, admissionId);
    if (existingRow > 0) {
      return attendanceJson_({
        success: true,
        duplicate: true,
        message: "Already added for today"
      });
    }

    sheet.appendRow([
      parseAttendanceDateForSheet_(attendanceDate),
      admissionId,
      name,
      parseAttendanceDateForSheet_(endDate),
      parseAttendanceDateForSheet_(new Date()),
      note
    ]);

    const row = sheet.getLastRow();
    sheet.getRange(row, 1).setNumberFormat("dd-MM-yyyy");
    sheet.getRange(row, 4).setNumberFormat("dd-MM-yyyy");
    sheet.getRange(row, 5).setNumberFormat("dd-MM-yyyy hh:mm AM/PM");

    return attendanceJson_({
      success: true,
      message: "Attendance added",
      row: row
    });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function debugAttendancePortal_() {
  const ss = getAttendanceSpreadsheet_();
  const sheets = getAttendanceMemberSourceConfigs_().map(function (cfg) {
    const sheet = ss.getSheetByName(cfg.name);
    return {
      name: cfg.name,
      exists: Boolean(sheet),
      lastRow: sheet ? sheet.getLastRow() : 0
    };
  });

  return attendanceJson_({
    success: true,
    spreadsheetName: ss.getName(),
    spreadsheetId: ss.getId(),
    sheets: sheets
  });
}

function getAttendanceSpreadsheet_() {
  if (ATTENDANCE_SPREADSHEET_ID) {
    return SpreadsheetApp.openById(ATTENDANCE_SPREADSHEET_ID);
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Spreadsheet not found. Set ATTENDANCE_SPREADSHEET_ID in attendance rendering.js.");
  }

  return ss;
}

function findAttendanceRow_(sheet, attendanceKey, admissionId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;

  const values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  const targetId = String(admissionId || "").trim().toLowerCase();

  for (let i = 0; i < values.length; i++) {
    const rowDate = formatAttendanceDate_(values[i][0]);
    const rowId = String(values[i][1] || "").trim().toLowerCase();
    if (rowDate === attendanceKey && rowId === targetId) {
      return i + 2;
    }
  }

  return 0;
}

function getOrCreateAttendanceSheet_(ss) {
  let sheet = ss.getSheetByName("Attendance");
  if (!sheet) {
    sheet = ss.insertSheet("Attendance");
  }

  const headers = ["Date", "Admission ID", "Name", "End Date", "Marked At", "Note"];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  } else {
    const existingHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    const needsHeaders = headers.some(function (header, index) {
      return String(existingHeaders[index] || "").trim() !== header;
    });
    if (needsHeaders) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }

  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight("bold")
    .setBackground("#111827")
    .setFontColor("#ffffff")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");
  sheet.setFrozenRows(1);

  return sheet;
}

function getAttendanceMemberSourceConfigs_() {
  return [
    { name: "1 Month", idCol: 0, nameCol: 1, endDateCol: 8 },
    { name: "3 Months", idCol: 0, nameCol: 1, endDateCol: 8 },
    { name: "6 Months", idCol: 0, nameCol: 1, endDateCol: 8 },
    { name: "1 Year", idCol: 0, nameCol: 1, endDateCol: 8 },
    { name: "Renewals 1M", idCol: 0, nameCol: 1, endDateCol: 5 },
    { name: "Renewals 3M", idCol: 0, nameCol: 1, endDateCol: 5 },
    { name: "Renewals 6M", idCol: 0, nameCol: 1, endDateCol: 5 },
    { name: "Renewals 1Y", idCol: 0, nameCol: 1, endDateCol: 5 }
  ];
}

function attendanceJson_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function parseAttendanceDateForSheet_(value) {
  return parseAttendanceDate_(value) || "";
}

function parseAttendanceDate_(value) {
  if (!value) return null;

  if (Object.prototype.toString.call(value) === "[object Date]") {
    return isNaN(value.getTime()) ? null : value;
  }

  const text = String(value).trim();
  if (!text) return null;

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }

  const ddmmyyyy = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (ddmmyyyy) {
    return new Date(Number(ddmmyyyy[3]), Number(ddmmyyyy[2]) - 1, Number(ddmmyyyy[1]));
  }

  const parsed = new Date(text);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatAttendanceDate_(value) {
  const date = parseAttendanceDate_(value);
  if (!date) return "";

  return Utilities.formatDate(
    date,
    Session.getScriptTimeZone(),
    "dd-MM-yyyy"
  );
}

function formatAttendanceDateTime_(value) {
  const date = parseAttendanceDate_(value);
  if (!date) return "";

  return Utilities.formatDate(
    date,
    Session.getScriptTimeZone(),
    "dd-MM-yyyy hh:mm a"
  );
}

function getAttendanceMembers(params) {
  const response = getAttendanceMembers_();
  return JSON.parse(response.getContent());
}

function getTodayAttendance(params) {
  const response = getTodayAttendance_(params && params.date);
  return JSON.parse(response.getContent());
}

function markAttendanceFromClient(params) {
  const response = markAttendance_(params || {});
  return JSON.parse(response.getContent());
}
