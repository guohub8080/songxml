import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { SongXmlDebug } from '@engine/debug'
import { el } from '@engine/musicxml/renderToXml'
import { Spanner, type I_SpannerConfig } from '@engine/spanner/Spanner'
import type { SongXmlObject } from '@engine/base'
import { Duration } from '@engine/duration/Duration'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

/**
 * 连线。
 *
 * 用法：
 * - `new Slur([note1, note2])` 或 `new Slur(note1, note2)`
 *
 * MusicXML：起始音 `<slur type="start"/>`，结束音 `<slur type="stop"/>`。
 */
export class Slur extends Spanner {
  static className = 'Slur'
  //  spanner.Slur.lineType（默认 None）；初始化以使 hasattr 行为一致
  lineType: 'solid' | 'dashed' | 'dotted' | 'none' | undefined = undefined

  constructor(
    spannedElements?: unknown,
    config: I_SpannerConfig = {},
  ) {
    super(spannedElements as never, config)
  }

  override toStartElement(): ReactElement {
    const attrs: Record<string, unknown> = { number: this.idLocal, type: 'start' }
    if (isDefined(this.placement)) attrs.placement = this.placement
    return el('slur', attrs)
  }

  override toStopElement(): ReactElement {
    const attrs: Record<string, unknown> = { number: this.idLocal, type: 'stop' }
    if (isDefined(this.placement)) attrs.placement = this.placement
    return el('slur', attrs)
  }
}

/**
 * 反复括号。
 *
 * 标记反复段落（如第 1、2 房子）。
 * MusicXML：`<ending number="1" type="start">` ... `<ending type="stop">`。
 */
export class RepeatBracket extends Spanner {
  static className = 'RepeatBracket'
  number: number | string = 1
  numberRange: string | undefined

  constructor(
    spannedElements?: unknown,
    config: { number?: number | string } = {},
  ) {
    super(spannedElements as never)
    if (isDefined(config.number)) this.number = config.number
  }

  override toStartElement(): ReactElement {
    return el('ending', { number: String(this.number), type: 'start' })
  }

  override toStopElement(): ReactElement {
    return el('ending', { number: String(this.number), type: 'stop' })
  }
}

/** 八度移位类型。 */
export type T_OttavaType = '8va' | '8vb' | '15ma' | '15mb'

/**
 * 八度移位。
 *
 * MusicXML：`<octave-shift type="up|down" size="8|15">`。
 */
export class Ottava extends Spanner {
  static className = 'Ottava'
  type: T_OttavaType = '8va'
  transposing = true

  constructor(
    ottavaType: T_OttavaType = '8va',
    spannedElements?: unknown,
  ) {
    super(spannedElements as never, { placement: 'above' })
    this.type = ottavaType
  }

  /**
   * MusicXML direction（与 songxml type 反向）。
   * songxml '8va'/'15ma'（上移）→ MusicXML type="down"（音高下移 engrave）
   * songxml '8vb'/'15mb'（下移）→ MusicXML type="up"。
   *
   */
  private get mxDirection(): 'up' | 'down' {
    return this.type.endsWith('a') ? 'down' : 'up'
  }

  /** 移位大小：8 或 15。 */
  private get size(): number {
    return this.type.startsWith('15') ? 15 : 8
  }

  override toStartElement(): ReactElement {
    return el('direction', { placement: this.placement },
      el('direction-type', undefined,
        el('octave-shift', { number: this.idLocal, size: this.size, type: this.mxDirection }),
      ),
    )
  }

  override toStopElement(): ReactElement {
    return el('direction', { placement: this.placement },
      el('direction-type', undefined,
        el('octave-shift', { number: this.idLocal, size: this.size, type: 'stop' }),
      ),
    )
  }

  // ---- 移位计算----
  // 期望值 实测（dev_temp/ref_ottava2
  //   8va→magnitude=8/dir=up/semitones=12, 8vb→8/down/-12, 15ma→15/up/24, 15mb→15/down/-24

  /** 移位跨度：8 / 15 / 22。 */
  shiftMagnitude(): number {
    if (this.type.startsWith('8')) return 8
    if (this.type.startsWith('15')) return 15
    if (this.type.startsWith('22')) return 22
    throw new Error(`Cannot get shift magnitude from ${this.type}`)
  }

  /** 移位方向：'a' 结尾（8va/15ma）→ up，'b' 结尾（8vb/15mb）→ down。 */
  shiftDirection(reverse = false): 'up' | 'down' {
    if (this.type.endsWith('a')) return reverse ? 'down' : 'up'
    // 'b' 结尾
    return reverse ? 'up' : 'down'
  }

  /**
   * 移位等价半音数.semitones）。
   * 8va→+12, 8vb→-12, 15ma→+24, 15mb→-24, 22ma→+36, 22mb→-36。
   * 注： 返回 interval.Interval 对象，本实现无 Interval 类，返回 semitones。
   */
  interval(reverse = false): number {
    const sign = this.shiftDirection(reverse) === 'down' ? -1 : 1
    // magnitude 8 → 12 半音（八度），15 → 24（两个八度），22 → 36（三个八度）
    const octaves = this.shiftMagnitude() === 8 ? 1 : this.shiftMagnitude() === 15 ? 2 : 3
    return sign * octaves * 12
  }

  /**
   * 把被跨越的音符移到实际音高并置 transposing=false。
   * 例：Ottava('8va') spanned [D#4, E#4] → performTransposition 后 n1=D#5。
   *
   * 同时支持 Note（单个 pitch）与 Chord（pitches 数组）。
   */
  performTransposition(): void {
    if (!this.transposing) return
    this.transposing = false
    const semis = this.interval()
    this.transposeSpannedPitches(semis)
  }

  /**
   * 反向：移回记谱音高并置 transposing=true。
   */
  undoTransposition(): void {
    if (this.transposing) return
    this.transposing = true
    const semis = this.interval(true)
    this.transposeSpannedPitches(semis)
  }

  /**
   * 把所有被跨越元素的音高原地移调 semis 个半音。
   * 兼容 Note（pitch 单数）与 Chord（pitches 数组）。
   *
   * Ottava 移位总是整数个八度（±12/24/36）：
   * 只改 octave，保留 step/alter（避免 setFromPs 重新推断音名导致 G#↔A- 差异）。
   */
  private transposeSpannedPitches(semis: number): void {
    const octaveDelta = Math.round(semis / 12)
    for (const n of this.getSpannedElements()) {
      const obj = n as unknown as {
        pitches?: Array<{ octave?: number; transpose: (v: number, inPlace?: boolean) => unknown }>
        pitch?: { octave?: number; transpose: (v: number, inPlace?: boolean) => unknown }
      }
      if (isDefined(obj.pitches)) {
        for (const p of obj.pitches) {
          if (isDefined(p.octave)) {
            p.octave = p.octave + octaveDelta
          } else {
            p.transpose(semis, true)
          }
        }
      } else if (isDefined(obj.pitch)) {
        const p = obj.pitch
        if (isDefined(p.octave)) {
          p.octave = p.octave + octaveDelta
        } else {
          p.transpose(semis, true)
        }
      }
    }
  }
}

/**
 * 线条。
 *
 * MusicXML：`<bracket type="start"/>` ... `<bracket type="stop"/>`。
 */
export class Line extends Spanner {
  static className = 'Line'
  lineType: 'solid' | 'dashed' | 'dotted' | 'none' = 'solid'

  override toStartElement(): ReactElement {
    return el('bracket', { type: 'start', 'line-type': this.lineType })
  }

  override toStopElement(): ReactElement {
    return el('bracket', { type: 'stop', 'line-type': this.lineType })
  }
}

/**
 * 滑音。
 *
 * MusicXML：`<glissando type="start"/>` ... `<glissando type="stop"/>`。
 */
export class Glissando extends Spanner {
  static className = 'Glissando'
  lineType: 'wavy' | 'solid' = 'wavy'
  label: string | undefined

  override toStartElement(): ReactElement {
    // label 作为元素文本（而非属性）
    return el('glissando',
      { type: 'start', 'line-type': this.lineType, number: this.idLocal },
      this.label,
    )
  }

  override toStopElement(): ReactElement {
    return el('glissando', { type: 'stop', 'line-type': this.lineType, number: this.idLocal })
  }
}

/**
 * 多小节休止。
 *
 * MusicXML：`<multi-rest>数量</multi-rest>`。
 */
export class MultiMeasureRest extends Spanner {
  static className = 'MultiMeasureRest'
  numRests = 1

  override toElement(): ReactElement {
    return el('multi-rest', undefined, String(this.numRests))
  }
}

/**
 * 力度渐变基类。
 * Crescendo/Diminuendo 的父类。
 */
export class DynamicWedge extends Spanner {
  static className = 'DynamicWedge'
  type: 'crescendo' | 'diminuendo' | undefined
  spread = 15
  niente = false

  constructor(spannedElements?: unknown) {
    super(spannedElements as never, { placement: 'below' })
  }
}

/**
 * 渐强。
 * MusicXML：起始 `<direction><direction-type><wedge type="crescendo" spread="0"/></direction-type></direction>`
 *           结束 `<direction><direction-type><wedge type="stop"/></direction-type></direction>`
 */
export class Crescendo extends DynamicWedge {
  static className = 'Crescendo'
  override type: 'crescendo' | 'diminuendo' | undefined = 'crescendo'

  override toStartElement(): ReactElement {
    return el('direction', { placement: this.placement },
      el('direction-type', undefined,
        el('wedge', { type: 'crescendo', spread: 0, number: this.idLocal }),
      ),
    )
  }

  override toStopElement(): ReactElement {
    return el('direction', { placement: this.placement },
      el('direction-type', undefined,
        el('wedge', { type: 'stop', spread: this.spread, number: this.idLocal }),
      ),
    )
  }
}

/**
 * 渐弱。
 * MusicXML：起始 `<wedge type="diminuendo" spread="15"/>`，结束 `<wedge type="stop" spread="0"/>`。
 */
export class Diminuendo extends DynamicWedge {
  static className = 'Diminuendo'
  override type: 'crescendo' | 'diminuendo' | undefined = 'diminuendo'

  override toStartElement(): ReactElement {
    return el('direction', { placement: this.placement },
      el('direction-type', undefined,
        el('wedge', { type: 'diminuendo', spread: this.spread, number: this.idLocal }),
      ),
    )
  }

  override toStopElement(): ReactElement {
    // diminuendo stop 端收拢到 0
    return el('direction', { placement: this.placement },
      el('direction-type', undefined,
        el('wedge', { type: 'stop', spread: 0, number: this.idLocal }),
      ),
    )
  }
}

// ============================================================================
// SpannerBundle
// ============================================================================

import isArray from 'lodash/isArray'
import isString from 'lodash/isString'

/** 待分配的 spannedElement 关联引用。 */
export interface I_PendingAssignmentRef {
  spanner: Spanner
  /** 期望匹配的元素类名（如 'Note'、'GeneralNote'）。 */
  className: string
  /** 期望匹配的 score offset（可选*/
  offsetInScore: number | undefined
}

/**
 * Spanner 容器。
 *
 * 管理一个 Stream 内所有 Spanner 的集合。
 * 提供按 class/idLocal/锚点元素的查询。
 */
export class SpannerBundle {
  static className = 'SpannerBundle'
  /** 所有 Spanner 列表。 */
  spannerList: Spanner[] = []
  /** 待分配的 spannedElement 关联。 */
  private pendingAssignments: I_PendingAssignmentRef[] = []

  constructor(spanners: Spanner[] = []) {
    this.spannerList = spanners
  }

  /** 追加 Spanner。 */
  append(spanner: Spanner): void {
    this.spannerList.push(spanner)
  }

  /** 移除 Spanner。 */
  remove(spanner: Spanner): void {
    const idx = this.spannerList.indexOf(spanner)
    if (idx >= 0) this.spannerList.splice(idx, 1)
  }

  /**
   * 获取所有 idLocal。
   */
  getSpannerStorageIds(className?: string): Set<string> {
    const ids = new Set<string>()
    for (const sp of this.spannerList) {
      if (isDefined(className) && !sp.classes.includes(className)) continue
      if (isDefined(sp.idLocal)) ids.add(sp.idLocal)
    }
    return ids
  }

  /**
   * 按 idLocal 查找。
   */
  getByIdLocal(idLocal: string, className?: string): Spanner[] {
    return this.spannerList.filter(sp =>
      sp.idLocal === idLocal &&
      (isNil(className) || sp.classes.includes(className))
    )
  }

  /**
   * 按完成状态查找。
   * 按 `sp.completeStatus` 精确匹配（导入配对时 stop 端置 true）。
   */
  getByCompleteStatus(completeStatus: boolean): Spanner[] {
    return this.spannerList.filter(sp => sp.completeStatus === completeStatus)
  }

  /**
   * 按锚点元素查找。
   */
  getBySpannedElement(element: SongXmlObject): Spanner[] {
    return this.spannerList.filter(sp => sp.hasSpannedElement(element))
  }

  /**
   * 替换锚点元素。
   */
  replaceSpannedElement(old: SongXmlObject, replacement: SongXmlObject): void {
    for (const sp of this.spannerList) {
      sp.replaceSpannedElement(old, replacement)
    }
  }

  /**
   * 按类查找。
   */
  getByClass(className: string): Spanner[] {
    return this.spannerList.filter(sp => sp.classes.includes(className))
  }

  /**
   * 按类设置 idLocal。
   */
  setIdLocalByClass(className: string): void {
    const byClass = this.getByClass(className)
    const usedIds = this.getSpannerStorageIds(className)
    let counter = 1
    for (const sp of byClass) {
      while (usedIds.has(String(counter))) counter++
      sp.idLocal = String(counter)
      usedIds.add(String(counter))
      counter++
    }
  }

  /**
   * 设置所有 Spanner 的 idLocal。
   * 每个不同的首个类名只分配一次（避免重复调用导致 counter 递增）。
   */
  setIdLocals(): void {
    // 插桩：对照 Python 的 spanner 分配
    for (const sp of this.spannerList) {
    }
    // Crescendo / Diminuendo 共享同一编号空间（按 DynamicWedge 分组）。
    // 对每个 spanner，取第一个非 skip 的类名作为分组键。
    const skipClasses = new Set(['Crescendo', 'Diminuendo'])
    const classes = new Set<string>()
    for (const sp of this.spannerList) {
      for (const cls of sp.classes) {
        if (!skipClasses.has(cls)) {
          classes.add(cls)
          break
        }
      }
    }
    for (const cls of classes) {
      this.setIdLocalByClass(cls)
    }
  }

  /**
   * 按类、idLocal 和完成状态查找 Spanner。
   * 三参数链式：getByClass → getByIdLocal → getByCompleteStatus。
   */
  getByClassIdLocalComplete(className: string, idLocal: string, completeStatus: boolean): Spanner | undefined {
    return this.spannerList.filter(sp =>
      sp.classes.includes(className) &&
      sp.idLocal === idLocal &&
      sp.completeStatus === completeStatus,
    )[0]
  }

  /**
   * 设置待分配的锚点关联。
   *
   * 登记 spanner 在等待一个 className 类型的元素到达。
   * 之后 `freePendingSpannedElementAssignment(candidate)` 会按 className（+ offset）匹配
   * 命中则 insertFirstSpannedElement 插到 spanner 最前。
   */
  setPendingSpannedElementAssignment(spanner: Spanner, className: string, offsetInScore?: number): I_PendingAssignmentRef {
    const ref: I_PendingAssignmentRef = { spanner, className, offsetInScore }
    this.pendingAssignments.push(ref)
    return ref
  }

  /**
   * 释放待分配。
   *
   * FIFO：遍历 pending，第一个 className 匹配 candidate 的 classSet（且 offset 匹配）
   * 调 insertFirstSpannedElement 把 candidate 插到 spanner 最前，并移除该 pending。
   */
  freePendingSpannedElementAssignment(candidate: SongXmlObject, offsetInScore?: number): void {
    if (this.pendingAssignments.length === 0) return
    const candidateClassSet = candidate.classSet
    for (let i = 0; i < this.pendingAssignments.length; i++) {
      const ref = this.pendingAssignments[i]
      if (candidateClassSet.has(ref.className)) {
        if (offsetInScore === undefined || offsetInScore === ref.offsetInScore) {
          ref.spanner.insertFirstSpannedElement(candidate)
          this.pendingAssignments.splice(i, 1)
          return
        }
      }
    }
  }

  /**
   * 弹出所有待分配。
   *
   * 返回未匹配的 pending 列表（解析结束后调用）。
   * 调用方可据此创建 SpannerAnchor 补位。
   */
  popPendingSpannedElementAssignments(): I_PendingAssignmentRef[] {
    const output = this.pendingAssignments
    this.pendingAssignments = []
    return output
  }
}

// ============================================================================
// Glissando/MultiMeasureRest 方法补全
// ============================================================================

/**
 * Glissando slideType getter/setter。
 */
Object.defineProperty(Glissando.prototype, 'slideType', {
  get: function() { return defaultTo((this as unknown as { _slideType?: string })._slideType, 'chromatic') },
  set: function(v: string) { (this as unknown as { _slideType?: string })._slideType = v },
  configurable: true,
})

/**
 * MultiMeasureRest numRests getter。
 */
Object.defineProperty(MultiMeasureRest.prototype, 'numRests', {
  get: function(): number {
    return defaultTo((this as unknown as { _numRests?: number })._numRests, 1)
  },
  set: function(v: number) {
    ;(this as unknown as { _numRests?: number })._numRests = v
    // 同步 duration（numRests × 4 拍
    // Spanner 基类默认不初始化 _duration，故此处 lazy 创建，避免 undefined 崩溃。
    const self = this as unknown as { _duration?: Duration }
    self._duration = new Duration(v * 4)
  },
  configurable: true,
})
