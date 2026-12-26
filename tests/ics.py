"""Calendar files as other programs write them: zones of Windows, reminders, durations, events that come back."""
import sys

from h import app

bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


def cal(*events):
    return '\r\n'.join(['BEGIN:VCALENDAR', *('BEGIN:VEVENT\r\nUID:a\r\nSUMMARY:Conseil\\, 5G8\r\n' + e.replace('\n', '\r\n') + '\r\nEND:VEVENT' for e in events), 'END:VCALENDAR'])


ONE = [
    ('date and time written out', 'DTSTART;VALUE=DATE-TIME:20261214T080000\nDTEND;VALUE=DATE-TIME:20261214T085000', ['2026-12-14', '2026-12-14', '08:00', '08:50', False]),
    ('zone with a colon in its name', 'DTSTART;TZID="(UTC+01:00) Amsterdam, Berlin":20261214T080000\nDURATION:PT1H30M', ['2026-12-14', '2026-12-14', '08:00', '09:30', False]),
    ('London time', 'DTSTART;TZID=GMT Standard Time:20260714T080000\nDTEND;TZID=GMT Standard Time:20260714T090000', ['2026-07-14', '2026-07-14', '09:00', '10:00', False]),
    ('UTC over midnight', 'DTSTART:20260714T220000Z\nDTEND:20260714T230000Z', ['2026-07-15', '2026-07-15', '00:00', '01:00', False]),
    ('three days', 'DTSTART;VALUE=DATE:20261224\nDURATION:P3D', ['2026-12-24', '2026-12-26', '', '', True]),
    ('one day without an end', 'DTSTART;VALUE=DATE:20261224', ['2026-12-24', '2026-12-24', '', '', True]),
]
RULES = [
    ('every week, not in between', 'FREQ=WEEKLY;COUNT=4', '\nEXDATE:20260914T100000', ['2026-09-07', '2026-09-21', '2026-09-28']),
    ('every second week, two days', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=5', '', ['2026-09-07', '2026-09-09', '2026-09-21', '2026-09-23', '2026-10-05']),
    ('first Monday of the month', 'FREQ=MONTHLY;BYDAY=1MO;COUNT=3', '', ['2026-09-07', '2026-10-05', '2026-11-02']),
    ('until a day', 'FREQ=DAILY;UNTIL=20260909T080000Z', '', ['2026-09-07', '2026-09-08', '2026-09-09']),
    ('until just before it starts', 'FREQ=DAILY;UNTIL=20260909T070000Z', '', ['2026-09-07', '2026-09-08']),
    ('something unknown: once', 'FREQ=HOURLY;COUNT=3', '', ['2026-09-07']),
]

with app('desktop') as a:
    ev = a.pg.evaluate
    read = lambda *e: ev('t=>parseIcs(t).map(e=>[e.date,e.endDate,e.start,e.end,e.allDay,e.summary,e.description,e.uid])', cal(*e))
    for name, text, want in ONE:
        got = read(text)
        ok(name, len(got) == 1 and got[0][:5] == want and got[0][5] == 'Conseil, 5G8', got)
    got = read('BEGIN:VALARM\nDESCRIPTION:Reminder\nEND:VALARM\nDESCRIPTION:Salle 3\nDTSTART:20261214T080000')
    ok('the text of a reminder is not the text of the event', got[0][6] == 'Salle 3', got)
    for name, rule, more, want in RULES:
        got = read('DTSTART:20260907T100000\nRRULE:' + rule + more)
        ok(name, [x[0] for x in got] == want and len({x[7] for x in got}) == len(got), got)
    got = read('DTSTART:20260907T100000\nRRULE:FREQ=WEEKLY;COUNT=3', 'RECURRENCE-ID:20260914T100000\nDTSTART:20260915T140000')
    ok('one date moved', sorted(x[0] + ' ' + x[2] for x in got) == ['2026-09-07 10:00', '2026-09-15 14:00', '2026-09-21 10:00'], got)
    ok('times in a table', ev("['8:00','8h30','08.30','14:05:00','2:05 PM','12:10 am','','x','25:00'].map(parseLooseTime)") == ['08:00', '08:30', '08:30', '14:05', '14:05', '00:10', '', '', ''])
    r = ev("""()=>{const d='2027-03-26',u='2027-03-30';const a=[];for(let x=d;x<=u;x=addDaysISO(x,1))a.push(...occurrencesOn(x).filter(o=>o.status!=='cancelled').map(o=>x+o.start+o.end));
      const b=parseIcs(buildIcs(d,u)).filter(e=>!e.allDay).map(e=>e.date+e.start+e.end);return a.every(x=>b.includes(x))}""")
    ok('what is written is read back, also when the clock changes', r)
    ok('no errors', not a.errors, a.errors)
sys.exit(bool(bad))
