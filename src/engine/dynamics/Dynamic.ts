import defaultTo from "lodash/defaultTo"
import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import { SongXmlException } from '@engine/exceptions21'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import isNumber from 'lodash/isNumber'

/**
 * 力度记号。
 *
 * 用法：
 * - `new Dynamic('pp')` — 字符串力度符号
 * - `new Dynamic(0.25)` — 0-1 数字
 * - `d.volumeScalar = 0.1` — 覆盖默认音量标量
 *
 * classSortOrder = 10。
 */

// ---- 模块级常量----

/** 合法标准力度符号列表。 */
export const SHORT_NAMES: readonly string[] = [
  'pppppp', 'ppppp', 'pppp', 'ppp', 'pp', 'p', 'mp',
  'mf', 'f', 'fp', 'sf', 'ff', 'fff', 'ffff', 'fffff', 'ffffff',
]

/** 长名。 */
export const LONG_NAMES: Readonly<Record<string, string>> = {
  'ppp': 'pianississimo',
  'pp': 'pianissimo',
  'p': 'piano',
  'mp': 'mezzopiano',
  'mf': 'mezzoforte',
  'f': 'forte',
  'fp': 'fortepiano',
  'sf': 'sforzando',
  'ff': 'fortissimo',
  'fff': 'fortississimo',
}

/** 英文名。 */
export const ENGLISH_NAMES: Readonly<Record<string, string>> = {
  'ppp': 'extremely soft',
  'pp': 'very soft',
  'p': 'soft',
  'mp': 'moderately soft',
  'mf': 'moderately loud',
  'f': 'loud',
  'ff': 'very loud',
  'fff': 'extremely loud',
}

/**
 * 默认音量标量表。
 * None 键（0.5）用 undefined value 时兜底。
 */
export const DYNAMIC_STR_TO_SCALAR: Readonly<Record<string, number>> = {
  'n': 0.0,
  'pppp': 0.1,
  'ppp': 0.15,
  'pp': 0.25,
  'p': 0.35,
  'mp': 0.45,
  'mf': 0.55,
  'f': 0.7,
  'fp': 0.75,
  'sf': 0.85,
  'ff': 0.85,
  'fff': 0.9,
  'ffff': 0.95,
}

/** None value 的默认标量。 */
const DEFAULT_NONE_SCALAR = 0.5

/**
 * 由 0-1 数字反查力度符号。
 * 0.01='ppp'，0.9+='fff'，0/None='n'。
 */
export function dynamicStrFromDecimal(n: number | null | undefined): string {
  if (isNil(n) || n <= 0) return 'n'
  if (n < 0.11) return 'pppp'
  if (n < 0.16) return 'ppp'
  if (n < 0.26) return 'pp'
  if (n < 0.36) return 'p'
  if (n < 0.5) return 'mp'
  if (n < 0.65) return 'mf'
  if (n < 0.8) return 'f'
  if (n < 0.9) return 'ff'
  return 'fff'
}

/**
 * 力度异常。
 */
export class DynamicException extends SongXmlException {
  static className = 'DynamicException'
  constructor(message?: string) {
    super(defaultTo(message, 'Dynamic exception'))
    this.name = 'DynamicException'
    Object.setPrototypeOf(this, DynamicException.prototype)
  }
}

/** 合法标准力度符号集合（MusicXML <dynamics> 子标签集合）。 */
const DYNAMIC_MARKS_SET: ReadonlySet<string> = new Set([
  'p', 'pp', 'ppp', 'pppp', 'ppppp', 'pppppp',
  'f', 'ff', 'fff', 'ffff', 'fffff', 'ffffff',
  'mp', 'mf', 'sf', 'sfp', 'sfpp', 'fp', 'rf', 'rfz', 'sfz', 'sffz', 'fz',
  'n', 'pf', 'sfzp',
])

/** Dynamic 配置。 */
export interface I_DynamicConfig {
  /** 放置位置。 */
  placement?: 'above' | 'below'
}

/**
 * 力度记号。
 */
export class Dynamic extends SongXmlObject {
  static className = 'Dynamic'
  override classSortOrder = 15

  /** 显式覆盖的音量标量。 */
  private _volumeScalar: number | undefined
  /** 力度符号值。 */
  private _value: string | undefined
  longName: string | undefined
  englishName: string | undefined
  /** 放置位置。 */
  placement: 'above' | 'below' | undefined
  /**
   * direction 的偏移差（以 divisions 为单位）。
   * 由 Measure.toElement 设置：当 dynamic.offset ≠ 小节播放指针时，输出 <offset sound="yes">。
   * undefined 表示不输出（offset 与指针一致）。
   */
  _directionOffsetDiff: number | undefined = undefined

  /**
   * @param value 字符串力度符号（如 'pp'）或 0-1 数字
   */
  constructor(value: string | number | undefined = undefined, config: I_DynamicConfig = {}) {
    super()
    this._volumeScalar = undefined
    this.longName = undefined
    this.englishName = undefined
    this._value = undefined

    if (!isString(value)) {
      // 数字：作为 volumeScalar，并由其反查符号
      this._volumeScalar = isNumber(value) ? value : undefined
      this.value = isNumber(value) ? dynamicStrFromDecimal(value) : undefined
    } else {
      this.value = value
    }

    // 默认位置
    this.style.absoluteX = -36
    this.style.absoluteY = -80
    this.placement = config.placement
  }

  /** 力度符号值。 */
  get value(): string | undefined {
    return this._value
  }
  set value(v: string | undefined) {
    this._value = v
    this.longName = isDefined(v) && v in LONG_NAMES ? LONG_NAMES[v] : undefined
    this.englishName = isDefined(v) && v in ENGLISH_NAMES ? ENGLISH_NAMES[v] : undefined
  }

  /**
   * 音量标量。
   * 优先返回显式覆盖值；否则查默认表（含 sf→f、fz→f 的去首尾归一）。
   */
  get volumeScalar(): number {
    if (isDefined(this._volumeScalar)) {
      return this._volumeScalar
    }
    const v = this._value
    if (isDefined(v) && v in DYNAMIC_STR_TO_SCALAR) {
      return DYNAMIC_STR_TO_SCALAR[v]
    }
    // sf/fz 等去首尾归一
    if (isDefined(v)) {
      let normalized = v
      if (normalized.includes('s')) normalized = normalized.slice(1)
      if (normalized.endsWith('z')) normalized = normalized.slice(0, -1)
      if (normalized in DYNAMIC_STR_TO_SCALAR) {
        return DYNAMIC_STR_TO_SCALAR[normalized]
      }
    }
    return DEFAULT_NONE_SCALAR
  }
  set volumeScalar(value: number) {
    //
    if (isNumber(value) && 0 <= value && value <= 1) {
      this._volumeScalar = value
    } else {
      throw new DynamicException(`cannot set as volume scalar to: ${String(value)}`)
    }
  }

  /**
   * 产出 `<direction><direction-type><dynamics>...</dynamics></direction-type><sound dynamics="N"/></direction>`。
   *  toMusicXml dynamicToXml。
   *
   * - 标准力度（pp/mf/f...）→ `<value/>`（如 `<ppp/>`）
   * - 自定义力度 → `<other-dynamics>value</other-dynamics>`
   * - volumeScalar → `<sound dynamics="N"/>`（N = round(volumeScalar × 127)）
   */
  override toElement(): ReactElement {
    const isStandard = isDefined(this.value) && DYNAMIC_MARKS_SET.has(this.value)
    const dynamicsChild = isStandard
      ? el(this.value!)
      : el('other-dynamics', undefined, defaultTo(this.value, ''))

    // <offset sound="yes">：当 direction 的 offset 与小节内播放指针不一致时输出。
    // MeasureExporter.parse 会设 _directionOffsetDiff（以 divisions 为单位的差值）。
    // NaN 时不输出（isNil(NaN) 为 false，需额外检查）。
    const offsetEl = (isNil(this._directionOffsetDiff) || Number.isNaN(this._directionOffsetDiff))
      ? []
      : [el('offset', { sound: 'yes' }, String(this._directionOffsetDiff))]

    return el('direction',
      // placement 仅在用户明确指定时输出
      isNil(this.placement) ? undefined : { placement: this.placement },
      el('direction-type', undefined,
        el('dynamics', { 'default-x': -36, 'default-y': -80 }, dynamicsChild),
      ),
      ...offsetEl,
      el('sound', { dynamics: Math.trunc(this.volumeScalar * 127) }),
    )
  }

  protected override _reprInternal(): string {
    return defaultTo(this.value, '')
  }
}
