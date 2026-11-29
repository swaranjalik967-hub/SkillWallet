/**
 * SaveIQ - AI Savings Goal Tracker
 * Main entry point for Google Apps Script Web App & Menu triggers.
 */

/**
 * Serves the HTML5 Web App interface.
 */
function doGet(e) {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('SaveIQ — AI Savings Goal Tracker')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Adds a custom SaveIQ menu when opened from Google Sheets.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('SaveIQ')
    .addItem('Initialize / Repair Sheets', 'initSheets')
    .addItem('Run Daily Deadline Audit Now', 'dailyGoalAudit')
    .addItem('Install Daily 9 AM Trigger', 'setupDailyTrigger')
    .addToUi();
}

/**
 * Returns all savings goals and computed dashboard metrics.
 */
function getDashboardData() {
  var goals = getAllGoals();
  var stats = computeDashboardStats(goals);
  var logs = getRecentAlertLogs(15);
  return {
    goals: goals,
    stats: stats,
    alertLogs: logs,
    userEmail: Session.getActiveUser().getEmail() || ''
  };
}

/**
 * Creates a new savings goal (Scenario 1).
 * @param {Object} goalInput
 */
function apiCreateGoal(goalInput) {
  return createGoalRecord(goalInput);
}

/**
 * Adds a savings deposit to an existing goal.
 * @param {string} goalId
 * @param {number} amount
 * @param {string} note
 */
function apiAddDeposit(goalId, amount, note) {
  return addDepositToGoal(goalId, amount, note);
}

/**
 * Updates an existing savings goal.
 * @param {Object} goalInput
 */
function apiUpdateGoal(goalInput) {
  return updateGoalRecord(goalInput);
}

/**
 * Deletes a savings goal by ID.
 * @param {string} goalId
 */
function apiDeleteGoal(goalId) {
  return deleteGoalRecord(goalId);
}

/**
 * Generates personalized AI financial guidance for a goal via Groq (Scenario 2).
 * @param {string} goalId
 */
function apiGetGoalAIInsights(goalId) {
  var goal = getGoalById(goalId);
  if (!goal) {
    throw new Error('Goal not found: ' + goalId);
  }
  return generateGroqGoalAdvice(goal);
}

/**
 * Generates portfolio-wide AI financial health summary via Groq.
 */
function apiGetPortfolioAIInsights() {
  var goals = getAllGoals();
  var stats = computeDashboardStats(goals);
  return generateGroqPortfolioAdvice(goals, stats);
}

/**
 * Triggers the deadline audit on demand (Scenario 3).
 * @param {boolean} dryRun If true, previews alerts without sending emails.
 */
function apiRunDeadlineAudit(dryRun) {
  return runDeadlineAudit(Boolean(dryRun));
}

/**
 * Saves Groq API key into Script Properties securely.
 * @param {string} apiKey
 */
function apiSaveGroqApiKey(apiKey) {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 10) {
    throw new Error('Please provide a valid Groq API key.');
  }
  PropertiesService.getScriptProperties().setProperty('GROQ_API_KEY', apiKey.trim());
  return { success: true, message: 'Groq API key saved to Script Properties.' };
}
