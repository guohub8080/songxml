import { describe, it, expect } from 'vitest'
import { instrumentFromMidiProgram, fromString } from '@engine/instrument'

/**
 * instrument 工厂函数测试。
 *
 * 期望值严格对照 Python instrumentFromMidiProgram 实测（/ref_gm128.py）：
 *   program → 类名。无对应专用类的归到「族」类（Sampler/Vocalist/StringInstrument/BrassInstrument）。
 */

describe('instrumentFromMidiProgram（对照 GM 128 全表）', () => {
  // 抽样：覆盖每个家族的代表程序号（完整 128 在 /ref_gm128.py 已逐一核对）
  const cases: Array<[number, string]> = [
    [0, 'Piano'], [2, 'ElectricPiano'], [6, 'Harpsichord'], [8, 'Celesta'],
    [9, 'Glockenspiel'], [11, 'Vibraphone'], [12, 'Marimba'], [13, 'Xylophone'],
    [14, 'TubularBells'], [15, 'Dulcimer'], [16, 'ElectricOrgan'], [19, 'PipeOrgan'],
    [20, 'ReedOrgan'], [21, 'Accordion'], [22, 'Harmonica'], [23, 'Accordion'],
    [24, 'AcousticGuitar'], [26, 'ElectricGuitar'], [32, 'AcousticBass'], [33, 'ElectricBass'],
    [35, 'FretlessBass'], [40, 'Violin'], [41, 'Viola'], [42, 'Violoncello'], [43, 'Contrabass'],
    [44, 'StringInstrument'], [46, 'Harp'], [47, 'Timpani'], [48, 'StringInstrument'],
    [52, 'Choir'], [53, 'Vocalist'], [54, 'Vocalist'], [55, 'Sampler'],
    [56, 'Trumpet'], [57, 'Trombone'], [58, 'Tuba'], [60, 'Horn'], [61, 'BrassInstrument'],
    [64, 'SopranoSaxophone'], [65, 'AltoSaxophone'], [66, 'TenorSaxophone'],
    [67, 'BaritoneSaxophone'], [68, 'Oboe'], [69, 'EnglishHorn'], [70, 'Bassoon'],
    [71, 'Clarinet'], [72, 'Piccolo'], [73, 'Flute'], [74, 'Recorder'], [75, 'PanFlute'],
    [77, 'Shakuhachi'], [78, 'Whistle'], [79, 'Ocarina'],
    [80, 'Sampler'], [95, 'Sampler'], [103, 'Sampler'],
    [104, 'Sitar'], [105, 'Banjo'], [106, 'Shamisen'], [107, 'Koto'], [108, 'Kalimba'],
    [109, 'Bagpipes'], [110, 'Violin'], [111, 'Shehnai'], [112, 'Glockenspiel'],
    [113, 'Agogo'], [114, 'SteelDrum'], [115, 'Woodblock'], [116, 'Taiko'], [117, 'TomTom'],
    [127, 'Sampler'],
  ]
  for (const [prog, expectedClass] of cases) {
    it(`program ${prog} → ${expectedClass}`, () => {
      const inst = instrumentFromMidiProgram(prog)
      expect(inst.classes).toContain(expectedClass)
      expect(inst.midiProgram).toBe(prog)
    })
  }

  it('全表 0-127 都产出 Instrument 实例（无 undefined）', () => {
    for (let prog = 0; prog < 128; prog++) {
      const inst = instrumentFromMidiProgram(prog)
      expect(inst).toBeDefined()
      expect(inst.midiProgram).toBe(prog)
    }
  })
})

describe('fromString（含别名）', () => {
  const cases: Array<[string, string, string]> = [
    // [输入, 期望类, 期望 instrumentName]
    ['violin', 'Violin', 'Violin'],
    ['Piano', 'Piano', 'Piano'],
    ['cello', 'Violoncello', 'Violoncello'],
    ['Violoncello', 'Violoncello', 'Violoncello'],
    ['french horn', 'Horn', 'Horn'],
    ['flute', 'Flute', 'Flute'],
    ['Timpani', 'Timpani', 'Timpani'],
    ['Marimba', 'Marimba', 'Marimba'],
    ['Alto Saxophone', 'AltoSaxophone', 'Alto Saxophone'],
    ['Contrabass', 'Contrabass', 'Contrabass'],
  ]
  for (const [input, expectedClass, expectedName] of cases) {
    it(`'${input}' → ${expectedClass}（${expectedName}）`, () => {
      const inst = fromString(input)
      expect(inst.classes).toContain(expectedClass)
      expect(inst.instrumentName).toBe(expectedName)
    })
  }

  it('未匹配名 → Piano 且保留输入名（参考行为）', () => {
    const inst = fromString('Theremin')
    expect(inst.classes).toContain('Piano')
    expect(inst.instrumentName).toBe('Theremin')
  })

  it('不区分大小写', () => {
    expect(fromString('VIOLIN').classes).toContain('Violin')
    expect(fromString('tRuMpEt').classes).toContain('Trumpet')
  })
})
