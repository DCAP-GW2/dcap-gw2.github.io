// Dates in the public feed are event dates, never browser-local timestamps.
// Season IDs are display labels only. The verified ledger stays cumulative.
const monthName = new Intl.DateTimeFormat('en-NZ', {
  month: 'long', year: 'numeric', timeZone: 'UTC'
});
const shortMonth = new Intl.DateTimeFormat('en-NZ', {
  month: 'short', year: 'numeric', timeZone: 'UTC'
});

export function seasonCalendar(now = new Date()) {
  const months = [];
  const last = (now.getUTCFullYear() - 2027) * 12 + now.getUTCMonth();
  for (let offset = Math.max(last, -4); offset >= -4; offset--) {
    const date = new Date(Date.UTC(2027, offset, 1));
    const number = offset < 0 ? '0.' + (offset + 5) : String(offset + 1);
    months.push({
      key: date.toISOString().slice(0, 7),
      label: 'Season ' + number + ' — ' + monthName.format(date),
      number, shortDate: shortMonth.format(date)
    });
  }
  return months;
}

export function nextMonthUTC(now) {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
}

export function allTimeRows(doc) {
  return doc.members.filter(m => m.candidatePoints > 0).map(member => ({
    member, points: member.candidatePoints, count: member.awardCandidateCount,
    rank: member.partialRank
  })).sort(byPoints);
}

function byPoints(a, b) {
  return b.points - a.points || a.member.id.localeCompare(b.member.id);
}

function emptyMonth() {
  return {awards: [], rows: [], eventTotals: [], points: 0};
}

export function monthlyResults(doc) {
  const members = new Map(doc.members.map(m => [m.id, m]));
  const months = new Map();
  for (const award of doc.awards) {
    const key = award.eventDate.slice(0, 7);
    if (!months.has(key)) months.set(key, emptyMonth());
    months.get(key).awards.push(award);
  }
  for (const month of months.values()) {
    const scores = new Map(), events = new Map();
    for (const {memberId, eventId, points} of month.awards) {
      month.points += points;
      const row = scores.get(memberId) || {member: members.get(memberId), points: 0, count: 0};
      row.points += points;
      row.count++;
      scores.set(memberId, row);
      const event = events.get(eventId) || {eventId, candidatePoints: 0, awardCandidateCount: 0};
      event.candidatePoints += points;
      event.awardCandidateCount++;
      events.set(eventId, event);
    }
    month.eventTotals = [...events.values()].sort((a,b) => a.eventId.localeCompare(b.eventId));
    month.rows = [...scores.values()].sort(byPoints);
    month.rows.forEach((row, index, rows) => {
      const previous = rows[index - 1];
      row.rank = previous?.points === row.points ? previous.rank : index + 1;
    });
  }
  return key => months.get(key) ?? emptyMonth();
}
