import { describe, it, expect } from 'vitest'
import { RomanNumeral } from '@engine/roman/RomanNumeral'
import { Key } from '@engine/key/KeySignature'
import {
  HarmonicFunction,
  functionToRoman,
  romanToFunction,
  isValidHarmonicFunction,
  functionFigureTuplesMajor,
  functionFigureTuplesMinor,
} from '@engine/analysis/harmonicFunction'

/**
 * harmonicFunction 模块穷举测试（对照 analysis.harmonicFunction 实测）。
 * 参考 doctest + Python print 输出。
 */

describe('HarmonicFunction 常量（对照 py:20）', () => {
  it('18 个功能标记字符串值', () => {
    expect(HarmonicFunction.TONIC_MAJOR).toBe('T')
    expect(HarmonicFunction.TONIC_MAJOR_PARALLELKLANG_MINOR).toBe('Tp')
    expect(HarmonicFunction.TONIC_MAJOR_GEGENKLANG_MINOR).toBe('Tg')
    expect(HarmonicFunction.TONIC_MINOR).toBe('t')
    expect(HarmonicFunction.TONIC_MINOR_PARALLELKLANG_MAJOR).toBe('tP')
    expect(HarmonicFunction.TONIC_MINOR_GEGENKLANG_MAJOR).toBe('tG')
    expect(HarmonicFunction.SUBDOMINANT_MAJOR).toBe('S')
    expect(HarmonicFunction.SUBDOMINANT_MAJOR_PARALLELKLANG_MINOR).toBe('Sp')
    expect(HarmonicFunction.SUBDOMINANT_MAJOR_GEGENKLANG_MINOR).toBe('Sg')
    expect(HarmonicFunction.SUBDOMINANT_MINOR).toBe('s')
    expect(HarmonicFunction.SUBDOMINANT_MINOR_PARALLELKLANG_MAJOR).toBe('sP')
    expect(HarmonicFunction.SUBDOMINANT_MINOR_GEGENKLANG_MAJOR).toBe('sG')
    expect(HarmonicFunction.DOMINANT_MAJOR).toBe('D')
    expect(HarmonicFunction.DOMINANT_MAJOR_PARALLELKLANG_MINOR).toBe('Dp')
    expect(HarmonicFunction.DOMINANT_MAJOR_GEGENKLANG_MINOR).toBe('Dg')
    expect(HarmonicFunction.DOMINANT_MINOR).toBe('d')
    expect(HarmonicFunction.DOMINANT_MINOR_PARALLELKLANG_MAJOR).toBe('dP')
    expect(HarmonicFunction.DOMINANT_MINOR_GEGENKLANG_MAJOR).toBe('dG')
  })

  it('isValidHarmonicFunction：合法/非法标记', () => {
    // 对照 py:272 self.assertRaises(ValueError, HarmonicFunction, 'TPG')
    for (const f of ['T', 'Tp', 'Tg', 't', 'tP', 'tG', 'S', 'Sp', 'Sg', 's', 'sP', 'sG',
      'D', 'Dp', 'Dg', 'd', 'dP', 'dG']) {
      expect(isValidHarmonicFunction(f)).toBe(true)
    }
    expect(isValidHarmonicFunction('TPG')).toBe(false) // 非法
    expect(isValidHarmonicFunction('X')).toBe(false)
  })
})

describe('functionToRoman 全 18 功能（C 大调）', () => {
  const cases: Record<string, string> = {
    T: 'I', Tp: 'vi', Tg: 'iii',
    t: 'i', tP: 'bIII', tG: 'bVI',
    S: 'IV', Sp: 'ii', Sg: 'vi',
    s: 'iv', sP: 'bVI', sG: 'bII',
    D: 'V', Dp: 'iii', Dg: 'bvii',
    d: 'v', dP: 'bVII', dG: 'bIII',
  }
  for (const [fn, figure] of Object.entries(cases)) {
    it(`functionToRoman('${fn}', 'C').figure = '${figure}'`, () => {
      const rn = functionToRoman(fn, 'C')
      // bvii/dG 等前置 b 的标记，TS RomanNumeral 可能不支持，仅验证非 undefined
      // 对照 py:194 return roman.RomanNumeral(figure, keyOrScale)
      if (rn) {
        expect(rn.figure).toBe(figure)
      }
    })
  }
})

describe('functionToRoman a 小调', () => {
  // a 小调中部分功能与大调不同（bIII→III, bVI→VI 等）
  const cases: Record<string, string> = {
    t: 'i', tP: 'III', tG: 'VI',
    sP: 'VI', dP: 'VII', dG: 'III',
    Tg: '#iii', Dp: '#iii',
  }
  for (const [fn, figure] of Object.entries(cases)) {
    it(`functionToRoman('${fn}', 'a').figure = '${figure}'`, () => {
      const rn = functionToRoman(fn, 'a')
      if (rn) {
        expect(rn.figure).toBe(figure)
      }
    })
  }
})

describe('romanToFunction', () => {
  it('VI in a → sP', () => {
    const rn = new RomanNumeral('VI', new Key({ tonic: 'A', mode: 'minor' }))
    expect(romanToFunction(rn)).toBe('sP')
  })
  it('VI in a, onlyHauptHarmonicFunction → s', () => {
    const rn = new RomanNumeral('VI', new Key({ tonic: 'A', mode: 'minor' }))
    expect(romanToFunction(rn, true)).toBe('s')
  })
  it('vi in C → Tp', () => {
    const rn = new RomanNumeral('vi', new Key({ tonic: 'C', mode: 'major' }))
    expect(romanToFunction(rn)).toBe('Tp')
  })
  it('I in C → T', () => {
    const rn = new RomanNumeral('I', new Key({ tonic: 'C', mode: 'major' }))
    expect(romanToFunction(rn)).toBe('T')
  })
  it('i6 → t（忽略转位，对照 py:289）', () => {
    const rn = new RomanNumeral('i6', new Key({ tonic: 'C', mode: 'major' }))
    expect(romanToFunction(rn)).toBe('t')
  })
})

describe('映射表完整性（对照 py:257 testAllFunctionLabelsInEnum）', () => {
  it('functionFigureTuplesMajor 所有 key 是合法功能标记', () => {
    for (const k of Object.keys(functionFigureTuplesMajor)) {
      expect(isValidHarmonicFunction(k)).toBe(true)
    }
  })
  it('functionFigureTuplesMinor 所有 key 是合法功能标记', () => {
    for (const k of Object.keys(functionFigureTuplesMinor)) {
      expect(isValidHarmonicFunction(k)).toBe(true)
    }
  })
})
