/**
 * 节拍核心组件：MeterTerminal / MeterSequence。
 *
 * 可嵌套的节拍结构原语，用于描述拍号的分层划分（display / beat / beam / accent sequence）。
 * beamSequence 的分层划分是自动连杠（getBeams）的依据：每一层（depth）的 archetype
 * 决定该层 beam 的分组边界。
 */
import isDefined from '@engine/common/isDefined'
import { Fraction } from '@engine/common/Fraction'
import { opFrac } from '@engine/common/numberTools'
import isString from 'lodash/isString'
import isNil from 'lodash/isNil'
import isNumber from 'lodash/isNumber'
import defaultTo from 'lodash/defaultTo'

/** 节拍异常。 */
export class MeterException extends Error {
  static className = 'MeterException'
  constructor(message: string) {
    super(message)
    this.name = 'MeterException'
  }
}

/** 有效的分母集合（2 的幂，到 128）。 */
const VALID_DENOMINATORS = [1, 2, 4, 8, 16, 32, 64, 128] as const
const VALID_DENOMINATORS_SET = new Set<number>(VALID_DENOMINATORS)

/** [numerator, denominator] 对。 */
type NumDenom = readonly [number, number]
/** 一组 NumDenom。 */
type NumDenomTuple = readonly NumDenom[]
/** 一组划分方案，每条方案是一串 slash 字符串。 */
type MeterOptions = string[][]

// ----------------------------------------------------------------------------
// 字符串解析工具
// ----------------------------------------------------------------------------

/**
 * 从字符串里抽出数字部分与剩余字符。
 * numbers 指定哪些字符算"数字"（默认 0-9）。
 */
function getNumFromStr(usrStr: string, numbers = '0123456789'): [string, string] {
  const found: string[] = []
  const remain: string[] = []
  for (const char of usrStr) {
    if (numbers.includes(char)) {
      found.push(char)
    } else {
      remain.push(char)
    }
  }
  return [found.join(''), remain.join('')]
}

/** '3/8' → {numerator:3, denominator:8}。失败抛 MeterException。 */
function slashToTuple(value: string): { numerator: number; denominator: number } {
  const [valueNumbers, valueChars] = getNumFromStr(value, '0123456789/.')
  const trimmed = valueNumbers.trim()
  void valueChars // division（slow/fast）在节拍划分中不影响数值，忽略
  const m = trimmed.match(/(\d+)\/(\d+)/)
  if (m) {
    return { numerator: parseInt(m[1], 10), denominator: parseInt(m[2], 10) }
  }
  throw new MeterException(`slashToTuple() cannot find two part fraction for ${value}`)
}

/**
 * '3/8+2/8' → [[3,8],[2,8]]。解析复合拍号字符串成 (num,den) 列表。
 */
function slashCompoundToFraction(value: string): NumDenomTuple {
  const post: NumDenom[] = []
  const parts = value.trim().split('+')
  for (const part of parts) {
    try {
      const m = slashToTuple(part)
      post.push([m.numerator, m.denominator])
    } catch {
      // 忽略无法解析的段
    }
  }
  return post
}

/**
 * 解析混合拍号字符串。
 * 返回 [(num,den) 列表, summedNumerator 标记]。
 * '4/4' → ([(4,4)], false)
 * '3+2/8' → ([(3,8),(2,8)], true)  ← 分子求和形式
 */
function slashMixedToFraction(valueSrc: string): [NumDenomTuple, boolean] {
  const pre: Array<[number, number | null]> = []
  let summedNumerator = false
  const parts = valueSrc.trim().split('+')
  for (const part of parts) {
    if (part.includes('/')) {
      const tup = slashToTuple(part)
      pre.push([tup.numerator, tup.denominator])
    } else {
      // 只有分子，分母待后续补
      pre.push([parseInt(part, 10), null])
      summedNumerator = true
    }
  }
  const post: NumDenom[] = []
  for (let i = 0; i < pre.length; i++) {
    const [intNum, intDenomRaw] = pre[i]
    let intDenom = intDenomRaw
    if (intDenom === null) {
      // 向后找第一个有分母的
      for (let j = i + 1; j < pre.length; j++) {
        if (pre[j][1] !== null) {
          intDenom = pre[j][1]
          break
        }
      }
      if (intDenom === null) {
        throw new MeterException(`cannot match denominator to numerator in: ${valueSrc}`)
      }
    }
    post.push([intNum, intDenom])
  }
  return [post, summedNumerator]
}

/**
 * 一组分数求和（不约分）。
 * (3,8)+(5,8)+(1,8) → (9,8)
 * 不同分母用 lcm 统一。
 */
function fractionSum(numDenomTuple: NumDenomTuple): NumDenom {
  if (numDenomTuple.length === 0) return [0, 1]
  const dList: number[] = []
  const dSet = new Set<number>()
  const nList: number[] = []
  for (const [n, d] of numDenomTuple) {
    nList.push(n)
    dList.push(d)
    dSet.add(d)
  }
  if (dSet.size === 1) {
    const d = dList[0]
    return [nList.reduce((a, b) => a + b, 0), d]
  }
  // 不同分母：lcm
  const dRed = lcmOf(Array.from(dSet))
  let nRed = 0
  for (let i = 0; i < nList.length; i++) {
    nRed += nList[i] * (dRed / dList[i])
  }
  return [nRed, dRed]
}

/** 计算 lcm（最小公倍数）。 */
function gcd(a: number, b: number): number {
  a = Math.abs(a); b = Math.abs(b)
  while (b) { [a, b] = [b, a % b] }
  return a
}
function lcmOf(nums: number[]): number {
  return nums.reduce((acc, n) => Math.abs(acc * n) / gcd(acc, n))
}

// ----------------------------------------------------------------------------
// 划分方案生成（divisionOptions*）
// ----------------------------------------------------------------------------

/** 等价分数向上：2/4 → ['4/8','8/16','16/32','32/64','64/128']。 */
function divisionOptionsFractionsUpward(n: number, d: number): string[] {
  const opts: string[] = []
  if (d < VALID_DENOMINATORS[VALID_DENOMINATORS.length - 1]) {
    let nMod = n * 2
    let dMod = d * 2
    while (dMod <= VALID_DENOMINATORS[VALID_DENOMINATORS.length - 1]) {
      opts.push(`${nMod}/${dMod}`)
      dMod *= 2
      nMod *= 2
    }
  }
  return opts
}

/** 等价分数向下：12/16 → ['6/8','3/4']。 */
function divisionOptionsFractionsDownward(n: number, d: number): string[] {
  const opts: string[] = []
  if (d > VALID_DENOMINATORS[0] && n % 2 === 0) {
    let nMod = n / 2
    let dMod = d / 2
    while (dMod >= VALID_DENOMINATORS[0]) {
      opts.push(`${nMod}/${dMod}`)
      if (nMod % 2 !== 0) break
      dMod = dMod / 2
      nMod = nMod / 2
    }
  }
  return opts
}

/** 1/16 → [['1/32','1/32'],['1/64'×4],['1/128'×8]]。仅 n===1。 */
function divisionOptionsAdditiveMultiplesDownward(n: number, d: number): MeterOptions {
  const opts: string[][] = []
  if (d < VALID_DENOMINATORS[VALID_DENOMINATORS.length - 1] && n === 1) {
    let i = 2
    let dMod = d * 2
    while (dMod <= VALID_DENOMINATORS[VALID_DENOMINATORS.length - 1]) {
      opts.push(Array(i).fill(`${n}/${dMod}`))
      dMod *= 2
      i *= 2
    }
  }
  return opts
}

/** 4/16 → [['2/16','2/16']]。n>3 且偶数。 */
function divisionOptionsAdditiveMultiples(n: number, d: number): MeterOptions {
  const opts: string[][] = []
  if (n > 3 && n % 2 === 0) {
    let i = 2
    let nMod = n / 2
    while (nMod > 1) {
      const seq = Array(i).fill(`${nMod}/${d}`)
      if (!opts.some(o => o.length === seq.length && o.every((v, k) => v === seq[k]))) {
        opts.push(seq)
      }
      nMod = nMod / 2
      i *= 2
    }
  }
  return opts
}

/** 4/4 → [['1/2','1/2']]。n 偶数。 */
function divisionOptionsAdditiveMultiplesEvenDivision(n: number, d: number): string[][] {
  const opts: string[][] = []
  if (n % 2 === 0 && Math.floor(d / 2) >= 1) {
    let nMod = n / 2
    let dMod = Math.floor(d / 2)
    while (dMod >= 1 && nMod > 1) {
      opts.push(Array(Math.floor(nMod)).fill(`1/${dMod}`))
      if (nMod % 2 !== 0) break
      dMod = Math.floor(dMod / 2)
      nMod = nMod / 2
    }
  }
  return opts
}

/** 3/4 → [['1/4','1/4','1/4'],['1/8'×6],['1/16'×12]]。n>1。 */
function divisionOptionsAdditiveMultiplesUpward(n: number, d: number): MeterOptions {
  const opts: string[][] = []
  if (n > 1 && d >= 1) {
    let dCurrent = d
    let nCount = n
    const nCountLimit = n > 16 ? n : 16
    while (dCurrent <= VALID_DENOMINATORS[VALID_DENOMINATORS.length - 1] && nCount <= nCountLimit) {
      opts.push(Array(nCount).fill(`1/${dCurrent}`))
      dCurrent *= 2
      nCount *= 2
    }
  }
  return opts
}

function uniqueOpts(opts: MeterOptions): MeterOptions {
  const seen = new Set<string>()
  const out: string[][] = []
  for (const o of opts) {
    if (o.length === 0) continue
    const key = o.join('+')
    if (!seen.has(key)) {
      seen.add(key)
      out.push([...o])
    }
  }
  return out
}

/**
 * 算法生成的划分方案（按优先级排序）。
 * 核心：复合拍（6/9/12...）先按 3 分组；5/7/10 等奇数拍有预设分组；
 * 然后是等分向上、偶数划分、原始、同分母倍数、向下、向上等价。
 */
function divisionOptionsAlgo(n: number, d: number): MeterOptions {
  const opts: string[][] = []
  // 复合拍：6,9,12,15,18...（n%3==0 且 n>3）
  if (n % 3 === 0 && n > 3) {
    const seq: string[] = []
    for (let j = 0; j < Math.floor(n / 3); j++) seq.push(`3/${d}`)
    opts.push(seq)
  }
  // 5 拍
  if (n === 5) {
    for (const group of [[2, 3], [3, 2]] as const) {
      opts.push(group.map(nMod => `${nMod}/${d}`))
    }
  }
  // 7 拍
  if (n === 7) {
    for (const group of [[2, 2, 3], [3, 2, 2], [2, 3, 2]] as const) {
      opts.push(group.map(nMod => `${nMod}/${d}`))
    }
  }
  // 10 拍
  if (n === 10) {
    for (const group of [[2, 2, 3, 3]] as const) {
      opts.push(group.map(nMod => `${nMod}/${d}`))
    }
  }
  // 等分向上（1/d × n，1/d×2 × 2n ...）
  opts.push(...divisionOptionsAdditiveMultiplesUpward(n, d))
  // 偶数划分（4/4 → 1/2+1/2）
  opts.push(...divisionOptionsAdditiveMultiplesEvenDivision(n, d))
  // 原始
  opts.push([`${n}/${d}`])
  // 同分母倍数
  opts.push(...divisionOptionsAdditiveMultiples(n, d))
  // 向下（仅 n===1）
  opts.push(...divisionOptionsAdditiveMultiplesDownward(n, d))
  // 等价向下
  for (const o of divisionOptionsFractionsDownward(n, d)) opts.push([o])
  // 等价向上
  for (const o of divisionOptionsFractionsUpward(n, d)) opts.push([o])
  return uniqueOpts(opts)
}

/** 预设方案：5 拍的 2+2+1 / 2+1+2。 */
function divisionOptionsPreset(n: number, d: number): MeterOptions {
  const opts: string[][] = []
  if (n === 5) {
    opts.push([`2/${d}`, `2/${d}`, `1/${d}`])
    opts.push([`2/${d}`, `1/${d}`, `2/${d}`])
  }
  return opts
}

// ----------------------------------------------------------------------------
// MeterTerminal
// ----------------------------------------------------------------------------

/** quarterLength = 4 * numerator / denominator。 */
function ratioToQl(numerator: number, denominator: number): number {
  return (4 * numerator) / denominator
}

/**
 * 节拍终端：可嵌套的节拍划分原语。
 * 用 numerator/denominator 表示一段时值（如 1/4 = 一拍 = quarterLength 1.0）。
 */
export class MeterTerminal {
  static className = 'MeterTerminal'
  protected _numerator = 0
  protected _denominator = 1
  protected _weight: number = 1
  /** quarterLength 缓存（number 或精确 Fraction）。 */
  protected _qlCache: number | Fraction = 0

  constructor(slashNotation: string | null = null, weight: number = 1) {
    this._weight = weight
    if (isDefined(slashNotation)) {
      const tup = slashToTuple(slashNotation)
      this._numerator = tup.numerator
      this._denominator = tup.denominator
    }
    this._ratioChanged()
  }

  /** 是否为 MeterSequence（子类覆盖）。 */
  get isSequence(): boolean { return false }

  _ratioChanged(): void {
    const ql = ratioToQl(this._numerator, this._denominator)
    // 能用二进分母精确表示则保持 number，否则用 Fraction
    this._qlCache = opFracMeter(ql)
  }

  /** 分子。 */
  get numerator(): number { return this._numerator }
  set numerator(value: number) {
    this._numerator = value
    this._ratioChanged()
  }

  /** 分母。 */
  get denominator(): number { return this._denominator }
  set denominator(value: number) {
    if (!VALID_DENOMINATORS_SET.has(value)) {
      throw new MeterException(`bad denominator value: ${value}`)
    }
    this._denominator = value
    this._ratioChanged()
  }

  /** 权重（节拍强弱）。 */
  get weight(): number { return this._weight }
  set weight(value: number) { this._weight = value }

  /** 该终端的 quarterLength（number 或 Fraction）。 */
  get quarterLength(): number | Fraction { return this._qlCache }

  /** 深度（终端恒为 1）。 */
  get depth(): number { return 1 }

  /** 比率相等（numerator 与 denominator 都相同）。 */
  ratioEqual(other: MeterTerminal | null | undefined): boolean {
    if (isNil(other)) return false
    return other.numerator === this.numerator && other.denominator === this.denominator
  }

  /** 按数量等分 → 返回新 MeterSequence。 */
  subdivideByCount(countRequest: number | null = null): MeterSequence {
    const ms = new MeterSequence()
    ms.load(this, countRequest, true, this.weight)
    return ms
  }

  /** 按分子列表 / slash 字符串列表等分 → 返回新 MeterSequence。 */
  subdivideByList(numeratorList: ReadonlyArray<number> | ReadonlyArray<string>): MeterSequence {
    const ms = new MeterSequence()
    ms.load(this)
    ms.partitionByList(numeratorList)
    return ms
  }

  /** 按另一个 MeterSequence 的结构等分。 */
  subdivideByOther(other: MeterSequence): MeterSequence {
    const ms = new MeterSequence()
    const otherQl = other.quarterLength instanceof Fraction ? other.quarterLength.toNumber() : other.quarterLength
    const selfQl = this.quarterLength instanceof Fraction ? this.quarterLength.toNumber() : this.quarterLength
    if (otherQl !== selfQl) {
      throw new MeterException(`cannot subdivide by other: ${other}`)
    }
    ms.load(other)
    return ms
  }

  /** 通用细分入口（数量 / 列表 / MeterSequence）。 */
  subdivide(value: number | ReadonlyArray<number | string> | MeterSequence): MeterSequence {
    if (Array.isArray(value)) return this.subdivideByList(value)
    if (value instanceof MeterSequence) return this.subdivideByOther(value)
    if (isNumber(value)) return this.subdivideByCount(value)
    throw new MeterException(`cannot process partition argument ${value}`)
  }

  /** 深拷贝。 */
  clone(): MeterTerminal {
    const t = new MeterTerminal()
    t.numerator = this.numerator
    t.denominator = this.denominator
    t.weight = this.weight
    return t
  }

  toString(): string {
    return `${this._numerator}/${this._denominator}`
  }
}

// ----------------------------------------------------------------------------
// MeterSequence
// ----------------------------------------------------------------------------

function opFracMeter(ql: number): number | Fraction {
  // opFrac 已处理"二进分母→number，否则→Fraction"语义
  return opFrac(ql)
}

function qlEqual(a: number | Fraction, b: number | Fraction): boolean {
  if (a instanceof Fraction && b instanceof Fraction) return a.equals(b)
  if (a instanceof Fraction) return a.equals(b as number)
  if (b instanceof Fraction) return (b as Fraction).equals(a)
  return a === b
}

/**
 * 节拍序列：一组 MeterTerminal（或嵌套的 MeterSequence）。
 *
 * 核心数据结构是 _partition（顶层的 terminal/sequence 列表）。
 * 通过 partition / subdivide 建立分层结构，getLevel(depth) 取出某一层的扁平视图，
 * offsetToSpan(offset) 找到 offset 所在 archetype 的 [start,end] 边界。
 */
export class MeterSequence extends MeterTerminal {
  static override className = 'MeterSequence'
  override get isSequence(): boolean { return true }

  /** 顶层分区列表（元素可能是 MeterTerminal 或 MeterSequence）。 */
  protected _partition: (MeterTerminal | MeterSequence)[] = []
  /** getLevelList 缓存。 */
  protected _levelListCache: Map<string, (MeterTerminal | MeterSequence)[]> = new Map()
  /** 是否为分子求和形式（如 3+2/8）。 */
  summedNumerator = false
  /** 括号标记（仅 display 用）。 */
  parenthesis = false

  constructor(
    value?: string | MeterTerminal | ReadonlyArray<MeterTerminal | string> | null,
    partitionRequest?: number | ReadonlyArray<number | string | MeterTerminal> | MeterSequence | null,
  ) {
    super()
    this._numerator = 1
    this._denominator = 0
    if (isDefined(value)) {
      this.load(value, partitionRequest)
    }
  }

  get length(): number { return this._partition.length }

  /** 索引取值。 */
  get(key: number): MeterTerminal | MeterSequence {
    const idx = key < 0 ? this.length + key : key
    if (Math.abs(idx) >= this.length) throw new MeterException('index out of range')
    return this._partition[idx]
  }

  /** 置换某个位置的分区（必须比率相等）。 */
  set(key: number, value: MeterTerminal | MeterSequence): void {
    if (!(value instanceof MeterTerminal)) {
      throw new MeterException(`values in MeterSequences must be MeterTerminals, not ${value}`)
    }
    if (!value.ratioEqual(this.get(key))) {
      throw new MeterException(`cannot insert ${value} into space of ${this.get(key)}`)
    }
    this._partition[key] = value
    this._clearCache()
  }

  /** 迭代顶层分区。 */
  *[Symbol.iterator](): Generator<MeterTerminal | MeterSequence> {
    for (const p of this._partition) yield p
  }

  /** 分区显示字符串（不含外层花括号）。 */
  get partitionDisplay(): string {
    return this._partition.map(mt => mt.toString()).join('+')
  }

  toString(): string {
    return `{${this.partitionDisplay}}`
  }

  // ---- 内部维护 ----

  protected _clearCache(): void {
    this._levelListCache.clear()
  }

  protected _clearPartition(): void {
    this._partition = []
    this._clearCache()
  }

  protected _addTerminal(value: MeterTerminal | string): void {
    let mt: MeterTerminal
    if (value instanceof MeterTerminal) {
      mt = value
    } else {
      mt = new MeterTerminal(value)
    }
    this._partition.push(mt)
    this._clearCache()
  }

  protected _updateRatio(): void {
    const fTuple = this._partition.map(mt => [mt.numerator, mt.denominator] as NumDenom)
    const [n, d] = fractionSum(fTuple)
    this._numerator = n
    this._denominator = d
    this._ratioChanged()
  }

  // ---- 公开 API ----

  /**
   * 载入一个值（字符串 / MeterTerminal / 列表），可选 partitionRequest。
   * 这是破坏性操作。
   */
  load(
    value: string | MeterTerminal | ReadonlyArray<MeterTerminal | string>,
    partitionRequest?: number | ReadonlyArray<number | string | MeterTerminal> | MeterSequence | null,
    autoWeight = false,
    targetWeight: number | null = null,
  ): void {
    if (autoWeight && targetWeight === null) {
      targetWeight = this._weight
    } else if (!autoWeight) {
      targetWeight = null
    }
    this._clearPartition()

    if (isString(value)) {
      const [ratioList, summed] = slashMixedToFraction(value)
      this.summedNumerator = summed
      for (const [n, d] of ratioList) {
        this._addTerminal(new MeterTerminal(`${n}/${d}`))
      }
      this._updateRatio()
      if (targetWeight !== null) this._weight = targetWeight
    } else if (value instanceof MeterTerminal) {
      if (targetWeight !== null) value.weight = targetWeight
      this._addTerminal(value)
      this._updateRatio()
    } else if (Array.isArray(value)) {
      for (const obj of value) {
        this._addTerminal(obj)
      }
      this._updateRatio()
      if (targetWeight !== null) this._weight = targetWeight
    } else {
      throw new MeterException(`cannot create a MeterSequence with a ${value}`)
    }

    if (partitionRequest !== undefined && partitionRequest !== null) {
      this.partition(partitionRequest)
    }
    this._clearCache()
  }

  /** 返回该序列的划分方案列表（按优先级）。 */
  getPartitionOptions(): MeterOptions {
    const n = this._numerator
    const d = this._denominator
    return [...divisionOptionsAlgo(n, d), ...divisionOptionsPreset(n, d)]
  }

  /** 按数量划分。 */
  partitionByCount(countRequest: number, loadDefault = true): void {
    const opts = this.getPartitionOptions()
    let optMatch: readonly string[] | null = null
    for (const opt of opts) {
      if (opt.length === countRequest) { optMatch = opt; break }
    }
    if (optMatch === null) {
      if (loadDefault && opts.length > 0) {
        optMatch = opts[0]
      } else {
        throw new MeterException(`Cannot set partition by ${countRequest} (${this.numerator}/${this.denominator})`)
      }
    }
    const targetWeight = this._weight
    this._clearPartition()
    for (const mStr of optMatch) this._addTerminal(mStr)
    this._weight = targetWeight
    this._clearCache()
  }

  /** 按分子列表 / slash 字符串列表划分。 */
  partitionByList(numeratorList: ReadonlyArray<number> | ReadonlyArray<string>): void {
    let optMatch: readonly string[] | MeterSequence | null = null
    if (numeratorList.length > 0 && isString(numeratorList[0])) {
      const test = new MeterSequence()
      for (const mtStr of numeratorList as ReadonlyArray<string>) test._addTerminal(mtStr)
      test._updateRatio()
      if (qlEqual(this.quarterLength, test.quarterLength)) {
        optMatch = test
      } else {
        throw new MeterException(`Cannot set partition by ${numeratorList}`)
      }
    } else {
      const nums = numeratorList as ReadonlyArray<number>
      const sum = nums.reduce((a, b) => a + b, 0)
      let matched = false
      for (let i = 1; i <= 8; i++) {
        if (sum === this.numerator * i) {
          optMatch = nums.map(nn => `${nn}/${this.denominator * i}`)
          matched = true
          break
        }
      }
      if (!matched) {
        const opts = this.getPartitionOptions()
        for (const opt of opts) {
          const nFound = opt.map(x => parseInt(x.split('/')[0], 10))
          if (nFound.length === nums.length && nFound.every((v, k) => v === nums[k])) {
            optMatch = opt
            break
          }
        }
      }
    }
    if (optMatch === null) {
      throw new MeterException(`Cannot set partition by ${numeratorList} (${this.numerator}/${this.denominator})`)
    }
    const targetWeight = this._weight
    this._clearPartition()
    if (optMatch instanceof MeterSequence) {
      for (const mt of optMatch._partition) this._addTerminal(mt)
    } else {
      for (const mStr of optMatch) this._addTerminal(mStr)
    }
    this._weight = targetWeight
    this._clearCache()
  }

  /** 按另一个 MeterSequence 的顶层结构划分。 */
  partitionByOtherMeterSequence(other: MeterSequence): void {
    if (this.numerator === other.numerator && this.denominator === other.denominator) {
      const targetWeight = this._weight
      this._clearPartition()
      for (const mt of other._partition) this._addTerminal(cloneTerminal(mt))
      this._weight = targetWeight
      this._clearCache()
    } else {
      throw new MeterException('Cannot set partition for unequal MeterSequences')
    }
  }

  /** 通用划分入口。 */
  partition(
    value: number | ReadonlyArray<string | number | MeterTerminal> | MeterSequence,
    loadDefault = false,
  ): void {
    if (Array.isArray(value)) {
      this.partitionByList(value as ReadonlyArray<number> | ReadonlyArray<string>)
    } else if (value instanceof MeterSequence) {
      this.partitionByOtherMeterSequence(value)
    } else if (isNumber(value)) {
      this.partitionByCount(value, loadDefault)
    } else {
      throw new MeterException(`cannot process partition argument ${value}`)
    }
  }

  /** 等分每个顶层分区为 divisions 份（或自动）。 */
  subdividePartitionsEqual(divisions?: number | null): void {
    for (let i = 0; i < this.length; i++) {
      let divisionsLocal = 1
      if (divisions === undefined || divisions === null) {
        const partitionNumerator = this.get(i).numerator
        if ([1, 2, 4, 8, 16, 32, 64].includes(partitionNumerator)) {
          divisionsLocal = 2
        } else if (partitionNumerator === 3) {
          divisionsLocal = 3
        } else if ([6, 9, 12, 15, 18, 21, 24, 27].includes(partitionNumerator)) {
          divisionsLocal = Math.floor(partitionNumerator / 3)
        } else {
          divisionsLocal = partitionNumerator
        }
      } else {
        divisionsLocal = divisions
      }
      this.set(i, this.get(i).subdivide(divisionsLocal))
    }
    this._clearCache()
  }

  /**
   * 取第 levelCount 层的扁平 terminal 列表。
   * flat=true（默认）：把该层的 MeterSequence 折叠成等价的 MeterTerminal。
   */
  getLevelList(levelCount: number, flat = true): (MeterTerminal | MeterSequence)[] {
    const cacheKey = `${levelCount}|${flat}`
    const cached = this._levelListCache.get(cacheKey)
    if (cached) return [...cached]

    const mtList: (MeterTerminal | MeterSequence)[] = []
    for (let i = 0; i < this._partition.length; i++) {
      const partitionI = this._partition[i]
      if (!partitionI.isSequence) {
        mtList.push(partitionI)
      } else {
        // 是 MeterSequence
        if (levelCount > 0) {
          mtList.push(...(partitionI as MeterSequence).getLevelList(levelCount - 1, flat))
        } else {
          if (flat) {
            const mt = new MeterTerminal(`${partitionI.numerator}/${partitionI.denominator}`)
            mt.weight = partitionI.weight
            mtList.push(mt)
          } else {
            mtList.push(partitionI)
          }
        }
      }
    }
    this._levelListCache.set(cacheKey, [...mtList])
    return mtList
  }

  /** 取第 level 层，返回一个新的 MeterSequence（与原序列同 num/den）。 */
  getLevel(level = 0, flat = true): MeterSequence {
    return new MeterSequence(this.getLevelList(level, flat))
  }

  /**
   * 给定 qLenPos，返回其所在顶层分区的 [start, end]（quarterLength）。
   * 核心方法：getBeams 用它判断 beam 边界。
   */
  offsetToSpan(qLenPosInput: number | Fraction, permitMeterModulus = false): [number | Fraction, number | Fraction] {
    const qLenPos = opFrac(qLenPosInput)
    const totalQl = this.quarterLength
    const totalNum = totalQl instanceof Fraction ? totalQl.toNumber() : totalQl
    const posNum = qLenPos instanceof Fraction ? qLenPos.toNumber() : qLenPos
    if (posNum >= totalNum || posNum < 0) {
      if (!permitMeterModulus) {
        throw new MeterException(`cannot access qLenPos ${qLenPos} when total duration is ${this.quarterLength}`)
      }
      // 取模
      return this.offsetToSpan(opFrac(posNum % totalNum))
    }
    const iMatch = this.offsetToIndex(qLenPos)
    let pos: number | Fraction = 0
    let start: number | Fraction | null = null
    let end: number | Fraction | null = null
    for (let i = 0; i < this.length; i++) {
      const term = this.get(i)
      if (i === iMatch) {
        start = pos
        end = opFrac(addQl(pos, term.quarterLength))
      } else {
        pos = opFrac(addQl(pos, term.quarterLength))
      }
    }
    return [defaultTo(start, 0), defaultTo(end, totalQl)]
  }

  /** qLenPos 所在的顶层分区索引。 */
  offsetToIndex(qLenPosInput: number | Fraction, includeCoincidentBoundaries = false): number {
    const qLenPos = opFrac(qLenPosInput)
    const totalQl = this.quarterLength
    const totalNum = totalQl instanceof Fraction ? totalQl.toNumber() : totalQl
    const posNum = qLenPos instanceof Fraction ? qLenPos.toNumber() : qLenPos
    if (posNum >= totalNum || posNum < 0) {
      throw new MeterException(`cannot access from qLenPos ${qLenPos} where total duration is ${this.quarterLength}`)
    }
    let qPos: number | Fraction = 0
    let match = -1
    for (let i = 0; i < this.length; i++) {
      const start = qPos
      const end = opFrac(addQl(qPos, this.get(i).quarterLength))
      const startN = start instanceof Fraction ? start.toNumber() : start
      const endN = end instanceof Fraction ? end.toNumber() : end
      const posN = qLenPos instanceof Fraction ? qLenPos.toNumber() : qLenPos
      if (includeCoincidentBoundaries) {
        if (startN <= posN && posN <= endN) { match = i; break }
      } else {
        if (startN <= posN && posN < endN) { match = i; break }
      }
      qPos = end
    }
    return match
  }

  override get weight(): number {
    // MeterSequence 的 weight 是各分区之和
    return this._partition.reduce((acc, mt) => acc + mt.weight, 0)
  }
  override set weight(value: number) {
    // 设置 weight 时按比例分配给各分区
    const total = this.weight
    if (total === 0 || this._partition.length === 0) {
      this._weight = value
      return
    }
    for (const mt of this._partition) {
      mt.weight = (mt.weight / total) * value
    }
  }

  /** 深拷贝。 */
  override clone(): MeterSequence {
    const ms = new MeterSequence()
    ms._numerator = this._numerator
    ms._denominator = this._denominator
    ms._partition = this._partition.map(mt => mt.clone())
    ms._ratioChanged()
    ms.summedNumerator = this.summedNumerator
    ms.parenthesis = this.parenthesis
    ms._weight = this._weight
    return ms
  }
}

// ---- 辅助 ----

function cloneTerminal(mt: MeterTerminal | MeterSequence): MeterTerminal | MeterSequence {
  return mt.clone()
}

function addQl(a: number | Fraction, b: number | Fraction): number | Fraction {
  if (a instanceof Fraction || b instanceof Fraction) {
    return Fraction.from(a as number).add(b as number)
  }
  return (a as number) + (b as number)
}

/** 是否为 Fraction 实例（运行时判断）。 */
function isFraction(x: number | Fraction): x is Fraction {
  return x instanceof Fraction
}

function isPower2Frac(f: Fraction): boolean {
  const d = f.den
  return (d & (d - 1)) === 0
}

// 避免 unused
void slashCompoundToFraction
void isPower2Frac
