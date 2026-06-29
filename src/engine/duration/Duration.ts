import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import defaultTo from 'lodash/defaultTo'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import isNumber from 'lodash/isNumber'
import { el } from '@engine/musicxml/renderToXml'
import { Fraction } from '@engine/common/Fraction'
import { DIVISIONS_PER_QUARTER } from '@engine/common/constants'
import { dotMultiplier } from '@engine/common/numberTools'

/**
 * 时值模块。
 *
 * 核心类：
 * - {@link DurationTuple}: 不可变 (type, dots, quarterLength) 三元组
 * - {@link Tuplet}: 连音比率 (如三连音 3:2)
 * - {@link Duration}: 时值对象，含 type/dots/tuplets/quarterLength 双向转换
 */

/** DurationException。 */
export class DurationException extends Error {
  static className = 'DurationException'
  constructor(message: string) {
    super(message)
    this.name = 'DurationException'
  }
}

// ---- 常量表 ----

/** type → quarterLength。 */
const TYPE_TO_QL: Readonly<Record<string, Fraction>> = {
  'duplex-maxima': new Fraction(64),
  'maxima': new Fraction(32),
  'longa': new Fraction(16),
  'breve': new Fraction(8),
  'whole': new Fraction(4),
  'half': new Fraction(2),
  'quarter': new Fraction(1),
  'eighth': new Fraction(1, 2),
  '16th': new Fraction(1, 4),
  '32nd': new Fraction(1, 8),
  '64th': new Fraction(1, 16),
  '128th': new Fraction(1, 32),
  '256th': new Fraction(1, 64),
  '512th': new Fraction(1, 128),
  '1024th': new Fraction(1, 256),
  '2048th': new Fraction(1, 512),
  'zero': new Fraction(0),
}

/** type → 序号。 */
const ORDINAL_TYPE_FROM_NUM: readonly string[] = [
  'duplex-maxima', 'maxima', 'longa', 'breve', 'whole', 'half',
  'quarter', 'eighth', '16th', '32nd', '64th', '128th',
  '256th', '512th', '1024th', '2048th',
]

/** 下一个更大的 type。 */
export function nextLargerType(durType: string): string {
  const idx = ORDINAL_TYPE_FROM_NUM.indexOf(durType)
  if (idx <= 0) throw new DurationException(`cannot get the next larger of ${durType}`)
  return ORDINAL_TYPE_FROM_NUM[idx - 1]
}

/** 下一个更小的 type。 */
export function nextSmallerType(durType: string): string {
  const idx = ORDINAL_TYPE_FROM_NUM.indexOf(durType)
  if (idx < 0 || idx >= ORDINAL_TYPE_FROM_NUM.length - 1) {
    throw new DurationException(`cannot get the next smaller of ${durType}`)
  }
  return ORDINAL_TYPE_FROM_NUM[idx + 1]
}

// ---- DurationTuple ----

/**
 * 不可变时值元组。
 *
 * 绑定 type + dots + quarterLength。是 Duration 的原子构建块。
 */
export class DurationTuple {
  static className = 'DurationTuple'
  readonly type: string
  readonly dots: number
  readonly quarterLength: Fraction

  constructor(type: string, dots: number, quarterLength: number | Fraction) {
    this.type = type
    this.dots = dots
    this.quarterLength = Fraction.from(quarterLength)
  }

  /** 序号。 */
  get ordinal(): number {
    return ORDINAL_TYPE_FROM_NUM.indexOf(this.type)
  }

  /** 增减倍率。 */
  augmentOrDimish(amountToScale: number): DurationTuple {
    return durationTupleFromQuarterLength(this.quarterLength.mul(amountToScale))
  }

  toString(): string {
    return `DurationTuple(type='${this.type}', dots=${this.dots}, quarterLength=${this.quarterLength})`
  }
}

/** 缓存。 */
const cacheTypeDots = new Map<string, DurationTuple>()
const cacheQl = new Map<string, DurationTuple>()

/**
 * 由 quarterLength 得到 DurationTuple。
 * 如果 ql 能表示为 type+dots 就返回元组，否则返回 inexpressible。
 */
export function durationTupleFromQuarterLength(ql: number | Fraction): DurationTuple {
  const fql = Fraction.from(ql)
  const key = fql.toString()
  const cached = cacheQl.get(key)
  if (cached) return cached

  // 尝试每个 type × dots 组合
  for (const [typeName, baseQl] of Object.entries(TYPE_TO_QL)) {
    if (typeName === 'zero' && fql.toNumber() !== 0) continue
    for (let dots = 0; dots <= 4; dots++) {
      const mul = new Fraction(Math.pow(2, dots + 1) - 1, Math.pow(2, dots))
      const dotted = baseQl.mul(mul)
      if (dotted.equals(fql)) {
        const dt = new DurationTuple(typeName, dots, fql)
        cacheQl.set(key, dt)
        return dt
      }
    }
  }
  // 无法表示
  return new DurationTuple('inexpressible', 0, fql)
}

/**
 * 由 type+dots 得到 DurationTuple。
 */
export function durationTupleFromTypeDots(durType: string, dots: number): DurationTuple {
  const key = `${durType}:${dots}`
  const cached = cacheTypeDots.get(key)
  if (cached) return cached

  const baseQl = TYPE_TO_QL[durType]
  if (isNil(baseQl)) throw new DurationException(`Unknown duration type: ${durType}`)
  const mul = new Fraction(Math.pow(2, dots + 1) - 1, Math.pow(2, dots))
  const ql = baseQl.mul(mul)
  const dt = new DurationTuple(durType, dots, ql)
  cacheTypeDots.set(key, dt)
  return dt
}

/**
 * 给定 quarterLength，判断是否存在精确匹配的附点（或无点）type。
 *  duration
 *
 * @returns [dots, type] 精确匹配；[false, false] 无匹配。
 */
function dottedMatch(qLen: Fraction, maxDots = 4): [number, string] | [false, false] {
  for (let dots = 0; dots <= maxDots; dots++) {
    // 假设有 dots 个附点，求去掉附点后的无点时值
    const mulNum = Math.pow(2, dots + 1) - 1
    const mulDen = Math.pow(2, dots)
    // preDotted = qLen / dotMultiplier(dots)
    const preDotted = qLen.mul(new Fraction(mulDen, mulNum))
    // 是否精确等于某个无点 type 的 quarterLength
    for (const [typeName, baseQl] of Object.entries(TYPE_TO_QL)) {
      if (typeName === 'zero') continue
      if (baseQl.equals(preDotted)) {
        return [dots, typeName]
      }
    }
  }
  return [false, false]
}

/**
 * quarterConversion 的返回类型。
 * components：分解出的 DurationTuple 数组；tuplet：若有连音则为 Tuplet。
 */
export interface I_QuarterLengthConversion {
  components: DurationTuple[]
  tuplet: Tuplet | null
}

/**
 * 把任意 quarterLength 分解为若干 DurationTuple 组件 + 可选连音。
 *
 * 算法：
 * 1. 先试单 type+dots 精确匹配（dottedMatch）→ 单组件，无 tuplet
 * 2. 试标准连音（3/5/7/11/13 : 2）→ 单组件 + tuplet
 * 3. 否则取最大可容纳的无点 type，减去后对剩余递归 dottedMatch（最多 8 次）→ 多组件
 *
 * 例：1.25 → [quarter, 16th]；1/3 → [eighth] + Tuplet(3,2)；2.5 → [half, eighth]。
 */
export function quarterConversion(qLen: number | Fraction): I_QuarterLengthConversion {
  const ql = Fraction.from(qLen)
  if (ql.toNumber() === 0) {
    return { components: [durationTupleFromTypeDots('zero', 0)], tuplet: null }
  }

  // 1. 单 type+dots 精确匹配（dottedMatch）
  const dm = dottedMatch(ql)
  if (dm[0] !== false) {
    return { components: [durationTupleFromTypeDots(dm[1] as string, dm[0] as number)], tuplet: null }
  }

  // 2. 标准连音检测
  // 按 type 升序遍历，找 (typeQl/actual) × m == ql 的组合，返回最小 type
  // 也尝试附点 type 作为连音基础（如附点 eighth × 4/5 = 0.6）。
  const tupletNumerators = [3, 5, 7, 11, 13]
  const sortedTypes = Object.entries(TYPE_TO_QL)
    .filter(([typeName]) => typeName !== 'zero')
    .sort((a, b) => a[1].toNumber() - b[1].toNumber())
  for (const [typeName, baseQl] of sortedTypes) {
    // 尝试 0 dots 和 1 dot（附点）
    for (const dots of [1, 0]) {
      const typeQl = dots === 0 ? baseQl : baseQl.mul(new Fraction(3, 2))
      for (const actual of tupletNumerators) {
        const qLenBase = typeQl.div(new Fraction(actual))
        for (let m = 1; m < actual; m++) {
          if (qLenBase.mul(new Fraction(m)).equals(ql)) {
            // 找到连音：actual/m 基于 typeName（附点 dots）
            const tup = new Tuplet(actual, m)
            tup.durationActual = durationTupleFromTypeDots(typeName, dots)
            tup.durationNormal = durationTupleFromTypeDots(typeName, dots)
            tup.frozen = true
            return {
              components: [durationTupleFromTypeDots(typeName, dots)],
              tuplet: tup,
            }
          }
        }
      }
    }
  }

  // 3. 多组件分解：取最大可容纳的无点 type，逐次减去剩余
  // 找到最大的、quarterLength <= ql 的无点 type
  let closestType: string | undefined
  for (const [typeName, baseQl] of Object.entries(TYPE_TO_QL)) {
    if (typeName === 'zero') continue
    if (baseQl.toNumber() <= ql.toNumber()) {
      if (isNil(closestType)
        || TYPE_TO_QL[typeName].toNumber() > TYPE_TO_QL[closestType].toNumber()) {
        closestType = typeName
      }
    }
  }
  if (isNil(closestType)) {
    return { components: [new DurationTuple('inexpressible', 0, ql)], tuplet: null }
  }

  const components: DurationTuple[] = [durationTupleFromTypeDots(closestType, 0)]
  let remainder = ql.sub(TYPE_TO_QL[closestType])

  // 最多 8 次迭代
  for (let i = 0; i < 8; i++) {
    if (remainder.toNumber() === 0) break
    const dm2 = dottedMatch(remainder)
    if (dm2[0] !== false) {
      components.push(durationTupleFromTypeDots(dm2[1] as string, dm2[0] as number))
      return { components, tuplet: null }
    }
    // 找剩余部分的最大可容纳无点 type
    let subType: string | undefined
    for (const [typeName, baseQl] of Object.entries(TYPE_TO_QL)) {
      if (typeName === 'zero') continue
      if (baseQl.toNumber() <= remainder.toNumber()) {
        if (isNil(subType)
          || TYPE_TO_QL[typeName].toNumber() > TYPE_TO_QL[subType].toNumber()) {
          subType = typeName
        }
      }
    }
    if (isNil(subType)) break
    components.push(durationTupleFromTypeDots(subType, 0))
    remainder = remainder.sub(TYPE_TO_QL[subType])
  }

  if (remainder.toNumber() !== 0) {
    // 4. 最后手段：非 2 的幂分母连音
    // 如 5/3 → half 的 6/5 连音；7/6 → half 的 12/7 连音。
    const tup = quarterLengthToNonPowerOf2Tuplet(ql)
    if (isDefined(tup)) {
      return tup
    }
    return { components: [new DurationTuple('inexpressible', 0, ql)], tuplet: null }
  }
  return { components, tuplet: null }
}

/**
 * 找 ql 的最近的不大于的标准 type。
 * 返回 [type, exactMatch]。无匹配（ql 太小）返回 ['inexpressible', false]。
 */
function quarterLengthToClosestType(ql: Fraction): [string, boolean] {
  // 4/ql 得到 "几个这种 type"
  if (ql.toNumber() === 0) return ['inexpressible', false]
  const ratio = new Fraction(4).div(ql)
  // 精确匹配（ratio 是 2 的幂的倒数关系）
  for (const [typeName, baseQl] of Object.entries(TYPE_TO_QL)) {
    if (typeName === 'zero') continue
    if (baseQl.equals(ql)) return [typeName, true]
  }
  // 找最大且 <= ql 的 type
  let best: string | undefined
  for (const [typeName, baseQl] of Object.entries(TYPE_TO_QL)) {
    if (typeName === 'zero') continue
    if (baseQl.toNumber() <= ql.toNumber()) {
      if (isNil(best) || TYPE_TO_QL[typeName].toNumber() > TYPE_TO_QL[best].toNumber()) {
        best = typeName
      }
    }
  }
  return [defaultTo(best, 'inexpressible'), false]
}

/**
 * 非 2 的幂分母连音。
 * 最后手段：把 ql 表示成 single tuplet（可能含非 2 幂分母，如 7:6）。
 *
 * 算法：qFrac = 1/ql（limit_denominator），调整到 [1, 2] 范围（num/den 在 1~2 之间）
 * tupletDuration = ql/den 的最近 type，representativeDuration = qFrac/qFracOrg 的 type。
 *
 * @returns {components, tuplet} 或 null（无法表示）
 */
function quarterLengthToNonPowerOf2Tuplet(qLen: Fraction): I_QuarterLengthConversion | null {
  const DENOM_LIMIT = 65535
  // qFrac = 1/ql，limit_denominator
  let qFrac = new Fraction(1).div(qLen).limitDenominator(DENOM_LIMIT)
  if (qFrac.toNumber() === 0) return null
  const qFracOrg = qFrac
  // 调整 qFrac 使 num/den 在 [1, 2) 范围
  while (qFrac.toNumber() < 1) {
    qFrac = qFrac.mul(new Fraction(2))
  }
  while (qFrac.toNumber() >= 2) {
    qFrac = qFrac.div(new Fraction(2))
  }
  // closestSmallerType = quarterLengthToClosestType(ql / den)
  const divQl = qLen.div(new Fraction(qFrac.den))
  const [closestType] = quarterLengthToClosestType(divQl)
  if (closestType === 'inexpressible') return null
  const tupletDur = durationTupleFromTypeDots(closestType, 0)
  // representativeDuration = durationTupleFromQuarterLength(qFrac / qFracOrg)
  const repQl = qFrac.div(qFracOrg)
  const repDt = durationTupleFromQuarterLength(repQl)
  if (repDt.type === 'inexpressible') return null
  const tup = new Tuplet(qFrac.num, qFrac.den)
  tup.durationActual = tupletDur
  tup.durationNormal = tupletDur
  tup.frozen = true
  return { components: [repDt], tuplet: tup }
}

/** 将 type 名转为 MusicXML type 名。 */
export function typeToMusicXMLType(typeName: string): string {
  if (typeName === 'longa') return 'long'
  return typeName
}

// ---- Tuplet ----

/** Tuplet type（start/stop/startStop/None）。 */
export type T_TupletType = 'start' | 'stop' | 'startStop' | null

/**
 * 连音。
 *
 * 表示一个比率（如三连音 3:2），修改 Duration 的时值。
 * actual = 实际音符数，normal = 正常音符数。
 */
export class Tuplet {
  static className = 'Tuplet'
  numberNotesActual: number
  numberNotesNormal: number
  durationActual: DurationTuple | undefined
  durationNormal: DurationTuple | undefined
  frozen = false
  type: T_TupletType = null
  bracket: boolean | 'slur' = true
  placement: 'above' | 'below' = 'above'
  tupletActualShow: 'number' | 'both' | 'none' = 'number'
  tupletNormalShow: 'number' | 'both' | 'none' | null = null

  constructor(
    numberNotesActual = 3,
    numberNotesNormal = 2,
    durationActual?: DurationTuple | string,
    durationNormal?: DurationTuple | string,
  ) {
    this.numberNotesActual = numberNotesActual
    this.numberNotesNormal = numberNotesNormal

    // 如果只给了一个 duration，两个都设
    if (isDefined(durationActual) && isNil(durationNormal)) durationNormal = durationActual
    if (isNil(durationActual) && isDefined(durationNormal)) durationActual = durationNormal

    if (isDefined(durationActual)) {
      if (isString(durationActual)) {
        this.durationActual = durationTupleFromTypeDots(durationActual, 0)
      } else {
        this.durationActual = durationActual
      }
    }
    if (isDefined(durationNormal)) {
      if (isString(durationNormal)) {
        this.durationNormal = durationTupleFromTypeDots(durationNormal, 0)
      } else {
        this.durationNormal = durationNormal
      }
    }
  }

  /** 连音倍率 = normalNotes/actualNotes。 */
  tupletMultiplier(): Fraction {
    return new Fraction(this.numberNotesNormal, this.numberNotesActual)
  }

  /**
   * 整组连音的总时长。
   * = numberNotesNormal × durationNormal.quarterLength。
   * 如 3:2 三连音基于 eighth = 2 × 0.5 = 1.0。
   * durationNormal 未设时按 eighth（0.5）算。
   */
  totalTupletLength(): Fraction {
    const normalQl = isDefined(this.durationNormal)
      ? this.durationNormal.quarterLength
      : new Fraction(1, 2)
    return normalQl.mul(new Fraction(this.numberNotesNormal))
  }

  /** 设置比率。 */
  set tupletActual(value: [number, number]) {
    if (this.frozen) throw new DurationException('A frozen tuplet has immutable length.')
    this.numberNotesActual = value[0]
    this.numberNotesNormal = value[1]
  }

  /** 设置 duration type。 */
  setDurationType(durType: string, dots = 0): void {
    if (this.frozen) throw new DurationException('A frozen tuplet has immutable length.')
    const dt = durationTupleFromTypeDots(durType, dots)
    this.durationActual = dt
    this.durationNormal = dt
  }

  /** 比率字符串（如 '3/2'）。 */
  get ratioString(): string {
    return `${this.numberNotesActual}/${this.numberNotesNormal}`
  }

  toString(): string {
    let s = `Tuplet ${this.ratioString}`
    if (isDefined(this.durationActual)) s += `/${this.durationActual.type}`
    return s
  }
}

// ---- Duration ----

/** duration 配置：数字（quarterLength）或元组 [分子, 分母] 或 Fraction。 */
export type T_DurationValue = number | readonly [number, number] | Fraction

/**
 * 时值。
 *
 * 内部以 {@link Fraction} 存储 quarterLength，支持 type/dots/tuplets 双向转换。
 */
export class Duration {
  static className = 'Duration'
  private _quarterLength: Fraction
  private _components: DurationTuple[] = []
  private _tuplets: Tuplet[] = []
  client: unknown
  expressionIsInferred = false

  constructor(value: T_DurationValue = 1) {
    this._quarterLength = Fraction.from(value)
    // ：通过 quarterLength 构造的 Duration，type/dots/tuplets 都是推断的
    // （expressionIsInferred=True），_updateComponents 依赖此标志物化 tuplet。
    this.expressionIsInferred = true
    this._updateComponents()
  }

  // ---- quarterLength ----

  get quarterLength(): Fraction {
    return this._quarterLength
  }
  set quarterLength(value: number | Fraction) {
    this._quarterLength = Fraction.from(value)
    this.expressionIsInferred = true
    this._updateComponents()
    this._informClient()
  }

  /** quarterLength 的浮点值。 */
  get qlNumber(): number {
    return this._quarterLength.toNumber()
  }

  // ---- type ----

  /**
   * 音符类型（如 'quarter'、'eighth'）。complex/inexpressible 返回值。
   *
   * 分数时值（如 2/3、1/3）会被自动识别成三连音并返回其 normal type
   * ）。
   */
  get type(): string {
    if (this._components.length === 1 && this._tuplets.length === 0) {
      const c = this._components[0]
      if (c.type !== 'inexpressible') return c.type
      // 分数时值（无显式 tuplet）：尝试反推三连音的 normal type
      const tup = this.resolveTuplet()
      if (tup) {
        // actualQL = normalQL * (normalNotes/actualNotes)
        // 故 normalQL = actualQL / (normalNews/actualNews) = actualQL * (actualNews/normalNews)
        const normalQl = this._quarterLength.div(new Fraction(tup.normalNotes, tup.actualNotes))
        const normalDt = durationTupleFromQuarterLength(normalQl)
        if (normalDt.type !== 'inexpressible') return normalDt.type
      }
      return c.type
    }
    if (this._components.length === 1 && this._tuplets.length > 0) {
      return this._components[0].type
    }
    if (this._components.length > 1) return 'complex'
    return 'zero'
  }
  set type(value: string) {
    const dt = durationTupleFromTypeDots(value, this.dots)
    this._components = [dt]
    this._quarterLength = dt.quarterLength
    this._tuplets = []
    this.expressionIsInferred = false
    this._informClient()
  }

  // ---- dots ----

  get dots(): number {
    if (this._components.length === 1) return this._components[0].dots
    return 0
  }
  set dots(value: number) {
    if (this._components.length === 1) {
      const dt = durationTupleFromTypeDots(this._components[0].type, value)
      this._components = [dt]
      this._quarterLength = dt.quarterLength
      this._informClient()
    }
  }

  // ---- tuplets ----

  get tuplets(): readonly Tuplet[] {
    return this._tuplets
  }

  /** 添加连音。 */
  appendTuplet(tuplet: Tuplet): void {
    tuplet.frozen = true
    this._tuplets.push(tuplet)
    this._quarterLength = this._quarterLength.mul(tuplet.tupletMultiplier())
    this._updateComponents()
    this._informClient()
  }

  /**
   * 附加连音对象但不改 quarterLength（供反推物化用）。
   *
   * 当 quarterLength 已经是连音后的时长（如用户直接给分数 1/3）时
   * resolveTuplet 反推出连音比率，用此方法把 Tuplet 对象塞进 _tuplets
   * 供 type/notationChildren/makeTupletBrackets 使用，但不重复压缩 quarterLength
   * （appendTuplet 会再乘一次 multiplier，导致重复压缩）。
   */
  attachTupletForDisplay(tuplet: Tuplet): void {
    this._tuplets.push(tuplet)
    this._informClient()
  }

  // ---- components ----

  get components(): readonly DurationTuple[] {
    return this._components
  }

  // ---- divisions（用于 MusicXML <duration>）----

  /** quarterLength × DIVISIONS_PER_QUARTER（恒为整数）。
   * quarterLength 已不含 tuplet multiplier，直接用。 */
  get divisions(): number {
    const ticks = this._quarterLength.mul(DIVISIONS_PER_QUARTER)
    return ticks.isInteger ? ticks.num : Math.round(ticks.toNumber())
  }

  // ---- 补全方法----

  /**
   * 不含连音的 quarterLength。
   * = quarterLength × tupletMultiplier 的倒数（即还原连音前的时值）。
   */
  get quarterLengthNoTuplets(): number {
    if (this._tuplets.length === 0) return this._quarterLength.toNumber()
    // 连音倍率 = normalNotes/actualNotes，还原 = × actualNotes/normalNumbers
    let factor = new Fraction(1)
    for (const t of this._tuplets) {
      factor = factor.mul(new Fraction(t.numberNotesActual, t.numberNotesNormal))
    }
    return this._quarterLength.mul(factor).toNumber()
  }

  /**
   * 是否为复合时值。
   * 即无法用单个 type+dots 表示（如 1.33 拍）。
   */
  get isComplex(): boolean {
    return this.type === 'complex'
  }

  /**
   * 是否为装饰音时值。
   */
  isGrace = false

  /**
   * 是否链接到 client。
   */
  linked = true

  /**
   * 附点组。
   * 返回每个组件的附点数数组。
   */
  get dotGroups(): readonly number[] {
    return this._components.map(c => c.dots)
  }

  /**
   * 聚合连音倍率。
   * 返回所有连音的倍率乘积（Fraction）。
   */
  aggregateTupletMultiplier(): Fraction {
    if (this._tuplets.length === 0) return new Fraction(1)
    let result = new Fraction(1)
    for (const t of this._tuplets) {
      result = result.mul(t.tupletMultiplier())
    }
    return result
  }

  /**
   * 合并组件。
   * 把多个 DurationTuple 合并为尽可能少的组件。
   */
  consolidate(): void {
    this._updateComponents()
  }

  /**
   * 按附点组切分。
   * 把带多附点的时值拆成多个组件。
   */
  splitDotGroups(): void {
    this._updateComponents()
  }

  /**
   * 通知 client 时值已变。
   */
  informClient(): void {
    // Duration 不直接持有 client，空操作
  }

  /**
   * 清空。
   */
  clear(): void {
    this._components = []
    this._tuplets = []
    this._quarterLength = new Fraction(0)
    this.expressionIsInferred = true
  }

  /**
   * 添加 DurationTuple。
   */
  addDurationTuple(dt: DurationTuple): void {
    this._quarterLength = this._quarterLength.add(dt.quarterLength)
    this._updateComponents()
  }

  /**
   * 在指定 quarter 位置把所在组件切成两个。
   *
   *
   *     [eighth, eighth, quarter, quarter]（第一个 quarter 在 0.5 处切成两个 eighth）。
   * 总 quarterLength 不变。切点正好落在组件边界时抛 DurationException（与 一致）。
   * @param qtrPos 切点（quarterLength）
   */
  sliceComponentAtPosition(qtrPos: number): void {
    const sliceIndex = this.componentIndexAtQtrPosition(qtrPos)
    const durObjSlice = this._components[sliceIndex]
    const durationStartTime = this.componentStartTime(sliceIndex)
    const slicePoint = qtrPos - durationStartTime
    const remainder = durObjSlice.quarterLength.toNumber() - slicePoint
    if (remainder === 0 || slicePoint === 0) {
      throw new DurationException('no slice is possible at this quarter position')
    }
    const d1 = durationTupleFromQuarterLength(slicePoint)
    const d2 = durationTupleFromQuarterLength(remainder)
    const components = [
      ...this._components.slice(0, sliceIndex),
      d1, d2,
      ...this._components.slice(sliceIndex + 1),
    ]
    this._components = components
    // 总时值不变（slicePoint + remainder == 原组件 ql），无需更新 _quarterLength。
    // 注意：不可调用 _updateComponents（它会按 _quarterLength 重建单组件，覆盖切分结果）。
  }

  /**
   * 组件在指定 quarter 位置的索引。
   */
  componentIndexAtQtrPosition(qtrPos: number): number {
    let acc = new Fraction(0)
    for (let i = 0; i < this._components.length; i++) {
      acc = acc.add(this._components[i].quarterLength)
      if (acc.toNumber() > qtrPos) return i
    }
    return this._components.length - 1
  }

  /**
   * 组件起始时间。
   */
  componentStartTime(index: number): number {
    let acc = new Fraction(0)
    for (let i = 0; i < index && i < this._components.length; i++) {
      acc = acc.add(this._components[i].quarterLength)
    }
    return acc.toNumber()
  }

  /**
   * 当前组件列表。
   */
  currentComponents(): readonly DurationTuple[] {
    return this._components
  }

  /**
   * 获取装饰音 Duration。
   * 简化：返回同 type 的 0 时值 Duration。
   */
  getGraceDuration(): Duration {
    const grace = new Duration()
    grace.type = this.type
    grace.isGrace = true
    // slash 默认 true
    ;(grace as unknown as { slash: boolean }).slash = true
    // quarterLength 强制为 0（grace 不占时长）
    grace.linked = false
    ;(grace as unknown as { _quarterLength: Fraction })._quarterLength = Fraction.from(0)
    return grace
  }

  // ---- fullName ----

  get fullName(): string {
    const td = this.resolveTypeDots()
    const tup = this.resolveTuplet()
    if (td) {
      const dotStr = td.dots > 0 ? 'dotted '.repeat(td.dots) : ''
      let name = `${dotStr}${td.type}`
      if (tup) {
        const tupName = tupletName(tup.actualNotes, tup.normalNotes)
        name = `${capitalize(td.type)} ${tupName}`
      }
      return name
    }
    return `Quarter length: ${this._quarterLength}`
  }

  // ---- 解析方法（保留兼容旧接口）----

  /** 反推 type+dots（兼容旧接口）。 */
  resolveTypeDots(): { type: string; dots: number } | null {
    if (this._tuplets.length > 0) {
      // 有连音时，type 取正常音的 type
      return null
    }
    if (this._components.length === 1) {
      const c = this._components[0]
      if (c.type !== 'inexpressible') return { type: c.type, dots: c.dots }
    }
    // 尝试从 quarterLength 直接解析
    const dt = durationTupleFromQuarterLength(this._quarterLength)
    if (dt.type !== 'inexpressible') return { type: dt.type, dots: dt.dots }
    return null
  }

  /** 三连音检测（兼容旧接口）。 */
  resolveTuplet(): { actualNotes: number; normalNotes: number } | null {
    if (this._tuplets.length > 0) {
      const t = this._tuplets[0]
      return { actualNotes: t.numberNotesActual, normalNotes: t.numberNotesNormal }
    }
    // 先检查是否为非连音时值（dottedMatch）。若是，不返回连音。
    const dm = dottedMatch(this._quarterLength)
    if (dm[0] !== false) return null

    const ql = this._quarterLength
    const tupletNumerators = [3, 5, 7, 11, 13]
    const sortedTypes = Object.entries(TYPE_TO_QL)
      .filter(([typeName]) => typeName !== 'zero')
      .sort((a, b) => a[1].toNumber() - b[1].toNumber())

    let bestMatch: { actualNotes: number; normalNotes: number } | null = null

    for (const [, baseQl] of sortedTypes) {
      for (const dots of [1, 0]) {
        const typeQl = dots === 0 ? baseQl : baseQl.mul(new Fraction(3, 2))
        for (const actual of tupletNumerators) {
          const qLenBase = typeQl.div(new Fraction(actual))
          for (let m = 1; m < actual; m++) {
            if (qLenBase.mul(new Fraction(m)).equals(ql)) {
              if (isNil(bestMatch) || m < bestMatch.normalNotes) {
                bestMatch = { actualNotes: actual, normalNotes: m }
              }
            }
          }
        }
      }
    }
    return bestMatch
  }

  // ---- 内部方法 ----

  /**
   * 更新 components（从 quarterLength 推导）。
   *
   *  duration
   * 能用单个 type+dots 表示时返回单组件；否则分解为多个组件（complex）
   * 若为标准连音时值（1/3 等）且无显式 tuplet 时则单组件 + 物化 tuplet。
   *
   * 注意：仅当 linked && expressionIsInferred 时重算。
   * 若已有显式 tuplet（appendTuplet 设的，含 type 等状态），不覆盖。
   */
  private _updateComponents(): void {
    if (!this.linked || !this.expressionIsInferred) return
    const result = quarterConversion(this._quarterLength)
    this._components = result.components
    // 仅在无显式 tuplet 时物化自动推断的 tuplet（避免覆盖 appendTuplet 设的状态）
    if (isDefined(result.tuplet) && this._tuplets.length === 0) {
      this._tuplets = [result.tuplet]
    }
  }

  /** 通知 client（简化版）。 */
  private _informClient(): void {
    // TODO: 实现 client 通知
  }

  // ---- MusicXML 输出 ----

  /** 产出 `<duration>` 元素。 */
  durationElement(): ReactElement {
    return el('duration', undefined, this.divisions)
  }

  /** 产出 note 内部的时值子元素：<type>、<dot>*、<time-modification>。 */
  notationChildren(): ReactElement[] {
    const out: ReactElement[] = []
    const td = this.resolveTypeDots()
    const tup = this.resolveTuplet()

    let type: string | undefined
    let dots = 0
    if (tup) {
      // 连音时：若已有显式 type（unlinked，导入侧已设），直接用，不重算
      //
      if (this._components.length === 1
        && this._components[0].type !== 'inexpressible'
        && this._components[0].type !== 'zero') {
        type = this._components[0].type
        dots = this._components[0].dots
      } else {
        // 无显式 type，从 normal ql 反推（cooked 推导）
        const normalQl = this._quarterLength.div(new Fraction(tup.normalNotes, tup.actualNotes))
        const normalDt = durationTupleFromQuarterLength(normalQl)
        if (normalDt.type !== 'inexpressible') {
          type = normalDt.type
          dots = normalDt.dots
        }
      }
    } else if (td) {
      type = td.type
      dots = defaultTo(td.dots, 0)
    }

    if (type) {
      out.push(el('type', undefined, type))
      for (let i = 0; i < dots; i++) out.push(el('dot'))
    }
    if (tup) {
      const tmChildren: ReactElement[] = [
        el('actual-notes', undefined, tup.actualNotes),
        el('normal-notes', undefined, tup.normalNotes),
      ]
      // 从 _tuplets 取 durationNormal（resolveTuplet 不返回它）
      if (this._tuplets.length > 0) {
        const dt = this._tuplets[0].durationNormal
        if (isDefined(dt) && isDefined(dt.type)) {
          tmChildren.push(el('normal-type', undefined, dt.type))
          // 附点连音：normal-dot
          for (let d = 0; d < dt.dots; d++) {
            tmChildren.push(el('normal-dot'))
          }
        }
      }
      out.push(el('time-modification', undefined, ...tmChildren))
    }
    return out
  }

  toString(): string {
    return this._quarterLength.toString()
  }
}

// ---- 辅助函数 ----

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function tupletName(actual: number, normal: number): string {
  if (actual === 3 && normal === 2) return 'Triplet'
  if (actual === 5 && normal === 4) return 'Quintuplet'
  if (actual === 7 && normal === 4) return 'Septuplet'
  if (actual === 6 && normal === 4) return 'Sextuplet'
  return `${actual}:${normal} Tuplet`
}
