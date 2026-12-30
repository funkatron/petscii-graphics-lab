/**
 * How a standard C128 or Plus/4 program reads data that lies under ROM.
 *
 * BASIC starts a program with ROM mapped over the upper memory: $4000-$FFFF on a C128, $8000-$FFFF on a Plus/4. LOAD
 * puts the program's data in the RAM below, but reads return ROM until the program changes the mapping. A program
 * uses the first view that reaches its end, so a small one needs no extra code. (The C64's limit, $9FFF, is below its
 * ROM.)
 *
 * A view: `end`, the first address it does not reach; `saved`, addresses to put back on exit, last to first; `enter`,
 * code that runs once after those are saved; `readByte`, wraps the instruction that reads a data byte into A, without
 * changing the registers; `readCycles`, what that adds to each byte.
 */
const PLAIN_READ = {saved: [], enter: () => {}, readByte: (read) => read(), readCycles: 0};

/** For a machine whose programs never reach ROM. */
export const NO_ROM_VIEW = {end: Infinity, ...PLAIN_READ};

const MMU_CONFIGURATION = 0xff00;
/** Storing any value at $FF01 or $FF03 loads the configuration kept in $D501 or $D503. $D501 holds $3F from power-on: bank 0, all RAM. */
const MMU_LOAD_A = 0xff01;
const MMU_LOAD_C = 0xff03;
const MMU_PRECONFIGURATION_C = 0xd503;
/** Bank 0 RAM below $C000, KERNAL ROM and I/O above: interrupts and KERNAL calls keep working. */
const RAM_BELOW_KERNAL = 0x0e;
const STA_ABSOLUTE = 0x8d;
const LDA_IMMEDIATE = 0xa9;
const SWITCHED_READ_CYCLES = 8; // two absolute stores
/** Storing any value at $FF3F maps RAM at $8000 and up on a Plus/4; at $FF3E, ROM. */
const TED_SELECT_ROM = 0xff3e;
const TED_SELECT_RAM = 0xff3f;
const SEI = 0x78;
const CLI = 0x58;
const MASKED_READ_CYCLES = 12; // SEI, CLI and two absolute stores

export const C128_VIEWS = [
  // As BASIC leaves it.
  {end: 0x4000, ...PLAIN_READ},
  {
    ...PLAIN_READ,
    end: 0xc000,
    saved: [MMU_CONFIGURATION],
    enter: ({emit, abs}) => {
      emit(LDA_IMMEDIATE, RAM_BELOW_KERNAL);
      abs(STA_ABSOLUTE, MMU_CONFIGURATION);
    },
  },
  // Data also lies under the KERNAL and I/O: map RAM everywhere for each data read. An interrupt between the two
  // stores is safe, because the KERNAL keeps its interrupt entry in RAM at $FF05 and saves the configuration.
  {
    end: 0xff00,
    // Restored last to first, so $FF00 goes back before the registers it hides or shows.
    saved: [MMU_PRECONFIGURATION_C, MMU_CONFIGURATION],
    enter: ({emit, abs}) => {
      emit(LDA_IMMEDIATE, RAM_BELOW_KERNAL);
      abs(STA_ABSOLUTE, MMU_PRECONFIGURATION_C);
      abs(STA_ABSOLUTE, MMU_CONFIGURATION);
    },
    // Neither store changes the registers or flags, so the byte read stays in A.
    readByte: (read, {abs}) => {
      abs(STA_ABSOLUTE, MMU_LOAD_A);
      read();
      abs(STA_ABSOLUTE, MMU_LOAD_C);
    },
    readCycles: SWITCHED_READ_CYCLES,
  },
];

/** Code cannot run under the KERNAL: it is mapped out only for single data reads. */
export const C128_CODE_END = C128_VIEWS[1].end;

// The interrupt vector is in ROM, so no interrupt may come between the two stores.
function maskedRead(read, {emit, abs}) {
  emit(SEI);
  abs(STA_ABSOLUTE, TED_SELECT_RAM);
  read();
  abs(STA_ABSOLUTE, TED_SELECT_ROM);
  emit(CLI);
}

/** Plus/4 views also have `readRun`, which wraps a loop that copies one run to the screen. */
export const PLUS4_VIEWS = [
  {end: 0x8000, ...PLAIN_READ, readRun: (read) => read()},
  {
    ...PLAIN_READ,
    end: 0xfd00,
    readByte: maskedRead,
    readRun: maskedRead,
    readCycles: MASKED_READ_CYCLES,
  },
];

/** Builds with each view in turn and returns the first program that ends within its view, or the last one. */
export function buildWithView(views, build, origin) {
  let program;
  for (const view of views) {
    program = build(view);
    if (origin + program.diagnostics.programBytes <= view.end) break;
  }
  return program;
}
