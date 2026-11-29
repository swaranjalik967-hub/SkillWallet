/**
 * SaveIQ - Groq AI Financial Coach Service (Scenario 2)
 * Uses Groq OpenAI-compatible Chat Completions API (llama-3.3-70b-versatile).
 */

var GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
var GROQ_MODEL = 'llama-3.3-70b-versatile';

/**
 * Generates personalized AI financial recommendations for a single savings goal.
 * @param {Object} goal Enriched goal object
 * @returns {Object} Structured AI advice
 */
function generateGroqGoalAdvice(goal) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GROQ_API_KEY');
  var pacing = computeGoalPacing(goal);

  if (!apiKey) {
    return buildFallbackGoalAdvice(goal, pacing, 'GROQ_API_KEY not configured in Script Properties. Showing deterministic pacing analysis.');
  }

  var prompt = [
    'You are SaveIQ, a sharp, practical personal finance coach.',
    'Analyze this user savings goal and respond ONLY with valid JSON matching this exact schema:',
    '{',
    '  "healthStatus": "On Track" | "Needs Acceleration" | "Critical" | "Completed",',
    '  "headline": "short 8-12 word summary",',
    '  "pacingAnalysis": "2-3 sentences analyzing progress, remaining amount, and deadline",',
    '  "actionPlan": ["3 concise, specific weekly/daily actions with dollar amounts"],',
    '  "quickWin": "1 immediate habit or micro-saving tip tailored to the goal purpose",',
    '  "encouragement": "1 motivating closing sentence"',
    '}',
    '',
    'Goal Details:',
    '- Name: ' + goal.name,
    '- Category: ' + goal.category,
    '- Purpose: ' + (goal.purpose || 'Personal financial milestone'),
    '- Target Amount: $' + goal.targetAmount.toFixed(2),
    '- Current Savings: $' + goal.currentSavings.toFixed(2) + ' (' + goal.progressPct + '%)',
    '- Remaining Amount: $' + goal.remainingAmount.toFixed(2),
    '- Deadline: ' + goal.deadline + ' (' + (goal.daysLeft !== null ? goal.daysLeft + ' days left' : 'no deadline') + ')',
    '- Status: ' + goal.status,
    '- Required Daily Rate: $' + pacing.dailyNeeded.toFixed(2) + '/day',
    '- Required Weekly Rate: $' + pacing.weeklyNeeded.toFixed(2) + '/week'
  ].join('\n');

  try {
    var payload = {
      model: GROQ_MODEL,
      messages: [
        { role: 'system', content: 'You output strictly valid JSON with no markdown fences.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.4,
      max_tokens: 550
    };

    var response = UrlFetchApp.fetch(GROQ_API_URL, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        Authorization: 'Bearer ' + apiKey
      },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    var code = response.getResponseCode();
    var body = JSON.parse(response.getContentText());

    if (code >= 200 && code < 300 && body.choices && body.choices.length > 0) {
      var rawText = body.choices[0].message.content.trim();
      rawText = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      var parsed = JSON.parse(rawText);
      parsed.pacing = pacing;
      parsed.model = GROQ_MODEL;
      parsed.source = 'Groq AI';
      return parsed;
    }

    var errMsg = (body && body.error && body.error.message) ? body.error.message : ('HTTP ' + code);
    return buildFallbackGoalAdvice(goal, pacing, 'Groq API fallback (' + errMsg + ')');
  } catch (err) {
    return buildFallbackGoalAdvice(goal, pacing, 'Groq API fallback (' + err.message + ')');
  }
}

/**
 * Generates portfolio-wide AI insights across all goals.
 */
function generateGroqPortfolioAdvice(goals, stats) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GROQ_API_KEY');
  if (!apiKey || goals.length === 0) {
    return {
      source: apiKey ? 'Portfolio Summary' : 'Deterministic Engine',
      headline: stats.totalGoals === 0
        ? 'Create your first savings goal to unlock AI coaching.'
        : 'You have saved $' + stats.totalSaved.toLocaleString() + ' (' + stats.overallProgress + '%) across ' + stats.totalGoals + ' goals.',
      topPriority: stats.overdueGoals > 0
        ? 'Focus immediately on ' + stats.overdueGoals + ' overdue goal(s) or adjust their target deadlines.'
        : (stats.approachingGoals > 0
            ? 'Prioritize ' + stats.approachingGoals + ' goal(s) with deadlines within 7 days.'
            : 'Maintain steady weekly transfers to keep your active goals on pace.'),
      recommendations: [
        'Automate a weekly transfer right after payday so savings happen before discretionary spending.',
        'Use the 50/30/20 rule to allocate at least 20% of net income toward your highest-priority goals.',
        'Review approaching deadlines every Sunday and redirect any unused dining/entertainment budget.'
      ]
    };
  }

  var summaryLines = goals.slice(0, 10).map(function (g) {
    return '- ' + g.name + ': $' + g.currentSavings + '/$' + g.targetAmount + ' (' + g.progressPct + '%), ' +
      (g.daysLeft !== null ? g.daysLeft + 'd left' : 'no deadline') + ', status=' + g.status;
  }).join('\n');

  var prompt = [
    'You are SaveIQ AI Portfolio Strategist. Respond ONLY with valid JSON:',
    '{ "headline": "...", "topPriority": "...", "recommendations": ["...", "...", "..."] }',
    'Stats: Total=' + stats.totalGoals + ', Active=' + stats.activeGoals + ', Completed=' + stats.completedGoals +
      ', Overdue=' + stats.overdueGoals + ', OverallProgress=' + stats.overallProgress + '%',
    'Goals:\n' + summaryLines
  ].join('\n');

  try {
    var response = UrlFetchApp.fetch(GROQ_API_URL, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + apiKey },
      payload: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: 'system', content: 'Output strictly valid JSON without markdown.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.4,
        max_tokens: 400
      }),
      muteHttpExceptions: true
    });
    var body = JSON.parse(response.getContentText());
    if (body.choices && body.choices.length > 0) {
      var text = body.choices[0].message.content.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      var parsed = JSON.parse(text);
      parsed.source = 'Groq AI (' + GROQ_MODEL + ')';
      return parsed;
    }
  } catch (e) {
    // Fall back below
  }

  return {
    source: 'Deterministic Engine',
    headline: 'Overall portfolio progress is ' + stats.overallProgress + '% ($' + stats.totalSaved.toLocaleString() + ' saved).',
    topPriority: stats.overdueGoals > 0 ? 'Resolve overdue goals first.' : 'Keep weekly deposits consistent.',
    recommendations: [
      'Automate recurring weekly deposits for your top 2 active goals.',
      'Reallocate 10% of discretionary expenses toward goals within 14 days of deadline.'
    ]
  };
}

function computeGoalPacing(goal) {
  var daysLeft = goal.daysLeft !== null ? Math.max(1, goal.daysLeft) : 30;
  var dailyNeeded = goal.remainingAmount > 0 ? goal.remainingAmount / daysLeft : 0;
  var weeklyNeeded = dailyNeeded * 7;
  var monthlyNeeded = dailyNeeded * 30;
  return {
    daysLeft: goal.daysLeft,
    dailyNeeded: Math.round(dailyNeeded * 100) / 100,
    weeklyNeeded: Math.round(weeklyNeeded * 100) / 100,
    monthlyNeeded: Math.round(monthlyNeeded * 100) / 100
  };
}

function buildFallbackGoalAdvice(goal, pacing, note) {
  var status = 'On Track';
  if (goal.status === 'Completed') status = 'Completed';
  else if (goal.status === 'Overdue') status = 'Critical';
  else if (goal.isApproaching && goal.progressPct < 80) status = 'Needs Acceleration';

  return {
    source: note || 'SaveIQ Smart Coach',
    healthStatus: status,
    headline: goal.status === 'Completed'
      ? 'Goal achieved! You reached 100% of your $' + goal.targetAmount.toLocaleString() + ' target.'
      : 'Save $' + pacing.weeklyNeeded.toFixed(0) + '/week to hit "' + goal.name + '" on time.',
    pacingAnalysis: goal.status === 'Completed'
      ? 'Congratulations on completing ' + goal.name + '. Consider rolling your momentum into your next milestone.'
      : 'You have saved $' + goal.currentSavings.toLocaleString() + ' (' + goal.progressPct + '%) with $' +
        goal.remainingAmount.toLocaleString() + ' remaining. To meet your ' + goal.deadline +
        ' deadline, you need about $' + pacing.dailyNeeded.toFixed(2) + ' per day.',
    actionPlan: goal.status === 'Completed'
      ? [
          'Lock these funds in a high-yield savings account.',
          'Archive or celebrate this milestone and open your next goal.',
          'Redirect your previous weekly contribution to an Emergency Fund.'
        ]
      : [
          'Set an automatic transfer of $' + pacing.weeklyNeeded.toFixed(2) + ' every Friday.',
          'Trim one discretionary category this week to add a $' + Math.max(15, Math.round(pacing.dailyNeeded * 3)) + ' boost.',
          'Track every micro-deposit in SaveIQ to maintain streak momentum.'
        ],
    quickWin: 'Automate a recurring deposit of $' + Math.max(10, Math.round(pacing.weeklyNeeded / 2)) + ' twice a week so you never miss a milestone.',
    encouragement: 'Every deposit compounds your discipline—stay consistent and you will reach ' + goal.name + '!',
    pacing: pacing
  };
}
