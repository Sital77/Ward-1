/**
 * =========================================================================
 * गौरादह नगरपालिका वडा नं. १ — Google Drive Auto-Backup Script (Apps Script)
 * =========================================================================
 *
 * Security Requirements before deploying as Google Apps Script Web App:
 * 1. Open Project Settings -> Script Properties and set `WEBHOOK_SECRET`
 *    to a high-entropy random string (>= 32 chars).
 * 2. Requests without a matching `authToken` are rejected (fail-closed).
 * 3. Backup payloads are size-capped and sanitized before saving to Drive.
 */

function constantTimeCompare_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  var maxLen = Math.max(a.length, b.length);
  var diff = a.length ^ b.length;
  for (var i = 0; i < maxLen; i++) {
    var ca = i < a.length ? a.charCodeAt(i) : 0;
    var cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function doPost(e) {
  try {
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('WEBHOOK_SECRET');
    if (!expectedSecret || expectedSecret.length < 16) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "Webhook secret not configured on server" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "No data received" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (e.postData.contents.length > 15 * 1024 * 1024) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "Payload too large" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var rawBody = JSON.parse(e.postData.contents);
    var providedToken = (rawBody && typeof rawBody.authToken === 'string')
      ? rawBody.authToken
      : (e.parameter && typeof e.parameter.token === 'string' ? e.parameter.token : '');

    if (!constantTimeCompare_(providedToken, expectedSecret)) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "Unauthorized request" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var payload = rawBody.backupBundle || rawBody;
    if (!payload || typeof payload !== 'object' || !payload.collections || typeof payload.collections !== 'object') {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "Invalid backup schema" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    delete payload.authToken;

    var now = new Date();
    var dateStr = Utilities.formatDate(now, "Asia/Kathmandu", "yyyy-MM-dd_HH-mm");

    var folderName = "गौरादह वडा १ सिफारिस ब्याकअप";
    var folders = DriveApp.getFoldersByName(folderName);
    var targetFolder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

    var fileName = "Ward1_Sifarish_Backup_" + dateStr + ".json";
    var fileContent = JSON.stringify(payload, null, 2);
    var createdFile = targetFolder.createFile(fileName, fileContent, MimeType.PLAIN_TEXT);

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      message: "Backup saved successfully to Google Drive",
      fileName: fileName,
      fileId: createdFile.getId(),
      folderName: folderName
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: "Internal backup processing error"
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService.createTextOutput("Gauradaha Ward 1 Backup Endpoint (Authenticated POST required).");
}
