const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadGasContext() {
  const context = {
    console,
    Date,
    Math,
    JSON,
    String,
    Number,
    Boolean,
    Array,
    Object,
    Utilities: { getUuid: () => '12345678-abcd-efgh' },
    Session: { getActiveUser: () => ({ getEmail: () => 'tester@example.com' }) },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {} })
    }
  };
  vm.createContext(context);
  const sheetCode = fs.readFileSync(path.join(__dirname, '..', 'src', 'SheetService.gs'), 'utf8');
  const groqCode = fs.readFileSync(path.join(__dirname, '..', 'src', 'GroqService.gs'), 'utf8');
  vm.runInContext(sheetCode, context);
  vm.runInContext(groqCode, context);
  return context;
}

test('enrichGoal computes Completed, Overdue, Active, and Approaching statuses accurately', () => {
  const ctx = loadGasContext();
  const today = new Date();
  const future3 = new Date(today.getTime() + 3 * 86400000).toISOString().slice(0, 10);
  const past2 = new Date(today.getTime() - 2 * 86400000).toISOString().slice(0, 10);

  const completed = ctx.enrichGoal({
    id: 'G1',
    name: 'Vacation Plan',
    targetAmount: 2000,
    currentSavings: 2000,
    deadline: future3,
    emailAlerts: true
  });
  assert.equal(completed.status, 'Completed');
  assert.equal(completed.progressPct, 100);
  assert.equal(completed.remainingAmount, 0);

  const approaching = ctx.enrichGoal({
    id: 'G2',
    name: 'Laptop Purchase',
    targetAmount: 1500,
    currentSavings: 750,
    deadline: future3,
    emailAlerts: true
  });
  assert.equal(approaching.status, 'Active');
  assert.equal(approaching.isApproaching, true);
  assert.equal(approaching.progressPct, 50);

  const overdue = ctx.enrichGoal({
    id: 'G3',
    name: 'Emergency Fund',
    targetAmount: 1000,
    currentSavings: 400,
    deadline: past2,
    emailAlerts: true
  });
  assert.equal(overdue.status, 'Overdue');
  assert.equal(overdue.remainingAmount, 600);
});

test('computeDashboardStats aggregates totals across all goals', () => {
  const ctx = loadGasContext();
  const future10 = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const past1 = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  const goals = [
    ctx.enrichGoal({ id: '1', name: 'A', targetAmount: 1000, currentSavings: 1000, deadline: future10 }),
    ctx.enrichGoal({ id: '2', name: 'B', targetAmount: 1000, currentSavings: 500, deadline: future10 }),
    ctx.enrichGoal({ id: '3', name: 'C', targetAmount: 1000, currentSavings: 200, deadline: past1 })
  ];

  const stats = ctx.computeDashboardStats(goals);
  assert.equal(stats.totalGoals, 3);
  assert.equal(stats.completedGoals, 1);
  assert.equal(stats.activeGoals, 1);
  assert.equal(stats.overdueGoals, 1);
  assert.equal(stats.totalTarget, 3000);
  assert.equal(stats.totalSaved, 1700);
  assert.equal(stats.totalRemaining, 1300);
});

test('generateGroqGoalAdvice returns structured pacing advice in fallback mode', () => {
  const ctx = loadGasContext();
  const future14 = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const goal = ctx.enrichGoal({
    id: 'G4',
    name: 'Emergency Fund',
    targetAmount: 1400,
    currentSavings: 700,
    deadline: future14,
    purpose: 'Safety cushion'
  });

  const advice = ctx.generateGroqGoalAdvice(goal);
  assert.ok(advice.headline);
  assert.ok(Array.isArray(advice.actionPlan));
  assert.equal(advice.actionPlan.length, 3);
  assert.ok(advice.pacing.dailyNeeded > 0);
});
