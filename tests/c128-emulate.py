"""Run a C128 native PRG in py65 with MMU banking; stub documented KERNAL calls.

Models what the C128 bank-1 player depends on, not the whole machine:
- RAM banks 0 and 1, $FF00 configuration (bank bit 6, I/O bit 0, ROM bits 1-5),
  $D506 common RAM (bottom/top, 1/4/8/16 KB), I/O at $D000-$DFFF (VIC registers, color RAM),
  ROM areas read as zeros apart from RTS at stubbed KERNAL entries.
- KERNAL: SETBNK $FF68, SETLFS $FFBA, SETNAM $FFBD, LOAD $FFD5 (into the SETBNK bank), STOP $FFE1,
  CHROUT $FFD2. Jiffy clock low byte $A2 advances at 60 Hz of CPU cycles.
- Checks: any MMU setup other than the caller's (bank 1, or bank 0 without ROMs) is used only with
  IRQs masked and only while executing common RAM;
  display registers, $D506, $D8, $0A2C, $FF00, scratch $FB-$FE and the stack are restored.
It does not emulate the VIC-II, CIA, IRQ latency, real ROM, the 1571 or physical hardware.

Input: {prg, files:{name:[PRG bytes]}, stopAfterTicks, clockHz, maxSteps, expectClears}.
Output: {snapshots:[{tick,screen,colors}], printed, loads, exitTick, cycles, maxIrqMaskCycles}.
"""
import json, sys
from py65.devices.mpu6502 import MPU

p = json.load(sys.stdin)
TRAPS = (0xff68, 0xffba, 0xffbd, 0xffd5, 0xffe1, 0xffd2)


class Memory:
    def __init__(self):
        self.ram = [bytearray(65536), bytearray(65536)]
        self.io = bytearray(4096)
        self.rom = bytearray(65536)
        for address in TRAPS:
            self.rom[address] = 0x60
        self.mmu = bytearray(5)  # $FF00-$FF04; $FF00 is the configuration register

    @property
    def cr(self):
        return self.mmu[0]

    def common_bank0(self, address):
        rcr = self.io[0x506]
        size = (0x400, 0x1000, 0x2000, 0x4000)[rcr & 3]
        return (rcr & 4 and address < size) or (rcr & 8 and address >= 0x10000 - size)

    def target(self, address, write):
        cr = self.cr
        if 0xd000 <= address <= 0xdfff and not cr & 1:
            return self.io, address - 0xd000
        if not write:
            if 0x4000 <= address < 0x8000 and not cr & 2:
                return self.rom, address
            if 0x8000 <= address < 0xc000 and not (cr >> 2) & 3:
                return self.rom, address
            if address >= 0xc000 and not (cr >> 4) & 3:
                return self.rom, address
        bank = 0 if self.common_bank0(address) else (cr >> 6) & 1
        return self.ram[bank], address

    def __getitem__(self, address):
        if isinstance(address, slice):
            return [self[a] for a in range(*address.indices(65536))]
        if 0xff00 <= address <= 0xff04:
            return self.mmu[address - 0xff00]
        area, offset = self.target(address, False)
        return area[offset]

    def __setitem__(self, address, value):
        if isinstance(address, slice):
            for a, v in zip(range(*address.indices(65536)), value):
                self[a] = v
            return
        if 0xff00 <= address <= 0xff04:
            self.mmu[address - 0xff00] = value & 255
            return
        area, offset = self.target(address, True)
        area[offset] = value & 255

    def __len__(self):
        return 65536


mem = Memory()
bank0, bank1, io = mem.ram[0], mem.ram[1], mem.io
m = MPU(memory=mem)
b = p['prg']
origin = b[0] + b[1] * 256
assert origin == 0x1c01, 'C128 native programs load at $1C01'
bank0[origin:origin + len(b) - 2] = bytes(b[2:])
start = bytes(b[7:]).split(b'\0', 1)[0].decode('ascii')
m.pc = int(start)
m.sp = 0xfd
bank0[0x1fe] = 0xff
bank0[0x1ff] = 1
# Display registers in I/O; zero-page/editor registers in bank 0 RAM.
io_registers = {0xdd00: 0x97, 0xdd02: 0x3f, 0xd011: 0x1b, 0xd016: 8, 0xd018: 0x14, 0xd020: 13, 0xd021: 11, 0xd506: 0x04}
ram_registers = {0xcc: 0, 0x288: 4, 0xd8: 0, 0xa2c: 0x14}
for a, v in io_registers.items():
    io[a - 0xd000] = v
for a, v in ram_registers.items():
    bank0[a] = v
for a in range(0xfb, 0xff):
    bank0[a] = a
bank0[0x7e8:0x800] = bytes([0x55] * 24)
io[0xbe8:0xc00] = bytes([0x66] * 24)
bank1[0x4000 - 24:0x4000] = bytes([0x99] * 24)  # bank-1 RAM just below the data must stay untouched
bank1[0xff05:0x10000] = bytes([0x88] * 251)
bank0[0xff05:0x10000] = bytes([0x77] * 251)
mem.mmu[0] = 0x00  # BASIC runs in bank 15

tick = 0
last = None
snapshots = []
clears = 0
printed = []
files = {k: bytes(v) for k, v in p.get('files', {}).items()}
state = {'sa': 0, 'name': '', 'loadBank': 0, 'nameBank': 0}
loads = []
mask_started = None
max_mask = 0
for step in range(p.get('maxSteps', 6000000)):
    tick = int(m.processorCycles * 60 / p.get('clockHz', 985248))
    bank0[0xa2] = tick & 255
    pc = m.pc
    if mem.cr != 0x00:
        assert m.p & 4, f'MMU ${mem.cr:02x} mapped with IRQs enabled at ${pc:04x}'
        assert mem.common_bank0(pc), f'Executing banked RAM at ${pc:04x}'
    if m.p & 4:
        if mask_started is None:
            mask_started = m.processorCycles
    elif mask_started is not None:
        max_mask = max(max_mask, m.processorCycles - mask_started)
        mask_started = None
    if pc in TRAPS and mem.cr == 0x00:
        if pc == 0xffe1:
            screen = bytes(bank0[0x400:0x7e8])
            colors = bytes(io[0x800:0xbe8])
            if (screen, colors) != last:
                snapshots.append({'tick': tick, 'screen': list(screen), 'colors': [c & 15 for c in colors]})
                last = (screen, colors)
            m.p = (m.p | 2) if tick >= p.get('stopAfterTicks', 120) else (m.p & ~2)
        elif pc == 0xffd2:
            if m.a == 147:
                clears += 1
            else:
                printed.append(m.a)
        elif pc == 0xff68:
            state['loadBank'] = m.a
            state['nameBank'] = m.x
        elif pc == 0xffba:
            state['sa'] = m.y
        elif pc == 0xffbd:
            address = m.x + m.y * 256
            assert state['nameBank'] == 0, 'Filenames are expected in bank 0'
            state['name'] = bytes(bank0[address:address + m.a]).decode('ascii')
        elif pc == 0xffd5:
            data = files.get(state['name'])
            if data is None:
                m.p |= 1
                m.a = 4
            else:
                target = (m.x + m.y * 256) if state['sa'] == 0 else data[0] + data[1] * 256
                body = data[2:]
                assert state['loadBank'] in (0, 1), 'Only banks 0 and 1 are expected'
                end = target + len(body)
                if state['loadBank'] == 1 or target >= 0x4000:
                    assert 0x4000 <= target and end <= 0xff00, 'Frame data load outside $4000-$FEFF'
                mem.ram[state['loadBank']][target:end] = body
                m.x = end & 255
                m.y = end >> 8
                m.p &= ~1
                loads.append({'name': state['name'], 'address': target, 'length': len(body), 'bank': state['loadBank']})
    if pc == 0x200:
        break
    m.step()
else:
    raise RuntimeError('Player did not return within the instruction budget')

assert bank0[0x7e8:0x800] == bytes([0x55] * 24), 'Sprite pointers were overwritten'
assert io[0xbe8:0xc00] == bytes([0x66] * 24), 'Color writes exceeded 1000 cells'
assert bank1[0x4000 - 24:0x4000] == bytes([0x99] * 24), 'Bank-1 RAM below the data changed'
assert bank1[0xff05:0x10000] == bytes([0x88] * 251), 'Bank-1 RAM above $FF00 changed'
assert bank0[0xff05:0x10000] == bytes([0x77] * 251), 'Bank-0 RAM above $FF00 changed'
assert mem.cr == 0x00, 'MMU configuration was not restored'
for a, v in io_registers.items():
    assert io[a - 0xd000] == v, f'Register ${a:04x} was not restored'
for a, v in ram_registers.items():
    assert bank0[a] == v, f'Register ${a:04x} was not restored'
assert [bank0[a] for a in range(0xfb, 0xff)] == list(range(0xfb, 0xff)), 'Scratch memory was not restored'
assert m.sp == 0xff, 'Stack was not balanced'
assert not m.p & 4, 'Exited with IRQs masked'
assert clears == p.get('expectClears', 1), 'Unexpected number of clear-screen requests'
print(json.dumps({'snapshots': snapshots, 'exitTick': tick, 'cycles': m.processorCycles, 'printed': bytes(printed).decode('latin-1'),
                  'loads': loads, 'maxIrqMaskCycles': max_mask}))
