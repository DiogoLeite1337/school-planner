"""Two versions of a made-up calendar, for caldiff.py and remind.py."""
def ics(evs):
    out=['BEGIN:VCALENDAR','VERSION:2.0']
    for e in evs: out+=['BEGIN:VEVENT','UID:'+e.get('uid','x'+str(len(out))),*e['l'],'END:VEVENT']
    return '\r\n'.join(out+['END:VCALENDAR'])+'\r\n'
def ev(d,s,e,n,r='',tz='TZID=Europe/Brussels',**k):
    f=lambda t:f'DTSTART;{tz}:{d.replace("-","")}T{t.replace(":","")}00'
    return dict(l=[f(s),f(e).replace('DTSTART','DTEND'),'SUMMARY:'+n]+(['LOCATION:'+r] if r else [])+k.get('x',[]),**({'uid':k['uid']} if 'uid' in k else {}))
utc=lambda d,s,e,n,r='':dict(l=[f'DTSTART:{d}T{s}00Z',f'DTEND:{d}T{e}00Z','SUMMARY:'+n,'LOCATION:'+r])
A=[ev('2027-01-04','08:00','08:50','3GIG INFOR','B204'),ev('2027-01-05','10:00','11:40','6C8 SCNAT','B204'),ev('2027-01-06','13:30','14:20','5G8\\; 5G9 INFOR','A101'),ev('2027-01-07','08:00','08:50','1TPEL ATELI1','C1'),ev('2027-01-08','14:30','15:20','7X1+7X2','YARD 2'),ev('2027-03-01','08:00','08:50','3GIG INFOR','B204'),utc('20270111','0730','1000','Fortbildung\\, Teil 1','Mersch'),dict(l=['DTSTART;VALUE=DATE:20270112','DTEND;VALUE=DATE:20270113','SUMMARY:Drop box closes'])]
B=[ev('2027-01-05','10:00','11:40','6C8 SCNAT','A007'),ev('2027-01-06','14:30','15:20','5G8\\; 5G9 INFOR','A101'),ev('2027-01-07','08:00','08:50','PERMA PERM','X12'),ev('2027-01-08','14:30','15:20','7X1+7X2','YARD 2',x=['STATUS:CANCELLED']),ev('2027-01-13','08:50','09:40','6C8 SCNAT','B2'),utc('20270111','0830','1000','Fortbildung\\, Teil 1','Mersch'),dict(l=['DTSTART;VALUE=DATE:20270112','DTEND;VALUE=DATE:20270113','SUMMARY:Drop box closes']),ev('2027-04-01','08:50','09:40','Far away','B2')]
