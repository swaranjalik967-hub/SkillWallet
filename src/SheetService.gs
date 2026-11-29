/**
 * SaveIQ - Google Sheets Persistence & Dashboard Analytics (Scenarios 1 & 4)
 */

var GOALS_SHEET_NAME = 'Goals';
var TRANSACTIONS_SHEET_NAME = 'Transactions';
var ALERTS_SHEET_NAME = 'AlertLogs';

var GOAL_HEADERS = [
  'ID',
  'Goal Name',
  'Category',
  'Target Amount',
  'Current Savings',
  'Deadline',
  'Email Alerts',
  'Alert Email',
  'Purpose',
  'Status',
  'Created At',
  'Last Updated',
  'Last Alert Sent'
];

var TX_HEADERS = ['Tx ID', 'Goal ID', 'Goal Name', 'Amount', 'Note', 'Timestamp'];
var ALERT_HEADERS = ['Log ID', 'Goal ID', 'Goal Name', 'Recipient', 'Alert Type', 'Sent At', 'Summary'];

/**
 * Gets the active spreadsheet or creates/opens one stored in ScriptProperties.
 */
function getDatabaseSpreadsheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) return ss;

  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SAVEIQ_SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (err) {
      // Fall through to create a new spreadsheet
    }
  }
  ss = SpreadsheetApp.create('SaveIQ — AI Savings Goal Tracker DB');
  props.setProperty('SAVEIQ_SPREADSHEET_ID', ss.getId());
  return ss;
}

/**
 * Ensures required sheets and styled headers exist.
 */
function initSheets() {
  var ss = getDatabaseSpreadsheet();
  ensureSheetWithHeaders(ss, GOALS_SHEET_NAME, GOAL_HEADERS, '#0f172a');
  ensureSheetWithHeaders(ss, TRANSACTIONS_SHEET_NAME, TX_HEADERS, '#0f172a');
  ensureSheetWithHeaders(ss, ALERTS_SHEET_NAME, ALERT_HEADERS, '#0f172a');
  return ss;
}

function ensureSheetWithHeaders(ss, name, headers, headerBg) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange
      .setBackground(headerBg)
      .setFontColor('#ffffff')
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Computes goal status ('Completed', 'Overdue', or 'Active') and progress metrics.
 */
function enrichGoal(raw) {
  var target = Number(raw.targetAmount) || 0;
  var current = Number(raw.currentSavings) || 0;
  var remaining = Math.max(0, target - current);
  var progressPct = target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0;

  var today = new Date();
  today.setHours(0, 0, 0, 0);

  var deadlineDate = raw.deadline ? new Date(raw.deadline) : null;
  var daysLeft = null;
  if (deadlineDate && !isNaN(deadlineDate.getTime())) {
    deadlineDate.setHours(0, 0, 0, 0);
    daysLeft = Math.ceil((deadlineDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }

  var status = 'Active';
  if (current >= target && target > 0) {
    status = 'Completed';
  } else if (daysLeft !== null && daysLeft < 0) {
    status = 'Overdue';
  }

  var isApproaching = status === 'Active' && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7;

  return {
    id: String(raw.id),
    name: String(raw.name || ''),
    category: String(raw.category || 'General'),
    targetAmount: target,
    currentSavings: current,
    remainingAmount: remaining,
    progressPct: progressPct,
    deadline: raw.deadline ? formatDateISO(raw.deadline) : '',
    daysLeft: daysLeft,
    emailAlerts: raw.emailAlerts === true || String(raw.emailAlerts).toLowerCase() === 'true',
    alertEmail: String(raw.alertEmail || ''),
    purpose: String(raw.purpose || ''),
    status: status,
    isApproaching: isApproaching,
    createdAt: String(raw.createdAt || ''),
    lastUpdated: String(raw.lastUpdated || ''),
    lastAlertSent: String(raw.lastAlertSent || '')
  };
}

function formatDateISO(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return val.trim();
  }
  var d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  var yyyy = d.getFullYear();
  var mm = ('0' + (d.getMonth() + 1)).slice(-2);
  var dd = ('0' + d.getDate()).slice(-2);
  return yyyy + '-' + mm + '-' + dd;
}

/**
 * Reads all goals from the Goals sheet.
 */
function getAllGoals() {
  var ss = initSheets();
  var sheet = ss.getSheetByName(GOALS_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  var values = sheet.getRange(2, 1, lastRow - 1, GOAL_HEADERS.length).getValues();
  var goals = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue;
    goals.push(
      enrichGoal({
        id: row[0],
        name: row[1],
        category: row[2],
        targetAmount: row[3],
        currentSavings: row[4],
        deadline: row[5],
        emailAlerts: row[6],
        alertEmail: row[7],
        purpose: row[8],
        status: row[9],
        createdAt: row[10],
        lastUpdated: row[11],
        lastAlertSent: row[12]
      })
    );
  }
  return goals;
}

function getGoalById(goalId) {
  var goals = getAllGoals();
  for (var i = 0; i < goals.length; i++) {
    if (goals[i].id === String(goalId)) return goals[i];
  }
  return null;
}

/**
 * Creates a new goal row in Google Sheets.
 */
function createGoalRecord(input) {
  if (!input || !input.name || !input.targetAmount || !input.deadline) {
    throw new Error('Goal name, target amount, and deadline are required.');
  }
  var ss = initSheets();
  var sheet = ss.getSheetByName(GOALS_SHEET_NAME);
  var now = new Date().toISOString();
  var id = 'GOAL-' + Utilities.getUuid().slice(0, 8).toUpperCase();
  var initialSavings = Math.max(0, Number(input.initialSavings) || 0);
  var targetAmount = Math.max(1, Number(input.targetAmount));
  var alertEmail = (input.alertEmail || Session.getActiveUser().getEmail() || '').trim();

  var enriched = enrichGoal({
    id: id,
    name: input.name.trim(),
    category: input.category || 'General',
    targetAmount: targetAmount,
    currentSavings: initialSavings,
    deadline: input.deadline,
    emailAlerts: Boolean(input.emailAlerts),
    alertEmail: alertEmail,
    purpose: (input.purpose || '').trim(),
    createdAt: now,
    lastUpdated: now,
    lastAlertSent: ''
  });

  sheet.appendRow([
    enriched.id,
    enriched.name,
    enriched.category,
    enriched.targetAmount,
    enriched.currentSavings,
    enriched.deadline,
    enriched.emailAlerts,
    enriched.alertEmail,
    enriched.purpose,
    enriched.status,
    enriched.createdAt,
    enriched.lastUpdated,
    enriched.lastAlertSent
  ]);

  if (initialSavings > 0) {
    logTransaction(ss, enriched.id, enriched.name, initialSavings, 'Initial savings deposit');
  }

  return enriched;
}

/**
 * Adds a deposit to an existing goal.
 */
function addDepositToGoal(goalId, amount, note) {
  var deposit = Number(amount);
  if (isNaN(deposit) || deposit <= 0) {
    throw new Error('Deposit amount must be greater than zero.');
  }
  var ss = initSheets();
  var sheet = ss.getSheetByName(GOALS_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('No goals found.');

  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(goalId)) {
      var rowNum = i + 2;
      var rowVals = sheet.getRange(rowNum, 1, 1, GOAL_HEADERS.length).getValues()[0];
      var newSavings = (Number(rowVals[4]) || 0) + deposit;
      var now = new Date().toISOString();

      var updated = enrichGoal({
        id: rowVals[0],
        name: rowVals[1],
        category: rowVals[2],
        targetAmount: rowVals[3],
        currentSavings: newSavings,
        deadline: rowVals[5],
        emailAlerts: rowVals[6],
        alertEmail: rowVals[7],
        purpose: rowVals[8],
        createdAt: rowVals[10],
        lastUpdated: now,
        lastAlertSent: rowVals[12]
      });

      sheet.getRange(rowNum, 5).setValue(updated.currentSavings);
      sheet.getRange(rowNum, 10).setValue(updated.status);
      sheet.getRange(rowNum, 12).setValue(now);

      logTransaction(ss, updated.id, updated.name, deposit, note || 'Savings deposit');
      return updated;
    }
  }
  throw new Error('Goal not found: ' + goalId);
}

/**
 * Updates an existing goal.
 */
function updateGoalRecord(input) {
  if (!input || !input.id) throw new Error('Goal ID is required.');
  var ss = initSheets();
  var sheet = ss.getSheetByName(GOALS_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('No goals found.');

  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(input.id)) {
      var rowNum = i + 2;
      var rowVals = sheet.getRange(rowNum, 1, 1, GOAL_HEADERS.length).getValues()[0];
      var now = new Date().toISOString();

      var updated = enrichGoal({
        id: rowVals[0],
        name: input.name !== undefined ? input.name : rowVals[1],
        category: input.category !== undefined ? input.category : rowVals[2],
        targetAmount: input.targetAmount !== undefined ? input.targetAmount : rowVals[3],
        currentSavings: input.currentSavings !== undefined ? input.currentSavings : rowVals[4],
        deadline: input.deadline !== undefined ? input.deadline : rowVals[5],
        emailAlerts: input.emailAlerts !== undefined ? input.emailAlerts : rowVals[6],
        alertEmail: input.alertEmail !== undefined ? input.alertEmail : rowVals[7],
        purpose: input.purpose !== undefined ? input.purpose : rowVals[8],
        createdAt: rowVals[10],
        lastUpdated: now,
        lastAlertSent: rowVals[12]
      });

      sheet.getRange(rowNum, 1, 1, GOAL_HEADERS.length).setValues([[
        updated.id,
        updated.name,
        updated.category,
        updated.targetAmount,
        updated.currentSavings,
        updated.deadline,
        updated.emailAlerts,
        updated.alertEmail,
        updated.purpose,
        updated.status,
        updated.createdAt,
        updated.lastUpdated,
        updated.lastAlertSent
      ]]);

      return updated;
    }
  }
  throw new Error('Goal not found: ' + input.id);
}

/**
 * Deletes a goal row.
 */
function deleteGoalRecord(goalId) {
  var ss = initSheets();
  var sheet = ss.getSheetByName(GOALS_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { success: false };

  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(goalId)) {
      sheet.deleteRow(i + 2);
      return { success: true, deletedId: goalId };
    }
  }
  throw new Error('Goal not found: ' + goalId);
}

function markGoalAlertSent(goalId, dateStr) {
  var ss = initSheets();
  var sheet = ss.getSheetByName(GOALS_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return;

  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(goalId)) {
      sheet.getRange(i + 2, 13).setValue(dateStr);
      return;
    }
  }
}

function logTransaction(ss, goalId, goalName, amount, note) {
  var txSheet = ss.getSheetByName(TRANSACTIONS_SHEET_NAME);
  txSheet.appendRow([
    'TX-' + Utilities.getUuid().slice(0, 8).toUpperCase(),
    goalId,
    goalName,
    amount,
    note,
    new Date().toISOString()
  ]);
}

function appendAlertLog(goalId, goalName, recipient, alertType, summary) {
  var ss = initSheets();
  var sheet = ss.getSheetByName(ALERTS_SHEET_NAME);
  sheet.appendRow([
    'ALT-' + Utilities.getUuid().slice(0, 8).toUpperCase(),
    goalId,
    goalName,
    recipient,
    alertType,
    new Date().toISOString(),
    summary
  ]);
}

function getRecentAlertLogs(limit) {
  var ss = initSheets();
  var sheet = ss.getSheetByName(ALERTS_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  var values = sheet.getRange(2, 1, lastRow - 1, ALERT_HEADERS.length).getValues();
  var logs = [];
  for (var i = values.length - 1; i >= 0 && logs.length < (limit || 15); i--) {
    var r = values[i];
    logs.push({
      id: r[0],
      goalId: r[1],
      goalName: r[2],
      recipient: r[3],
      alertType: r[4],
      sentAt: String(r[5]),
      summary: r[6]
    });
  }
  return logs;
}

/**
 * Computes dashboard KPIs (Scenario 4).
 */
function computeDashboardStats(goals) {
  var totalGoals = goals.length;
  var activeGoals = 0;
  var completedGoals = 0;
  var overdueGoals = 0;
  var approachingGoals = 0;
  var totalTarget = 0;
  var totalSaved = 0;

  for (var i = 0; i < goals.length; i++) {
    var g = goals[i];
    totalTarget += g.targetAmount;
    totalSaved += g.currentSavings;
    if (g.status === 'Completed') {
      completedGoals++;
    } else if (g.status === 'Overdue') {
      overdueGoals++;
    } else {
      activeGoals++;
      if (g.isApproaching) approachingGoals++;
    }
  }

  var overallProgress = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 1000) / 10) : 0;

  return {
    totalGoals: totalGoals,
    activeGoals: activeGoals,
    completedGoals: completedGoals,
    overdueGoals: overdueGoals,
    approachingGoals: approachingGoals,
    totalTarget: totalTarget,
    totalSaved: totalSaved,
    totalRemaining: Math.max(0, totalTarget - totalSaved),
    overallProgress: overallProgress
  };
}
