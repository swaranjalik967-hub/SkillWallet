/**
 * SaveIQ - Automated Deadline Audit & Gmail Notification Service (Scenario 3)
 */

var APPROACHING_DAYS_THRESHOLD = 7;

/**
 * Entry point for the daily time-driven trigger.
 */
function dailyGoalAudit() {
  return runDeadlineAudit(false);
}

/**
 * Installs a daily 9:00 AM trigger for automated goal auditing.
 */
function setupDailyTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'dailyGoalAudit') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('dailyGoalAudit')
    .timeBased()
    .everyDays(1)
    .atHour(9)
    .create();

  return { success: true, message: 'Daily 9:00 AM audit trigger installed.' };
}

/**
 * Audits all goals for approaching (<= 7 days) or overdue deadlines.
 * @param {boolean} dryRun When true, returns matching alerts without sending emails.
 */
function runDeadlineAudit(dryRun) {
  var goals = getAllGoals();
  var todayStr = formatDateISO(new Date());
  var defaultEmail = Session.getActiveUser().getEmail() || '';
  var results = [];

  for (var i = 0; i < goals.length; i++) {
    var g = goals[i];
    if (g.status === 'Completed') continue;
    if (!g.emailAlerts) continue;

    var isApproaching = g.daysLeft !== null && g.daysLeft >= 0 && g.daysLeft <= APPROACHING_DAYS_THRESHOLD;
    var isOverdue = g.status === 'Overdue' || (g.daysLeft !== null && g.daysLeft < 0);

    if (!isApproaching && !isOverdue) continue;

    // Avoid duplicate email on the same day unless dryRun
    if (!dryRun && g.lastAlertSent === todayStr) {
      continue;
    }

    var recipient = g.alertEmail || defaultEmail;
    if (!recipient) continue;

    var alertType = isOverdue ? 'OVERDUE_ALERT' : 'DEADLINE_APPROACHING';
    var subject = isOverdue
      ? '[SaveIQ Alert] Overdue Goal: ' + g.name + ' ($' + g.remainingAmount.toLocaleString() + ' remaining)'
      : '[SaveIQ Reminder] ' + g.daysLeft + ' day(s) left for "' + g.name + '"';

    var htmlBody = buildAlertEmailHtml(g, isOverdue);

    if (!dryRun) {
      MailApp.sendEmail({
        to: recipient,
        subject: subject,
        htmlBody: htmlBody
      });
      markGoalAlertSent(g.id, todayStr);
      appendAlertLog(
        g.id,
        g.name,
        recipient,
        alertType,
        subject
      );
    }

    results.push({
      goalId: g.id,
      goalName: g.name,
      recipient: recipient,
      alertType: alertType,
      daysLeft: g.daysLeft,
      remainingAmount: g.remainingAmount,
      subject: subject,
      sent: !dryRun
    });
  }

  return {
    auditedAt: new Date().toISOString(),
    dryRun: Boolean(dryRun),
    alertsTriggered: results.length,
    alerts: results
  };
}

function buildAlertEmailHtml(goal, isOverdue) {
  var badgeColor = isOverdue ? '#dc2626' : '#d97706';
  var badgeText = isOverdue ? 'OVERDUE GOAL' : 'DEADLINE IN ' + goal.daysLeft + ' DAY(S)';
  var pacing = computeGoalPacing(goal);

  return [
    '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">',
    '  <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">',
    '    <div style="font-size:12px;letter-spacing:1px;color:#38bdf8;font-weight:bold;">SAVEIQ AUTOMATED AUDIT</div>',
    '    <h2 style="margin:6px 0 0;font-size:20px;">' + escapeHtml(goal.name) + '</h2>',
    '  </div>',
    '  <div style="padding:24px;background:#ffffff;color:#1e293b;">',
    '    <span style="display:inline-block;background:' + badgeColor + ';color:#fff;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:bold;">' + badgeText + '</span>',
    '    <p style="margin-top:16px;font-size:15px;line-height:1.5;">',
    '      Your goal <strong>' + escapeHtml(goal.name) + '</strong> is currently at <strong>' + goal.progressPct + '%</strong> completion ',
    '      ($' + goal.currentSavings.toLocaleString() + ' of $' + goal.targetAmount.toLocaleString() + ').',
    '    </p>',
    '    <div style="background:#e2e8f0;border-radius:999px;height:10px;overflow:hidden;margin:14px 0;">',
    '      <div style="background:#0ea5e9;height:10px;width:' + Math.min(100, goal.progressPct) + '%;"></div>',
    '    </div>',
    '    <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:14px;">',
    '      <tr><td style="padding:6px 0;color:#64748b;">Remaining Amount</td><td style="text-align:right;font-weight:bold;">$' + goal.remainingAmount.toLocaleString() + '</td></tr>',
    '      <tr><td style="padding:6px 0;color:#64748b;">Target Deadline</td><td style="text-align:right;font-weight:bold;">' + goal.deadline + '</td></tr>',
    '      <tr><td style="padding:6px 0;color:#64748b;">Suggested Daily Pace</td><td style="text-align:right;font-weight:bold;">$' + pacing.dailyNeeded.toFixed(2) + '/day</td></tr>',
    '    </table>',
    '    <p style="margin-top:20px;font-size:13px;color:#475569;">Open SaveIQ to log a deposit or request fresh Groq AI financial recommendations.</p>',
    '  </div>',
    '</div>'
  ].join('');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
