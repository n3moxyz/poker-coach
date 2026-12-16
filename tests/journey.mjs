import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../packages/frontend/package.json', import.meta.url))('playwright');

// Called exclusively by demo.mjs with its own server and disposable database.
export async function journey(origin, userId, db) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.match(userId, /^demo-/);
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
  page.setDefaultTimeout(10000);
  console.log('Chrome', browser.version(), '1440x900 with touch emulation');
  const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    errors.push('Unexpected external request');
    return route.abort();
  });
  const button = name => page.getByRole('button', { name }).first();
  const link = name => page.getByRole('link', { name, exact: true }).first();
  const navigate = async name => {
    if (name === 'Dashboard' && await link('Home').isVisible()) name = 'Home';
    if (name === 'Modules' && await link('Learn').isVisible()) name = 'Learn';
    if (!(await link(name).isVisible())) await button(/^More$/).tap();
    await link(name).tap();
  };
  const visible = text => page.getByText(text, { exact: true }).first().waitFor();
  const stats = () => db.userStats.findUniqueOrThrow({ where: { userId } });
  const progress = () => db.userProgress.findFirstOrThrow({ where: { userId, module: { slug: 'hand-rankings' } } });
  const headers = { Authorization: 'Bearer ' + userId };
  const api = (path, data) => page.request.post(origin + '/api/' + path, { headers, data });
  const go = path => page.goto(origin + path);
  const size = async (width, height) => {
    await page.setViewportSize({ width, height });
    console.log('Viewport', width, height);
  };
  const questions = await db.question.findMany();
  const answerFor = id => questions.find(q => q.id === id).correctAnswer;
  const session = () => page.evaluate(id =>
    JSON.parse(localStorage.getItem('poker-coach-session:v2:' + id + ':hand-rankings')), userId);
  try {
    assert.equal(questions.length, 395);
    const health = await page.request.get(origin + '/api/health');
    assert.equal(health.status(), 200);
    const { version } = await health.json();
    for (const path of ['/modules', '/progress', '/game/history']) {
      assert.equal((await page.request.get(origin + '/api' + path)).status(), 401);
    }
    await page.route('**/api/users/sync', r => r.fulfill({ status: 503, json: {} }), { times: 1 });
    await go('/');
    assert.equal(await page.locator('meta[name=app-version]').getAttribute('content'), version);
    await button('Retry').click();
    await button(/Start Placement/).waitFor();
    assert.equal((await api('placement-test/submit', { answers: [] })).status(), 400);
    const backup = page.getByRole('complementary', { name: 'Apple sign-in' });
    assert.equal(await backup.count(), 0);
    await page.evaluate(() => sessionStorage.setItem('fixture-relay', 'pending'));
    await page.reload();
    await backup.waitFor();
    await button('Open profile').tap();
    assert.equal(await page.evaluate(() => sessionStorage.getItem('fixture-profile')), 'open');
    await button(/beginner/i).click();
    await link('Start Hand Rankings').waitFor();
    await backup.waitFor();
    await size(320, 844);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.evaluate(() => sessionStorage.setItem('fixture-relay', 'verified'));
    await page.reload();
    await link('Start Hand Rankings').waitFor();
    assert.equal(await backup.count(), 0);
    await page.evaluate(() => sessionStorage.removeItem('fixture-relay'));
    await link('Privacy policy').tap();
    await page.getByRole('heading', { name: 'Privacy policy', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await link('Back to Poker Coach').tap();
    await link('Start Hand Rankings').waitFor();
    await size(1440, 900);
    console.log('Apple recovery prompt, profile action, nonblocking onboarding and verified backup passed');
    await link('Start Hand Rankings').tap();
    await button('Start Practice').click();
    await visible('Question 1 of 10');
    const locked = await db.question.findFirstOrThrow({ where: { module: { slug: 'mental-game' } } });
    assert.equal((await api('progress/answer', { questionId: locked.id, answer: locked.correctAnswer })).status(), 403);
    assert.equal((await stats()).totalQuestions, 0);
    await page.keyboard.press('h');
    await button(/Hide Hint/).waitFor();
    console.log('Health, no-token rejection, sync retry, beginner entry, locked module and hints passed');

    let comparisons = 0;
    for (let n = 0; n < 20; n++) {
      const i = n % 10;
      await visible('Question ' + (i + 1) + ' of 10');
      const saved = await session();
      const q = saved.questions[i];
      assert.equal(q.correctAnswer, undefined);
      const answer = answerFor(q.id);
      const choices = q.type === 'HAND_COMPARE'
        ? (q.content.reversed ? ['hand2', 'hand1'] : ['hand1', 'hand2']) : q.content.options;
      if (q.type === 'HAND_COMPARE') comparisons++;
      let index = choices.indexOf(answer);
      assert.ok(index >= 0);
      const wrong = n === 2 || n === 12;
      if (wrong) index = (index + 1) % choices.length;
      if (n === 1) {
        // Commit the answer, then lose the response and retry in a new document.
        await page.route('**/api/progress/answer', async route => {
          assert.equal((await route.fetch()).status(), 200);
          await route.abort();
        }, { times: 1 });
      }
      if (i % 2) await page.keyboard.press(String(index + 1));
      else await page.locator('main .felt-bg button').nth(index).tap();
      if (n === 1) {
        await button('Retry').waitFor();
        const pending = await stats();
        await page.reload();
        await button('Retry').tap();
        await visible('Correct!');
        assert.equal((await stats()).totalXp, pending.totalXp);
      }
      await visible(wrong ? 'Incorrect' : 'Correct!');
      const current = await stats();
      assert.equal(current.totalQuestions, n + 1);
      assert.equal((await progress()).status, n < 9 ? 'IN_PROGRESS' : n < 19 ? 'COMPLETED' : 'MASTERED');
      if (n === 0) {
        assert.equal(current.totalXp, 50 + 5 * (q.difficulty + 1));
        await page.getByText(/First Steps/).first().waitFor();
        await button(/Save & Exit/).focus();
        await page.keyboard.press('Enter');
        await page.getByRole('dialog').waitFor();
        await button(/^Exit$/).click();
        await page.getByRole('link', { name: /Hand Rankings.*Easy/ }).first().click();
        await button('Continue Practice').click();
        await visible('Correct!');
        assert.equal((await session()).questions[0].id, q.id);
      }
      if (n === 5) await size(768, 900);
      if (n === 10) await size(320, 844);
      if (n === 19) await page.getByText(/Module mastered ·/).waitFor();
      await button(i === 9 ? /See Results/ : /Next Question/).tap();
      if (n === 9) await button('Practice More').tap();
    }
    assert.ok(comparisons > 0);
    await visible('Module Mastered!');
    await visible('9/10');
    assert.equal((await progress()).correctAnswers, 18);
    assert.equal(await session(), null);
    console.log('Two real drills, wrong and correct feedback, lost response, resume, mastery and restart passed.', comparisons, 'comparisons');

    await button(/^Complete$/).tap();
    await page.getByRole('link', { name: /Board Reading.*Easy|Board Reading.*Medium/ }).first().tap();
    await button('Start Practice').tap();
    await visible('Community cards');
    await button(/Skip Question/).tap();
    await visible('Question 2 of 10');
    await page.reload();
    await visible('Question 2 of 10');
    await button(/^More$/).tap();
    await page.keyboard.press('s');
    await page.keyboard.press('Escape');
    await visible('Question 2 of 10');
    await link('Ranges').tap();
    await button('Early').tap();
    await button(/^AA$/).tap();
    await visible('Open');
    await button('Late').tap();
    await visible('Open');
    assert.equal(await page.locator('main [data-hand]').count(), 169);
    await button(/^AA$/).focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator(':focus').innerText(), 'AKs');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator(':focus').innerText(), 'KK');
    const touch = await page.context().newCDPSession(page);
    const swipe = (type, x) => touch.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 400 }],
    });
    await swipe('touchStart', 279);
    for (const x of [240, 190, 150, 100, 50]) await swipe('touchMove', x);
    await swipe('touchEnd');
    await page.waitForFunction(() => document.querySelector('main .overflow-x-auto').scrollLeft > 0);
    await size(844, 390);
    await button(/^More$/).tap();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    for (const [name, title] of [['Leaderboard', 'Leaderboard'], ['Achievements', 'Achievements'], ['Dashboard', /Alex/]]) {
      await navigate(name);
      await page.getByRole('heading', { name: title, exact: true }).first().waitFor();
      if (name === 'Achievements') {
        const total = await page.locator('main li').count();
        for (const category of ['Progress', 'Mastery', 'Play', 'Streaks', 'All']) {
          const filter = page.getByRole('button', { name: category, exact: true });
          await filter.tap();
          assert.equal(await filter.getAttribute('aria-pressed'), 'true');
          const count = await page.locator('main li').count();
          assert.ok(count > 0 && (category === 'All' ? total === count : count < total));
        }
      }
    }
    console.log('Board reading, skip, reload, touch range filter, swipe and landscape navigation passed');

    await size(320, 844);
    await link('Play').tap();
    await button('Deal Me In').tap();
    await button(/Got it/).tap();
    await button(/^More$/).tap();
    await page.keyboard.press('f');
    await page.keyboard.press('Escape');
    await button('Toggle raise slider').tap();
    await page.waitForFunction(() => {
      const cancel = document.querySelector('[aria-label="Cancel raise"]');
      const nav = document.querySelector('nav[aria-label="Mobile"]');
      return cancel && cancel.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top;
    });
    await button('Cancel raise').tap();
    await button(/^Fold/).tap();
    await page.route('**/api/game/complete-hand', async r => {
      assert.equal((await r.fetch()).status(), 200);
      await r.abort();
    }, { times: 1 });
    await button(/Skip to review/).tap();
    await button('Retry save').tap();
    await page.getByText(/XP earned/).first().waitFor();
    await navigate('History');
    await button('Replay hand').tap();
    await button('Next action').tap();
    await button('Close hand replay').tap();
    assert.equal(await db.pokerHand.count(), 1);
    assert.equal((await db.pokerHand.findFirst()).result, 'FOLDED');
    console.log('AI hand, lost save response, retry, history and replay passed');

    const before = await stats();
    await button('Take placement test').tap();
    const placement = page.waitForResponse(r => r.url().endsWith('/placement-test/questions') && r.ok());
    await button('Confirm and keep progress').tap();
    const test = (await (await placement).json()).questions;
    assert.equal(test.length, 10);
    await button(/Start Placement/).tap();
    for (const [i, q] of test.entries()) {
      await visible((i + 1) + ' / 10');
      if (q.type === 'OUTS_COUNT') assert.equal(await page.locator('[role="img"]').count(), 6);
      if (i === 0) {
        await button('Skip Question').tap();
        await visible('2 / 10');
        await button('Go to previous question').tap();
        await visible('1 / 10');
      }
      if (q.type === 'HAND_COMPARE') {
        assert.equal(await page.getByText(q.content.hand1.name, { exact: true }).count(), 0);
        await button(answerFor(q.id) === 'hand1' ? /^Hand 1/ : /^Hand 2/).tap();
      } else await page.getByRole('button', { name: answerFor(q.id), exact: true }).tap();
    }
    await visible('10/10');
    await button('Go to Dashboard').tap();
    await visible('Alex');
    const after = await stats();
    assert.equal(after.totalXp, Math.max(1125, before.totalXp));
    assert.equal(after.totalQuestions, 20);
    assert.equal((await progress()).status, 'MASTERED');
    await go('/modules');
    await button(/View Results/).tap();
    await visible('Which hand wins?');
    assert.equal(await page.locator('main [role="img"]').count(), 23);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await button(/Hide Details/).tap();
    await button(/Retake Test/).tap();
    await button('Cancel').tap();
    await button(/Retake Test/).tap();
    await button('Confirm and keep progress').tap();
    await button(/Start Placement/).tap();
    await page.route('**/api/placement-test/submit', async r => {
      assert.equal((await r.fetch()).status(), 200);
      await r.abort();
    }, { times: 1 });
    for (let i = 0; i < 10; i++) {
      await visible((i + 1) + ' / 10');
      await button('Skip Question').tap();
    }
    await visible('0/10');
    await button('Go to Dashboard').tap();
    await visible('Alex');
    assert.equal((await stats()).totalXp, after.totalXp);
    assert.equal((await progress()).status, 'MASTERED');
    await go('/unknown-route');
    await page.waitForURL(origin + '/');
    await navigate('Modules');
    await page.waitForURL(origin + '/modules');
    await page.goBack();
    await visible('Alex');
    await page.goForward();
    await page.waitForURL(origin + '/modules');
    await go('/modules/hand-rankings');
    await visible('Module Mastered!');
    await button('Continue Practice').waitFor();
    console.log('Release versions, fallback redirect, browser back/forward and module deep link passed');
    for (const [slug, title] of [['achievements','Achievements'], ['modules','Learning Modules'], ['leaderboard','Leaderboard']]) {
      const apiPath = slug === 'leaderboard' ? 'stats/leaderboard*' : slug;
      await page.route('**/api/' + apiPath, r => r.fulfill({status: 503, json: {}}), { times: 2 });
      await go('/' + slug);
      await button('Retry').tap();
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
    }
    for (const [index, xp] of [after.totalXp, 1].entries()) {
      await db.user.create({ data: {
        id: 'fixture-' + index, email: 'fixture-' + index + '@example.invalid', stats: { create: { totalXp: xp } },
      } });
    }
    const ranks = await (await page.request.get(origin + '/api/stats/leaderboard', { headers })).json();
    assert.deepEqual(ranks.leaderboard.map(item => item.rank), [1, 1, 3]);
    assert.equal(ranks.currentUser.rank, 1);
    console.log('Results review, request failures, retry, and shared XP ranks passed');
    assert.deepEqual(errors, []);
    console.log('Placement backtracking, 10/10 and 0/10 retakes preserved XP and mastery. No uncaught errors or external requests.');
  } catch (error) {
    console.error(page.url(), errors, (await page.locator('body').innerText()).slice(0, 550));
    throw error;
  } finally {
    await browser.close();
  }
}
