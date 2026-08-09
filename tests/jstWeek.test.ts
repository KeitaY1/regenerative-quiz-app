import assert from 'node:assert/strict'
import test from 'node:test'
import { getJstWeek } from '../netlify/functions/_shared/jstWeek'

test('日曜23:59:59 JSTは前週、月曜00:00:00 JSTは新しい週になる', () => {
  const sunday = getJstWeek(new Date('2026-08-09T14:59:59.999Z'))
  const monday = getJstWeek(new Date('2026-08-09T15:00:00.000Z'))

  assert.equal(sunday.weekKey, '2026-08-03')
  assert.equal(sunday.startsAt.toISOString(), '2026-08-02T15:00:00.000Z')
  assert.equal(sunday.endsAt.toISOString(), '2026-08-09T15:00:00.000Z')
  assert.equal(monday.weekKey, '2026-08-10')
  assert.equal(monday.startsAt.toISOString(), '2026-08-09T15:00:00.000Z')
})

test('月跨ぎでもJST月曜日の日付をweekKeyにする', () => {
  const week = getJstWeek(new Date('2026-08-02T15:00:00.000Z'))
  assert.equal(week.weekKey, '2026-08-03')
  assert.equal(week.startsAt.toISOString(), '2026-08-02T15:00:00.000Z')
  assert.equal(week.endsAt.toISOString(), '2026-08-09T15:00:00.000Z')
})

test('年跨ぎでもUTCとの差を保ったstartsAtとendsAtを返す', () => {
  const endOfYearWeek = getJstWeek(new Date('2025-12-31T15:00:00.000Z'))
  const newYearWeek = getJstWeek(new Date('2026-01-04T15:00:00.000Z'))

  assert.equal(endOfYearWeek.weekKey, '2025-12-29')
  assert.equal(endOfYearWeek.startsAt.toISOString(), '2025-12-28T15:00:00.000Z')
  assert.equal(newYearWeek.weekKey, '2026-01-05')
  assert.equal(newYearWeek.startsAt.toISOString(), '2026-01-04T15:00:00.000Z')
})
