import defaultTo from 'lodash/defaultTo'
import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import { Duration } from '@engine/duration/Duration'
import isNil from 'lodash/isNil'
import isNumber from 'lodash/isNumber'
import isString from 'lodash/isString'

/** TempoException。 */
export class TempoException extends Error {
  static className = 'TempoException'
  constructor(message: string) { super(message); this.name = 'TempoException' }
}

/** 速度文字 → 默认 BPM。 */
const DEFAULT_TEMPO_VALUES: Readonly<Record<string, number>> = {
  'slowest': 40, 'grave': 40, 'larghissimo': 40,
  'senza misura': 40,
  'largamente': 42, 'very slow': 44,
  'larghetto': 48, 'adagissimo': 48,
  'adagio': 56, 'slow': 56,
  'langsam': 56,
  'lento': 52, 'slowly': 52,
  'andante': 72, 'walking': 72,
  'andantino': 80, 'a little slower': 80,
  'maestoso': 84,
  'moderato': 88, 'moderate': 88,
  'medium': 88, 'medium fast': 96,
  'allegretto': 108, 'a little fast': 108,
  'animato': 120, 'lively': 120,
  'allegro': 120, 'fast': 120, 'quick': 120,
  'vivace': 132, 'vivo': 132, 'brisk': 132,
  'presto': 168, 'rapid': 168,
  'very fast': 176, 'prestissimo': 208,
  'rapidissimo': 208, 'very rapid': 208,
  'schnell': 132, 'rasch': 132,
  'massig': 88,
  'très vite': 144,
}

/** BPM → 默认文字（反向，取最近的）。 */
const BPM_TO_TEXT: ReadonlyArray<[number, string]> = [
  [40, 'slow'], [48, 'adagio'], [56, 'adagio'],
  [72, 'andante'], [88, 'moderato'],
  [108, 'allegretto'], [120, 'allegro'],
  [132, 'vivace'], [168, 'presto'], [208, 'prestissimo'],
]

function getDefaultNumber(text: string): number | undefined {
  const lower = text.toLowerCase()
  return DEFAULT_TEMPO_VALUES[lower]
}

function getDefaultText(number: number): string | undefined {
  for (const [bpm, text] of BPM_TO_TEXT) {
    if (number <= bpm) return text
  }
  return 'prestissimo'
}

function convertTempoByReferent(bpm: number, fromQl: number, toQl: number): number {
  return bpm * (fromQl / toQl)
}

/** beat-unit 参照。 */
export type T_BeatUnit = 'whole' | 'half' | 'quarter' | 'eighth' | '16th' | '32nd'

/** 速度记号配置。 */
export interface I_MetronomeMarkConfig {
  number?: number
  beatUnit?: T_BeatUnit
  text?: string
  placement?: 'above' | 'below'
  parentheses?: boolean
  numberSounding?: number
  numberImplicit?: boolean
}

/**
 * 速度记号。
 *
 * 完整属性：number / numberImplicit / numberSounding / text / textImplicit /
 * referent / parentheses / placement / getQuarterBPM。
 */
export class MetronomeMark extends SongXmlObject {
  static className = 'MetronomeMark'
  override classSortOrder = 1
  private _number: number | undefined
  private _numberSounding: number | undefined
  private _text: string | undefined
  private _referent: Duration
  numberImplicit: boolean | undefined
  textImplicit: boolean | undefined
  parentheses: boolean
  placement: 'above' | 'below' | undefined

  constructor(config: I_MetronomeMarkConfig = {}) {
    super()
    this._number = isNil(config.number) ? undefined : config.number
    this._text = config.text
    this._referent = new Duration(1) // 默认 quarter
    this.parentheses = defaultTo(config.parentheses, false)
    this.placement = config.placement
    this._numberSounding = config.numberSounding
    // numberImplicit: 如果直接给了 number → false；如果从 text 推 → true
    if (isDefined(config.numberImplicit)) {
      this.numberImplicit = config.numberImplicit
    } else if (isDefined(this._number)) {
      this.numberImplicit = false
    }

    // 从 text 推 number
    if (isNil(this._number) && isDefined(this._text)) {
      const defaultNum = getDefaultNumber(this._text)
      if (isDefined(defaultNum)) {
        this._number = defaultNum
        this.numberImplicit = true
      }
    }
    // 从 number 推 text
    if (isNil(this._text) && isDefined(this._number)) {
      const defaultTxt = getDefaultText(this._number)
      if (isDefined(defaultTxt)) {
        this._text = defaultTxt
        this.textImplicit = true
      }
    }

    if (isDefined(config.beatUnit)) {
      const ql = beatUnitToQl(config.beatUnit)
      this._referent = new Duration(ql)
    }
  }

  // ---- number ----

  get number(): number | undefined { return this._number }
  set number(value: number | undefined) {
    if (isDefined(value) && !isNumber(value)) {
      throw new TempoException('cannot set number to a string')
    }
    this._number = value
    this.numberImplicit = false
  }

  /** bpm 别名（兼容旧接口）。 */
  get bpm(): number | undefined { return this._number }

  // ---- numberSounding ----

  get numberSounding(): number | undefined { return this._numberSounding }
  set numberSounding(value: number | undefined) {
    this._numberSounding = value
  }

  // ---- text ----

  get text(): string | undefined { return this._text }
  set text(value: string | undefined) {
    this._text = value
    this.textImplicit = false
  }

  // ---- referent ----

  get referent(): Duration { return this._referent }
  set referent(value: Duration | number | string | undefined) {
    if (isNil(value)) {
      this._referent = new Duration(1)
    } else if (isNumber(value)) {
      this._referent = new Duration(value)
    } else {
      this._referent = value as Duration
    }
  }

  /** beatUnit（从 referent 推导）。 */
  get beatUnit(): T_BeatUnit {
    const ql = this._referent.quarterLength.toNumber()
    return qlToBeatUnit(ql)
  }

  /**
   * 获取 quarter BPM。
   * 将任意 referent 的 BPM 转为以 quarter 为基准的 BPM。
   */
  getQuarterBPM(): number | undefined {
    const num = defaultTo(this._numberSounding, this._number)
    if (isNil(num)) return undefined
    return convertTempoByReferent(num, this._referent.quarterLength.toNumber(), 1.0)
  }

  /**
   * 设置 quarter BPM。
   */
  setQuarterBPM(value: number, setNumber = true): void {
    const converted = convertTempoByReferent(value, 1.0, this._referent.quarterLength.toNumber())
    if (setNumber) {
      this.number = converted
    } else {
      this._numberSounding = converted
    }
  }

  /**
   * 每个四分音符的秒数。
   * = 60 / getQuarterBPM。
   *
   */
  secondsPerQuarter(): number {
    const bpm = this.getQuarterBPM()
    if (isNil(bpm) || bpm === 0) return 0
    return 60 / bpm
  }

  /**
   * 时值转秒数。
   * = secondsPerQuarter × quarterLength。
   *
   */
  durationToSeconds(quarterLength: number): number {
    return this.secondsPerQuarter() * quarterLength
  }

  /**
   * 秒数转时值。
   * = seconds / secondsPerQuarter。
   *
   */
  secondsToDuration(seconds: number): Duration {
    const spq = this.secondsPerQuarter()
    if (spq === 0) return new Duration(0)
    return new Duration(seconds / spq)
  }

  /**
   * 按参考单位换算的等效 BPM。
   * 简化：返回 getQuarterBPM。
   */
  getEquivalentByReferent(): number | undefined {
    return this.getQuarterBPM()
  }

  /**
   * 文字表情。
   * 简化：返回 text 或从 number 推导。
   */
  getTextExpression(): string | undefined {
    return defaultTo(this._text, isNil(this._number) ? undefined : `${this._number}`)
  }

  // ---- toElement ----

  toElement(): ReactElement {
    const metronomeChildren: ReactElement[] = [el('beat-unit', undefined, this.beatUnit)]
    if (isDefined(this._number)) {
      metronomeChildren.push(el('per-minute', undefined, this._number))
    }

    const directionTypeChildren: ReactElement[] = [el('metronome', { parentheses: 'no' }, ...metronomeChildren)]
    // words 仅在用户明确指定 text（非 implicit）时输出
    if (isDefined(this._text) && !this.textImplicit) {
      directionTypeChildren.unshift(el('words', undefined, this._text))
    }

    const directionChildren: ReactElement[] = [
      el('direction-type', undefined, ...directionTypeChildren),
    ]
    const qBpm = this.getQuarterBPM()
    if (isDefined(qBpm)) {
      directionChildren.push(el('sound', { tempo: qBpm }))
    }

    return el('direction',
      // placement 仅在用户明确指定时输出
      isNil(this.placement) ? undefined : { placement: this.placement },
      ...directionChildren)
  }

  protected override _reprInternal(): string {
    const refName = defaultTo(this._referent.fullName, 'Quarter')
    const num = defaultTo(this._number, '')
    return `${refName}=${num}`
  }
}

// ---- 辅助函数 ----

function beatUnitToQl(unit: T_BeatUnit): number {
  const map: Record<T_BeatUnit, number> = {
    whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125,
  }
  return defaultTo(map[unit], 1)
}

function qlToBeatUnit(ql: number): T_BeatUnit {
  if (ql >= 4) return 'whole'
  if (ql >= 2) return 'half'
  if (ql >= 1) return 'quarter'
  if (ql >= 0.5) return 'eighth'
  if (ql >= 0.25) return '16th'
  return '32nd'
}
