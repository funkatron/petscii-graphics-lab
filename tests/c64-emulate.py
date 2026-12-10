"""Execute exported PRG machine code in independent py65; stub documented KERNAL calls.

This checks CPU execution and display-memory writes, not VIC/CIA/ROM behavior.
Input: {prg:[bytes],stopAfterTicks:N,clockHz:CPU_HZ,maxSteps:N}.
Optional REU export checks: reu:size in bytes (REU at $DF00, DMA done instantly, one
cycle per byte), files:{name:[PRG bytes]} served by stubbed SETLFS/SETNAM/LOAD,
expectClears:N (default 1). Output adds printed (non-clear CHROUT characters) and reu.
"""
import json, sys
from py65.devices.mpu6502 import MPU
p=json.load(sys.stdin)
m=MPU(); mem=m.memory
b=p['prg']; origin=b[0]+b[1]*256;mem[origin:origin+len(b)-2]=b[2:]
# Enter the BASIC SYS address with a synthetic RTS return at $0200.
start=bytes(b[7:]).split(b'\0',1)[0].decode('ascii');m.pc=int(start)
m.sp=0xfd;mem[0x1fe]=0xff;mem[0x1ff]=1
registers=[0xdd00,0xdd02,0xd011,0xd016,0xd018,0xd020,0xd021,0xcc,0x288]
initial=[0x97,0x3f,0x1b,8,0x15,14,6,0,4]
for a,v in zip(registers,initial):mem[a]=v
for address,value in p.get('ram',{}).items():mem[int(address)]=int(value)&255
for a in range(0xfb,0xff):mem[a]=a
mem[0x7e8:0x800]=[0x55]*24;mem[0xdbe8:0xdc00]=[0x66]*24
mem[0xc7e8:0xc800]=[0x77]*24
mem[0xa2]=p.get('startJiffy',0);start_jiffy=mem[0xa2]
tick=0;last=-1;snapshots=[];clears=0;printed=[]
reu=bytearray(p['reu']) if p.get('reu') else None
files={k:bytes(v) for k,v in p.get('files',{}).items()}
load_state={'sa':0,'name':''}
loads=[]
observations={name:[] for name in p.get("observe",{})}
for step in range(p.get('maxSteps',3000000)):
    tick=int(m.processorCycles*60/p.get('clockHz',985248))
    mem[0xa2]=(start_jiffy+tick)&255
    for name,address in p.get("observe",{}).items():
        if m.pc==address:observations[name].append({"tick":tick,"cycles":m.processorCycles})
    # Called after complete frame copies; stop polling is safe for coherent observations.
    if m.pc==0xffe1:
        custom=mem[0xd018]==0x12 and (mem[0xdd00]&3)==0
        # Fine scroll reveals a spare screen by switching to VIC bank 2 ($DD00 bits 0–1 = 1).
        if custom: screen_base=0xc400
        elif (mem[0xdd00]&3)==1: screen_base=0x8400
        else: screen_base=0x400
        state=(tuple(mem[screen_base:screen_base+1000]),tuple(mem[0xd800:0xdbe8]))
        if not snapshots or state!=last:
            snapshots.append({'tick':tick,'screen':list(state[0]),'colors':list(state[1]),'registers':[mem[a] for a in registers],**({'characters':mem[0xc800:0xd000]} if custom else {})});last=state
        m.p=(m.p|2) if tick>=p.get('stopAfterTicks',120) else (m.p&~2)
        mem[0xffe1]=0x60
    elif m.pc==0xffd2:
        if m.a==147: clears+=1
        else:
            assert 'files' in p or 'reu' in p, 'Only clear-screen KERNAL output is expected'
            printed.append(m.a)
        mem[0xffd2]=0x60
    elif m.pc==0xffba:
        load_state['sa']=m.y;mem[0xffba]=0x60
    elif m.pc==0xffbd:
        address=m.x+m.y*256;load_state['name']=bytes(mem[address:address+m.a]).decode('ascii');mem[0xffbd]=0x60
    elif m.pc==0xffd5:
        data=files.get(load_state['name'])
        if data is None:
            m.p|=1;m.a=4
        else:
            target=(m.x+m.y*256) if load_state['sa']==0 else data[0]+data[1]*256
            body=data[2:];mem[target:target+len(body)]=list(body)
            end=target+len(body);m.x=end&255;m.y=end>>8;m.p&=~1
            loads.append({'name':load_state['name'],'address':target,'length':len(body)})
        mem[0xffd5]=0x60
    if m.pc==0x200:break
    # $D012 reads are the raster counter. Writes (used by other players) stay put until a read.
    line=(m.processorCycles//63)%312
    if mem[m.pc]==0xAD and mem[m.pc+1]==0x11 and mem[m.pc+2]==0xD0:
        if line>=256: mem[0xd011]|=0x80
        else: mem[0xd011]&=0x7f
    if mem[m.pc]==0xAD and mem[m.pc+1]==0x12 and mem[m.pc+2]==0xD0:
        mem[0xd012]=line & 255
    m.step()
    if reu is None:
        mem[0xdf00:0xdf0b]=[0xff]*11
    elif mem[0xdf01]&0x80:
        c64=mem[0xdf02]+mem[0xdf03]*256;far=mem[0xdf04]+mem[0xdf05]*256+mem[0xdf06]*65536
        n=(mem[0xdf07]+mem[0xdf08]*256) or 65536;kind=mem[0xdf01]&3
        assert mem[0xdf0a]==0,'Only incrementing REU transfers are expected'
        assert far+n<=len(reu),'REU transfer past the end of expansion RAM'
        if kind==0: reu[far:far+n]=bytes(mem[c64:c64+n])
        elif kind==1: mem[c64:c64+n]=list(reu[far:far+n])
        else: raise AssertionError('Only REU stash and fetch are expected')
        m.processorCycles+=n;mem[0xdf01]&=0x7f;mem[0xdf00]|=0x40
else:raise RuntimeError('Player did not return within the instruction budget')
assert mem[0x7e8:0x800]==[0x55]*24,'Sprite pointers were overwritten'
assert mem[0xc7e8:0xc800]==[0x77]*24,'RAM-screen sprite pointers were overwritten'
assert mem[0xdbe8:0xdc00]==[0x66]*24,'Color writes exceeded 1000 cells'
restored=[mem[a] for a in registers]
restored[2]&=0x7f
assert restored==initial,'Display registers were not restored'
assert [mem[a] for a in range(0xfb,0xff)]==list(range(0xfb,0xff)),'Scratch memory was not restored'
assert m.sp==0xff,'Stack was not balanced'
assert clears==p.get('expectClears',1),'Unexpected number of clear-screen requests'
print(json.dumps({'snapshots':snapshots,'exitTick':tick,'cycles':m.processorCycles,'observations':observations,'printed':bytes(printed).decode('latin-1'),'loads':loads}))
