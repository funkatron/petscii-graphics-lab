"""Run a Plus/4 extra-memory PRG in py65 with a Hannes 256 KB expansion; stub documented KERNAL calls.

Models what the Plus/4 extra-memory player depends on, not the whole machine:
- Four 64 KB RAM banks. Register $FD16: bits 0-1 choose the bank (3 is the built-in memory, the reset
  value is $FF); bit 7 set keeps everything below $4000 in the built-in memory, clear keeps only what is
  below $1000. Behaviour taken from VICE 3.7.1 (src/plus4/plus4memhannes256k.c) and checked in xplus4.
- ROM reads from $8000 up unless a write to $FF3F mapped it out ($FF3E maps it back); $FD00-$FF3F is I/O.
  ROM reads as zeros apart from RTS at the stubbed KERNAL entries.
- KERNAL: SETLFS $FFBA, SETNAM $FFBD, LOAD $FFD5 (into whichever bank is selected), STOP $FFE1,
  CHROUT $FFD2. Jiffy clock low byte $A5 advances at 60 Hz of CPU cycles.
- Checks: the ROM is mapped out only with IRQs masked; an expansion bank is selected only while running
  below $4000; display registers, $FD16, scratch $D8-$DF and the stack are restored.
It does not emulate the TED, its two clock speeds, IRQ latency, real ROM, a disk drive or physical hardware.

Input: {prg, files:{name:[PRG bytes]}, stopAfterTicks, clockHz, maxSteps, expectClears, expansion (default true),
        marks:{draw, drawn}} (optional addresses; drawCycles lists the CPU cycles between each pair, and with `drawn`
        a snapshot is taken there, when a picture is complete, instead of at the next STOP check).
Output: {snapshots:[{tick,screen,colors}], printed, loads, exitTick, cycles, maxIrqMaskCycles, drawCycles, charset}.
"""
import json, sys
from py65.devices.mpu6502 import MPU

p = json.load(sys.stdin)
TRAPS = (0xffba, 0xffbd, 0xffd5, 0xffe1, 0xffd2)
HANNES = 0xfd16
BUILT_IN = 3
EXPANSION = p.get('expansion', True)


class Memory:
    def __init__(self):
        self.ram = [bytearray(65536) for _ in range(4)]
        self.io = bytearray(0x240)  # $FD00-$FF3F
        self.rom = bytearray(65536)
        for address in TRAPS:
            self.rom[address] = 0x60
        self.select = 0xff
        self.rom_out = False

    def bank(self, address):
        if not EXPANSION:
            return BUILT_IN
        boundary = 0x4000 if self.select & 0x80 else 0x1000
        return BUILT_IN if address < boundary else self.select & 3

    def __getitem__(self, address):
        if isinstance(address, slice):
            return [self[a] for a in range(*address.indices(65536))]
        if address == HANNES:
            return self.select if EXPANSION else 0xff
        if 0xfd00 <= address <= 0xff3f:
            return self.io[address - 0xfd00]
        if address >= 0x8000 and not self.rom_out:
            return self.rom[address]
        return self.ram[self.bank(address)][address]

    def __setitem__(self, address, value):
        if isinstance(address, slice):
            for a, v in zip(range(*address.indices(65536)), value):
                self[a] = v
            return
        if address == HANNES:
            self.select = value & 255
        elif address == 0xff3e:
            self.rom_out = False
        elif address == 0xff3f:
            self.rom_out = True
        elif 0xfd00 <= address <= 0xff3f:
            self.io[address - 0xfd00] = value & 255
        else:
            self.ram[self.bank(address)][address] = value & 255

    def __len__(self):
        return 65536


mem = Memory()
main = mem.ram[BUILT_IN]
m = MPU(memory=mem)
b = p['prg']
origin = b[0] + b[1] * 256
assert origin == 0x1001, 'Plus/4 native programs load at $1001'
main[origin:origin + len(b) - 2] = bytes(b[2:])
m.pc = int(bytes(b[7:]).split(b'\0', 1)[0].decode('ascii'))
m.sp = 0xfd
m.p &= ~4  # BASIC runs with interrupts enabled
main[0x1fe] = 0xff
main[0x1ff] = 1
registers = {0xff06: 0x1b, 0xff07: 0x08, 0xff12: 0xc4, 0xff13: 0xd0, 0xff14: 0x08, 0xff15: 0x71, 0xff19: 0x6e, 0xff0c: 0x03, 0xff0d: 0x20}
for a, v in registers.items():
    mem.io[a - 0xfd00] = v
for a in range(0xd8, 0xe0):
    main[a] = a
main[0xae] = p.get('device', 8)
main[0xbe8:0xc00] = bytes([0x66] * 24)  # between the attributes and the screen
main[0xfe8:0x1000] = bytes([0x55] * 24)  # after the screen
for bank in range(3):
    mem.ram[bank][0x1000:0x4000] = bytes([0x99]) * 0x3000  # expansion memory below the boundary is never used

tick = 0
last = None
snapshots = []
clears = 0
printed = []
files = {k: bytes(v) for k, v in p.get('files', {}).items()}
state = {'sa': 0, 'name': '', 'device': 0}
loads = []
mask_started = None
max_mask = 0
marks = p.get('marks') or {}
started = {}
spans = {'draw': []}
ENDS = {'draw': 'drawn'}


def snapshot():
    global last
    screen = bytes(main[0xc00:0xfe8])
    colors = bytes(main[0x800:0xbe8])
    if (screen, colors) != last:
        snapshots.append({'tick': tick, 'screen': list(screen), 'colors': list(colors)})
        last = (screen, colors)


for step in range(p.get('maxSteps', 8000000)):
    tick = int(m.processorCycles * 60 / p.get('clockHz', 985248))
    main[0xa5] = tick & 255
    pc = m.pc
    for name, end in ENDS.items():
        if pc == marks.get(name):
            started[name] = m.processorCycles
        elif pc == marks.get(end) and name in started:
            spans[name].append(m.processorCycles - started.pop(name))
    if pc == marks.get('drawn'):
        snapshot()
    if mem.rom_out:
        assert m.p & 4, f'ROM mapped out with IRQs enabled at ${pc:04x}'
    if mem.select & 3 != BUILT_IN:
        assert pc < 0x4000 or pc in TRAPS, f'Executing switched memory at ${pc:04x}'
    if m.p & 4:
        if mask_started is None:
            mask_started = m.processorCycles
    elif mask_started is not None:
        max_mask = max(max_mask, m.processorCycles - mask_started)
        mask_started = None
    if pc in TRAPS and not mem.rom_out:
        if pc == 0xffe1:
            assert mem.select == 0xff, 'STOP checked with an expansion bank selected'
            if 'drawn' not in marks:
                snapshot()
            m.p = (m.p | 2) if tick >= p.get('stopAfterTicks', 120) else (m.p & ~2)
        elif pc == 0xffd2:
            if m.a == 147:
                clears += 1
            else:
                printed.append(m.a)
        elif pc == 0xffba:
            state['sa'] = m.y
            state['device'] = m.x
        elif pc == 0xffbd:
            address = m.x + m.y * 256
            state['name'] = bytes(mem[address:address + m.a]).decode('ascii')
        elif pc == 0xffd5:
            data = files.get(state['name'])
            if data is None:
                m.p |= 1
                m.a = 4
            else:
                assert state['sa'] == 1, 'Frame files load to their own address'
                target = data[0] + data[1] * 256
                body = data[2:]
                end = target + len(body)
                assert target == 0x4000 and end <= 0xfd00, 'Frame data load outside $4000-$FCFF'
                bank = mem.bank(target)
                mem.ram[bank][target:end] = body
                m.x = end & 255
                m.y = end >> 8
                m.p &= ~1
                loads.append({'name': state['name'], 'address': target, 'length': len(body), 'bank': bank, 'device': state['device']})
    if pc == 0x200:
        break
    m.step()
else:
    raise RuntimeError('Player did not return within the instruction budget')

assert main[0xbe8:0xc00] == bytes([0x66] * 24), 'Attribute writes exceeded 1000 cells'
assert main[0xfe8:0x1000] == bytes([0x55] * 24), 'Screen writes exceeded 1000 cells'
for bank in range(3):
    assert mem.ram[bank][0x1000:0x4000] == bytes([0x99]) * 0x3000, 'Expansion memory below $4000 changed'
assert mem.select == 0xff, 'The built-in memory was not selected again'
assert not mem.rom_out, 'The ROM was left mapped out'
for a, v in registers.items():
    assert mem.io[a - 0xfd00] == v, f'Register ${a:04x} was not restored'
assert [main[a] for a in range(0xd8, 0xe0)] == list(range(0xd8, 0xe0)), 'Scratch memory was not restored'
assert m.sp == 0xff, 'Stack was not balanced'
assert not m.p & 4, 'Exited with IRQs masked'
assert clears == p.get('expectClears', 1), 'Unexpected number of clear-screen requests'
print(json.dumps({'snapshots': snapshots, 'exitTick': tick, 'cycles': m.processorCycles, 'printed': bytes(printed).decode('latin-1'),
                  'loads': loads, 'maxIrqMaskCycles': max_mask, 'drawCycles': spans['draw'],
                  'charset': list(main[0x3800:0x4000])}))
