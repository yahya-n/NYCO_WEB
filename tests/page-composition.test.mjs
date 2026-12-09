import assert from 'node:assert/strict';
import test from 'node:test';
import { getPageLinks, isSiteLink, pageComposition, parsePageComposition, sharedFaqsFor } from '../src/data/page-compositions.ts';

test('controlled sections can move and hide while the hero stays first', () => {
  const input = structuredClone(pageComposition('/'));
  const workflow = input.sections.splice(1, 1)[0];
  workflow.visible = false;
  input.sections.splice(3, 0, workflow);
  const result = parsePageComposition('/', input);
  assert.equal(result.sections[3].id, 'workflow');
  assert.equal(result.sections[3].visible, false);
  assert.deepEqual(result.sections[0].buttons, input.sections[0].buttons);
  input.sections.reverse();
  assert.throws(() => parsePageComposition('/', input), /Page section order/);
});

test('section destinations stay on the public website', () => {
  assert.ok(isSiteLink('/contact/?intent=consultation&service=automation-ai'));
  assert.ok(isSiteLink('/work/company-media/'));
  assert.ok(isSiteLink('#workflow-example'));
  for (const path of ['//example.test/', 'javascript:alert(1)', '/owner/content/', '/preview/revision/', '/%2Ffoo/',
    '/contact/?service=not-allowed', '/contact/?intent=project&intent=consultation']) {
    assert.equal(isSiteLink(path), false, path);
  }

  const input = structuredClone(pageComposition('/'));
  input.sections[0].buttons[0].href = '/owner/content/';
  assert.throws(() => parsePageComposition('/', input), /Hero button destination/);
  input.sections[0].buttons[0].href = '/contact/';
  const banner = input.sections.find(section => section.id === 'banner');
  banner.buttons[0].href = '/missing-page/';
  assert.ok(getPageLinks('/', parsePageComposition('/', input)).includes('/missing-page/'));
  banner.visible = false;
  assert.ok(!getPageLinks('/', parsePageComposition('/', input)).includes('/missing-page/'));
});

test('shared questions appear only on selected page routes', () => {
  const input = structuredClone(pageComposition('/faq/'));
  const faq = input.sections.find(section => section.id === 'faq');
  const first = faq.groups[0].items[0];
  first.references.push('/', '/services/websites/');
  const result = parsePageComposition('/faq/', input);
  assert.equal(sharedFaqsFor(result, '/')[0].title, first.title);
  assert.equal(sharedFaqsFor(result, '/services/websites/')[0].title, first.title);
  assert.equal(sharedFaqsFor(result, '/services/automation-ai/').length, 0);
  first.references.push('/owner/');
  assert.throws(() => parsePageComposition('/faq/', input), /placement/);
});
