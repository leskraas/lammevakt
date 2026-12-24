import { expect, test } from '@playwright/test'
import { allowedTimes, isAllowed, nearestTime, rangeText, reading, runningClock, type Step } from '../src/clock'

// Which clock runs, without a browser. The limits are Nortura's: GLOSSARY.md.

const at = (time: string) => Date.parse(`2027-04-06T${time}:00Z`)
const started = (time: string): Step => ({ kind: 'started', at: at(time) })
const waterBag = (time: string): Step => ({ kind: 'water_bag', at: at(time) })

test('the last step logged decides the clock, when it runs from and when its limit is reached', () => {
  expect(runningClock([started('01:02')])).toMatchObject({ kind: 'started', since: at('01:02'), limitAt: at('03:02') })
  expect(runningClock([started('01:02'), waterBag('02:48')])).toMatchObject({ kind: 'water_bag', since: at('02:48'), limitAt: at('03:18') })
  // Logged last, though its seconds are earlier: a tap in the same minute as the start.
  const tapped = at('01:02') - 20_000
  expect(runningClock([started('01:02'), { kind: 'water_bag', at: tapped }])).toMatchObject({ kind: 'water_bag', since: tapped })
})

test('the water bag clock counts to 30 minutes, then past it, and its limit line is full at 45', () => {
  const steps = [started('01:02'), waterBag('02:00')]
  expect(reading(steps, at('02:24'))).toMatchObject({ toLimit: 6, past: false, toLimitShare: 0.8, pastShare: 0, fact: '24 min siden vannblære' })
  expect(reading(steps, at('02:30') - 1)).toMatchObject({ toLimit: 1, past: false })
  expect(reading(steps, at('02:30'))).toMatchObject({ toLimit: 0, past: true, toLimitShare: 1, pastShare: 0 })
  expect(reading(steps, at('02:45'))).toMatchObject({ toLimit: 15, past: true, pastShare: 1 })
  expect(reading(steps, at('02:15') + 86_400_000)).toMatchObject({ pastShare: 1, fact: '24 t 15 min siden vannblære' })
})

test('the clock between lambs counts to 1 hour from the last lamb, then past it, and its limit line is full at 1 h 30 min', () => {
  const lamb = (time: string): Step => ({ kind: 'lamb', at: at(time) })
  expect(runningClock([started('00:40'), waterBag('01:55'), lamb('02:24')])).toMatchObject({ kind: 'lamb', since: at('02:24'), limitAt: at('03:24') })
  const steps = [started('00:40'), lamb('01:30'), lamb('02:24')]
  expect(reading(steps, at('02:24'))).toMatchObject({ toLimit: 60, past: false, limitName: '1 time', limitText: 'Grense 1 time', fact: '0 min siden siste lam' })
  expect(reading(steps, at('03:12'))).toMatchObject({ toLimit: 12, past: false, toLimitShare: 0.8, fact: '48 min siden siste lam' })
  expect(reading(steps, at('03:24'))).toMatchObject({ toLimit: 0, past: true, pastShare: 0 })
  expect(reading(steps, at('03:54'))).toMatchObject({ toLimit: 30, past: true, pastShare: 1 })
})

test('a step can be set from the step before it to the one after it, or to now, by the minute and across midnight', () => {
  const oslo = (time: string) => Date.parse(`2027-04-${time}+02:00`)
  const steps: Step[] = [{ kind: 'started', at: oslo('05T23:50:40') }, { kind: 'water_bag', at: oslo('06T00:10:20') }, { kind: 'lamb', at: oslo('06T00:30:00') }]
  const now = oslo('06T00:45:10')
  const [first, middle, last] = steps.map((step) => allowedTimes(steps, step, now))
  expect([first, middle, last].map((range) => rangeText(range, now))).toEqual(['senest 00:10', 'mellom 23:50 og 00:30', 'mellom 00:10 og 00:45'])
  const allowed = (range: typeof first, ...times: string[]) => times.map((time) => isAllowed(oslo(time), range))
  expect(allowed(first, '05T12:00:00', '06T00:10:59', '06T00:11:00')).toEqual([true, true, false])
  expect(allowed(middle, '05T23:49:59', '05T23:50:00', '06T00:30:59', '06T00:31:00')).toEqual([false, true, true, false])
  expect(allowed(last, '06T00:09:59', '06T00:10:00', '06T00:45:59', '06T00:46:00')).toEqual([false, true, true, false])

  expect(nearestTime(oslo('06T00:10:20'), '23:55')).toBe(oslo('05T23:55:00'))
  expect(nearestTime(oslo('05T23:50:40'), '00:05')).toBe(oslo('06T00:05:00'))
  expect(nearestTime(oslo('06T00:10:20'), '00:10')).toBe(oslo('06T00:10:00'))
  expect(nearestTime(oslo('06T00:10:20'), ''), 'an empty field').toBeUndefined()
})

test('the nearest time is right in the nights the summer time begins and ends', () => {
  const begins = Date.parse('2027-03-28T03:10:00+02:00')
  expect(nearestTime(begins, '01:50')).toBe(Date.parse('2027-03-28T01:50:00+01:00'))
  expect(nearestTime(begins, '02:30'), 'an hour that is skipped').toBeUndefined()
  expect(nearestTime(Date.parse('2027-10-31T03:10:00+01:00'), '01:50')).toBe(Date.parse('2027-10-31T01:50:00+02:00'))
})
