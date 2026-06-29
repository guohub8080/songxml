/**
 * 元数据原语。
 *
 * Date 类层级 + Text/Copyright/Contributor/Creator。
 * 这些对象是 {@link Metadata} 的存储单元：
 * - Date 系列：音乐学友好的日期表示（支持古代日期、不确定性/近似标记、日期范围）
 * - Text：带 language/normalize 的文本单元（标题、名字等）
 * - Contributor/Creator：作品贡献者（角色 + 多名字 + 生卒日期）。
 *
 * 源：metadata/primitives
 */
import isDefined from '@engine/common/isDefined'
import defaultTo from 'lodash/defaultTo'
import isString from 'lodash/isString'
import isObject from 'lodash/isObject'
import isNumber from 'lodash/isNumber'

import { ProtoSongXmlObject } from '@engine/prebase'
import { SongXmlException } from '@engine/exceptions21'

// ---- Date -----------------------------------------------------------------

/** 日期字段的误差类型。 */
export type T_DateError = 'approximate' | 'uncertain' | 'priority'

/** Date 可解析的输入类型。 */
export type T_DateParseType = string | number | Date | SongXmlDate

/** 6 元组字段名。 */
const DATE_ATTR_NAMES = ['year', 'month', 'day', 'hour', 'minute', 'second'] as const
type T_DateAttr = (typeof DATE_ATTR_NAMES)[number]

/** Date 字段值（number | undefined）。 */
interface I_DateFields {
  year: number | undefined
  month: number | undefined
  day: number | undefined
  hour: number | undefined
  minute: number | undefined
  second: number | undefined
}

/**
 * 单个日期值。
 *
 * 由 year/month/day/hour/minute/second 6 元组组成，每字段可独立标
 * 'approximate'/'uncertain' 误差。提供 `load`/`loadStr`/`__str__`/
 * `datetime`/`hasTime`/`hasError`。
 *
 * ：primitives
 */
export class SongXmlDate extends ProtoSongXmlObject {
  static className = 'SongXmlDate'
  static readonly approximateSymbols = ['~', 'x'] as const
  static readonly uncertainSymbols = ['?', 'z'] as const
  static readonly priorTimeSymbols = ['<', '{', '>', '}'] as const

  year: number | undefined
  month: number | undefined
  day: number | undefined
  hour: number | undefined
  minute: number | undefined
  second: number | undefined
  yearError: T_DateError | undefined
  monthError: T_DateError | undefined
  dayError: T_DateError | undefined
  hourError: T_DateError | undefined
  minuteError: T_DateError | undefined
  secondError: T_DateError | undefined

  constructor(opts: {
    year?: number | string
    month?: number | string
    day?: number | string
    hour?: number | string
    minute?: number | string
    second?: number | string
    yearError?: T_DateError
    monthError?: T_DateError
    dayError?: T_DateError
    hourError?: T_DateError
    minuteError?: T_DateError
    secondError?: T_DateError
  } = {}) {
    super()
    const fields: I_DateFields = {
      year: undefined, month: undefined, day: undefined,
      hour: undefined, minute: undefined, second: undefined,
    }
    const errors: Record<T_DateAttr, T_DateError | undefined> = {
      year: undefined, month: undefined, day: undefined,
      hour: undefined, minute: undefined, second: undefined,
    }
    const raw: Record<T_DateAttr, number | string | undefined> = {
      year: opts.year, month: opts.month, day: opts.day,
      hour: opts.hour, minute: opts.minute, second: opts.second,
    }
    const errIn: Record<T_DateAttr, T_DateError | undefined> = {
      year: opts.yearError, month: opts.monthError, day: opts.dayError,
      hour: opts.hourError, minute: opts.minuteError, second: opts.secondError,
    }
    for (const attr of DATE_ATTR_NAMES) {
      const v = raw[attr]
      if (isDefined(v)) {
        if (isNil(errIn[attr])) {
          const [cleaned, err] = SongXmlDate._stripError(v)
          fields[attr] = cleaned
          errors[attr] = defaultTo(err, undefined)
        } else {
          fields[attr] = isNumber(v) ? v : parseInt(v, 10)
          errors[attr] = errIn[attr]
        }
      }
    }
    SongXmlDate._sanityCheck(fields)
    this.year = fields.year; this.month = fields.month; this.day = fields.day
    this.hour = fields.hour; this.minute = fields.minute; this.second = fields.second
    this.yearError = errors.year; this.monthError = errors.month; this.dayError = errors.day
    this.hourError = errors.hour; this.minuteError = errors.minute; this.secondError = errors.second
  }

  equals(other: unknown): boolean {
    return other instanceof SongXmlDate && this.toString() === other.toString()
  }

  toString(): string {
    //
    const msg: string[] = []
    const hasTime = isDefined(this.hour) || isDefined(this.minute) || isDefined(this.second)
    const breakIndex = hasTime ? 7 : 3
    for (let i = 0; i < DATE_ATTR_NAMES.length; i++) {
      if (i >= breakIndex) break
      const attr = DATE_ATTR_NAMES[i]
      const value = this[attr]
      const error = this[`${attr}Error` as `${T_DateAttr}Error`]
      if (isNil(value)) {
        msg.push('--')
      } else {
        const fmt = attr === 'year' ? String(value).padStart(4, '0') : String(value).padStart(2, '0')
        let sub = fmt
        if (isDefined(error)) {
          const sym = SongXmlDate.errorToSymbol(error)
          if (isDefined(sym)) sub += sym
        }
        msg.push(sub)
      }
    }
    let out = msg.slice(0, 4).join('/')
    if (msg.length > 4) {
      out += ':' + msg.slice(4).join(':')
    }
    return out
  }

  /** 误差符号 → 误差类型。 */
  static errorToSymbol(value: string): string | undefined {
    const lower = value.toLowerCase()
    const approx: readonly string[] = SongXmlDate.approximateSymbols
    const uncert: readonly string[] = SongXmlDate.uncertainSymbols
    if (approx.includes(lower) || lower === 'approximate') {
      return SongXmlDate.approximateSymbols[0]
    }
    if (uncert.includes(lower) || lower === 'uncertain') {
      return SongXmlDate.uncertainSymbols[0]
    }
    return undefined
  }

  /** 从字符串/数字/Date/Date 载入。 */
  load(value: T_DateParseType): void {
    if (value instanceof SongXmlDate) {
      this.loadOther(value)
    } else if (isString(value)) {
      this.loadStr(value)
    } else if (isNumber(value)) {
      this.loadStr(String(value))
    } else if (value instanceof Date) {
      this.loadDatetime(value)
    } else {
      throw new SongXmlException(`Cannot load data: ${value}`)
    }
    SongXmlDate._sanityCheck(this)
  }

  /** 从 JS Date 载入。 */
  loadDatetime(dt: Date): void {
    const mapping: Array<[T_DateAttr, number]> = [
      ['year', dt.getFullYear()],
      ['month', dt.getMonth() + 1],
      ['day', dt.getDate()],
      ['hour', dt.getHours()],
      ['minute', dt.getMinutes()],
      ['second', dt.getSeconds()],
    ]
    for (const [attr, v] of mapping) {
      if (v !== 0) this[attr] = v
    }
  }

  /** 从另一个 Date 载入。 */
  loadOther(other: SongXmlDate): void {
    for (const attr of DATE_ATTR_NAMES) {
      const v = other[attr]
      if (isDefined(v)) {
        this[attr] = v
        const errAttr = `${attr}Error` as `${T_DateAttr}Error`
        const err = other[errAttr]
        if (isDefined(err)) this[errAttr] = err
      }
    }
  }

  /**
   * 从字符串载入。
   * 格式 `year/month/day/hour:minute:second`，支持近似符号。
   * 此即 normalizeDateString 的等价实现（原 normalizeDateString 降为本内部逻辑）。
   */
  loadStr(dateStr: string): void {
    const post: Array<number | undefined> = []
    const postError: Array<T_DateError | undefined> = []
    const s = dateStr.replace(/:/g, '/').replace(/ /g, '')
    for (const chunk of s.split('/')) {
      if (chunk === '--') {
        post.push(undefined)
        postError.push(undefined)
      } else {
        const [value, error] = SongXmlDate._stripError(chunk)
        post.push(value)
        postError.push(error)
      }
    }
    for (let i = 0; i < DATE_ATTR_NAMES.length; i++) {
      if (post.length > i) {
        const attr = DATE_ATTR_NAMES[i]
        this[attr] = post[i]
        if (isDefined(postError[i])) {
          this[`${attr}Error` as `${T_DateAttr}Error`] = postError[i]
        }
      }
    }
  }

  /** 转 JS Date。缺字段会抛错。 */
  get datetime(): Date {
    const post: number[] = []
    for (const attr of DATE_ATTR_NAMES) {
      const v = this[attr]
      if (isNil(v)) break
      post.push(v)
    }
    //  用 datetime.datetime(*post)；JS 等价
    const [year, month, day, hour, minute, second] = post
    return new Date(year, defaultTo(month, 1) - 1, defaultTo(day, 1), defaultTo(hour, 0), defaultTo(minute, 0), defaultTo(second, 0))
  }

  /** 是否含时间分量。 */
  get hasTime(): boolean {
    return isDefined(this.hour) || isDefined(this.minute) || isDefined(this.second)
  }

  /** 是否含任何误差标记。 */
  get hasError(): boolean {
    return DATE_ATTR_NAMES.some(attr => isDefined(this[`${attr}Error` as `${T_DateAttr}Error`]))
  }

  /** 剥离数值中的误差符号。 */
  private static _stripError(value: number | string): [number, T_DateError | undefined] {
    let v: number | string = value
    let uncertainty: T_DateError | undefined
    if (isString(v)) {
      const approx: readonly string[] = SongXmlDate.approximateSymbols
      const uncert: readonly string[] = SongXmlDate.uncertainSymbols
      const prior: readonly string[] = SongXmlDate.priorTimeSymbols
      const syms: readonly string[] = [...approx, ...uncert, ...prior]
      let found: string | undefined
      for (const char of v) {
        if (syms.includes(char)) {
          found = char
          break
        }
      }
      if (isDefined(found)) {
        v = v.replace(found, '')
        if (approx.includes(found)) {
          uncertainty = 'approximate'
        } else if (uncert.includes(found)) {
          uncertainty = 'uncertain'
        } else {
          uncertainty = 'priority'
        }
      }
    }
    return [Math.trunc(Number(v)), uncertainty]
  }

  /** 字段合理性检查。 */
  private static _sanityCheck(f: I_DateFields): void {
    const monthFail = (m: number, d: number, y: number | undefined): boolean =>
      ((m === 4 || m === 6 || m === 9 || m === 11) && d === 31)
      || (m === 2 && d > 29)
      || (m === 2 && d === 29 && isDefined(y) && y % 4 !== 0)
    if (isDefined(f.month) && (f.month < 1 || f.month > 12)) {
      throw new SongXmlException(`Month must be between 1 and 12, not ${f.month}.`)
    }
    if (isDefined(f.day) && (f.day > 31 || f.day < 1 || (isDefined(f.month) && monthFail(f.month, f.day, f.year)))) {
      throw new SongXmlException(`Day ${f.day} is not possible with month ${f.month}.`)
    }
    if (isDefined(f.hour) && (f.hour < 0 || f.hour > 23)) {
      throw new SongXmlException('Hour must be between 0 and 23')
    }
    if (isDefined(f.minute) && (f.minute < 0 || f.minute > 59)) {
      throw new SongXmlException('Minute must be between 0 and 59')
    }
    if (isDefined(f.second) && (f.second < 0 || f.second > 59)) {
      throw new SongXmlException('Second must be between 0 and 59')
    }
  }

  protected override _reprInternal(): string {
    return this.toString()
  }
}

function isNil(v: unknown): v is null | undefined {
  return v === null || v === undefined
}

// ---- DatePrimitive / DateSingle / DateRelative / DateBetween / DateSelection -

/** relevance 的合法值（DatePrimitive*/
export type T_DateRelevance = 'certain' | 'approximate' | 'uncertain'

/**
 * 所有日期对象的基类。
 * 持有 Date 列表 + relevance（'certain'/'approximate'/'uncertain'）。
 */
export class DatePrimitive extends ProtoSongXmlObject {
  static className = 'DatePrimitive'
  protected _data: SongXmlDate[] = []
  protected _relevance = ''
  protected _dataUncertainty: Array<string | undefined> = []

  constructor(relevance: string = 'certain') {
    super()
    this.relevance = relevance
  }

  equals(other: unknown): boolean {
    return other instanceof DatePrimitive
      && this.constructor === other.constructor
      && this._data.length === other._data.length
      && this._data.every((d, i) => d.equals(other._data[i]))
      && this._dataUncertainty.length === other._dataUncertainty.length
      && this._dataUncertainty.every((d, i) => d === other._dataUncertainty[i])
      && this._relevance === other._relevance
  }

  toString(): string {
    if (this._data.length === 0) return ''
    if (this._data.length === 1) return this._data[0].toString()
    return String(this._data.map(d => d.toString()))
  }

  get datetime(): Date {
    return this._data[0].datetime
  }

  /**
   * relevance。基类接受 'certain'/'approximate'/'uncertain'
   * 子类（DateRelative/DateBetween/DateSelection）覆盖为各自的合法值集合。
   */
  get relevance(): string {
    return this._relevance
  }

  set relevance(value: string) {
    if (value === 'certain' || value === 'approximate' || value === 'uncertain') {
      this._relevance = value
      this._dataUncertainty = [value]
    } else {
      throw new SongXmlException(`Relevance value is not supported by this object: ${value}`)
    }
  }

  protected override _reprInternal(): string {
    return this.toString()
  }
}

/**
 * 单一日期。
 * relevance 限 'certain'/'approximate'/'uncertain'。
 */
export class DateSingle extends DatePrimitive {
  static className = 'DateSingle'
  constructor(data: T_DateParseType = '', relevance: T_DateRelevance = 'certain') {
    super(relevance)
    this._prepareData(data)
  }

  override toString(): string {
    return this._data[0].toString()
  }

  protected _prepareData(data: T_DateParseType): void {
    this._data = []
    this._dataUncertainty = [this.relevance]
    const d = new SongXmlDate()
    d.load(data)
    this._data.push(d)
  }
}

/** DateRelative 的 relevance。 */
export type T_RelativeRelevance = 'prior' | 'after' | 'onorbefore' | 'onorafter'

/**
 * 相对日期。
 * relevance: 'prior'/'after'/'onorbefore'/'onorafter'。
 */
export class DateRelative extends DatePrimitive {
  static className = 'DateRelative'
  constructor(data: T_DateParseType = '', relevance: T_RelativeRelevance = 'after') {
    super(relevance)  // 子类 setter 校验 'prior'/'after'/...
    this._prepareData(data)
  }

  override toString(): string {
    const r = this.relevance
    const ds = this._data[0].toString()
    if (r === 'prior') return 'prior to ' + ds
    if (r === 'onorbefore') return ds + ' or earlier'
    if (r === 'onorafter') return ds + ' or later'
    return 'after ' + ds
  }

  override get relevance(): T_RelativeRelevance {
    return this._relevance as T_RelativeRelevance
  }

  override set relevance(value: string) {
    let v = value
    if (v === 'before') v = 'prior'
    if (v !== 'prior' && v !== 'after' && v !== 'onorbefore' && v !== 'onorafter') {
      throw new SongXmlException(`Relevance value is not supported by this object: ${v}`)
    }
    this._relevance = v
  }

  protected _prepareData(data: T_DateParseType): void {
    this._data = []
    this._dataUncertainty = [undefined]
    const d = new SongXmlDate()
    d.load(data)
    this._data.push(d)
  }
}

/**
 * 日期区间。
 * relevance 固定 'between'，__str__ = 'd1 to d2'。
 */
export class DateBetween extends DatePrimitive {
  static className = 'DateBetween'
  constructor(data: Iterable<T_DateParseType> = [], relevance: 'between' = 'between') {
    super(relevance)  // 子类 setter 校验 'between'
    this._prepareData(data)
  }

  override toString(): string {
    return this._data.map(d => d.toString()).join(' to ')
  }

  override get relevance(): 'between' {
    return 'between'
  }

  override set relevance(value: string) {
    if (value !== 'between') {
      throw new SongXmlException(`Relevance value is not supported by this object: ${value}`)
    }
    this._relevance = value
  }

  protected _prepareData(data: Iterable<T_DateParseType>): void {
    this._data = []
    this._dataUncertainty = []
    for (const part of data) {
      const d = new SongXmlDate()
      d.load(part)
      this._data.push(d)
      this._dataUncertainty.push(undefined)
    }
  }
}

/**
 * 日期选择集。
 * relevance: 'or'/'and'，__str__ = 'd1 or d2 ...' / 'd1 and d2 ...'。
 */
export class DateSelection extends DatePrimitive {
  static className = 'DateSelection'
  static readonly isSingle = false

  constructor(data: Iterable<T_DateParseType> = [], relevance: 'or' | 'and' = 'or') {
    super(relevance)  // 子类 setter 校验 'or'/'and'
    this._prepareData(data)
  }

  override toString(): string {
    return this._data.map(d => d.toString()).join(` ${this._relevance} `)
  }

  override get relevance(): 'or' | 'and' {
    return this._relevance as 'or' | 'and'
  }

  override set relevance(value: string) {
    if (value !== 'or' && value !== 'and') {
      throw new SongXmlException(`Relevance value is not supported by this object: ${value}`)
    }
    this._relevance = value
  }

  protected _prepareData(data: Iterable<T_DateParseType>): void {
    this._data = []
    this._dataUncertainty = []
    for (const part of data) {
      const d = new SongXmlDate()
      d.load(part)
      this._data.push(d)
      this._dataUncertainty.push(undefined)
    }
  }
}

// ---- Text / Copyright -----------------------------------------------------

/**
 * 文本单元。
 * 存字符串 + language + isTranslated + encodingScheme。
 */
export class Text extends ProtoSongXmlObject {
  static className = 'Text'
  protected _data: string
  protected _language: string | undefined
  isTranslated: boolean | undefined
  encodingScheme: string | undefined

  constructor(
    data: string | Text = '',
    language: string | undefined = undefined,
    isTranslated: boolean | undefined = undefined,
    encodingScheme: string | undefined = undefined,
  ) {
    super()
    if (data instanceof Text) {
      this._data = data._data
      this._language = data._language
      this.isTranslated = data.isTranslated
      this.encodingScheme = data.encodingScheme
    } else {
      this._data = data
      this._language = language
      this.isTranslated = isTranslated
      this.encodingScheme = encodingScheme
    }
  }

  equals(other: unknown): boolean {
    if (!(other instanceof Text) || this.constructor !== other.constructor) return false
    return this._data === other._data
      && this._language === other._language
      && this.isTranslated === other.isTranslated
      && this.encodingScheme === other.encodingScheme
  }

  toString(): string {
    return this._data
  }

  get language(): string | undefined {
    return this._language
  }

  set language(value: string | undefined) {
    this._language = value
  }

  protected override _reprInternal(): string {
    return this.toString()
  }
}

/**
 * 版权文本。
 * 在 Text 基础上加 role。
 */
export class Copyright extends Text {
  static className = 'Copyright'
  role: string | undefined

  constructor(
    data: string | Text = '',
    language: string | undefined = undefined,
    isTranslated: boolean | undefined = undefined,
    role: string | undefined = undefined,
  ) {
    super(data, language, isTranslated)
    this.role = role
  }

  override equals(other: unknown): boolean {
    if (!(other instanceof Copyright) || this.constructor !== other.constructor) return false
    return this._data === other._data
      && this._language === other._language
      && this.isTranslated === other.isTranslated
      && this.role === other.role
  }
}

// ---- Contributor / Creator ------------------------------------------------

/** Contributor 的合法角色缩写表。 */
export const CONTRIBUTOR_ROLE_ABBREVIATIONS: Record<string, string> = {
  com: 'composer',
  coa: 'attributedComposer',
  cos: 'suspectedComposer',
  col: 'composerAlias',
  coc: 'composerCorporate',
  lyr: 'lyricist',
  lib: 'librettist',
  lar: 'arranger',
  lor: 'orchestrator',
  trn: 'translator',
}

/** Contributor 的合法角色全名集合。 */
export const CONTRIBUTOR_ROLE_NAMES: ReadonlySet<string> = new Set(Object.values(CONTRIBUTOR_ROLE_ABBREVIATIONS))

/** Contributor 构造参数。 */
export interface I_ContributorConfig {
  name?: string | Text
  names?: Iterable<string | Text>
  role?: string | Text
  birth?: DateSingle | string
  death?: DateSingle | string
}

/**
 * 作品贡献者。
 * 角色经 roleAbbreviationsDict 校验/展开；多名字存 Text[]；含生卒 DateSingle。
 */
export class Contributor extends ProtoSongXmlObject {
  static className = 'Contributor'
  static readonly relevance: string = 'contributor'
  static readonly roleAbbreviationsDict = CONTRIBUTOR_ROLE_ABBREVIATIONS
  static readonly roleAbbreviations = Object.keys(CONTRIBUTOR_ROLE_ABBREVIATIONS)
  static readonly roleNames = CONTRIBUTOR_ROLE_NAMES

  protected _role: string | undefined
  protected _names: Text[] = []
  protected _nationality: Text[] = []
  birth: DateSingle | undefined
  death: DateSingle | undefined

  constructor(config: I_ContributorConfig = {}) {
    super()
    this._role = undefined
    this.role = defaultTo(config.role, undefined)
    this._names = []
    if (isDefined(config.name)) {
      this._names.push(config.name instanceof Text ? config.name : new Text(config.name))
    }
    if (isDefined(config.names)) {
      for (const n of config.names) {
        this._names.push(n instanceof Text ? n : new Text(n))
      }
    }
    this._nationality = []
    this.birth = undefined
    this.death = undefined
    if (isDefined(config.birth)) {
      this.birth = config.birth instanceof DateSingle ? config.birth : new DateSingle(config.birth)
    }
    if (isDefined(config.death)) {
      this.death = config.death instanceof DateSingle ? config.death : new DateSingle(config.death)
    }
  }

  equals(other: unknown): boolean {
    if (!(other instanceof Contributor) || this.constructor !== other.constructor) return false
    if (this._role !== other._role) return false
    if (this._names.length !== other._names.length) return false
    const a = [...this._names].sort()
    const b = [...other._names].sort()
    if (a.some((n, i) => !n.equals(b[i]))) return false
    const birthEq = (isNil(this.birth) && isNil(other.birth))
      || (isDefined(this.birth) && isDefined(other.birth) && this.birth.equals(other.birth))
    const deathEq = (isNil(this.death) && isNil(other.death))
      || (isDefined(this.death) && isDefined(other.death) && this.death.equals(other.death))
    return birthEq && deathEq
  }

  /** 去世时的年龄（timedelta*/
  age(): { days: number } | undefined {
    if (isNil(this.birth)) return undefined
    const end = isDefined(this.death) ? this.death.datetime : new Date()
    const b = this.birth.datetime
    return { days: Math.round((end.getTime() - b.getTime()) / (1000 * 60 * 60 * 24)) }
  }

  get name(): string | undefined {
    return this._names.length > 0 ? this._names[0].toString() : undefined
  }

  set name(value: string) {
    this._names = [new Text(value)]
  }

  get names(): string[] {
    return this._names.map(n => n.toString())
  }

  set names(values: Iterable<string>) {
    if (!isObject(values)) {
      throw new SongXmlException('.names must be a list -- do you mean .name instead?')
    }
    this._names = []
    for (const n of values) {
      this._names.push(new Text(n))
    }
  }

  get nationality(): Text[] {
    return this._nationality
  }

  get role(): string | undefined {
    return this._role
  }

  set role(value: string | Text | undefined) {
    if (isNil(value)) {
      this._role = undefined
      return
    }
    const v = isString(value) ? value : value.toString()
    if (CONTRIBUTOR_ROLE_NAMES.has(v)) {
      this._role = v
    } else if (Object.prototype.hasOwnProperty.call(CONTRIBUTOR_ROLE_ABBREVIATIONS, v)) {
      this._role = CONTRIBUTOR_ROLE_ABBREVIATIONS[v]
    } else {
      this._role = v
    }
  }

  /** 缩写 → 角色全名。 */
  static abbreviationToRole(abbreviation: string): string {
    const key = abbreviation.toLowerCase()
    if (Object.prototype.hasOwnProperty.call(CONTRIBUTOR_ROLE_ABBREVIATIONS, key)) {
      return CONTRIBUTOR_ROLE_ABBREVIATIONS[key]
    }
    throw new SongXmlException(`no such role: ${abbreviation}`)
  }

  /** 角色全名 → 缩写。 */
  static roleToAbbreviation(roleName: string): string {
    for (const roleId of Object.keys(CONTRIBUTOR_ROLE_ABBREVIATIONS)) {
      if (roleName.toLowerCase() === CONTRIBUTOR_ROLE_ABBREVIATIONS[roleId].toLowerCase()) {
        return roleId
      }
    }
    throw new SongXmlException(`No such role: ${roleName}`)
  }

  protected override _reprInternal(): string {
    return `${this.role}:${this.name}`
  }
}

/**
 * 创作者。
 * 与 Contributor 同，仅 relevance='creator'。
 */
export class Creator extends Contributor {
  static className = 'Creator'
  static override readonly relevance: string = 'creator'
}
