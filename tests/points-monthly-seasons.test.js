import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {allTimeRows, monthlyResults, nextMonthUTC, seasonCalendar} from '../points/v2/seasons.mjs';

const baseline = JSON.parse(readFileSync(new URL('../points/data/v2/releases/r000.json',import.meta.url)));
const calendarAt = iso => seasonCalendar(new Date(iso));

test('test months use 0.1–0.4, then one number per UTC month, including future years', () => {
  const before = '2026-12-31T23:59:59.999Z';
  assert.deepEqual(calendarAt(before).map(m => m.label), [
    'Season 0.4 — December 2026','Season 0.3 — November 2026',
    'Season 0.2 — October 2026','Season 0.1 — September 2026'
  ]);
  assert.equal(nextMonthUTC(new Date(before)), Date.parse(before)+1);
  assert.equal(calendarAt('2027-01-01T00:00:00Z')[0].label, 'Season 1 — January 2027');
  assert.equal(calendarAt('2027-02-01T12:59:59+13:00')[0].key, '2027-01');
  assert.equal(calendarAt('2027-02-01T13:00:00+13:00')[0].label, 'Season 2 — February 2027');
  assert.equal(calendarAt('2028-01-01T00:00:00Z')[0].label, 'Season 13 — January 2028');
  assert.equal(nextMonthUTC(new Date('2028-02-29T00:00:00Z')), Date.parse('2028-03-01T00:00:00Z'));
});

test('all verified historical awards reconcile once across months, members and events', () => {
  const original = JSON.stringify(baseline);
  const lookup = monthlyResults(baseline);
  const months = calendarAt('2026-12-31').map(m => lookup(m.key));
  assert.deepEqual(months.map(m => m.points), [0,0,921,773]);
  assert.deepEqual(months.flatMap(m => m.awards.map(a => a.id)).sort(), baseline.awards.map(a => a.id).sort());
  for (const month of months) {
    assert.equal(month.eventTotals.reduce((sum,e) => sum + e.candidatePoints,0), month.points);
    assert.equal(month.eventTotals.reduce((sum,e) => sum + e.awardCandidateCount,0), month.awards.length);
    assert.equal(month.rows.length, new Set(month.awards.map(a => a.memberId)).size);
  }
  const lifetime = allTimeRows(baseline);
  for (const member of baseline.members) {
    const rows = months.flatMap(m => m.rows.filter(r => r.member.id === member.id));
    assert.equal(rows.reduce((sum,r) => sum+r.points,0),member.candidatePoints);
    assert.equal(rows.reduce((sum,r) => sum+r.count,0),member.awardCandidateCount);
    if (member.candidatePoints) assert.equal(lifetime.find(r => r.member.id === member.id).rank,member.partialRank);
  }
  assert.equal(JSON.stringify(baseline), original);
});

test('late entries follow event dates, ties share rank, and empty seasons have no rows', () => {
  const award = (memberId, eventDate, points) => ({memberId,eventDate,points,cycleId:0,eventId:'dbs'});
  const doc = {
    members: ['a','b','c','d'].map(id => ({id})),
    awards: [award('d','2027-01-01',2),award('c','2026-12-31',1),award('a','2026-12-02',2),
      award('b','2026-12-31',3),award('a','2026-12-31',1)]
  };
  const lookup = monthlyResults(doc);
  assert.deepEqual(lookup('2026-12').rows.map(r => [r.member.id,r.points,r.count,r.rank]),
    [['a',3,2,1],['b',3,1,1],['c',1,1,3]]);
  assert.equal(lookup('2027-01').rows[0].rank,1);
  assert.equal(lookup('2027-01').points,2);
  assert.deepEqual(lookup('2027-02'), {rows:[],awards:[],points:0,eventTotals:[]});
});
