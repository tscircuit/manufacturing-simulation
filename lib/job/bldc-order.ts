/**
 * The first JLCPCB order of the double-sided BLDC controller: five panels
 * made, two of them assembled (Standard PCBA, both sides). Each assembled
 * panel is one controller and one encoder board.
 */
export const BLDC_ORDER = {
  panelsMade: 5,
  panelsAssembled: 2,
} as const

/** Controllers this line builds: one per assembled panel. */
export const BLDC_UNIT_COUNT = BLDC_ORDER.panelsAssembled
