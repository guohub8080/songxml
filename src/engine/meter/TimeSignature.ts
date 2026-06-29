import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { setPrintObject, setPrintStyleAlign } from '@engine/musicxml/exportStyle'
import { SongXmlObject } from '@engine/base'
import { Fraction } from '@engine/common/Fraction'
import { Duration } from '@engine/duration/Duration'
import { canonicalizeFloat as opFrac } from '@engine/common/numberTools'
import { MeterSequence } from '@engine/meter/core'
import { Beams, BEAMABLE_DURATION_TYPES } from '@engine/beam/Beam'
import type { T_BeamType, T_BeamDirection } from '@engine/beam/Beam'
import defaultTo from 'lodash/defaultTo'
import isString from 'lodash/isString'
import isNil from 'lodash/isNil'
import isNumber from 'lodash/isNumber'

/** MeterException。 */
export class MeterException extends Error {
  static className = 'MeterException'
  constructor(message: string) { super(message); this.name = 'MeterException' }
}

/** getBeams 输入元素的最小接口（offset / quarterLength / duration.type / 可连杠性）。 */
export interface I_BeamSrcElement {
  offset: number
  quarterLength: number | Fraction
  /** 时值类型 'eighth'/'16th'/... 或 'quarter' 等。 */
  durType: string
  /** 是否为可连杠元素（Note 而非 Rest）。 */
  beamable: boolean
}

/** 可连杠时值类型（到 1024th）。 */
const BEAMABLE_TYPES_ORDER = ['eighth', '16th', '32nd', '64th', '128th', '256th', '512th', '1024th'] as const

/** 拍号配置。 */
export interface I_TimeSignatureConfig {
  beats: number
  beatType: number
}

/**
 * 拍号。
 *
 * 完整属性：numerator / denominator / ratioString / beatCount / beatDuration /
 * barDuration / measureQuarterLength / symbol。
 *
 * MeterSequence 的复杂内部结构（displaySequence/beatSequence/beamSequence）
 * 在此简化为直接计算，因为我们不需要分析功能。
 */
export class TimeSignature extends SongXmlObject {
  static className = 'TimeSignature'
  override classSortOrder = 6
  /** 分子（拍数）。 */
  readonly beats: number
  /** 分母（拍单位，4=四分音符）。 */
  readonly beatType: number
  /** 符号（'common' / 'cut' / '' / 'normal'）。 */
  symbol: string = ''
  /** 自动连杠依据的节拍序列（ meter.base.beamSequence）。 */
  beamSequence!: MeterSequence

  constructor(config: I_TimeSignatureConfig | string = { beats: 4, beatType: 4 }) {
    super()
    if (isString(config)) {
      // 解析字符串 '4/4' / '3/8' / 'c' / 'cut'
      if (config.toLowerCase() === 'c' || config.toLowerCase() === 'common') {
        this.beats = 4
        this.beatType = 4
        this.symbol = 'common'
      } else if (config.toLowerCase() === 'cut' || config.toLowerCase() === 'allabreve') {
        this.beats = 2
        this.beatType = 2
        this.symbol = 'cut'
      } else {
        const parts = config.split('/')
        this.beats = parseInt(parts[0] || '4', 10)
        this.beatType = parseInt(parts[1] || '4', 10)
      }
    } else if (isNumber(config)) {
      // 位置参数重载：TimeSignature(beats, beatType)）
      this.beats = config
      this.beatType = defaultTo(arguments[1] as number, 4)
    } else {
      this.beats = config.beats
      this.beatType = config.beatType
    }
    this._loadSequences()
  }

  /**
   * 构建内部 MeterSequence（ displaySequence / beamSequence）。
   * beamSequence 的分层划分是自动连杠（getBeams）的依据。
   */
  protected _loadSequences(divisions?: number | null): void {
    const value = `${this.beats}/${this.beatType}`
    this.beamSequence = new MeterSequence(value, defaultTo(divisions, undefined))
    if (divisions === undefined || divisions === null) {
      this._setDefaultBeamPartitions()
    }
  }

  /**
   * 设置默认 beam 划分（ meter.base._setDefaultBeamPartitions）。
   * 短小节（1-3 个八分、1-5 个十六分等）整体连；2/3/4 拍按拍划分；
   * 5 拍 2+3；7 拍 3 组；6/9/12... 按 3 分组。
   */
  protected _setDefaultBeamPartitions(): void {
    if (this.beamSequence.summedNumerator) {
      // 如 (3+2)/8 之类的求和分子，不动
      return
    }
    if (this.beatType === 8 && [1, 2, 3].includes(this.beats)) {
      return // 整体连
    }
    if (this.beatType === 16 && this.beats >= 1 && this.beats <= 5) {
      return
    }
    if (this.beatType === 32 && this.beats >= 1 && this.beats <= 11) {
      return
    }
    if ([2, 3, 4].includes(this.beats)) {
      this.beamSequence.partition(this.beats)
      if (this.beatType === 4) {
        for (let i = 0; i < this.beamSequence.length; i++) {
          this.beamSequence.set(i, this.beamSequence.get(i).subdivide(2))
        }
      }
    } else if (this.beats === 5) {
      const def = [2, 3]
      this.beamSequence.partition(def)
      if (this.beatType === 4) {
        for (let i = 0; i < this.beamSequence.length; i++) {
          this.beamSequence.set(i, this.beamSequence.get(i).subdivide(def[i]))
        }
      }
    } else if (this.beats === 7) {
      this.beamSequence.partition(3)
    } else if ([6, 9, 12, 15, 18, 21].includes(this.beats)) {
      this.beamSequence.partition(Array.from({ length: Math.floor(this.beats / 3) }, () => 3))
    }
    // else: 整体连
  }

  // ---- 核心属性 ----

  /** 分子（ numerator）。 */
  get numerator(): number { return this.beats }

  /** 分母（ denominator）。 */
  get denominator(): number { return this.beatType }

  /** 比率字符串（ ratioString）。如 '4/4'、'3/8'。 */
  get ratioString(): string { return `${this.beats}/${this.beatType}` }

  /**
   * 拍数（ beatCount）。
   * 简单拍号 = numerator。
   * 复合拍号（6/8、9/8 等）= numerator / 3。
   */
  get beatCount(): number {
    if (this.isCompound) {
      return this.beats / 3
    }
    return this.beats
  }

  /** 是否为复合拍号（如 6/8、9/8、12/8）。 */
  get isCompound(): boolean {
    return this.beats % 3 === 0 && this.beatType >= 8 && this.beats > 3
  }

  /**
   * 一拍的 Duration（ beatDuration）。
   * 简单拍号：beatType 决定（4→四分, 8→八分）。
   * 复合拍号：附点（6/8 → 附点四分）。
   */
  get beatDuration(): Duration {
    if (this.isCompound) {
      // 复合：3 × (1/beatType) 的附点
      const ql = 3 * (4 / this.beatType)
      return new Duration(ql)
    }
    return new Duration(4 / this.beatType)
  }

  /**
   * 小节的 quarterLength（ barDuration.quarterLength）。
   * = beats × 4 / beatType。
   */
  get measureQuarterLength(): Fraction {
    return new Fraction(this.beats * 4, this.beatType)
  }

  /** barDuration（ barDuration 属性）。 */
  get barDuration(): Duration {
    return new Duration(this.measureQuarterLength)
  }

  /**
   * 各拍起始 offset 列表。
   * 简单拍号 4/4 → [0, 1, 2, 3]；复合拍号 6/8 → [0, 1.5]。
   * 纯几何计算，非分析。
   */
  get beatOffsets(): number[] {
    const beatCount = this.beatCount
    const beatQl = this.beatDuration.quarterLength.toNumber()
    const offsets: number[] = []
    for (let i = 0; i < beatCount; i++) {
      offsets.push(opFrac(beatQl * i))
    }
    return offsets
  }

  /**
   * 该 offset 在小节内的拍号（0-based， meter/base
   * 纯几何计算，非分析。
   */
  getBeatNumberOfOffset(offset: number): number {
    const beatQl = this.beatDuration.quarterLength.toNumber()
    if (beatQl <= 0) return 0
    return Math.floor(opFrac(offset) / beatQl)
  }

  /**
   * 给定小节内 offset，返回该拍起始 offset（ getMeasureOffsetOfBeat 系列的逆运算）。
   * 纯几何计算，非分析。
   */
  getBeatStartOffset(offset: number): number {
    const beatQl = this.beatDuration.quarterLength.toNumber()
    if (beatQl <= 0) return 0
    return opFrac(Math.floor(opFrac(offset) / beatQl) * beatQl)
  }

  /**
   * beatCountName（ beatCountName）。
   * 2=Duple, 3=Triple, 4=Quadruple。
   */
  get beatCountName(): string {
    const bc = this.beatCount
    if (bc === 2) return 'Duple'
    if (bc === 3) return 'Triple'
    if (bc === 4) return 'Quadruple'
    return `${bc}-beat`
  }

  /** 比率相等（ ratioEqual）。 */
  ratioEqual(other: TimeSignature | undefined): boolean {
    if (isNil(other)) return false
    return this.beats === (other as TimeSignature).beats && this.beatType === (other as TimeSignature).beatType
  }

  /**
   * 给定一组元素（offset/quarterLength/durType/beamable），返回每个元素的 Beams（或 null）。
   *
   * 完整移植 meter.base.TimeSignature.getBeams + beam.Beams 静态方法。
   * 算法：naiveBeams（按自身层数填满）→ removeSandwichedUnbeamables（被 null 包夹清空）
   *   → 逐层 fixBeamsOneElementDepth（用 beamSequence.getLevel(depth) 的 archetype 判边界）
   *   → sanitizePartialBeams → mergeConnectingPartialBeams。
   *
   * @param srcList 元素列表（按时间顺序）
   * @param measureStartOffset 小节起始 offset（用于弱起小节）
   * @param isCompleteMeasure 末元素是否为完整小节最后（影响 stop 判定）
   * @param paddingRight 小节右侧 padding（>0 时末元素不算 stop）
   */
  getBeams(
    srcList: ReadonlyArray<I_BeamSrcElement>,
    measureStartOffset = 0,
    isCompleteMeasure = true,
    paddingRight = 0,
  ): Array<Beams | null> {
    if (srcList.length === 0) return []
    if (srcList.length <= 1) return srcList.map(() => null)

    let beamsList = naiveBeams(srcList)
    beamsList = removeSandwichedUnbeamables(beamsList)

    const fixBeamsOneElementDepth = (i: number, el: I_BeamSrcElement, depth: number): void => {
      const beams = beamsList[i]
      if (isNil(beams)) return
      const beamNumber = depth + 1
      if (!beams.getNumbers().includes(beamNumber)) return

      const pos = num(el.offset) + measureStartOffset
      const start = opFrac(pos)
      const end = opFrac(pos + num(el.quarterLength))
      const startNext = end

      const isLast = i === srcList.length - 1
      const isFirst = i === 0
      const beamNext = !isLast ? beamsList[i + 1] : null
      const beamPrevious = !isFirst ? beamsList[i - 1] : null

      // 该层 archetype（来自 beamSequence.getLevel(depth)）。
      // permitMeterModulus：音符溢出小节时（如时长超过拍号）按取模处理，避免抛异常。
      const archetype = this.beamSequence.getLevel(depth)
      const [archetypeSpanStart, archetypeSpanEnd] = safeOffsetToSpan(archetype, start)
      const archetypeSpanNextStart = isNil(beamNext) ? 0 : safeOffsetToSpan(archetype, startNext)[0]

      // 整个时长填满 archetype（或前无可连杠且为 layer1）→ 清空
      if (eqNum(end, archetypeSpanEnd) && (
        eqNum(start, archetypeSpanStart)
        || (isNil(beamPrevious) && beamNumber === 1)
      )) {
        beamsList[i] = null
        return
      }

      let beamType: T_BeamType
      let beamDir: T_BeamDirection | undefined

      if (isFirst && measureStartOffset === 0) {
        beamType = 'start'
        if (isNil(beamNext) || !beamNext.getNumbers().includes(beamNumber)) {
          beamType = 'partial'
          beamDir = 'right'
        }
      } else if (isLast && (!isCompleteMeasure || paddingRight === 0)) {
        beamType = 'stop'
        if (isNil(beamPrevious) || !beamPrevious.getNumbers().includes(beamNumber)) {
          beamType = 'partial'
          beamDir = 'left'
        }
      } else if (isNil(beamPrevious) || !beamPrevious.getNumbers().includes(beamNumber)) {
        if (beamNumber === 1 && isNil(beamNext)) {
          beamsList[i] = null
          return
        } else if (isNil(beamNext) && beamNumber > 1) {
          beamType = 'partial'
          beamDir = 'left'
        } else if (!lessNum(startNext, archetypeSpanEnd)) {
          beamType = 'partial'
          beamDir = 'left'
        } else if (isNil(beamNext) || !beamNext.getNumbers().includes(beamNumber)) {
          beamType = 'partial'
          beamDir = 'right'
        } else {
          beamType = 'start'
        }
      } else if (
        isDefined(beamPrevious)
        && beamPrevious.getNumbers().includes(beamNumber)
        && (beamPrevious.getTypeByNumber(beamNumber) === 'stop'
          || beamPrevious.getTypeByNumber(beamNumber) === 'partial'
          && beamPrevious.getByNumber(beamNumber)?.direction === 'left')
      ) {
        if (isDefined(beamNext)) {
          beamType = beamNext.getNumbers().includes(beamNumber) ? 'start' : 'partial'
          if (beamType === 'partial') beamDir = 'right'
        } else {
          beamType = 'partial'
          beamDir = 'left'
        }
      } else if (isNil(beamNext) || !beamNext.getNumbers().includes(beamNumber)) {
        beamType = 'stop'
      } else if (lessNum(startNext, archetypeSpanEnd)) {
        beamType = 'continue'
      } else if (!lessNum(startNext, archetypeSpanNextStart)) {
        beamType = 'stop'
      } else {
        // cannot match — 兜底 continue
        beamType = 'continue'
      }

      beams.setByNumber(beamNumber, beamType, beamDir)
    }

    // 从顶层（beam1）到底层逐层处理
    for (let outerDepth = 0; outerDepth < BEAMABLE_TYPES_ORDER.length; outerDepth++) {
      for (let outerI = 0; outerI < srcList.length; outerI++) {
        fixBeamsOneElementDepth(outerI, srcList[outerI], outerDepth)
      }
    }

    beamsList = sanitizePartialBeams(beamsList)
    beamsList = mergeConnectingPartialBeams(beamsList)

    return beamsList
  }

  override toElement(): ReactElement {
    const timeAttrs: Record<string, unknown> = {}
    if (this.symbol === 'common' || this.symbol === 'cut') {
      timeAttrs.symbol = this.symbol
    }
    // print-style-align + print-object
    setPrintObject(timeAttrs, this)
    setPrintStyleAlign(timeAttrs, this)
    return el(
      'time',
      timeAttrs,
      el('beats', undefined, this.beats),
      el('beat-type', undefined, this.beatType),
    )
  }

  protected override _reprInternal(): string {
    return this.ratioString
  }
}

// 避免 unused
void defaultTo

// ----------------------------------------------------------------------------
// beam 算法静态工具（ beam.Beams 静态方法）
// ----------------------------------------------------------------------------

/** 时值类型 → beam 层数（eighth=1, 16th=2 ...）；非可连杠 → 0。 */
function durTypeToLevel(durType: string): number {
  const idx = BEAMABLE_TYPES_ORDER.indexOf(durType as typeof BEAMABLE_TYPES_ORDER[number])
  return idx >= 0 ? idx + 1 : 0
}

/**
 * naiveBeams：每个可连杠音符按自身层数填满槽（type 全 undefined）。
 * 不可连杠（Rest 或非可连杠时值）→ null。
 */
function naiveBeams(srcList: ReadonlyArray<I_BeamSrcElement>): Array<Beams | null> {
  const beamsList: Array<Beams | null> = []
  for (const el of srcList) {
    if (!BEAMABLE_DURATION_TYPES.has(el.durType) || !el.beamable) {
      beamsList.push(null)
    } else {
      const b = new Beams()
      b.fill(durTypeToLevel(el.durType))
      beamsList.push(b)
    }
  }
  return beamsList
}

/** removeSandwichedUnbeamables：被 null 包夹的清空。 */
function removeSandwichedUnbeamables(beamsList: Array<Beams | null>): Array<Beams | null> {
  let beamLast: Beams | null = null
  for (let i = 0; i < beamsList.length; i++) {
    const beamNext = i !== beamsList.length - 1 ? beamsList[i + 1] : null
    if (isNil(beamLast) && isNil(beamNext)) {
      beamsList[i] = null
    }
    beamLast = beamsList[i]
  }
  return beamsList
}

/** sanitizePartialBeams：只剩 partial 的清空；修正 partial 方向。 */
function sanitizePartialBeams(beamsList: Array<Beams | null>): Array<Beams | null> {
  for (let i = 0; i < beamsList.length; i++) {
    const beamsObj = beamsList[i]
    if (isNil(beamsObj)) continue
    const allTypes = beamsObj.getTypes()
    if (!allTypes.includes('start') && !allTypes.includes('stop') && !allTypes.includes('continue')) {
      beamsList[i] = null
      continue
    }
    let hasStart = false
    let hasStop = false
    for (const b of beamsObj.beamsList) {
      if (b.type === 'start') { hasStart = true; continue }
      if (b.type === 'stop') { hasStop = true; continue }
      if (hasStart && b.type === 'partial' && b.direction === 'left') {
        b.direction = 'right'
      } else if (hasStop && b.type === 'partial' && b.direction === 'right') {
        b.direction = 'left'
      }
    }
  }
  return beamsList
}

/** mergeConnectingPartialBeams：partial-right 后接 partial-left 应相连。 */
function mergeConnectingPartialBeams(beamsList: Array<Beams | null>): Array<Beams | null> {
  // partial-right + partial-left/start/continue 相连
  for (let i = 0; i < beamsList.length - 1; i++) {
    const bThis = beamsList[i]
    const bNext = beamsList[i + 1]
    if (isNil(bThis) || isNil(bNext)) continue
    const bThisNum = bThis.getNumbers()
    if (bThisNum.length === 0) continue
    for (const thisNum of bThisNum) {
      const thisBeam = bThis.getByNumber(thisNum)
      if (isNil(thisBeam)) continue
      if (thisBeam.type !== 'partial' || thisBeam.direction !== 'right') continue
      if (!bNext.getNumbers().includes(thisNum)) continue
      const nextBeam = bNext.getByNumber(thisNum)
      if (isNil(nextBeam)) continue
      if (nextBeam.type === 'partial' && nextBeam.direction === 'right') continue
      if (nextBeam.type === 'continue' || nextBeam.type === 'stop') continue
      thisBeam.type = 'start'
      thisBeam.direction = undefined
      if (nextBeam.type === 'partial') nextBeam.type = 'stop'
      else if (nextBeam.type === 'start') nextBeam.type = 'continue'
      nextBeam.direction = undefined
    }
  }
  // stop 后接 partial-left → 改成 continue + stop
  for (let i = 1; i < beamsList.length; i++) {
    const bThis = beamsList[i]
    const bPrev = beamsList[i - 1]
    if (isNil(bThis) || isNil(bPrev)) continue
    const bThisNum = bThis.getNumbers()
    if (bThisNum.length === 0) continue
    for (const thisNum of bThisNum) {
      const thisBeam = bThis.getByNumber(thisNum)
      if (isNil(thisBeam)) continue
      if (thisBeam.type !== 'partial' || thisBeam.direction !== 'left') continue
      if (!bPrev.getNumbers().includes(thisNum)) continue
      const prevBeam = bPrev.getByNumber(thisNum)
      if (isNil(prevBeam)) continue
      if (prevBeam.type !== 'stop') continue
      thisBeam.type = 'stop'
      thisBeam.direction = undefined
      prevBeam.type = 'continue'
    }
  }
  return beamsList
}

// ---- number/Fraction 比较辅助（用 Fraction 精确比较，避免浮点误差）----

/** 安全 offsetToSpan：溢出时按 permitMeterModulus 取模，避免 MeterException。 */
function safeOffsetToSpan(ms: MeterSequence, qLenPos: number | Fraction): [number | Fraction, number | Fraction] {
  try {
    return ms.offsetToSpan(qLenPos)
  } catch {
    return ms.offsetToSpan(qLenPos, true)
  }
}

function num(x: number | Fraction): number {
  return x instanceof Fraction ? x.toNumber() : x
}
function eqNum(a: number | Fraction, b: number | Fraction): boolean {
  if (a instanceof Fraction || b instanceof Fraction) {
    return Fraction.from(num(a)).equals(num(b))
  }
  return a === b
}
function lessNum(a: number | Fraction, b: number | Fraction): boolean {
  if (a instanceof Fraction || b instanceof Fraction) {
    return Fraction.from(num(a)).lessThan(num(b))
  }
  return a < b
}

