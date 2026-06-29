import defaultTo from "lodash/defaultTo"
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { ProtoSongXmlObject } from '@engine/prebase'
import { StyleMixin } from '@engine/style'
import { SongXmlException } from '@engine/exceptions21'
import isNumber from 'lodash/isNumber'
import isString from 'lodash/isString'
import isNil from 'lodash/isNil'

/**
 * 临时记号。
 *
 * 三向映射：name（'sharp'/'flat'）↔ modifier（'#'/'-'）↔ alter（数字）。
 *
 *
 * 提供：
 * - {@link Accidental} 类：name/alter/modifier/displayType/displayStatus/unicode/fullName
 *   + set/listNames/isTwelveTone/setAttributeIndependently/inheritDisplay
 * - 纯函数辅助：{@link resolveAccidentalName} / {@link nameToAlter} 等
 *   （保留供 Note 解析音名时用）
 */

/** AccidentalException。 */
export class AccidentalException extends SongXmlException {
  static className = 'AccidentalException'
  constructor(message?: string) {
    super(defaultTo(message, 'Accidental exception'))
    this.name = 'AccidentalException'
    Object.setPrototypeOf(this, AccidentalException.prototype)
  }
}

/** name → alter 的判断分支）。 */
const NAME_TO_ALTER: Readonly<Record<string, number>> = {
  'natural': 0,
  'sharp': 1,
  'double-sharp': 2,
  'triple-sharp': 3,
  'quadruple-sharp': 4,
  'flat': -1,
  'double-flat': -2,
  'triple-flat': -3,
  'quadruple-flat': -4,
  'half-sharp': 0.5,
  'one-and-a-half-sharp': 1.5,
  'half-flat': -0.5,
  'one-and-a-half-flat': -1.5,
}

/**
 * name → modifier。
 * 导出供类和外部使用。
 */
export const ACCIDENTAL_NAME_TO_MODIFIER: Readonly<Record<string, string>> = {
  'natural': '',
  'sharp': '#',
  'double-sharp': '##',
  'triple-sharp': '###',
  'quadruple-sharp': '####',
  'flat': '-',
  'double-flat': '--',
  'triple-flat': '---',
  'quadruple-flat': '----',
  'half-sharp': '~',
  'one-and-a-half-sharp': '#~',
  'half-flat': '`',
  'one-and-a-half-flat': '-`',
}

/** modifier → name。 */
const MODIFIER_TO_NAME: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ACCIDENTAL_NAME_TO_MODIFIER).map(([name, modifier]) => [modifier, name]),
)

/** alter → name（反向查表）。 */
const ALTER_TO_NAME: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(NAME_TO_ALTER).map(([name, alter]) => [String(alter), name]),
)

/**
 * modifier → unicode。
 */
const UNICODE_FROM_MODIFIER: Readonly<Record<string, string>> = {
  '####': '\u{1D12A}\u{1D12A}',
  '###': '\u266F\u{1D12A}',
  '##': '\u{1D12A}',
  '#~': '\u266F\u{1D132}',
  '#': '\u266F',
  '~': '\u{1D132}',
  '----': '\u{1D12B}\u{1D12B}',
  '---': '\u266D',
  '--': '\u{1D12B}',
  '-`': '\u266D\u{1D132}',
  '-': '\u266D',
  '`': '\u{1D132}',
  '': '\u266E',
}

/** set 的额外别名。 */
const NAME_ALIASES: Readonly<Record<string, string>> = {
  '#': 'sharp', 'is': 'sharp',
  '-': 'flat', 'b': 'flat', 'es': 'flat',
  'n': 'natural',
  '##': 'double-sharp', 'isis': 'double-sharp',
  '--': 'double-flat', 'eses': 'double-flat',
  '~': 'half-sharp', 'ih': 'half-sharp', 'quarter-sharp': 'half-sharp', 'semisharp': 'half-sharp',
  '`': 'half-flat', 'eh': 'half-flat', 'quarter-flat': 'half-flat', 'semiflat': 'half-flat',
  '#~': 'one-and-a-half-sharp', 'isih': 'one-and-a-half-sharp',
  'three-quarter-sharp': 'one-and-a-half-sharp', 'sesquisharp': 'one-and-a-half-sharp',
  '-`': 'one-and-a-half-flat', 'eseh': 'one-and-a-half-flat',
  'three-quarter-flat': 'one-and-a-half-flat', 'sesquiflat': 'one-and-a-half-flat',
  'isisis': 'triple-sharp',
  'isisisis': 'quadruple-sharp',
  'eseses': 'triple-flat',
  'eseseses': 'quadruple-flat',
}

/**
 * 由任意输入（name / modifier / alter 数字 / 别名字符串）得到规范的 name。
 *
 */
export function resolveAccidentalName(specifier: string | number): string {
  if (isNumber(specifier)) {
    const name = ALTER_TO_NAME[String(specifier)]
    if (name === undefined) {
      throw new AccidentalException(`不支持的 alter 值：${specifier}`)
    }
    return name
  }
  const lower = specifier.toLowerCase()
  if (lower in NAME_TO_ALTER) return lower
  if (lower in NAME_ALIASES) return NAME_ALIASES[lower]
  throw new AccidentalException(`不支持的临时记号：${specifier}`)
}

/** name → alter 数字。 */
export function nameToAlter(name: string): number {
  const alter = NAME_TO_ALTER[name]
  if (alter === undefined) {
    throw new AccidentalException(`未知的临时记号 name：${name}`)
  }
  return alter
}

/** modifier 字符串（'#'/'-'）→ alter 数字。 */
export function modifierToAlter(modifier: string): number {
  const name = MODIFIER_TO_NAME[modifier]
  if (name === undefined) {
    throw new AccidentalException(`未知的修饰符：${modifier}`)
  }
  return nameToAlter(name)
}

/** alter 数字 → name。 */
export function alterToName(alter: number): string {
  const name = ALTER_TO_NAME[String(alter)]
  return defaultTo(name, 'natural')
}

/** name → MusicXML `<accidental>` 符号名。 */
const NAME_TO_XML: Readonly<Record<string, string>> = {
  'half-sharp': 'quarter-sharp',
  'one-and-a-half-sharp': 'three-quarters-sharp',
  'half-flat': 'quarter-flat',
  'one-and-a-half-flat': 'three-quarters-flat',
  'double-flat': 'flat-flat',
}

/** 由 alter 数字得到 MusicXML `<accidental>` 符号名。 */
export function alterToAccidentalName(alter: number): string {
  const name = alterToName(alter)
  return defaultTo(NAME_TO_XML[name], name)
}

/** 产出 `<accidental>` 元素（音符的视觉记号）。 */
export function accidentalToElement(alter: number) {
  return el('accidental', undefined, alterToAccidentalName(alter))
}

// =============================================================================
// Accidental 类
// =============================================================================

/** 合法的 displayType 值。 */
const VALID_DISPLAY_TYPES = new Set([
  'normal', 'always', 'never', 'unless-repeated', 'even-tied', 'if-absolutely-necessary',
])

/**
 * 临时记号类。
 *
 * 三态属性：name / alter / modifier 互相联动（改一个会调 set 同步其余）。
 * displayType 控制显示规则，displayStatus 是三态（undefined/true/false）。
 *
 * ：继承 ProtoSongXmlObject + StyleMixin。
 */
export class Accidental extends ProtoSongXmlObject {
  static className = 'Accidental'
  // 私有存储
  private _name = ''
  private _modifier = ''
  private _alter = 0.0
  private _displayType = 'normal'
  private _displayStatus: boolean | undefined = undefined
  //
  displayStyle = 'normal'  // 'parentheses', 'bracket', 'both'
  displaySize = 'full'     // 'cue', 'large', or a percentage
  displayLocation = 'normal'  // 'normal', 'above'(ficta), 'below'
  // 持有此 Accidental 的 Pitch
  private _client: { informClient?: () => void } | undefined = undefined

  constructor(specifier: string | number = 'natural') {
    super()
    this.set(specifier)
  }

  /**
   * 改变 Accidental 类型。
   * 接受 name / modifier / alter 数字 / 别名。
   * @param allowNonStandardValue 允许非标准值
   */
  set(name: string | number, { allowNonStandardValue = false }: { allowNonStandardValue?: boolean } = {}): void {
    let normalizedName: string | undefined
    if (isString(name)) {
      const lower = name.toLowerCase()
      // 直接规范 name 或别名
      normalizedName = (lower in NAME_TO_ALTER) ? lower : NAME_ALIASES[lower]
      if (normalizedName === undefined) {
        if (!allowNonStandardValue) {
          throw new AccidentalException(`${name} is not a supported accidental type`)
        }
        this._name = lower
        return
      }
    } else {
      // 数字 alter
      const n = name
      normalizedName = ALTER_TO_NAME[String(n)]
      if (normalizedName === undefined) {
        if (!allowNonStandardValue) {
          throw new AccidentalException(`${name} is not a supported accidental type`)
        }
        this._alter = n
        return
      }
    }
    this._name = normalizedName
    this._alter = NAME_TO_ALTER[normalizedName]
    this._modifier = ACCIDENTAL_NAME_TO_MODIFIER[normalizedName]
    if (isDefined(this._client)) {
      this._client.informClient?.()
    }
  }

  /**
   * 返回所有合法临时记号名。
   */
  static listNames(): string[] {
    return Object.keys(ACCIDENTAL_NAME_TO_MODIFIER).sort()
  }

  /**
   * 是否为十二平均律（非微调
   */
  isTwelveTone(): boolean {
    if (['half-sharp', 'one-and-a-half-sharp', 'half-flat', 'one-and-a-half-flat'].includes(this._name)) {
      return false
    }
    return true
  }

  /**
   * 独立设置 name/alter/modifier 之一（不同步其余
   */
  setAttributeIndependently(attribute: 'name' | 'alter' | 'modifier', value: string | number): void {
    if (!['name', 'alter', 'modifier'].includes(attribute)) {
      throw new AccidentalException(`Cannot set attribute ${attribute} independently of other parts.`)
    }
    const privateName = `_${attribute}` as '_name' | '_alter' | '_modifier'
    if (attribute === 'alter') {
      ;(this as unknown as Record<string, unknown>)[privateName] = Number(value)
    } else {
      ;(this as unknown as Record<string, unknown>)[privateName] = value
    }
    if (isDefined(this._client)) {
      this._client.informClient?.()
    }
  }

  /**
   * 继承另一个 Accidental 的显示属性。
   * 用于转调时保留显示规则。
   */
  inheritDisplay(other: Accidental | undefined): void {
    if (isNil(other)) return
    this.displayType = other.displayType
    this.displayStatus = other.displayStatus
    this.displayStyle = other.displayStyle
    this.displaySize = other.displaySize
    this.displayLocation = other.displayLocation
  }

  // ---- properties ----

  /** name。 */
  get name(): string {
    return this._name
  }
  set name(value: string) {
    this.set(value)
  }

  /** alter。 */
  get alter(): number {
    return this._alter
  }
  set alter(value: number) {
    this.set(value)
  }

  /**
   * modifier。
   * setter：已知 modifier 调 set，未知 modifier 保留。
   */
  get modifier(): string {
    return this._modifier
  }
  set modifier(value: string) {
    try {
      this.set(value, { allowNonStandardValue: false })
    } catch (e) {
      if (e instanceof AccidentalException) {
        // 未知 modifier 保留
        this._modifier = value
      } else {
        throw e
      }
    }
  }

  /** displayType。 */
  get displayType(): string {
    return this._displayType
  }
  set displayType(value: string) {
    if (!VALID_DISPLAY_TYPES.has(value)) {
      throw new AccidentalException(`Supplied display type is not supported: '${value}'`)
    }
    this._displayType = value
  }

  /**
   * displayStatus。
   * None = 未处理；True = 显示；False = 不显示。
   */
  get displayStatus(): boolean | undefined {
    return this._displayStatus
  }
  set displayStatus(value: boolean | undefined) {
    if (value !== true && value !== false && isDefined(value)) {
      throw new AccidentalException(`Supplied display status is not supported: ${String(value)}`)
    }
    this._displayStatus = value
  }

  /** unicode 表示。 */
  get unicode(): string {
    if (this._modifier in UNICODE_FROM_MODIFIER) {
      return UNICODE_FROM_MODIFIER[this._modifier]
    }
    return this._modifier
  }

  /** 完整名。 */
  get fullName(): string {
    return this._name
  }

  // ---- 比较----

  /** 是否相等。 */
  equals(other: unknown): boolean {
    if (!(other instanceof Accidental)) return false
    return this._name === other._name
  }

  /** 是否小于。 */
  lessThan(other: Accidental): boolean {
    return this._alter < other._alter
  }

  /** 是否大于。 */
  greaterThan(other: Accidental): boolean {
    return this._alter > other._alter
  }

  /** 小于等于。 */
  lessThanOrEqual(other: Accidental): boolean {
    return this.lessThan(other) || this.equals(other)
  }

  /** 大于等于。 */
  greaterThanOrEqual(other: Accidental): boolean {
    return this.greaterThan(other) || this.equals(other)
  }

  protected override _reprInternal(): string {
    return this._name
  }
}

// StyleMixin 接口标记（Accidental 在  继承 StyleMixin）
// 用声明合并让 Accidental 实例可访问 style/hasStyleInformation
// （StyleMixin 提供懒创建的 _style）
void (undefined as unknown as StyleMixin)
