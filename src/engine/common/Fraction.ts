import RawFraction from 'fraction.js'
import isNumber from 'lodash/isNumber'

/**
 * 精确分数。
 *
 * 内部委托给成熟的 [fraction.js](https://github.com/rawify/fraction.js) 库（基于 bigint，精度无限）
 * 对外保持与原先手写版一致的 API（num/den/toNumber/lessThan 等），调用方无需改动。
 *
 * 为什么需要：duration 用元组 `[1,3]` 表达三连音时值。JS 的 `1/3` 会丢精度
 * 而 MusicXML 的 `<duration>` 与 divisions=10080 配合时必须精确
 * （`1/3 × 10080 = 3360`，整数无损失）。
 *
 * 不可变：所有运算返回新实例。
 */
export class Fraction {
  static className = 'Fraction'
  /** 底层 fraction.js 实例。 */
  private readonly _raw: RawFraction

  /** 分子（含符号，bigint → number；乐谱时值不会溢出 Number 安全范围）。 */
  get num(): number {
    return Number(this._raw.s) * Number(this._raw.n)
  }

  /** 分母。 */
  get den(): number {
    return Number(this._raw.d)
  }

  constructor(num: number, den: number = 1) {
    if (!Number.isInteger(num) || !Number.isInteger(den)) {
      throw new Error(`Fraction 只接受整数分子分母，收到 num=${num} den=${den}`)
    }
    if (den === 0) throw new Error('Fraction 分母不能为 0')
    this._raw = new RawFraction(num, den)
  }

  /** 由底层实例包装（内部用）。 */
  private static wrap(raw: RawFraction): Fraction {
    const f = Object.create(Fraction.prototype)
    Object.defineProperty(f, '_raw', { value: raw, enumerable: false })
    return f
  }

  /**
   * 由多种输入构造 Fraction：
   * - 数字（整数或有限小数）
   * - 元组 `[分子, 分母]`
   * - 已有的 Fraction
   */
  static from(value: number | readonly [number, number] | Fraction): Fraction {
    if (value instanceof Fraction) return value
    if (Array.isArray(value)) return new Fraction(value[0], value[1])
    if (!isNumber(value) || !Number.isFinite(value)) {
      throw new Error(`无法转换为 Fraction：${String(value)}`)
    }
    if (Number.isInteger(value)) return new Fraction(value, 1)
    // 非整数浮点：委托底层 fraction.js 解析。
    // 它能正确处理科学计数法（1e-10）、IEEE754 残差（0.1+0.2=0.30000004→3/10）、
    // 无限循环小数（1/3→0.(3)）等，避免手写 String 解析在科学计数法上崩溃。
    // 注意：fraction.js 的符号在 raw.s（-1/0/1），分子 raw.n 是无符号的，
    // 必须把符号乘到分子上，否则负数会丢失符号（如 -3.5 → 7/2 而非 -7/2）。
    const raw = new RawFraction(value)
    return new Fraction(Number(raw.s) * Number(raw.n), Number(raw.d))
  }

  add(other: Fraction | number): Fraction {
    const o = Fraction.from(other)
    return Fraction.wrap(this._raw.add(o._raw))
  }

  sub(other: Fraction | number): Fraction {
    const o = Fraction.from(other)
    return Fraction.wrap(this._raw.sub(o._raw))
  }

  mul(other: Fraction | number): Fraction {
    const o = Fraction.from(other)
    return Fraction.wrap(this._raw.mul(o._raw))
  }

  div(other: Fraction | number): Fraction {
    const o = Fraction.from(other)
    return Fraction.wrap(this._raw.div(o._raw))
  }

  /** 是否为整数（分母为 1）。 */
  get isInteger(): boolean {
    return this._raw.d === 1n
  }

  /** 转浮点数（用于序列化边界、Math 函数、MIDI tick 等）。 */
  toNumber(): number {
    return Number(this._raw)
  }

  /**
   * 原生强制转换钩子：让 `Number(frac)` / `frac + 0` / `Math.round(frac)` 等生效。
   *
   * 没有这个，`Number(new Fraction(1,4))` 返回 NaN（Fraction 是对象），
   * 导致所有 `Number(x)` 用在 OffsetQL 上时丢精度。加 valueOf 后，
   * `Number(frac)` === `frac.toNumber()`，边界转换自动兼容。
   */
  valueOf(): number {
    return this.toNumber()
  }

  /**
   * 限制分母到 maxDen。
   * 用连分数逼近找最接近的本值且分母 ≤ maxDen 的分数。
   */
  limitDenominator(maxDen = 1000000): Fraction {
    const n = this.num
    const d = this.den
    if (d <= maxDen) return new Fraction(n, d)
    // 连分数逼近（ Stern-Brocot）
    let p0 = 0, q0 = 1, p1 = 1, q1 = 0
    let nn = Math.abs(n), dd = d
    const sign = n < 0 ? -1 : 1
    while (dd !== 0) {
      const a = Math.trunc(nn / dd)
      const p2 = p0 + a * p1
      const q2 = q0 + a * q1
      if (q2 > maxDen) break
      p0 = p1; q0 = q1; p1 = p2; q1 = q2
      const rem = nn - a * dd
      nn = dd; dd = rem
    }
    // 在 (p0,q0) 和 (p1,q1) 之间选最接近 n/d 的
    const k = Math.trunc((maxDen - q0) / q1)
    const b1n = p0 + k * p1
    const b1d = q0 + k * q1
    const diff1 = Math.abs(b1n * d - n * b1d)
    const diff2 = Math.abs(p1 * d - n * q1)
    if (diff1 * q1 <= diff2 * b1d) {
      return new Fraction(sign * b1n, b1d)
    }
    return new Fraction(sign * p1, q1)
  }

  equals(other: Fraction | number): boolean {
    const o = Fraction.from(other)
    return this._raw.equals(o._raw)
  }

  lessThan(other: Fraction | number): boolean {
    const o = Fraction.from(other)
    return this._raw.lt(o._raw)
  }

  greaterThan(other: Fraction | number): boolean {
    const o = Fraction.from(other)
    return this._raw.gt(o._raw)
  }

  lessThanOrEqual(other: Fraction | number): boolean {
    const o = Fraction.from(other)
    return this._raw.lte(o._raw)
  }

  greaterThanOrEqual(other: Fraction | number): boolean {
    const o = Fraction.from(other)
    return this._raw.gte(o._raw)
  }

  toString(): string {
    return this.den === 1 ? String(this.num) : `${this.num}/${this.den}`
  }
}
