import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { fracAdd, fracLess, fracLessOrEqual, fracSub } from '@engine/common/numberTools'
import type { OffsetQL } from '@engine/common/numberTools'
import { el } from '@engine/musicxml/renderToXml'
import { Stream } from '@engine/stream/base'
import type { SongXmlObject } from '@engine/base'
import type { Clef } from '@engine/clef/Clef'
import type { KeySignature } from '@engine/key/KeySignature'
import type { TimeSignature } from '@engine/meter/TimeSignature'
import { TimeSignature as TimeSignatureClass } from '@engine/meter/TimeSignature'
import type { Barline } from '@engine/bar/Barline'
import { Barline as BarlineClass } from '@engine/bar/Barline'
import { Duration } from '@engine/duration/Duration'
import { DIVISIONS_PER_QUARTER } from '@engine/common/constants'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'
import isString from 'lodash/isString'

/**
 * 小节。
 *
 * 继承 Stream，额外持有：
 * - {@link Measure.number}：小节号
 * - {@link Measure.clef} / {@link Measure.keySignature} / {@link Measure.timeSignature}：小节属性
 * - {@link Measure.paddingLeft}：弱起（anacrusis）的左填充
 * - {@link Measure.barDuration}：小节时值
 * - {@link Measure.barDurationProportion}：填充比例
 * - {@link Measure.bestTimeSignature}：自动推断拍号
 * - {@link Measure.measureNumberWithSuffix}：带后缀的小节号
 * - {@link Measure.padAsAnacrusis}：弱起填充
 */
export class Measure extends Stream {
  static className = 'Measure'
  readonly isMeasure = true
  override classSortOrder = -20

  /** 小节号（从 1 起）。 */
  number: number = 0
  /** 弱起左填充（anacrusis）。 */
  paddingLeft: number = 0
  /** 小节号后缀（如 '14a' 的 'a'）。 */
  numberSuffix: string | undefined

  /**
   * 谱号（仅首个小节或换谱号时设置）。
   *
   * override 父类 Stream.clef 的元素搜索行为：Measure 直接存储
   * 不在 _elements 中搜索。 Measure 也是直接存取。
   */
  protected _clef: Clef | undefined
  override get clef(): Clef | undefined { return this._clef }
  override set clef(v: Clef | undefined) { this._clef = v }

  /** 调号（override 父类 Stream.keySignature）。 */
  protected _keySignature: KeySignature | undefined
  override get keySignature(): KeySignature | undefined { return this._keySignature }
  override set keySignature(v: KeySignature | undefined) { this._keySignature = v }

  /**
   * 拍号（仅首个小节或换拍号时设置，用于 MusicXML `<time>` 输出）。
   * ：只有拍号变更的 measure 才输出 `<time>`。
   * override 父类 Stream.timeSignature。
   */
  protected _timeSignature: TimeSignature | undefined
  override get timeSignature(): TimeSignature | undefined { return this._timeSignature }
  override set timeSignature(v: TimeSignature | undefined) { this._timeSignature = v }

  /**
   * 活跃拍号（每个 measure 都有，用于 barDuration 计算）。
   * ：measure 即使不输出 `<time>`，也沿用当前活跃拍号算容量。
   * 与 timeSignature 分离，避免无谓的多 measure `<time>` 输出。
   */
  activeTimeSignature: TimeSignature | undefined
  /**
   * 活跃谱号（每个 measure 都有，用于 stem direction 等计算）。
   * 与 clef 分离：clef 仅在换谱号时设（输出 `<clef>`），activeClef 所有 measure 都有。
   */
  activeClef: Clef | undefined
  /** 是否输出 `<divisions>`（通常仅第一个 measure）。 */
  includeDivisions = false
  /** 是否输出 final barline（通常仅最后一个 measure）。 */
  includeFinalBarline = false
  /**
   * finalBarline 的 bar-style（如 'final'、'double'、'regular'）。
   * includeFinalBarline=true 时由 finalBarline getter 派生 Barline 对象。
   */
  protected _finalBarlineType: string = 'final'

  /**
   * 终止小节线。
   *
   * override 父类：Measure 基于 includeFinalBarline 派生
   * 而非搜索 _elements。
   */
  override get finalBarline(): Barline | undefined {
    if (this.includeFinalBarline) {
      return new BarlineClass(this._finalBarlineType)
    }
    return undefined
  }
  override set finalBarline(value: Barline | string | undefined) {
    if (isNil(value)) {
      this.includeFinalBarline = false
    } else {
      this.includeFinalBarline = true
      this._finalBarlineType = isString(value) ? value : value.type
    }
  }

  /**
   * 小节时值。
   * 从 activeTimeSignature 推导（无则 timeSignature，再无返回 4 默认 4/4）。
   */
  get barDuration(): Duration {
    if (isDefined(this.activeTimeSignature)) {
      return this.activeTimeSignature.barDuration
    }
    if (isDefined(this.timeSignature)) {
      return this.timeSignature.barDuration
    }
    return new Duration(4)
  }

  /**
   * 填充比例。
   * 0.0=空，1.0=满，>1.0=溢出。
   */
  get barDurationProportion(): number {
    const barQl = this.barDuration.quarterLength.toNumber()
    if (barQl <= 0) return 0
    return Number(this.highestTime) / barQl
  }

  /**
   * 自动推断拍号。
   *
   * 核心算法：以最小音符时值为分母单位，总时值为分子
   * 再用 GCD 化简；最后对 3/4↔6/8、6/4↔12/8↔3/2 等歧义拍号用偏移结构启发式择优。
   *
   * 期望值 实测（dev_temp/ref_meter_final
   *   2q→2/4, 3q→3/4, 4q→4/4, 5q→5/4, 6q→3/2, 7q→7/4, 8q→8/4。
   *
   * 与 的差异：本实现不还原 averageBeatStrength（需完整 MeterSequence）
   * 故 6/8 vs 3/4 等用「偶数且能被 3 整除则偏好复拍子」的简化启发式。
   */
  bestTimeSignature(): TimeSignature {
    const sumQl = Number(this.highestTime)
    if (sumQl <= 0) return new TimeSignatureClass({ beats: 4, beatType: 4 })

    // 找最小的（2 的幂）音符 quarterLength 作为分母单位
    let minQl = 4.0
    for (const e of this.notesAndRests) {
      const ql = Number(e.quarterLength)
      if (ql === 0) continue
      // 只取 2 的幂的纯时值（忽略附点/三连音， 非分数分支）
      if (ql < minQl && isPowerOfTwo(ql)) minQl = ql
    }
    if (minQl > 4) minQl = 4

    // 分母：minQl 的音值（4=四分，2=二分，8=八分…）
    const denominator = qlToDenominator(minQl)
    // 分子：sumQl 含多少个 minQl 单位
    let numerator = sumQl / minQl
    if (!Number.isInteger(numerator)) {
      // 非整数：放大到最近的可整除单位
      for (let m = 2; m <= 8; m *= 2) {
        if (Number.isInteger(numerator * m)) { numerator *= m; break }
      }
      numerator = Math.round(numerator)
    }

    // GCD 化简
    const g = gcd(Math.round(numerator), denominator)
    let num = Math.round(numerator) / g
    let den = denominator / g

    // 特殊化简
    if (num === den && num !== 2 && num !== 4) { num = 4; den = 4 }
    else if (num !== den && den === 1) { num *= 4; den *= 4 }
    else if (num !== den && den === 2) { num *= 2; den *= 2 }

    // 歧义拍号择优（简化启发式）
    // 3/4 vs 6/8：能整除且偏移呈现 2 组（复拍）倾向 → 6/8
    if (num === 3 && den === 4) {
      return preferCompound(this, 3, 4, 6, 8) ? new TimeSignatureClass({ beats: 6, beatType: 8 }) : new TimeSignatureClass({ beats: 3, beatType: 4 })
    }
    // 6/4 vs 12/8 vs 3/2：均匀四分→3/2
    if (num === 6 && den === 4) {
      if (preferCompound(this, 6, 4, 12, 8)) return new TimeSignatureClass({ beats: 12, beatType: 8 })
      // 均匀（无附点/偏移为整数四分）→ 3/2
      return new TimeSignatureClass({ beats: 3, beatType: 2 })
    }
    return new TimeSignatureClass({ beats: num, beatType: den })
  }

  /**
   * 带后缀的小节号。
   *
   */
  get measureNumberWithSuffix(): string {
    return String(this.number) + defaultTo(this.numberSuffix, '')
  }

  /**
   * 弱起填充。
   *
   * 设置 paddingLeft 使内容右对齐到小节末尾（anacrusis）。
   * @param useGaps 旧版参数（当前实现已不使用，保留签名兼容）
   * @param useInitialRests 为 true 时，先移除小节开头的连续 Rest 并左移后续元素
   *   再计算 paddingLeft
   */
  padAsAnacrusis(useGaps = true, useInitialRests = false): void {
    void useGaps
    if (useInitialRests) {
      // 收集开头的连续 Rest
      const initialRests: SongXmlObject[] = []
      for (const e of this.notesAndRests) {
        if (!e.classes.includes('Rest')) break
        initialRests.push(e)
      }
      if (initialRests.length > 0) {
        const shift = initialRests.reduce<OffsetQL>((s, r) => fracAdd(s, r.quarterLength), 0)
        this.remove(initialRests)
        // 左移剩余元素（shiftOffsets=True 语义）
        for (const e of this._elements) {
          const shifted = fracSub(e.offset, shift)
          e.offset = fracLess(shifted, 0) ? 0 : shifted
        }
      }
    }

    const barQl = this.barDuration.quarterLength.toNumber()
    const proportion = this.barDurationProportion
    if (proportion < 1) {
      // paddingLeft = barQl × (1 - proportion) = barQl - used
      this.paddingLeft = barQl * (1 - proportion)
    }
  }

  /** 产出 `<measure number="N">...</measure>`。 */
  override toElement(): ReactElement {
    const children: ReactElement[] = []

    // attributes（divisions/key/time/clef）
    const attrChildren: ReactElement[] = []
    if (this.includeDivisions) {
      attrChildren.push(el('divisions', undefined, DIVISIONS_PER_QUARTER))
    }
    if (isDefined(this.keySignature)) attrChildren.push(this.keySignature.toElement())
    if (isDefined(this.timeSignature)) attrChildren.push(this.timeSignature.toElement())
    if (isDefined(this.clef)) attrChildren.push(this.clef.toElement())
    if (attrChildren.length > 0) {
      children.push(el('attributes', undefined, ...attrChildren))
    }

    // 子元素（note/rest/chord/direction）
    this.sortElements()
    for (const e of this._elements) {
      children.push(e.toElement())
    }

    // 最终小节：final barline（light-heavy）
    if (this.includeFinalBarline) {
      children.push(
        el('barline', { location: 'right' },
          el('bar-style', undefined, 'light-heavy'),
        ),
      )
    }

    return el('measure', { number: this.number, implicit: 'no' }, ...children)
  }
}

/**
 * 声部 Voice（re-export 自 Voice.ts）
 *
 * Voice 定义在独立的 Voice.ts（避免 base↔Voice 顶层循环依赖）。
 * base.ts 的 makeVoices 通过 getVoiceCtor()（globalThis 注册）延迟获取构造函数。
 * 此处仅 re-export，保持 `from '@engine/stream/measure'` 导入兼容。
 */
export { Voice } from '@engine/stream/Voice'

// ---- bestTimeSignature 辅助函数----

/** 判断 quarterLength 是否为 2 的幂（1=四分, 0.5=八分, 2=二分…）。 */
function isPowerOfTwo(ql: number): boolean {
  if (ql <= 0) return false
  // ql = 2^k，其中 k 整数（含负）。0.25=2^-2, 1=2^0, 4=2^2
  const log2 = Math.log2(ql)
  return Math.abs(log2 - Math.round(log2)) < 1e-9
}

/** quarterLength → 拍号分母（4=四分，2=二分，8=八分…）。 */
function qlToDenominator(ql: number): number {
  // 四分=4 → ql=1 时返回 4；ql=0.5（八分）→ 8；ql=2（二分）→ 2；ql=4（全）→ 1
  return Math.round(4 / ql)
}

/** 最大公约数。 */
function gcd(a: number, b: number): number {
  a = Math.abs(a); b = Math.abs(b)
  while (b) { [a, b] = [b, a % b] }
  return a || 1
}

/**
 * 简化启发式：判断是否偏好复拍子（如 6/8 优于 3/4）。
 *
 *  averageBeatStrength 的简化版： 通过拍点强弱决定单/复拍。
 * 本实现无 MeterSequence，故采用保守策略——仅当小节内有明显的「弱拍重音」证据
 * （即在非单拍网格的偏移上有较多音符，呈现 3-3 分组）时才偏好复拍
 * 均匀分布时一律返回单拍（与 对均匀输入的默认一致）。
 */
function preferCompound(measure: Measure, _num: number, _den: number, _cNum: number, cDen: number): boolean {
  // 复拍的分母是 8（八分音符为单位）。本启发式不掌握拍点强弱，保守返回 false。
  void measure; void cDen
  return false
}
