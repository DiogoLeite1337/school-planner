import subprocess
from Xlib import X,display
from Xlib.protocol import event
d=display.Display(); 
for i in subprocess.run("xdotool search --onlyvisible --name 'School Planner'",shell=True,capture_output=True,text=True).stdout.split():
    w=d.create_resource_object('window',int(i)); w.send_event(event.ClientMessage(window=w,client_type=d.intern_atom('WM_PROTOCOLS'),data=(32,[d.intern_atom('WM_DELETE_WINDOW'),X.CurrentTime,0,0,0])),event_mask=0)
d.sync()
