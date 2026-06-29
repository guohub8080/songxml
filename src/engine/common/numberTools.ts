import isNumber from 'lodash/isNumber'
import isString from 'lodash/isString'
import isNil from 'lodash/isNil'
import { Fraction } from '@engine/common/Fraction'
import { LIMIT_OFFSET_DENOMINATOR } from '@engine/common/constants'

/**
 * 数字工具。
 */

/**
 * 给定数字，返回整数（接近时）或浮点。
 * 用于 alter 值：1 而非 1.0，但允许 0.5。
 */
export function numToIntOrFloat(value: number | string): number {
  let num: number
  if (isString(value)) {
    num = parseFloat(value)
    if (isNaN(num)) throw new Error(`could not convert string to float: ${value}`)
  } else {
    num = value
  }
  const intVal = Math.round(num)
  if (Math.abs(intVal - num) < 1e-6) return intVal
  return num + 0.0
}

/** DENOM_LIMIT。 */
const DENOM_LIMIT = LIMIT_OFFSET_DENOMINATOR

/** 已知可通过的值。 */
const KNOWN_PASSES = new Set([
  0.0625, 0.09375, 0.125, 0.1875,
  0.25, 0.375, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0,
])

/**
 * opFrac：可选转分数。
 *
 * 核心逻辑：
 * - 整数 → 浮点
 * - 浮点，分母是 2 的幂 → 浮点
 * - 浮点，分母超限 → Fraction（limit_denominator）
 * - Fraction，分母是 2 的幂 → 浮点
 * - Fraction，分母非 2 的幂 → 保留 Fraction
 * - None → 0.0
 *
 * 性能关键函数。
 */
export function opFrac(num: number | Fraction | null | undefined): number | Fraction {
  if (isNil(num)) return 0.0

  // 已知可通过
  if (isNumber(num) && KNOWN_PASSES.has(num)) {
    return num + 0.0
  }

  if (isNumber(num)) {
    if (numType(num) === 'int') return num + 0.0
    // 浮点：检查是否可以用 2 的幂分母精确表示
    const ir = floatToRatio(num)
    if (ir[1] > DENOM_LIMIT) {
      // 需要 limit_denominator
      const f = limitDenominator(ir[0], ir[1])
      if (isPowerOfTwo(f[1])) {
        return f[0] / (f[1] + 0.0)
      }
      return new Fraction(f[0], f[1])
    }
    return num
  }

  // Fraction
  if (num instanceof Fraction) {
    const d = num.den
    if (isPowerOfTwo(d)) {
      return num.num / (d + 0.0)
    }
    return num
  }

  return 0.0
}

/** 判断数字类型是整数还是浮点。 */
function numType(n: number): 'int' | 'float' {
  return Number.isInteger(n) ? 'int' : 'float'
}

/** 浮点 → 分子/分元组（JS 的 Number 都是有理数）。 */
function floatToRatio(f: number): [number, number] {
  if (f === 0) return [0, 1]
  const str = f.toString()
  // 检查科学计数法
  if (str.includes('e') || str.includes('E')) {
    const exp = parseInt(str.split('e')[1] || str.split('E')[1] || '0', 10)
    const mantissa = parseFloat(str.split('e')[0] || str.split('E')[0])
    const mRatio = floatToRatio(mantissa)
    if (exp >= 0) {
      return [mRatio[0] * Math.pow(10, exp), mRatio[1]]
    } else {
      return [mRatio[0], mRatio[1] * Math.pow(10, -exp)]
    }
  }
  const dotIdx = str.indexOf('.')
  if (dotIdx === -1) return [parseInt(str, 10), 1]
  const den = Math.pow(10, str.length - dotIdx - 1)
  const num = parseInt(str.replace('.', ''), 10)
  return [num, den]
}

/** 是否 2 的幂。 */
function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0
}

/** 最大公约数。 */
function gcd(a: number, b: number): number {
  a = Math.abs(a)
  b = Math.abs(b)
  while (b !== 0) {
    [a, b] = [b, a % b]
  }
  return a === 0 ? 1 : a
}

/** limit_denominator。 */
function limitDenominator(n: number, d: number, maxDen: number = DENOM_LIMIT): [number, number] {
  const g = gcd(n, d)
  n = Math.trunc(n / g)
  d = Math.trunc(d / g)
  if (d <= maxDen) return [n, d]

  // 连分数逼近
  let p0 = 0, q0 = 1, p1 = 1, q1 = 0
  let nOrg = n, dOrg = d
  while (true) {
    const a = Math.trunc(n / d)
    const p2 = p0 + a * p1
    const q2 = q0 + a * q1
    if (q2 > maxDen) break
    p0 = p1; q0 = q1
    p1 = p2; q1 = q2
    const rem = n - a * d
    if (rem === 0) break
    n = d; d = rem
  }
  // 在 (p0, q0) 和 (p1, q1) 之间选最近的
  const k = Math.trunc((maxDen - q0) / q1)
  const bound1n = p0 + k * p1
  const bound1d = q0 + k * q1
  // 比较 bound1 和 (p1, q1) 哪个更接近 nOrg/dOrg
  const diff1 = Math.abs(bound1n * dOrg - nOrg * bound1d) / (dOrg * bound1d)
  const diff2 = Math.abs(p1 * dOrg - nOrg * q1) / (dOrg * q1)
  if (diff1 <= diff2) {
    return [bound1n, bound1d]
  }
  return [p1, q1]
}

/**
 * 最近倍数。
 * 找到 value 最接近的 multiple 的倍数。
 */
export function nearestMultiple(value: number, multiple: number): [number, number] {
  const rounded = Math.round(value / multiple) * multiple
  return [rounded, rounded / multiple]
}

/**
 * 圆整到半整数。
 */
export function roundToHalfInteger(value: number): number {
  return Math.round(value * 2) / 2
}

/**
 * dotMultiplier：d 个附点的时值倍率。
 * = 2 - 1/(2^dots)
 */
export function dotMultiplier(dots: number): number {
  return 2 - 1 / Math.pow(2, dots)
}

// ============================================================================
// 浮点规约与容差比较（统一 quarterLength / offset 维度的浮点处理）
// ============================================================================

/**
 * 规约浮点：消除 IEEE754 残差，保持循环小数原值不放大。
 *
 * 用 Fraction 精确解析后转回 number：
 * - 整数保持整数
 * - IEEE754 残差（如 0.1+0.2=0.30000000000000004）规约成精确小数（0.3）
 * - 循环小数（如 8/3=2.6666666666666665）保持原值 **不放大**
 *   （旧实现 Math.round(x*1e10)/1e10 会把 2.6666666666666665 放大成
 *   2.6666666667，导致三连音 end>小节长度，误判溢出）
 *
 * 注：这是纯浮点规约（number → number）。若需在 Fraction 和 number 之间
 * 按音乐语义转换（2 的幂分母→浮点，否则保留 Fraction），用 {@link opFrac}。
 */
export function canonicalizeFloat(value: number): number {
  if (!isNumber(value)) return 0
  if (Number.isInteger(value)) return value
  // Fraction.from 用底层 fraction.js 精确解析，能正确处理 IEEE754 残差和循环小数
  return Fraction.from(value).toNumber()
}

// ============================================================================
// OffsetQL：offset/quarterLength 的联合类型（float | Fraction）
// ============================================================================

/**
 * offset / quarterLength 的类型：`OffsetQL = float | Fraction`。
 *
 * - 2 的幂分母（如 1/4、3/8）→ number（高效）
 * - 非 2 的幂分母（如三连音 1/3、五连音 1/5）→ Fraction（精确）
 *
 * 由 {@link opFrac} 智能切换。运算必须用 fracAdd/fracSub/fracMul，
 * 比较必须用 fracEqual/fracLess 等——TS 不支持运算符重载，
 * 不能直接写 `a + b` / `a < b`（a、b 为 OffsetQL 时类型报错）。
 */
export type OffsetQL = Fraction | number

/** OffsetQL → Fraction（内部转换辅助）。 */
function toFraction(v: OffsetQL): Fraction {
  return v instanceof Fraction ? v : Fraction.from(v)
}

/**
 * OffsetQL 加法。采用 `opFrac(a + b)` 模式：
 * 用 Fraction 精确相加，再 opFrac 规约（2 的幂分母→number，否则 Fraction）。
 *
 *     fracAdd(1/3, 1/3) === Fraction(2,3)   // 三连音精确
 *     fracAdd(0.25, 0.25) === 0.5            // 2 的幂分母转回 number
 */
export function fracAdd(a: OffsetQL, b: OffsetQL): OffsetQL {
  return opFrac(toFraction(a).add(toFraction(b)))
}

/** OffsetQL 减法。 */
export function fracSub(a: OffsetQL, b: OffsetQL): OffsetQL {
  return opFrac(toFraction(a).sub(toFraction(b)))
}

/** OffsetQL 乘法。 */
export function fracMul(a: OffsetQL, b: OffsetQL): OffsetQL {
  return opFrac(toFraction(a).mul(toFraction(b)))
}

/** OffsetQL 除法。 */
export function fracDiv(a: OffsetQL, b: OffsetQL): OffsetQL {
  return opFrac(toFraction(a).div(toFraction(b)))
}

/**
 * OffsetQL 精确相等（**无容差**）。
 * 用 Fraction.equals 精确比较。
 *
 *     fracEqual(Fraction(1,3), 1/3) === true   // 三连音精确相等
 */
export function fracEqual(a: OffsetQL, b: OffsetQL): boolean {
  return toFraction(a).equals(toFraction(b))
}

/** OffsetQL 精确小于（**无容差**）。 */
export function fracLess(a: OffsetQL, b: OffsetQL): boolean {
  return toFraction(a).lessThan(toFraction(b))
}

/** OffsetQL 精确大于（**无容差**）。 */
export function fracGreater(a: OffsetQL, b: OffsetQL): boolean {
  return toFraction(a).greaterThan(toFraction(b))
}

/** OffsetQL 精确小于等于（**无容差**）。 */
export function fracLessOrEqual(a: OffsetQL, b: OffsetQL): boolean {
  return toFraction(a).lessThanOrEqual(toFraction(b))
}

/** OffsetQL 精确大于等于（**无容差**）。 */
export function fracGreaterOrEqual(a: OffsetQL, b: OffsetQL): boolean {
  return toFraction(a).greaterThanOrEqual(toFraction(b))
}
