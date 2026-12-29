"""Every page on special days: New Year, clock changes, holidays, the last day of the year, long after the known school years; with data and empty."""
from h import *
from sweep import PAGES

DAYS = '2026-08-20 2026-09-15 2026-10-25 2026-12-31 2027-01-01 2027-02-28 2027-03-28 2027-05-31 2027-07-15 2027-07-31 2027-09-14 2027-10-31 2028-02-29 2028-07-14 2029-07-13 2029-09-20 2031-01-15'.split()
if __name__ == '__main__':
    bad = []
    for seed in (True, False):
        for hour in ('T00:00:30', 'T23:59:30'):
            with app('desktop', seed=seed, now='2026-12-15T10:00:00+01:00') as a:
                a.pg.evaluate("()=>{modalStack.slice().forEach(m=>m.close('x2'));S.settings.onboarded=true;commit()}")
                for d in DAYS:
                    tz = '+02:00' if '-04' <= d[4:7] <= '-09' or d in ('2027-10-31', '2026-10-25', '2027-03-28') and hour < 'T03' or d[4:] == '-03-28' else '+01:00'
                    a.pg.clock.set_system_time(d + hour + ('+01:00' if d[4:] == '-03-28' and hour < 'T03' else tz))
                    a.pg.evaluate('()=>{calCursor=todayISO();ttCursor="";weekCursor=null;invalidateCaches()}')
                    today = a.pg.evaluate('todayISO()')
                    if today != d:
                        bad.append(f'today is {today}, not {d}{hour}')
                    r = a.pg.evaluate("""ps=>ps.flatMap(p=>{location.hash='#/'+p;route=parseHash();renderPage();const x=document.querySelector('#view').innerText;
                      return /Something went wrong/.test(x)?[p+' broken: '+x.slice(0,200)]:/NaN|undefined|Invalid Date|\\[object/.test(x)?[p+' '+x.match(/.{0,40}(NaN|undefined|Invalid Date|\\[object).{0,30}/)[0]]:[]})""", PAGES)
                    bad += [f'{d}{hour} {"data" if seed else "empty"}: {x}' for x in r]
                bad += a.errors
    print('\n'.join(dict.fromkeys(bad)) or 'ok')
    print('problems:', len(bad))
    sys.exit(bool(bad))
