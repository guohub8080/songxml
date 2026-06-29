/**
 * 音程。
 *
 * 核心类：
 * - {@link Interval}：完整音程（如 M3、m3、P5），含自然音程 + 半音程
 * - {@link GenericInterval}：自然音程（如三度、五度），不含品质
 * - {@link ChromaticInterval}：半音程（如 7 半音），不含自然名
 *
 * 构造方式：
 * - 字符串：`new Interval('M3')`、`new Interval('-P5')`
 * - 两 Pitch：`new Interval(p1, p2)`
 * - 半音数：`new Interval(7)`（自动推断最近的音程）
 */

import { Pitch } from '@engine/pitch/Pitch'
import { Note } from '@engine/note/Note'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import isNumber from 'lodash/isNumber'
import defaultTo from 'lodash/defaultTo'

// ---- 常量表----

/** 音程品质前缀 */
type Quality = 'P' | 'M' | 'm' | 'A' | 'd' | 'AA' | 'dd'

/** 自然音程数 → 半音数（完美/大调品质时） */
const GENERIC_TO_SEMITONES: Record<number, number> = {
  1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11,
}

/** 自然音程数 → 是否完美类（1,4,5,8 为完美；2,3,6,7 为大/小） */
function isPerfectGeneric(generic: number): boolean {
  const undirected = Math.abs(generic)
  const mod7 = ((undirected - 1) % 7) + 1
  return mod7 === 1 || mod7 === 4 || mod7 === 5
}

/** 品质 → 半音偏移（相对于完美/大调品质，含八度） */
function qualitySemitoneOffset(quality: Quality, generic: number): number {
  const undirected = Math.abs(generic)
  const mod7 = ((undirected - 1) % 7) + 1
  const octaves = Math.floor((undirected - 1) / 7)
  const base = (defaultTo(GENERIC_TO_SEMITONES[mod7], 0)) + octaves * 12
  const perfect = isPerfectGeneric(generic)
  switch (quality) {
    case 'P': return base
    case 'M': return base
    case 'm': return base - 1
    case 'A': return base + 1
    case 'd': return perfect ? base - 1 : base - 2
    case 'AA': return base + 2
    case 'dd': return perfect ? base - 2 : base - 4
    default: return base
  }
}

/** niceName 的品质名 */
const QUALITY_NICE: Record<string, string> = {
  P: 'Perfect', M: 'Major', m: 'Minor', A: 'Augmented', d: 'Diminished',
  AA: 'Doubly-Augmented', dd: 'Doubly-Diminished',
}

/** naturalName 的数字→英文 */
const GENERIC_NICE: Record<number, string> = {
  1: 'Unison', 2: 'Second', 3: 'Third', 4: 'Fourth',
  5: 'Fifth', 6: 'Sixth', 7: 'Seventh', 8: 'Octave',
  9: 'Ninth', 10: 'Tenth', 11: 'Eleventh', 12: 'Twelfth',
  13: 'Thirteenth', 14: 'Fourteenth', 15: 'Double Octave',
}

function genericNiceName(generic: number): string {
  const undirected = Math.abs(generic)
  if (GENERIC_NICE[undirected]) return GENERIC_NICE[undirected]
  // 超过 15 用数字
  const mod7 = ((undirected - 1) % 7) + 1
  const octaves = Math.floor((undirected - 1) / 7)
  if (octaves > 0 && GENERIC_NICE[mod7]) {
    return `${octaves > 1 ? octaves + ' Octaves ' : ''}${GENERIC_NICE[mod7]}s`
  }
  return `${undirected}th`
}

/**
 * 解析音程字符串（如 'M3', 'm7', '-P5', 'A4'）。
 *
 */
function parseIntervalSpec(spec: string): { quality: Quality; generic: number; directed: number } {
  // 支持 'M3', 'm3', '-P5', 'M-3', 'P1', 'd5', 'A4' 等格式
  const match = spec.match(/^(-)?([PMAAdddd]+|m)?(-)?(\d+)$/)
  if (!match) throw new IntervalException(`Cannot parse interval spec: ${spec}`)
  const [, minus1, qStr, minus2, numStr] = match
  const minus = minus1 || minus2
  const generic = parseInt(numStr, 10)
  let quality: Quality = 'M'
  if (qStr) {
    if (qStr === 'P') quality = 'P'
    else if (qStr === 'M') quality = 'M'
    else if (qStr === 'm') quality = 'm'
    else if (qStr === 'A' || qStr === 'AA') quality = qStr as Quality
    else if (qStr === 'd' || qStr === 'dd') quality = qStr as Quality
  } else {
    // 无品质前缀：默认大调（非完美类）或完美（完美类）
    quality = isPerfectGeneric(generic) ? 'P' : 'M'
  }
  const directed = minus ? -generic : generic
  return { quality, generic: directed, directed }
}

/** IntervalException */
export class IntervalException extends Error {
  static className = 'IntervalException'
  constructor(message: string) { super(message); this.name = 'IntervalException' }
}

/**
 * 音程。
 *
 * 表示两个音高之间的距离，含自然音程（generic）和半音程（chromatic）信息。
 *
 * 构造：
 * - `new Interval('M3')` — 字符串
 * - `new Interval(pitchA, pitchB)` — 两 Pitch
 * - `new Interval(noteA, noteB)` — 两 Note
 * - `new Interval(7)` — 半音数（自动推断）
 */
export class Interval {
  static className = 'Interval'
  /** 自然音程数（有符号：正=上行，负=下行） */
  private _generic: number
  /** 半音数（有符号） */
  private _semitones: number
  /** 品质 */
  private _quality: Quality

  constructor(...args: unknown[]) {
    // 无参构造（内部用：reverse/complement 直接设字段）
    if (args.length === 0) {
      this._generic = 1
      this._semitones = 0
      this._quality = 'P'
      return
    }
    if (args.length === 1) {
      const arg = args[0]
      if (isString(arg)) {
        // 字符串构造：'M3', '-P5'
        const parsed = parseIntervalSpec(arg)
        this._generic = parsed.generic
        this._quality = parsed.quality
        this._semitones = (Math.sign(parsed.directed) || 1) * qualitySemitoneOffset(parsed.quality, parsed.generic)
      } else if (isNumber(arg)) {
        // 半音数构造
        this._semitones = arg
        const result = semitonesToInterval(arg)
        this._generic = result.generic
        this._quality = result.quality
      } else {
        throw new IntervalException(`Cannot construct Interval from: ${String(arg)}`)
      }
    } else if (args.length === 2) {
      // 两 Pitch/Note 构造
      const p1 = extractPitch(args[0])
      const p2 = extractPitch(args[1])
      const result = pitchesToInterval(p1, p2)
      this._generic = result.generic
      this._semitones = result.semitones
      this._quality = result.quality
    } else {
      throw new IntervalException('Interval requires 1 or 2 arguments')
    }
  }

  /** 半音数（有符号*/
  get semitones(): number { return this._semitones }

  /**
   * 有向自然音程级数。
   * 用于 MusicXML `<transpose><diatonic>` 导出。
   */
  get directedGeneric(): number { return this._generic }

  /** 方向：1=上行，-1=下行，0=同度 */
  get direction(): number {
    if (this._semitones > 0) return 1
    if (this._semitones < 0) return -1
    return 0
  }

  /** 自然音程数（无符号*/
  get genericNumber(): number { return Math.abs(this._generic) }

  /** 品质 */
  get quality(): Quality { return this._quality }

  /** 漂亮名（如 'Major Third'*/
  get niceName(): string {
    const qNice = defaultTo(QUALITY_NICE[this._quality], this._quality)
    const gNice = genericNiceName(Math.abs(this._generic))
    return `${qNice} ${gNice}`
  }

  /** 缩写名（如 'M3'、'm3'、'P5'
   *   的 Interval.name 等于 directedName 的缩写形式。 */
  get name(): string {
    return this.directedName
  }

  /** 简单名（如 'M3'
   *  八度以内：P8→P1, M9→M2 等（mod 7，unison=1） */
  get simpleName(): string {
    const absG = Math.abs(this._generic)
    const mod7 = ((absG - 1) % 7) + 1
    // P8 的 simpleName 是 P1（简单音程 = mod 7 到 1-7 范围）
    const q = (mod7 === 1 && absG > 1 && this._quality === 'P') ? 'P' : this._quality
    return `${q}${mod7}`
  }

  /** 有向名（如 'M3' 或 'M-3'*/
  get directedName(): string {
    const g = Math.abs(this._generic)
    const sign = this._generic < 0 ? '-' : ''
    return `${this._quality}${sign}${g}`
  }

  /** 规范名 */
  get specName(): string {
    return this.directedName
  }

  /** 无向半音数 */
  get undirectedSemitones(): number { return Math.abs(this._semitones) }

  /** 音程类（1-6*/
  get intervalClass(): number {
    const st = Math.abs(this._semitones) % 12
    return st > 6 ? 12 - st : st
  }

  /** 音分 */
  get cents(): number {
    return this._semitones * 100
  }

  /** 补音程 */
  get complement(): Interval {
    // 补音程 = 8 度内互补。补数的 generic = 9 - 原 generic (mod 7)
    const g = Math.abs(this._generic)
    const mod7 = ((g - 1) % 7) + 1
    let compMod7 = 9 - mod7
    if (compMod7 > 7) compMod7 -= 7
    if (compMod7 < 1) compMod7 += 7
    // 补数的 semitones = 12 - 原 semitones (mod 12)
    const absSemis = Math.abs(this._semitones)
    const compSemis = absSemis === 0 ? 0 : (12 - (absSemis % 12)) % 12
    const dir = this._semitones >= 0 ? 1 : -1
    const quality = inferQuality(compMod7, compSemis)
    const result = new Interval()
    result._generic = dir * compMod7
    result._semitones = dir * compSemis
    result._quality = quality
    return result
  }

  /** 反转方向 */
  reverse(): Interval {
    const result = new Interval()
    result._generic = -this._generic
    result._semitones = -this._semitones
    result._quality = this._quality
    return result
  }

  /** 移调 Pitch */
  transposePitch(p: Pitch, inPlace = false): Pitch {
    const target = inPlace ? p : p.clone()
    // 半音移调
    const newPs = target.ps + this._semitones
    // 自然移调（step + octave）
    const stepNames = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
    const stepIdx = stepNames.indexOf(target.step)
    const newStepIdx = ((stepIdx + this._generic - 1) % 7 + 7) % 7
    const newStep = stepNames[newStepIdx]
    // 算新 octave
    const stepDelta = newStepIdx - stepIdx
    const octDelta = Math.floor((this._generic - 1) / 7) + (stepDelta < 0 && this._generic > 0 ? 1 : 0)
    const newOctave = defaultTo(target.octave, 4) + (this._generic > 0 ? Math.ceil(this._generic / 7) - 1 : Math.floor(this._generic / 7))
    // 用 ps 反推精确的 pitch
    const result = new Pitch({ step: newStep, octave: newOctave })
    // 调整 alter 使 ps 匹配
    const targetPs = target.ps + this._semitones
    result.spellingIsInferred = false
    const stepPs = new Pitch({ step: newStep, octave: newOctave, alter: 0 }).ps
    const alterNeeded = targetPs - stepPs
    result.accidental = alterNeeded === 0 ? undefined : result.accidental
    if (alterNeeded !== 0) {
      result.alter = alterNeeded
    }
    if (inPlace) {
      // 原地修改
      Object.defineProperty(p, '_step', { value: result.step, writable: true, configurable: true })
      Object.defineProperty(p, '_alter', { value: result.alter, writable: true, configurable: true })
      Object.defineProperty(p, '_octave', { value: result.octave, writable: true, configurable: true })
      Object.defineProperty(p, '_cachedAccidental', { value: undefined, writable: true, configurable: true })
      return p
    }
    return result
  }

  toString(): string {
    return `<Interval ${this.directedName}>`
  }
}

// ---- 辅助函数 ----

function extractPitch(arg: unknown): Pitch {
  if (arg instanceof Pitch) return arg
  if (arg instanceof Note) return arg.pitch
  if (isString(arg)) return new Pitch(arg)
  throw new IntervalException(`Cannot extract Pitch from: ${String(arg)}`)
}

/** 由两个 Pitch 计算音程 */
function pitchesToInterval(p1: Pitch, p2: Pitch): { generic: number; semitones: number; quality: Quality } {
  const ps1 = p1.ps
  const ps2 = p2.ps
  const semitones = Math.round(ps2 - ps1)

  // 自然音程：step 差 + octave 差
  const stepNames = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
  const step1 = stepNames.indexOf(p1.step)
  const step2 = stepNames.indexOf(p2.step)
  const oct1 = defaultTo(p1.octave, 4)
  const oct2 = defaultTo(p2.octave, 4)
  let generic = (step2 - step1) + (oct2 - oct1) * 7 + 1
  if (generic === 0) generic = 1 // unison

  // 算品质
  const quality = inferQuality(generic, semitones)
  return { generic, semitones, quality }
}

/** 由自然音程和半音数推断品质 */
function inferQuality(generic: number, semitones: number): Quality {
  const absGeneric = Math.abs(generic)
  const mod7 = ((absGeneric - 1) % 7) + 1
  const absSemis = Math.abs(semitones)
  const dir = Math.sign(generic) || 1
  const base = defaultTo(GENERIC_TO_SEMITONES[mod7], 0)
  const expectedForOctave = Math.floor((absGeneric - 1) / 7) * 12
  const diff = dir * absSemis - dir * (base + expectedForOctave)

  const perfect = isPerfectGeneric(generic)
  if (diff === 0) return perfect ? 'P' : 'M'
  if (perfect) {
    if (diff === -1) return 'd'
    if (diff === 1) return 'A'
    if (diff === -2) return 'dd'
    if (diff === 2) return 'AA'
  } else {
    if (diff === -1) return 'm'
    if (diff === -2) return 'd'
    if (diff === 1) return 'A'
    if (diff === -3) return 'dd'
    if (diff === 2) return 'AA'
  }
  return perfect ? 'P' : 'M'
}

/** 由半音数推断最近的音程 构造） */
function semitonesToInterval(semis: number): { generic: number; quality: Quality } {
  const dir = Math.sign(semis) || 1
  const abs = Math.abs(semis)
  // 半音数 → 自然音程的映射（选择最常见的）
  const semisToGeneric: Record<number, { generic: number; quality: Quality }> = {
    0: { generic: 1, quality: 'P' },
    1: { generic: 2, quality: 'm' },
    2: { generic: 2, quality: 'M' },
    3: { generic: 3, quality: 'm' },
    4: { generic: 3, quality: 'M' },
    5: { generic: 4, quality: 'P' },
    6: { generic: 4, quality: 'A' },  // 或 d5，选 A4
    7: { generic: 5, quality: 'P' },
    8: { generic: 6, quality: 'm' },
    9: { generic: 6, quality: 'M' },
    10: { generic: 7, quality: 'm' },
    11: { generic: 7, quality: 'M' },
    12: { generic: 8, quality: 'P' },
  }
  const result = semisToGeneric[abs % 12]
  const octaves = Math.floor(abs / 12)
  return {
    generic: dir * (result.generic + octaves * 7),
    quality: result.quality,
  }
}
