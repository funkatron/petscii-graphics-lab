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

- VDC (80 columns): $D600 select/status (always ready), $D601 data; registers 18/19 (update
  address) and 31 (data with auto-increment) into 64 KB of VDC RAM; other registers stored.
  SWAPPER $FF5F toggles MODE ($D7) bit 7; DLCHR $FF62 puts the ROM character sets back at $2000; CLEAR (CHROUT 147) in 80-column mode fills the VDC
  screen with spaces. $D030 bit 0 (FAST) halves the time each cycle takes. Every $D600 register
  select must happen with IRQs masked (the screen editor's IRQ also selects VDC registers).
It does not emulate VDC timing, the VDC block copy, or the VDC display itself.

Input: {prg, files:{name:[PRG bytes]}, stopAfterTicks, clockHz, maxSteps, expectClears, display:'vic'|'vdc', mode80,
        customCharacters, marks:{copy, drawn}} (optional addresses; drawCycles then lists the CPU cycles of each picture draw).
Output: {snapshots:[{tick,screen,colors}], printed, loads, exitTick, cycles, maxIrqMaskCycles, fastCycles}.
For display 'vdc', snapshots hold 2000 VDC screen bytes (from $0000) and 2000 attribute bytes (from $0800);
with customCharacters also the 4096 character bytes at $2000 and register 28.
"""
import json, sys
from py65.devices.mpu6502 import MPU

p = json.load(sys.stdin)
TRAPS = (0xff68, 0xffba, 0xffbd, 0xffd5, 0xffe1, 0xffd2, 0xff5f, 0xff62)
VDC_DISPLAY = p.get('display') == 'vdc'
# Stands in for the two ROM character sets the KERNAL keeps in VDC RAM.
ROM_CHARACTERS = bytes(range(256)) * 32


class Memory:
    def __init__(self):
        self.ram = [bytearray(65536), bytearray(65536)]
        self.io = bytearray(4096)
        self.rom = bytearray(65536)
        for address in TRAPS:
            self.rom[address] = 0x60
        self.mmu = bytearray(5)  # $FF00-$FF04; $FF00 is the configuration register
        self.vram = bytearray(65536)
        self.vregs = bytearray(38)
        self.vsel = 0
        self.irq_masked = lambda: True
        self.selects = 0

    def vdc_address(self):
        return self.vregs[18] * 256 + self.vregs[19]

    def vdc_step(self):
        a = (self.vdc_address() + 1) & 0xffff
        self.vregs[18], self.vregs[19] = a >> 8, a & 255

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
            if address in (0xd600, 0xd601):
                return 'vdc', address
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
        if area == 'vdc':
            if offset == 0xd600:
                return 0x80  # ready
            if self.vsel == 31:
                value = self.vram[self.vdc_address()]
                self.vdc_step()
                return value
            return self.vregs[self.vsel]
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
        if area == 'vdc':
            if offset == 0xd600:
                assert self.irq_masked(), 'VDC register selected with IRQs enabled'
                self.vsel = value & 63
                self.selects += 1
            elif self.vsel == 31:
                self.vram[self.vdc_address()] = value & 255
                self.vdc_step()
            elif self.vsel < len(self.vregs):
                self.vregs[self.vsel] = value & 255
            return
        area[offset] = value & 255

    def __len__(self):
        return 65536


mem = Memory()
bank0, bank1, io = mem.ram[0], mem.ram[1], mem.io
m = MPU(memory=mem)
mem.irq_masked = lambda: bool(m.p & 4)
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
io_registers = {0xdd00: 0x97, 0xdd02: 0x3f, 0xd011: 0x1b, 0xd016: 8, 0xd018: 0x14, 0xd020: 13, 0xd021: 11, 0xd506: 0x04, 0xd030: 0xfc}
ram_registers = {0xcc: 0, 0x288: 4, 0xd8: 0, 0xa2c: 0x14, 0xd7: 0x80 if p.get('mode80') else 0}
mem.vregs[10] = 0x47  # cursor: blink, start line 7
mem.vregs[26] = 0xf0  # white foreground, black background
mem.vram[0:2000] = bytes([0x2a] * 2000)
mem.vram[0x800:0x800 + 2000] = bytes([0x07] * 2000)
mem.vregs[28] = 0x3f  # character sets at $2000
mem.vram[0x2000:0x4000] = ROM_CHARACTERS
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
elapsed = 0.0
fast_cycles = 0
previous_cycles = 0
last = None
snapshots = []
clears = 0
printed = []
files = {k: bytes(v) for k, v in p.get('files', {}).items()}
state = {'sa': 0, 'name': '', 'loadBank': 0, 'nameBank': 0}
loads = []
mask_started = None
max_mask = 0
marks = p.get('marks') or {}
draw_started = None
draw_cycles = []
for step in range(p.get('maxSteps', 6000000)):
    step_cycles = m.processorCycles - previous_cycles
    previous_cycles = m.processorCycles
    fast = bool(io[0x30] & 1)
    if fast:
        fast_cycles += step_cycles
    elapsed += step_cycles / (2 if fast else 1)
    tick = int(elapsed * 60 / p.get('clockHz', 985248))
    bank0[0xa2] = tick & 255
    pc = m.pc
    if pc == marks.get('copy'):
        draw_started = m.processorCycles
    elif pc == marks.get('drawn') and draw_started is not None:
        draw_cycles.append(m.processorCycles - draw_started)
        draw_started = None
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
            if VDC_DISPLAY:
                screen = bytes(mem.vram[0:2000])
                colors = bytes(mem.vram[0x800:0x800 + 2000])
            else:
                screen = bytes(bank0[0x400:0x7e8])
                colors = bytes(io[0x800:0xbe8])
            if (screen, colors) != last:
                snapshots.append({'tick': tick, 'screen': list(screen), 'colors': list(colors) if VDC_DISPLAY else [c & 15 for c in colors]})
                if p.get('customCharacters'):
                    snapshots[-1]['characters'] = list(mem.vram[0x2000:0x3000])
                    snapshots[-1]['characterPointer'] = mem.vregs[28]
                last = (screen, colors)
            m.p = (m.p | 2) if tick >= p.get('stopAfterTicks', 120) else (m.p & ~2)
        elif pc == 0xffd2:
            if m.a == 147:
                clears += 1
                if bank0[0xd7] & 0x80:
                    mem.vram[0:2000] = bytes([32] * 2000)
            else:
                printed.append(m.a)
        elif pc == 0xff5f:
            bank0[0xd7] ^= 0x80
        elif pc == 0xff62:
            assert m.p & 4, 'DLCHR called with IRQs enabled: the screen editor would move its VDC address'
            mem.vram[0x2000:0x4000] = ROM_CHARACTERS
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
            elif data[0] + data[1] * 256 + len(data) - 2 >= 0xff00:
                m.p |= 1  # The KERNAL's LOAD stops with an error when the end address reaches $FF00.
                m.a = 16
            else:
                target = (m.x + m.y * 256) if state['sa'] == 0 else data[0] + data[1] * 256
                body = data[2:]
                assert state['loadBank'] in (0, 1), 'Only banks 0 and 1 are expected'
                end = target + len(body)
                if state['loadBank'] == 1 or target >= 0x4000:
                    assert 0x4000 <= target, 'Frame data load below $4000'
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
assert mem.vregs[10] == 0x47 and mem.vregs[26] == 0xf0, 'VDC cursor or colors were not restored'
assert mem.vregs[28] == 0x3f, 'VDC character pointer was not restored'
assert mem.vram[0x2000:0x4000] == ROM_CHARACTERS, 'VDC character sets were not restored'
assert not m.p & 4, 'Exited with IRQs masked'
assert clears == p.get('expectClears', 1), 'Unexpected number of clear-screen requests'
print(json.dumps({'snapshots': snapshots, 'exitTick': tick, 'cycles': m.processorCycles, 'printed': bytes(printed).decode('latin-1'),
                  'loads': loads, 'maxIrqMaskCycles': max_mask, 'drawCycles': draw_cycles, 'fastCycles': fast_cycles, 'vdcSelects': mem.selects,
                  'finalMode80': bool(bank0[0xd7] & 0x80), 'finalD030': io[0x30], 'finalD506': io[0x506]}))
