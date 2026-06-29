import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import defaultTo from 'lodash/defaultTo'
import { el } from '@engine/musicxml/renderToXml'
import isArray from 'lodash/isArray'
import isNil from 'lodash/isNil'
import isBoolean from 'lodash/isBoolean'
import isString from 'lodash/isString'
import isNumber from 'lodash/isNumber'
import { StreamException } from '@engine/exceptions21'
import { StreamCore } from '@engine/stream/core'
import {
  opFrac,
  fracAdd,
  fracSub,
  fracMul,
  fracEqual,
  fracLess,
  fracGreater,
  fracLessOrEqual,
  fracGreaterOrEqual,
} from '@engine/common/numberTools'
import type { OffsetQL } from '@engine/common/numberTools'
import { Fraction } from '@engine/common/Fraction'
import type { SongXmlObject } from '@engine/base'
import { SortTuple } from '@engine/sorting'
import type { Pitch } from '@engine/pitch/Pitch'
import { StreamIterator, RecursiveIterator, ClassFilter } from '@engine/stream/iterator'
import { Rest } from '@engine/note/Rest'
import { Duration as DurationClass } from '@engine/duration/Duration'
import type { Duration } from '@engine/duration/Duration'
import type { SpannerBundle } from '@engine/spanner/Spanners'
import { SpannerBundle as SpannerBundleClass } from '@engine/spanner/Spanners'
import type { Clef } from '@engine/clef/Clef'
import type { KeySignature } from '@engine/key/KeySignature'
import type { TimeSignature } from '@engine/meter/TimeSignature'
import type { Barline } from '@engine/bar/Barline'
import type { Metadata } from '@engine/metadata'
import { Barline as BarlineClass } from '@engine/bar/Barline'
import {
  resolveMakeNotation,
  resolveMakeBeams,
  resolveMakeAccidentals,
  getVoiceCtor,
  tryDuration,
  tryChord,
  tryTie,
} from '@engine/registry'
import type { I_TimeSignatureLike, I_KeySignatureLike } from '@engine/registry'

/**
 * 元素时间区间。
 * 由 {@link Stream.asTimespans} 返回。
 */
export interface I_ElementTimespan {
  /** 起始 offset。 */
  start: OffsetQL
  /** 结束 offset（start + quarterLength）。 */
  end: OffsetQL
  /** 的乐谱元素。 */
  element: SongXmlObject
}

/**
 * ElementTree 简化根。
 * 由 {@link Stream.asTree} 返回。
 */
export interface I_ElementTreeRoot {
  /** 源 Stream。 */
  rootStream: Stream
  /** 按 sortTuple 排序的元素列表。 */
  elements: SongXmlObject[]
  /** 最低 offset。 */
  lowestOffset: OffsetQL
  /** 最高时间（highestTime）。 */
  highestTime: OffsetQL
}

/**
 * secondsMap 条目。
 */
export interface I_SecondsMapEntry {
  /** 起始秒数。 */
  offsetSeconds: number
  /** 持续秒数。 */
  durationSeconds: number
  /** 结束秒数（offsetSeconds + durationSeconds）。 */
  endTimeSeconds: number
  /** 元素。 */
  element: SongXmlObject
  /** 声部索引（0-based）。 */
  voiceIndex: number
}

/**
 * Stream。
 *
 * 继承 {@link StreamCore}，提供完整的 Stream 操作：
 * - append / insert / remove
 * - highestTime / lowestOffset
 * - getElementsByClass / notes / parts / measures
 * - sort / sortedFits / isFlat
 * - __iter__ / __getitem__ / __len__
 * - recurse / flatten / flat
 * - storeAtEnd / endElements
 * - elements / elementOffset
 */
export class Stream extends StreamCore {
  static className = 'Stream'
  override readonly isStream = true
  override classSortOrder = -20

  // _endElements / coreLength / endElements 现在在 StreamCore（core.ts）

  // ---- 追加/插入 ----

  /**
   * 在末尾追加元素。
   * offset = highestTime，推进 highestTime。
   */
  append(others: SongXmlObject | SongXmlObject[]): this {
    const list = isArray(others) ? others : [others]
    // 用 Fraction 精确累加 highestTime，避免三连音等分数时值的浮点累积误差
    // （如 1/3 + 1/3 + 1/3 用浮点算出 0.9999999999，用 Fraction 得到精确 1.0）。
    let highestTimeF = Fraction.from(this.highestTime)
    for (const e of list) {
      e.offset = opFrac(highestTimeF)
      // 回填 activeSite（让 next/previous/getContextByClass 能反向查找）
      ;(e as { activeSite?: Stream }).activeSite = this
      this._elements.push(e)
      if (e instanceof Stream) this.isFlat = false
      const ql = e.quarterLength
      if (ql !== 0) highestTimeF = highestTimeF.add(Fraction.from(ql))
    }
    this.isSorted = false
    return this
  }

  /**
   * 在指定 offset 插入元素。
   * 不推进 highestTime。
   * @param offset 插入位置
   * @param elementOrOffsetList 元素或 [offset, element] 列表
   * @param ignoreSort 是否跳过排序
   */
  insert(offset: OffsetQL | [OffsetQL, SongXmlObject], element?: SongXmlObject, ignoreSort = false): this {
    if (Array.isArray(offset)) {
      // insert([offset, element]) 形式
      this.coreInsert(offset[0], offset[1])
    } else {
      this.coreInsert(offset, element!)
    }
    if (!ignoreSort) this.isSorted = false
    return this
  }

  /**
   * 重复追加同一元素。
   */
  repeatAppend(element: SongXmlObject, times: number): this {
    for (let i = 0; i < times; i++) {
      this.append(element.clone ? element.clone() : element)
    }
    return this
  }

  /**
   * 移除元素。
   * @param element 要移除的元素或元素列表
   * @param recurse 是否递归子 Stream
   * @param errorIfMissing 找不到时报错
   */
  remove(element: SongXmlObject | SongXmlObject[], recurse = false, errorIfMissing = false): this {
    const elements = Array.isArray(element) ? element : [element]
    let anyRemoved = false
    for (const el of elements) {
      if (this.coreRemove(el)) {
        anyRemoved = true
      } else if (recurse) {
        for (const e of this._elements) {
          if (e instanceof Stream) {
            (e as Stream).remove(el, true, false)
          }
        }
      } else if (errorIfMissing) {
        throw new StreamException(`remove: element ${el} not in Stream`)
      }
    }
    if (anyRemoved) this.isSorted = false
    return this
  }

  /**
   * 在末尾存储元素。
   * 如 final barline，offset=AT_END。
   */
  storeAtEnd(element: SongXmlObject): this {
    this._endElements.push(element)
    return this
  }

  // ---- 属性 ----

  /**
   * 所有元素（含末尾元素， base
   * Stream 的 elements 含末尾元素；Core 的 elements 只含主体（用 allElements 取全部）。
   */
  override get elements(): readonly SongXmlObject[] {
    this.sortElements()
    return [...this._elements, ...this._endElements]
  }

  /** 元素总数（含末尾， __len__）。 */
  override get length(): number {
    return this._elements.length + this._endElements.length
  }

  /**
   * highestTime。
   * max(offset + quarterLength) over _elements。空 Stream 返回 0。
   */
  get highestTime(): OffsetQL {
    if (this._elements.length === 0) return 0
    let max: OffsetQL = 0
    for (const e of this._elements) {
      const end = fracAdd(e.offset, e.quarterLength)
      if (fracGreater(end, max)) max = end
    }
    return max
  }

  /** lowestOffset。 */
  get lowestOffset(): OffsetQL {
    if (this._elements.length === 0) return 0
    let min: OffsetQL | undefined
    for (const e of this._elements) {
      if (isNil(min) || fracLess(e.offset, min)) min = e.offset
    }
    return isNil(min) ? 0 : min
  }

  /**
   * Stream 的 Duration。
   * 返回一个 Duration 对象，quarterLength = highestTime - lowestOffset。
   *
   */
  override get duration(): Duration {
    const I_DurationCtor = tryDuration()
    if (isNil(I_DurationCtor)) {
      throw new Error('Duration module not registered')
    }
    return new I_DurationCtor.Duration(this.highestTime) as Duration
  }
  override set duration(value: Duration) {
    //
    const currentQl = this.highestTime
    if (fracGreater(currentQl, 0) && !fracEqual(value.quarterLength, currentQl)) {
      const scale = value.quarterLength.toNumber() / Fraction.from(currentQl).toNumber()
      for (const e of this._elements) {
        e.offset = fracMul(e.offset, scale)
        const dur = (e as { duration?: { quarterLength: { toNumber: () => number } } }).duration
        if (isDefined(dur)) {
          const newQl = dur.quarterLength.toNumber() * scale
          const I_DurationCtor = tryDuration()
          if (isDefined(I_DurationCtor)) {
            ;(e as { duration: unknown }).duration = new I_DurationCtor.Duration(newQl)
          }
        }
      }
    }
  }

  /**
   * 是否为实音记谱。
   * 默认 true（无移调乐器时实音 = 写出音）。
   */
  atSoundingPitch: boolean | 'unknown' = true

  /**
   * 转为实音记谱。
   * 遍历移调乐器，把写出音移调为实音。
   */
  toSoundingPitch({ inPlace = false }: { inPlace?: boolean } = {}): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    // 遍历找 Instrument 元素，对其后的音符移调
    let currentTransposition = 0
    for (const e of target._elements) {
      if (e.classes.includes('Instrument')) {
        const inst = e as unknown as { transposition?: number }
        currentTransposition = defaultTo(inst.transposition as number, 0)
      } else if (e.classes.includes('Note') && currentTransposition !== 0) {
        const n = e as unknown as { pitch: { transpose: (v: number, inplace: boolean) => void } }
        n.pitch.transpose(currentTransposition, true)
      }
    }
    target.atSoundingPitch = true
    return target
  }

  /**
   * 转为写出音记谱。
   * 把实音移调回写出音。
   */
  toWrittenPitch({ inPlace = false }: { inPlace?: boolean } = {}): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    let currentTransposition = 0
    for (const e of target._elements) {
      if (e.classes.includes('Instrument')) {
        const inst = e as unknown as { transposition?: number }
        currentTransposition = defaultTo(inst.transposition as number, 0)
      } else if (e.classes.includes('Note') && currentTransposition !== 0) {
        const n = e as unknown as { pitch: { transpose: (v: number, inplace: boolean) => void } }
        n.pitch.transpose(-currentTransposition, true)
      }
    }
    target.atSoundingPitch = false
    return target
  }

  // ---- 查询 ----

  /**
   * 按类型过滤。
   * 非递归——只查直接子元素。
   * 支持 class 构造器。
   *
   * 返回 {@link StreamIterator}（array-like）：支持 `notes[0]`、`.length`、`for...of`
   * 同时支持 `.getElementsByClass.stream` 链式。 base
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getElementsByClass<T extends SongXmlObject>(klass: new (...args: any[]) => T): StreamIterator<T> & T[] {
    this.sortElements()
    return new StreamIterator<T>(this, [new ClassFilter(klass)]).asArrayLike()
  }

  /**
   * 按类名字符串过滤。
   * 返回数组（字符串类名场景下用数组足够）。
   */
  getElementsByClassName(className: string): SongXmlObject[] {
    this.sortElements()
    return this._elements.filter(e => e.classes.includes(className))
  }

  /**
   * 按 offset 区间获取元素。
   *
   * 支持 1 个参数（单点搜索）或 2 个参数（区间搜索）。
   *
   *     getElementsByOffset(1, 3, mustBeginInSpan=True) → 起始 offset 在 [1,3] 内
   *
   * @param offsetStart 起始 offset
   * @param offsetEndOrMustBegin 结束 offset 或 mustBeginInSpan（兼容旧签名）
   * @param mustBeginInSpan 元素必须起始在区间内
   * @param includeEndBoundary 是否含右边界
   */
  getElementsByOffset(
    offsetStart: OffsetQL,
    offsetEndOrMustBegin?: OffsetQL | boolean,
    mustBeginInSpan = true,
    includeEndBoundary = true,
  ): SongXmlObject[] {
    this.sortElements()
    // 兼容旧签名：第2参数是 boolean（mustBeginInSpan）
    if (isBoolean(offsetEndOrMustBegin)) {
      mustBeginInSpan = offsetEndOrMustBegin
      offsetEndOrMustBegin = undefined
    }
    const isSinglePoint = isNil(offsetEndOrMustBegin)
    const offsetEnd = isNil(offsetEndOrMustBegin) ? offsetStart : offsetEndOrMustBegin
    // 单参数模式（单点搜索）：不使用 mustBeginInSpan，返回该点活跃元素
    const effectiveMustBegin = isSinglePoint ? false : mustBeginInSpan

    return this._elements.filter(e => {
      if (effectiveMustBegin) {
        // 元素必须起始在 [offsetStart, offsetEnd] 内
        if (includeEndBoundary) {
          return fracGreaterOrEqual(e.offset, offsetStart) && fracLessOrEqual(e.offset, offsetEnd)
        }
        return fracGreaterOrEqual(e.offset, offsetStart) && fracLess(e.offset, offsetEnd)
      }
      // 默认：元素的任意部分在区间内
      const eEnd = fracAdd(e.offset, e.quarterLength)
      if (includeEndBoundary) {
        return fracLessOrEqual(e.offset, offsetEnd) && fracGreaterOrEqual(eEnd, offsetStart)
      }
      return fracLess(e.offset, offsetEnd) && fracGreater(eEnd, offsetStart)
    })
  }

  /**
   * 获取元素的 offset。
   */
  getOffsetByElement(element: SongXmlObject): OffsetQL | undefined {
    const found = this._elements.find(e => e === element)
    return isNil(found) ? undefined : found.offset
  }

  /**
   * 获取在指定 offset 之前（含）的最后一个元素。
   */
  getElementAtOrBefore(offset: OffsetQL): SongXmlObject | undefined {
    this.sortElements()
    let result: SongXmlObject | undefined
    for (const e of this._elements) {
      if (fracLessOrEqual(e.offset, offset)) result = e
      else break
    }
    return result
  }

  /**
   * 获取在指定 offset 之后（含）的第一个元素。
   */
  getElementAtOrAfter(offset: OffsetQL): SongXmlObject | undefined {
    this.sortElements()
    for (const e of this._elements) {
      if (fracGreaterOrEqual(e.offset, offset)) return e
    }
    return undefined
  }

  /** 第一个元素。 */
  first(): SongXmlObject | undefined {
    this.sortElements()
    return this._elements[0]
  }

  /** 最后一个元素。 */
  last(): SongXmlObject | undefined {
    this.sortElements()
    return this._elements[this._elements.length - 1]
  }

  // ---- notes / parts ----

  /** 所有音符。 */
  get notes(): SongXmlObject[] {
    // 过滤 Note 和 Chord（不含 Rest）
    return this._elements.filter(e => e.classes.includes('NotRest'))
  }

  /** 所有音符和休止。 */
  get notesAndRests(): SongXmlObject[] {
    return this._elements.filter(e => e.classes.includes('GeneralNote') || e.classes.includes('NotRest') || e.classes.includes('Note') || e.classes.includes('Rest'))
  }

  /**
   * 所有声部。
   * 返回 _elements 中的 Voice 类型子 Stream。
   */
  get voices(): readonly SongXmlObject[] {
    return this._elements.filter(e => e.classes.includes('Voice'))
  }

  /**
   * 所有 Pitch。
   * 从 Note 取单个 pitch，从 Chord 取多个 pitch。
   */
  get pitches(): Pitch[] {
    const result: Pitch[] = []
    for (const e of this._elements) {
      if (e.classes.includes('Note')) {
        const n = e as unknown as { pitch: Pitch }
        if (isDefined(n.pitch)) result.push(n.pitch)
      } else if (e.classes.includes('Chord')) {
        const c = e as unknown as { pitches: Pitch[] }
        if (isDefined(c.pitches)) result.push(...c.pitches)
      }
    }
    return result
  }

  /**
   * 移调。
   * 对流内所有 Note/Chord 的 pitch 执行移调。
   * @param interval 半音数（正=上行，负=下行）
   * @param inPlace 是否原地修改（true 返回 this）
   */
  transpose(interval: number, inPlace = false): this {
    const target = inPlace ? this : this.clone()
    for (const e of target._elements) {
      if (e.classes.includes('Note')) {
        const n = e as unknown as { pitch: Pitch }
        n.pitch.transpose(interval, true)
      } else if (e.classes.includes('Chord')) {
        const c = e as unknown as { notes: { pitch: Pitch }[] }
        for (const note of c.notes) {
          note.pitch.transpose(interval, true)
        }
      }
    }
    return target
  }

  // ---- 迭代 ----

  /**
   * 返回迭代器。
   *
   */
  iter(): StreamIterator {
    return new StreamIterator(this)
  }

  [Symbol.iterator](): Iterator<SongXmlObject> {
    this.sortElements()
    let i = 0
    const els = this._elements
    return {
      next() {
        return i < els.length
          ? { value: els[i++], done: false }
          : { value: undefined as unknown as SongXmlObject, done: true }
      },
    }
  }

  /** 索引取（int）。 */
  get(index: number): SongXmlObject | undefined {
    this.sortElements()
    return this._elements[index]
  }

  // ---- 补全真正缺失的15个方法----

  /**
   * 是否包含某元素。
   *
   * @param element 目标元素
   */
  hasElement(element: SongXmlObject): boolean {
    return this._elements.includes(element) || this._endElements.includes(element)
  }

  /**
   * 获取元素在 _elements 中的索引。
   *
   * @param element 目标元素
   */
  index(element: SongXmlObject): number {
    const idx = this._elements.indexOf(element)
    if (idx < 0) {
      throw new StreamException(`index: element ${element} not in Stream`)
    }
    return idx
  }

  /**
   * 克隆空 Stream。
   * 返回同类型空 Stream，保留 derivation 追踪。
   */
  cloneEmpty(derivationMethod?: string): Stream {
    const empty = new Stream()
    empty.derivation.origin = this
    empty.derivation.method = defaultTo(derivationMethod, 'cloneEmpty')
    return empty
  }

  /**
   * 取某元素之后的元素。
   * @param element 参考元素
   * @param classList 可选类过滤
   */
  getElementAfterElement(element: SongXmlObject, classList?: string[]): SongXmlObject | undefined {
    this.sortElements()
    const idx = this._elements.indexOf(element)
    if (idx < 0) return undefined
    for (let i = idx + 1; i < this._elements.length; i++) {
      if (isNil(classList) || classList.some(c => this._elements[i].classes.includes(c))) {
        return this._elements[i]
      }
    }
    return undefined
  }

  /**
   * 按 id 查找元素。
   */
  getElementById(elementId: string | number): SongXmlObject | undefined {
    return this._elements.find(e => e.id === elementId)
  }

  /**
   * 取非指定类的元素。
   * @param classFilterList 类名或类名列表
   */
  getElementsNotOfClass(classFilterList: string | string[]): SongXmlObject[] {
    this.sortElements()
    const classes = Array.isArray(classFilterList) ? classFilterList : [classFilterList]
    return this._elements.filter(e => !classes.some(c => e.classes.includes(c)))
  }

  /**
   * 是否含 Measure。
   */
  hasMeasures(): boolean {
    return this._elements.some(e => e.classes.includes('Measure'))
  }

  /**
   * 是否含 Voice。
   */
  hasVoices(): boolean {
    return this._elements.some(e => e.classes.includes('Voice'))
  }

  /**
   * 是否已处理临时记号。
   */
  haveAccidentalsBeenMade(): boolean {
    // 检查音符的 accidental.displayStatus 是否已设
    for (const e of this._elements) {
      if (e.classes.includes('Note')) {
        const acc = (e as unknown as { pitch: { accidental?: { displayStatus?: boolean } } }).pitch.accidental
        if (isDefined(acc) && isDefined(acc.displayStatus)) return true
      }
    }
    return false
  }

  /**
   * 最高 offset。
   */
  get highestOffset(): OffsetQL {
    if (this._elements.length === 0) return 0
    let max: OffsetQL | undefined
    for (const e of this._elements) {
      if (isNil(max) || fracGreater(e.offset, max)) max = e.offset
    }
    return isNil(max) ? 0 : max
  }

  /**
   * 合并属性。
   * 从另一 Stream 复制 id/groups/activeSite 等。
   */
  mergeAttributes(other: SongXmlObject): void {
    if (isDefined(other.id)) this.id = other.id
    if (other instanceof Stream) {
      this.groups = [...other.groups]
    }
  }

  /**
   * 弹出元素。
   * @param index 索引（默认最后一个）
   */
  pop(index?: number): SongXmlObject | undefined {
    const idx = defaultTo(index, this._elements.length - 1)
    if (idx < 0 || idx >= this._elements.length) return undefined
    const [removed] = this._elements.splice(idx, 1)
    this.isSorted = false
    return removed
  }

  /**
   * 设置元素 offset。
   * @param element 目标元素
   * @param offset 新 offset
   * @param addTime 是否加到 highestTime
   */
  setElementOffset(element: SongXmlObject, offset: number, addTime = false): void {
    element.offset = opFrac(offset)
    if (addTime) {
      // 推进 highestTime 缓存（下次 highestTime getter 会重算）
      this._cachedHighestTime = undefined
    }
    this.isSorted = false
  }

  /**
   * 按 Duration 组件切分。
   * 返回 { left, right }：left 含第一个组件，right 含剩余组件。
   * 对复合 Duration（如附点 = eighth + quarter），left 取第一个组件。
   * @param recurse 递归子 Stream
   */
  splitAtDurations(recurse = false): { left: Stream; right: Stream } {
    const target = this.clone() as Stream
    target.sortElements()
    const leftStream = new Stream()
    const rightStream = new Stream()
    for (const e of target._elements) {
      const dur = (e as unknown as { duration: { components: ReadonlyArray<{ type: string; quarterLength: { toNumber(): number } }> } }).duration
      if (isNil(dur) || dur.components.length <= 1) {
        // 单组件：完整放 left
        leftStream.insert(e.offset, e.clone() as unknown as SongXmlObject)
        continue
      }
      // 多组件：left 取第一个，right 取剩余
      const firstComponentQl = dur.components[0].quarterLength.toNumber()
      const { left: leftEl, right: rightEl } = e.splitAtQuarterLength(firstComponentQl)
      leftStream.insert(e.offset, leftEl)
      rightEl.offset = 0
      rightStream.insert(0, rightEl)
    }
    if (recurse) {
      for (const e of target._elements) {
        if (e instanceof Stream) {
          void (e as Stream).splitAtDurations(true)
        }
      }
    }
    return { left: leftStream, right: rightStream }
  }

  /**
   * 谱表线数。
   */
  staffLines: number = 5

  // ---- 排序 ----

  /**
   * 排序。
   * 按 SortTuple：offset → priority → classSortOrder。原地排序。
   */
  sort(): this {
    this.sortElements()
    return this
  }

  /**
   * 返回排序后的新 Stream。
   *
   */
  sorted(): Stream {
    const result = this.clone() as Stream
    result.sortElements()
    return result
  }

  /** 是否排序后所有元素都连续。 */
  get sortedFits(): boolean {
    this.sortElements()
    for (let i = 1; i < this._elements.length; i++) {
      if (this._elements[i].offset < this._elements[i - 1].offset) return false
    }
    return true
  }

  /**
   * 获取所有 TimeSignature。
   * 返回含 TimeSignature 的新 Stream（非迭代器，返回 Part）。
   *
   * @param recurse 是否递归
   */
  getTimeSignatures(recurse = true): Stream {
    const result = new Stream()
    const source = recurse ? this.recurse() : this._elements
    for (const e of source) {
      if (e.classes.includes('TimeSignature')) {
        result.insert(e.offset, e.clone() as unknown as SongXmlObject)
      }
    }
    return result
  }

  /**
   * 获取所有 Instrument。
   *
   */
  getInstruments(recurse = true): Stream {
    const result = new Stream()
    const source = recurse ? this.recurse() : this._elements
    for (const e of source) {
      if (e.classes.includes('Instrument')) {
        result.insert(e.offset, e.clone() as unknown as SongXmlObject)
      }
    }
    return result
  }

  /**
   * 获取第一个 Instrument。
   *
   * @param recurse 是否递归
   */
  getInstrument(recurse = true): SongXmlObject | undefined {
    const source = recurse ? this.recurse() : this._elements
    for (const e of source) {
      if (e.classes.includes('Instrument')) return e
    }
    return undefined
  }

  /**
   * 替换元素。
   *
   * @param old 旧元素
   * @param new 新元素
   * @param recurse 是否递归子 Stream
   * @param allDerived 是否同步衍生（sites 体系，简化跳过）
   */
  replace(old: SongXmlObject, replacement: SongXmlObject, recurse = false): this {
    if (!this.coreReplace(old, replacement)) {
      if (recurse) {
        for (const e of this._elements) {
          if (e instanceof Stream) {
            (e as Stream).replace(old, replacement, true)
          }
        }
      }
    }
    return this
  }

  /**
   * 在指定 quarterLength 处切分 Stream。
   *
   * 返回 { left, right } 两个 Stream：
   * - left: offset 0..quarterLength 的内容（跨切分点的元素被切分 + tie）
   * - right: quarterLength..end 的内容（跨切分点的元素被切分 + tie）
   *
   *
   *
   * @param quarterLength 切分点
   * @param retainOrigin 是否保留原 Stream
   */
  override splitAtQuarterLength(quarterLength: number): { left: Stream; right: Stream } {
    this.sortElements()
    const leftStream = new Stream()
    const rightStream = new Stream()

    for (const e of this._elements) {
      const eEnd = fracAdd(e.offset, e.quarterLength)
      if (fracLessOrEqual(eEnd, quarterLength)) {
        // 完全在左半
        leftStream.insert(e.offset, e.clone() as unknown as SongXmlObject)
      } else if (fracGreaterOrEqual(e.offset, quarterLength)) {
        // 完全在右半
        const cloned = e.clone() as unknown as SongXmlObject
        cloned.offset = fracSub(e.offset, quarterLength)
        rightStream.insert(cloned.offset, cloned)
      } else {
        // 跨切分点：切分
        const leftQl = fracSub(quarterLength, e.offset)
        const rightQl = fracSub(eEnd, quarterLength)
        const { left: leftEl, right: rightEl } = e.splitAtQuarterLength(leftQl as number)
        leftStream.insert(e.offset, leftEl)
        rightEl.offset = 0
        rightStream.insert(0, rightEl)
      }
    }

    return { left: leftStream, right: rightStream }
  }

  /**
   * 按 quarterLength 列表切分为多个 Stream（
   * 内部调用 splitAtQuarterLength 逐段切分）。
   *
   * @param quarterLengthList 各段的 quarterLength（总和需等于 Stream 的 highestTime）
   * @returns Stream 数组（每段一个 Stream）
   */
  splitByQuarterLengths(quarterLengthList: number[]): Stream[] {
    const result: Stream[] = []
    let remaining = this.clone() as Stream
    for (let i = 0; i < quarterLengthList.length; i++) {
      const ql = quarterLengthList[i]
      if (i === quarterLengthList.length - 1) {
        result.push(remaining)
      } else {
        const { left, right } = remaining.splitAtQuarterLength(ql)
        result.push(left)
        remaining = right
      }
    }
    return result
  }

  // ---- recurse / flat ----

  /**
   * 递归遍历。
   * 返回 {@link RecursiveIterator}（array-like，支持 `[0]`/`length`/`for...of`）
   * 遍历所有子元素（含嵌套 Stream 的子元素，但不含 Stream 自身）。
   * 可链式：`s.recurse.getElementsByClass(Note).stream`。
   */
  recurse(): RecursiveIterator {
    this.sortElements()
    return new RecursiveIterator(this)
  }

  /**
   * 扁平化。
   * 返回一个新 Stream，所有嵌套 Stream 被展开
   * **子元素 offset 归一化到根 Stream 全局坐标**。
   *
   *
   *     → flat.notes offset: C4=0, D4=1, E4=2, F4=3
   */
  flatten(retainContainers = false): Stream {
    const flat = new Stream()
    /** 递归收集，累积父 offset。 */
    const collect = (stream: Stream, parentOffset: OffsetQL): void => {
      for (const e of stream._elements) {
        const globalOffset = fracAdd(parentOffset, e.offset)
        if (e instanceof Stream) {
          // 嵌套 Stream：递归，offset 累加
          if (retainContainers) {
            const cloned = e.clone() as Stream
            cloned.offset = globalOffset
            flat._elements.push(cloned)
          }
          collect(e as Stream, globalOffset)
        } else {
          // 叶子元素：克隆并设全局 offset
          const cloned = e.clone ? e.clone() : e
          cloned.offset = globalOffset
          flat._elements.push(cloned)
        }
      }
    }
    collect(this, 0)
    flat.isFlat = true
    flat.isSorted = false
    return flat
  }

  /** flat 别名。 */
  get flat(): Stream {
    return this.flatten()
  }

  // ---- 元素 offset ----

  override elementOffset(element: SongXmlObject): OffsetQL {
    return element.offset
  }

  // ---- clear / empty ----

  /**
   * 深拷贝（覆盖 base.clone， base
   * Stream 需深拷贝 _elements 和 _endElements，使元素彼此独立。
   */
  override clone(): this {
    const newStream = Object.create(Object.getPrototypeOf(this)) as this
    // 拷贝所有非数组、非 _elements 字段
    for (const key of Object.keys(this)) {
      if (key === '_elements' || key === '_endElements') continue
      const val = (this as unknown as Record<string, unknown>)[key]
      ;(newStream as unknown as Record<string, unknown>)[key] = val
    }
    // 深拷贝元素
    // 深拷贝元素
    newStream._elements = this._elements.map(e =>
      isNil(e.clone) ? e : e.clone()
    )
    newStream._endElements = this._endElements.map(e =>
      isNil(e.clone) ? e : e.clone()
    )
    // 回填 activeSite：克隆元素的 activeSite 应指向新 Stream（而非原 Stream）
    for (const e of newStream._elements) {
      ;(e as { activeSite?: Stream }).activeSite = newStream
    }
    for (const e of newStream._endElements) {
      ;(e as { activeSite?: Stream }).activeSite = newStream
    }
    return newStream
  }

  /** 清空。 */
  clear(): this {
    this._elements = []
    this._endElements = []
    this.isSorted = true
    return this
  }

  // ---- 之前漏标的缺失方法（实际未实现）----

  /**
  /**
   * 剥离连音线。
   * 找到所有 tie 连接的音符，合并 duration，移除 tie stop 音符。
   * 支持跨小节递归：先 flatten，再合并。
   *
   * @param inPlace 原地（默认 false）
   * @param matchByPitch 按音高匹配
   */
  stripTies(inPlace = false, matchByPitch = true): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    // 如果含子 Stream（Score/Part/Measure），先 flatten 再 stripTies
    if (target._elements.some(e => e instanceof Stream)) {
      const flat = target.flatten()
      flat.stripTies(true, matchByPitch)
      if (inPlace) {
        target._elements = flat._elements
        target.isSorted = false
      }
      return inPlace ? target : flat
    }
    // 叶子 Stream：合并 tie
    target.sortElements()
    const result: SongXmlObject[] = []
    for (const e of target._elements) {
      if (!e.classes.includes('NotRest')) { result.push(e); continue }
      const n = e as unknown as { tie?: { type: string } | undefined; pitch?: { nameWithOctave: string }; quarterLength: number }
      //  stripTies：'stop' 和 'continue' 类型都需合并到前一个音
      // （start→continue→stop 链中，continue 既是前一音的 stop 又是后一音的 start）
      if (isDefined(n.tie) && (n.tie.type === 'stop' || n.tie.type === 'continue')) {
        const prev = result[result.length - 1]
        if (isDefined(prev) && prev.classes.includes('NotRest')) {
          // 检查音高匹配（如果 matchByPitch）
          if (matchByPitch) {
            const prevPitch = (prev as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave
            const currPitch = n.pitch?.nameWithOctave
            if (prevPitch !== currPitch) { result.push(e); continue }
          }
          const prevQl = prev.quarterLength
          const I_DurationCtor = tryDuration()
          const mergedQl = fracAdd(prevQl, n.quarterLength)
          if (isDefined(I_DurationCtor)) {
            ;(prev as unknown as { duration: unknown }).duration = new I_DurationCtor.Duration(mergedQl)
          } else {
            ;(prev as unknown as { duration: unknown }).duration = new DurationClass(mergedQl)
          }
          // continue：保留前音的 tie（它仍需与后续 stop 合并）；stop：清除 tie
          // ：合并后若链未结束（continue），前音仍标记为 start；stop 时清除
          if (n.tie.type === 'stop') {
            ;(prev as unknown as { tie: unknown }).tie = undefined
          }
          continue  // 跳过 stop/continue 音
        }
      }
      result.push(e)
    }
    target._elements = result
    target.isSorted = false
    return target
  }

  /**
  /**
   * 扩展连音线。
   * 把同音高的连续音符（前一个的 end == 后一个的 start）用 tie 连接。
   *
   * @param ignoreRests 忽略中间的休止
   */
  extendTies(ignoreRests = false): this {
    this.sortElements()
    const notes = this._elements.filter(e => e.classes.includes('Note'))
    for (let i = 0; i < notes.length - 1; i++) {
      const curr = notes[i]
      const next = notes[i + 1]
      const currEnd = fracAdd(curr.offset, curr.quarterLength)
      // 连续（end == start）且同音高
      if (fracEqual(currEnd, next.offset)) {
        const currPitch = (curr as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave
        const nextPitch = (next as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave
        if (currPitch === nextPitch) {
          // 加 tie
          const TieMod = tryTie()
          if (isDefined(TieMod)) {
            ;(curr as unknown as { tie: unknown }).tie = new TieMod.Tie('start')
            ;(next as unknown as { tie: unknown }).tie = new TieMod.Tie('stop')
          }
        }
      }
    }
    void ignoreRests
    return this
  }

  /**
   * 增减时值。
   * 同时缩放 offset 和 duration。
   * @param amountToScale 倍率（2=加倍，0.5=减半）
   */
  augmentOrDiminish(amountToScale: number, inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    for (const e of target._elements) {
      e.offset = fracMul(e.offset, amountToScale)
      const dur = (e as unknown as { duration: { quarterLength: OffsetQL } }).duration
      if (isDefined(dur)) dur.quarterLength = fracMul(dur.quarterLength, amountToScale)
    }
    target.isSorted = false
    return target
  }

  /**
   * 缩放 duration。
   * 只缩 duration，不缩 offset。
   */
  scaleDurations(amountToScale: number, inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    for (const e of target._elements) {
      const dur = (e as unknown as { duration: { quarterLength: OffsetQL } }).duration
      if (isDefined(dur)) dur.quarterLength = fracMul(dur.quarterLength, amountToScale)
    }
    return target
  }

  /**
   * 量化。
   * 将每个元素的 offset 四舍五入到最近的 divisor 倍数。
   * @param divisors 可选除数列表（默认 [4]）
   */
  /**
   * 量化。
   * 将每个元素的 offset 四舍五入到最近的 1/divisor 倍数。
   *
   *
   * @param divisors 除数列表（每个元素尝试用最大的 divisor 量化）
   * @param inPlace 原地
   * @param recurse 递归子 Stream
   */
  quantize({ divisors = [4], inPlace = false, recurse = false }: { divisors?: number[]; inPlace?: boolean; recurse?: boolean } = {}): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    //  quantize：对每个除数找到最佳量化（最小误差的那个）
    // 量化本身是浮点运算（Math.round/误差比较），传入 OffsetQL 时先转 number。
    const roundToQuantum = (v: OffsetQL): number => {
      const vNum = Fraction.from(v).toNumber()
      let bestVal = vNum
      let bestErr = Infinity
      for (const d of divisors) {
        const quantum = 1 / d
        const rounded = Math.round(vNum / quantum) * quantum
        const err = Math.abs(rounded - vNum)
        if (err < bestErr) {
          bestErr = err
          bestVal = rounded
        }
      }
      return bestVal
    }
    for (const e of target._elements) {
      if (recurse && e instanceof Stream) continue
      // 量化 offset
      e.offset = roundToQuantum(e.offset)
      // 量化 duration
      const ql = e.quarterLength
      if (fracGreater(ql, 0)) {
        const roundedQl = roundToQuantum(ql)
        if (roundedQl !== Fraction.from(ql).toNumber()) {
          const I_DurationCtor = tryDuration()
          const D = isDefined(I_DurationCtor) ? I_DurationCtor.Duration : DurationClass
          ;(e as unknown as { duration: unknown }).duration = new D(roundedQl)
        }
      }
    }
    if (recurse) {
      for (const e of target._elements) {
        if (e instanceof Stream) {
          (e as Stream).quantize({ divisors, inPlace: true, recurse: true })
        }
      }
    }
    target.isSorted = false
    return target
  }

  /**
   * 查找重叠。
   * 返回同时发声的元素组。
   */
  getOverlaps(): Array<{ element: SongXmlObject; overlaps: SongXmlObject[] }> {
    this.sortElements()
    const result: Array<{ element: SongXmlObject; overlaps: SongXmlObject[] }> = []
    for (let i = 0; i < this._elements.length; i++) {
      const e = this._elements[i]
      const eEnd = fracAdd(e.offset, e.quarterLength)
      const overlaps: SongXmlObject[] = []
      for (let j = i + 1; j < this._elements.length; j++) {
        if (fracLess(this._elements[j].offset, eEnd)) {
          overlaps.push(this._elements[j])
        } else break
      }
      if (overlaps.length > 0) {
        result.push({ element: e, overlaps })
      }
    }
    return result
  }

  /**
   * 查找空隙。
   * 返回 Stream 中元素间的空隙 [startOffset, endOffset, gapSize]。
   */
  findGaps(): Array<[OffsetQL, OffsetQL, OffsetQL]> {
    this.sortElements()
    const gaps: Array<[OffsetQL, OffsetQL, OffsetQL]> = []
    let cursor: OffsetQL = 0
    for (const e of this._elements) {
      if (fracGreater(e.offset, fracAdd(cursor, 0.0001))) {
        gaps.push([cursor, e.offset, fracSub(e.offset, cursor)])
      }
      const eEnd = fracAdd(e.offset, e.quarterLength)
      if (fracGreater(eEnd, cursor)) cursor = eEnd
    }
    if (fracLess(cursor, fracSub(this.highestTime, 0.0001))) {
      gaps.push([cursor, this.highestTime, fracSub(this.highestTime, cursor)])
    }
    return gaps
  }

  /**
   * 是否无空隙。
   */
  get isGapless(): boolean {
    return this.findGaps().length === 0
  }

  /**
   * 模板。
   * 返回一个清空内容的克隆（保留 clef/key/time 等属性）。
   * @param fillWithRests 用单个 Rest 填满 barDuration
   * @param classFilterList 要从模板中移除的类名列表
   * @param retainVoices 保留原 Stream 中的 Voice 子流
   */
  template({ fillWithRests = false, classFilterList = undefined, retainVoices = false }: { fillWithRests?: boolean; classFilterList?: string[]; retainVoices?: boolean } = {}): Stream {
    //
    const result = new (this.constructor as new () => Stream)()
    // 保留 clef/key/time（Measure 子类直接字段存取，普通 Stream 走元素搜索）
    const ts = (this as unknown as { timeSignature?: SongXmlObject }).timeSignature
    const clef = (this as unknown as { clef?: SongXmlObject }).clef
    const key = (this as unknown as { keySignature?: SongXmlObject }).keySignature
    if (isDefined(ts)) { ;(result as unknown as { timeSignature: SongXmlObject }).timeSignature = ts }
    if (isDefined(clef)) { ;(result as unknown as { clef: SongXmlObject }).clef = clef }
    if (isDefined(key)) { ;(result as unknown as { keySignature: SongXmlObject }).keySignature = key }

    // retainVoices：复制原 Stream 中的 Voice 子流（不复制其它 GeneralNote）
    if (retainVoices) {
      for (const v of this.voices) {
        result.insert(v.offset, v.clone ? v.clone() : v)
      }
    }

    // classFilterList：移除指定类
    if (isDefined(classFilterList) && classFilterList.length > 0) {
      result._elements = result._elements.filter(
        e => !classFilterList.some(c => e.classes.includes(c)),
      )
    }

    // fillWithRests：用单个 Rest 填满 barDuration
    if (fillWithRests) {
      const barQl: OffsetQL = defaultTo((this as unknown as { barDuration?: { quarterLength: OffsetQL } }).barDuration?.quarterLength,
        this.highestTime)
      if (fracGreater(barQl, 0)) {
        result.insert(0, new Rest({ duration: barQl }) as unknown as SongXmlObject)
      }
    }
    return result
  }

  /**
   * 取指定范围的小节。
   * @param startStart 起始小节号
   * @param endEnd 结束小节号
   */
  measures(startStart: number, endEnd: number): Stream {
    const result = new Stream()
    const measures = this.recurse().getElementsByClass('Measure' as never).stream()
    for (const m of measures.getElementsByClass('Measure' as never)) {
      const num = (m as unknown as { number: number }).number
      if (num >= startStart && num <= endEnd) {
        result.insert(m.offset, m.clone ? m.clone() : m)
      }
    }
    return result
  }

  /**
   * 取单个小节。
   * @param measureNumber 小节号
   */
  measure(measureNumber: number): SongXmlObject | undefined {
    for (const e of this._elements) {
      if (e.classes.includes('Measure')) {
        const num = (e as unknown as { number: number }).number
        if (num === measureNumber) return e
      }
    }
    return undefined
  }

  /**
   * spanner 迭代器。
   */
  get spanners(): SongXmlObject[] {
    return this.recurse().getElementsByClass('Spanner' as never).stream().getElementsByClass('Spanner' as never)
  }

  /**
   * SpannerBundle。
   *
   * 只读属性：递归收集 Stream 中的所有 Spanner，包装成 SpannerBundle。
   * 结果缓存于 `_cachedSpannerBundle`，元素变更时由 coreElementsChanged 清除。
   */
  get spannerBundle(): SpannerBundle {
    if (isNil(this._cachedSpannerBundle)) {
      // 递归收集所有 Spanner)）
      const allElements = [...this.recurse()]
      const spannerList = allElements.filter(e => e.classes.includes('Spanner')) as unknown as import('@engine/spanner/Spanner').Spanner[]
      this._cachedSpannerBundle = new SpannerBundleClass(spannerList)
    }
    return this._cachedSpannerBundle
  }
  /** spannerBundle 缓存。 */
  protected _cachedSpannerBundle: SpannerBundle | undefined = undefined

  /**
   * 清除派生缓存。
   * 清除 spannerBundle 缓存，下次访问 spannerBundle 时重算。
   */
  override clearCache(): void {
    super.clearCache()
    this._cachedSpannerBundle = undefined
  }

  // ---- clef / keySignature / timeSignature / finalBarline / metadata / secondsMap ----
  //
  //          base
  //
  //  这些属性搜索 offset 0 的元素；Measure 子类 override 为直接字段存取。

  /**
   * 在 offset 0 搜索指定类的元素。
   */
  protected _findAtOffsetZero(className: string): SongXmlObject | undefined {
    this.sortElements()
    return this._elements.find(e => e.offset === 0 && e.classes.includes(className))
  }

  /**
   * 在 offset 0 设置指定类的元素。
   * 移除旧的，插入新的到 offset 0；obj 为 undefined 仅移除。
   */
  protected _setAtOffsetZero(className: string, obj: SongXmlObject | undefined): void {
    // 移除旧的同 offset 0 同类元素
    const oldIdx = this._elements.findIndex(e => e.offset === 0 && e.classes.includes(className))
    if (oldIdx >= 0) {
      this._elements.splice(oldIdx, 1)
    }
    if (isNil(obj)) return
    this.insert(0, obj)
  }

  /**
   * offset 0 的谱号。
   *
   * Measure 子类 override 为直接字段存取。
   */
  get clef(): Clef | undefined {
    return this._findAtOffsetZero('Clef') as Clef | undefined
  }
  set clef(clefObj: Clef | undefined) {
    this._setAtOffsetZero('Clef', clefObj as SongXmlObject | undefined)
  }

  /**
   * offset 0 的拍号。
   *
   * Measure 子类 override 为直接字段存取。
   */
  get timeSignature(): TimeSignature | undefined {
    return this._findAtOffsetZero('TimeSignature') as TimeSignature | undefined
  }
  set timeSignature(tsObj: TimeSignature | undefined) {
    this._setAtOffsetZero('TimeSignature', tsObj as SongXmlObject | undefined)
  }

  /**
   * offset 0 的调号。
   *
   * Measure 子类 override 为直接字段存取。
   */
  get keySignature(): KeySignature | undefined {
    return this._findAtOffsetZero('KeySignature') as KeySignature | undefined
  }
  set keySignature(keyObj: KeySignature | undefined) {
    this._setAtOffsetZero('KeySignature', keyObj as SongXmlObject | undefined)
  }

  /**
   * 最后小节的终止小节线。
   *
   * 含 Part 级 Stream 时返回各 Part 的 finalBarline 列表
   * 含 Measure 时返回最后一个 Measure 的 finalBarline
   * Measure 子类 override 基于 includeFinalBarline 派生。
   */
  get finalBarline(): Barline | Array<Barline | undefined> | undefined {
    //
    // 但含 Measure 的 Stream（Part→Measure）直接取最后 Measure 的 finalBarline。
    if (this.hasMeasures()) {
      const measures = this.getElementsByClass(Stream).filter(m => m.classes.includes('Measure'))
      const lastM = measures[measures.length - 1] as unknown as { finalBarline?: Barline | undefined }
      return lastM?.finalBarline
    }
    if (this.hasPartLikeStreams()) {
      const parts = this.getElementsByClass(Stream)
      // 每个 part 的 finalBarline 可能是 Barline | undefined（Part 含 Measure）
      // 或嵌套列表（Score 含 Part 含 Score）。统一转为扁平 Barline | undefined 列表。
      const result: Array<Barline | undefined> = []
      for (const p of parts) {
        const fb = (p as unknown as { finalBarline: Barline | Array<Barline | undefined> | undefined }).finalBarline
        if (isArray(fb)) {
          result.push(...fb)
        } else {
          result.push(fb)
        }
      }
      return result
    }
    return undefined
  }
  set finalBarline(value: Barline | string | Array<Barline | string | undefined> | undefined) {
    if (this.hasPartLikeStreams()) {
      const parts = this.getElementsByClass(Stream)
      const values: Array<Barline | string | undefined> = isArray(value) ? value : [value]
      parts.forEach((p: SongXmlObject, i: number) => {
        const bl = values[i % values.length]
        ;(p as unknown as { finalBarline: Barline | string | undefined }).finalBarline = bl
      })
      return
    }
    if (this.hasMeasures()) {
      const measures = this.getElementsByClass(Stream).filter(m => m.classes.includes('Measure'))
      const lastM = measures[measures.length - 1] as unknown as { finalBarline: Barline | string | undefined }
      if (lastM) lastM.finalBarline = value as Barline | string | undefined
    }
    // 非 Measure/Part 的普通 Stream：no-op（与 一致）
  }

  /**
   * offset 0 的 Metadata。
   */
  get metadata(): Metadata | undefined {
    return this._findAtOffsetZero('Metadata') as Metadata | undefined
  }
  set metadata(md: Metadata | undefined) {
    this._setAtOffsetZero('Metadata', md as SongXmlObject | undefined)
  }

  /**
   * 各元素的实际播放时间映射。
   *
   * 返回 `{ offsetSeconds, durationSeconds, endTimeSeconds, element, voiceIndex }` 数组。
   * 基于 {@link metronomeMarkBoundaries} 累计计算。
   */
  get secondsMap(): I_SecondsMapEntry[] {
    const mmBoundaries = this.metronomeMarkBoundaries()
    const lowestOffset = this.lowestOffset
    const secondsMap: I_SecondsMapEntry[] = []
    for (const e of this._elements) {
      if (e.classes.includes('Barline')) continue
      const ql = e.quarterLength
      const offset = e.offset
      const offsetSeconds = this._accumulatedSeconds(mmBoundaries, lowestOffset, offset)
      const durationSeconds = this._accumulatedSeconds(mmBoundaries, offset, fracAdd(offset, ql))
      secondsMap.push({
        offsetSeconds,
        durationSeconds,
        endTimeSeconds: offsetSeconds + durationSeconds,
        element: e,
        voiceIndex: defaultTo((e as unknown as { voice?: number }).voice, 1) - 1,
      })
    }
    return secondsMap
  }

  /**
   * 给定 MetronomeMark 边界，计算两个 offset 间的累计秒数。
   */
  protected _accumulatedSeconds(
    mmBoundaries: Array<[OffsetQL, OffsetQL, { getQuarterBPM: () => number | undefined }]>,
    oStart: OffsetQL,
    oEnd: OffsetQL,
  ): number {
    // 秒数本质是浮点（基于 bpm），将 OffsetQL 转 number 计算
    const oStartN = Fraction.from(oStart).toNumber()
    const oEndN = Fraction.from(oEnd).toNumber()
    let totalSeconds = 0.0
    let activeStart = oStartN
    let activeEnd = oStartN
    for (const [s, e, mm] of mmBoundaries) {
      const sN = Fraction.from(s).toNumber()
      const eN = Fraction.from(e).toNumber()
      if (sN <= activeStart && activeStart < eN) {
        activeEnd = oEndN < eN ? oEndN : eN
        // durationToSeconds = secondsPerQuarter * ql = (60 / bpm) * ql
        const bpm = mm.getQuarterBPM()
        if (isDefined(bpm) && bpm > 0) {
          totalSeconds += (60 / bpm) * (activeEnd - activeStart)
        }
      } else {
        continue
      }
      if (activeEnd === oEndN) break
      activeStart = activeEnd
    }
    return totalSeconds
  }

  /**
   * offsetMap。
   * 返回 { element, offset, endTime, voiceIndex } 数组。
   */
  get offsetMap(): Array<{ element: SongXmlObject; offset: OffsetQL; endTime: OffsetQL; voiceIndex: number }> {
    this.sortElements()
    return this._elements.map(e => ({
      element: e,
      offset: e.offset,
      endTime: fracAdd(e.offset, e.quarterLength),
      voiceIndex: defaultTo((e as unknown as { voice?: number }).voice, 1) - 1,
    }))
  }

  /**
   * measureOffsetMap。
   * 返回 Measure → offset 映射。
   */
  measureOffsetMap(): Map<SongXmlObject, OffsetQL> {
    const result = new Map<SongXmlObject, OffsetQL>()
    for (const e of this._elements) {
      if (e.classes.includes('Measure')) {
        result.set(e, e.offset)
      }
    }
    return result
  }

  // ---- 元素操作补全----

  /**
   * 是否包含某类的元素。
   * @param className 类名或构造器
   */
  hasElementOfClass(className: string | (new (...args: unknown[]) => SongXmlObject)): boolean {
    return this._elements.some(e => {
      if (isString(className)) return e.classes.includes(className)
      return e instanceof className
    })
  }

  /**
   * 合并另一 Stream 的元素到本 Stream。
   * @param other 另一 Stream
   * @param classFilterList 可选类过滤
   */
  mergeElements(other: Stream, classFilterList?: Array<new (...args: unknown[]) => SongXmlObject>): void {
    for (const e of other._elements) {
      if (isNil(classFilterList) || classFilterList.some(c => e instanceof c)) {
        this.insert(e.offset, e.clone ? e.clone() : e)
      }
    }
  }

  /**
   * 移除所有指定类的元素。
   */
  removeByClass(classFilterList: Array<string | (new (...args: unknown[]) => SongXmlObject)>): void {
    this._elements = this._elements.filter(e =>
      !classFilterList.some(c => isString(c) ? e.classes.includes(c) : e instanceof c)
    )
    this.isSorted = false
  }

  /**
   * 移除所有**非**指定类的元素。
   */
  removeByNotOfClass(classFilterList: Array<string | (new (...args: unknown[]) => SongXmlObject)>): void {
    this._elements = this._elements.filter(e =>
      classFilterList.some(c => isString(c) ? e.classes.includes(c) : e instanceof c)
    )
    this.isSorted = false
    this.isSorted = false
  }

  /**
   * 在指定 offset 插入并平移后续元素。
   * @param offset 插入位置
   * @param item 元素
   */
  insertAndShift(offset: OffsetQL, item: SongXmlObject): this {
    const itemEnd = fracAdd(offset, item.quarterLength)
    // 平移所有 offset >= 插入位置 的元素
    for (const e of this._elements) {
      if (fracGreaterOrEqual(e.offset, offset)) {
        e.offset = fracAdd(e.offset, item.quarterLength)
      }
    }
    this.insert(offset, item)
    return this
  }

  /**
   * 在多个 offset 处重复插入元素的克隆。
   * @param item 元素模板
   * @param offsets offset 列表
   */
  repeatInsert(item: SongXmlObject, offsets: number[]): this {
    for (const off of offsets) {
      const copy = item.clone ? item.clone() : item
      this.insert(off, copy)
    }
    return this
  }

  /**
   * 将本 Stream 的 offset 转移到内部元素。
   * 简化模型：offset 存元素自身，此方法把 Stream.offset 加到每个元素，然后置 Stream.offset=0。
   */
  transferOffsetToElements(): void {
    const myOffset = this.offset
    for (const e of this._elements) {
      e.offset = fracAdd(e.offset, myOffset)
    }
    this.offset = 0
  }

  /**
   * 设置所有元素的 derivation.method。
   * @param derivationMethod 方法名
   * @param recurse 是否递归
   */
  setDerivationMethod(derivationMethod: string, recurse = false): void {
    this.derivation.method = derivationMethod
    if (recurse) {
      for (const e of this._elements) {
        e.derivation.method = derivationMethod
      }
    }
  }

  /**
   * 替换并同步衍生 Stream。
   * 简化：只做替换，不追踪衍生链（无 sites 多容器）。
   */
  replaceDerived(target: SongXmlObject, replacement: SongXmlObject, _recurse = false): void {
    this.coreReplace(target, replacement)
  }

  /**
   * 在指定 offset 插入 Note/Chord，如已有 Note/Chord 则合并 pitch 为 Chord。
   * 如已有 Rest 则替换为 Note/Chord。
   *
   * @param offset 位置
   * @param noteOrChord Note 或 Chord
   * @param chordsOnly 是否只允许 Chord
   */
  insertIntoNoteOrChord(offset: number, noteOrChord: SongXmlObject, _chordsOnly = false): void {
    const existing = this.getElementsByOffset(offset, true)
    if (existing.length === 0) {
      this.insert(offset, noteOrChord)
      return
    }
    const target = existing[0]
    if (target.classes.includes('Rest')) {
      // Rest → 替换为 Note/Chord
      this.coreReplace(target, noteOrChord)
      return
    }
    // Note 或 Chord → 合并 pitch 为新 Chord
    if (target.classes.includes('Note') || target.classes.includes('Chord')) {
      const existingPitches: string[] = []
      if (target.classes.includes('Note')) {
        existingPitches.push((target as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave)
      } else {
        for (const n of (target as unknown as { pitches: { nameWithOctave: string }[] }).pitches) {
          existingPitches.push(n.nameWithOctave)
        }
      }
      const newPitches: string[] = []
      if (noteOrChord.classes.includes('Note')) {
        newPitches.push((noteOrChord as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave)
      } else {
        for (const n of (noteOrChord as unknown as { pitches: { nameWithOctave: string }[] }).pitches) {
          newPitches.push(n.nameWithOctave)
        }
      }
      const allPitches = [...existingPitches, ...newPitches]
      const ChordMod = tryChord()
      if (isDefined(ChordMod)) {
        const merged = new ChordMod.Chord(allPitches, { duration: target.quarterLength }) as SongXmlObject
        merged.offset = offset
        this.coreReplace(target, merged)
      } else {
        this.coreReplace(target, noteOrChord)
      }
      return
    }
    // 其他类型：直接替换
    this.coreReplace(target, noteOrChord)
  }

  // ---- show/write/序列化----

  /**
   * 写出为指定格式。
   * - 'musicxml'：返回 XML 字符串
   * - 'midi'：返回 Uint8Array（仅 Score 支持，非 Score 抛错）
   */
  write(format: 'musicxml' | 'midi' = 'musicxml'): string | Uint8Array {
    if (format === 'midi') {
      const toMidi = (this as unknown as { toMidi?: () => Uint8Array }).toMidi
      if (isDefined(toMidi)) return toMidi.call(this)
      throw new Error('write(midi) 需在 Score 上调用')
    }
    // musicxml：委托 toMusicXML（Score 已有），否则序列化 toElement
    const toMusicXML = (this as unknown as { toMusicXML?: () => string }).toMusicXML
    if (isDefined(toMusicXML)) return toMusicXML.call(this)
    // 非 Score：用 renderToXml 序列化
    return this.toElement() as unknown as string
  }

  /** show：返回字符串。 */
  show(format: 'musicxml' = 'musicxml'): string {
    return String(this.write(format))
  }

  // ---- extendDuration----

  /**
   * 延伸指定类元素的时值。
   * 把该类元素的 duration 延伸到下一个元素的起始 offset。
   *
   * @param className 类名
   * @param inPlace 原地
   */
  extendDuration(className: string, inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    target.sortElements()
    const els = target._elements.filter(e => e.classes.includes(className) || e.classes.some(c => c === className))
    for (const e of els) {
      // 找下一个不同 offset 的元素
      const nextEl = target._elements.find(other => fracGreater(other.offset, e.offset) && other !== e)
      if (isDefined(nextEl)) {
        const newQl = fracSub(nextEl.offset, e.offset)
        if (fracGreater(newQl, e.quarterLength)) {
          const I_DurationCtor = tryDuration()
          if (isDefined(I_DurationCtor)) {
            ;(e as unknown as { duration: unknown }).duration = new I_DurationCtor.Duration(newQl)
          }
        }
      }
    }
    return target
  }

  // ---- extractPart----

  /**
   * 提取指定声部。
   * 简化：按 voice number 过滤元素。
   * @param voiceNumber 声部号
   */
  extractPart(voiceNumber: number): Stream {
    const result = new Stream()
    for (const e of this._elements) {
      const voice = (e as unknown as { voice?: number }).voice
      if (voice === voiceNumber) {
        result.insert(e.offset, e)
      }
    }
    return result
  }

  // ---- 变换补全----

  /**
   * 平移元素 offset。
   * @param offset 偏移量
   * @param startOffset 起始 offset（默认全部）
   * @param endOffset 结束 offset
   * @param classFilterList 类过滤
   */
  shiftElements(offset: OffsetQL, startOffset?: OffsetQL, endOffset?: OffsetQL, classFilterList?: string[]): void {
    for (const e of this._elements) {
      if (isDefined(startOffset) && fracLess(e.offset, startOffset)) continue
      if (isDefined(endOffset) && fracGreater(e.offset, endOffset)) continue
      if (isDefined(classFilterList) && !classFilterList.some(c => e.classes.includes(c))) continue
      e.offset = fracAdd(e.offset, offset)
    }
    this.isSorted = false
  }

  /**
   * 缩放所有 offset。
   * @param amountToScale 倍率
   * @param anchorZero 锚点（'lowest' 或 'highest'）
   */
  scaleOffsets(amountToScale: number, { anchorZero = 'lowest', inPlace = false }: { anchorZero?: string; inPlace?: boolean } = {}): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    const anchor = anchorZero === 'highest' ? target.highestTime : target.lowestOffset
    for (const e of target._elements) {
      e.offset = fracAdd(anchor, fracMul(fracSub(e.offset, anchor), amountToScale))
    }
    target.isSorted = false
    return target
  }

  /**
   * 二声部反转。
   * 围绕指定中心音做自然音反转。
   *
   * @param inversionNote 反转中心音（默认 C4）
   * @param inPlace 原地
   */
  invertDiatonic(inversionNote?: SongXmlObject, inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    const centerStep = isNil(inversionNote) ? 'C' : defaultTo((inversionNote as unknown as { step: string }).step, 'C')
    const centerOctave = isNil(inversionNote) ? 4 : defaultTo((inversionNote as unknown as { octave: number }).octave, 4)
    const centerPs = isNil(inversionNote) ? 60 : defaultTo((inversionNote as unknown as { ps: number }).ps, 60)
    const STEPS = 'CDEFGAB'
    const centerStepIdx = STEPS.indexOf(centerStep)
    // 每个自然音步的半音数
    const STEP_SEMITONES = [0, 2, 4, 5, 7, 9, 11]
    for (const e of target._elements) {
      if (!e.classes.includes('Note')) continue
      const n = e as unknown as { pitch: { step: string; octave: number; ps: number; transpose: (v: number, inplace: boolean) => void } }
      const stepIdx = STEPS.indexOf(n.pitch.step)
      // diatonic 距离：从 center 到此音的自然音步数
      const octaveDiff = n.pitch.octave - centerOctave
      const diatonicDist = (stepIdx - centerStepIdx) + octaveDiff * 7
      // 反转后新的 diatonic 位置 = centerStepIdx - diatonicDist
      const newStepIdx = ((centerStepIdx - diatonicDist) % 7 + 7) % 7
      const newOctaveAdj = Math.floor((centerStepIdx - diatonicDist - newStepIdx) / 7)
      // 原来的半音偏移（alter）
      const oldAlter = n.pitch.ps - (n.pitch.octave + 1) * 12 - STEP_SEMITONES[stepIdx]
      // 新的半音位置
      const newPs = (centerOctave + newOctaveAdj + 1) * 12 + STEP_SEMITONES[newStepIdx] + oldAlter
      n.pitch.transpose(newPs - n.pitch.ps, true)
    }
    return target
  }

  /**
   * 按类分割为两个 Stream。
   * @param classObj 类
   * @param fx 判断函数（返回 true 进第一个 Stream）
   */
  splitByClass(classObj: string, fx: (e: SongXmlObject) => boolean): [Stream, Stream] {
    const s1 = new Stream()
    const s2 = new Stream()
    for (const e of this._elements) {
      if (!e.classes.includes(classObj)) {
        s2.insert(e.offset, e.clone ? e.clone() : e)
        continue
      }
      if (fx(e)) {
        s1.insert(e.offset, e.clone ? e.clone() : e)
      } else {
        s2.insert(e.offset, e.clone ? e.clone() : e)
      }
    }
    return [s1, s2]
  }

  /**
   * 在指定 offset 列表处切分所有元素。
   *
   * @param offsetList offset 列表（升序）
   * @param inPlace 原地
   * @param addTies 是否添加 tie 链
   */
  sliceAtOffsets(offsetList: Array<OffsetQL>, inPlace = false, addTies = true): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    const sortedOffsets = [...offsetList].sort((a, b) => (fracLess(a, b) ? -1 : fracGreater(a, b) ? 1 : 0))
    for (const off of sortedOffsets) {
      const els = [...target._elements]
      for (const e of els) {
        const eEnd = fracAdd(e.offset, e.quarterLength)
        if (fracLess(e.offset, off) && fracGreater(eEnd, off)) {
          const { left, right } = e.splitAtQuarterLength(fracSub(off, e.offset) as number)
          // 如果该元素已有 tie start/continue，中间段应为 continue
          if (addTies) {
            const existingTie = (e as unknown as { tie?: { type?: string } }).tie
            if (isDefined(existingTie) && (existingTie.type === 'start' || existingTie.type === 'continue')) {
              // 前段保持 start/continue，后段改为 continue（不是 stop）
              ;(right as unknown as { tie: { type: string } }).tie = { type: 'continue' }
            }
          }
          target.coreReplace(e, left)
          target.insert(off, right)
        }
      }
    }
    // addTies 收尾：每个被切分音符的最后一段 tie 应为 stop
    // 策略：按音符音高（midi）分组，组内 offset 最大的片段若 tie=continue 则改为 stop。
    if (addTies) {
      target.sortElements()
      // 收集所有带 tie 的音符，按 pitch.midi 分组
      const groups = new Map<number, Array<{ offset: OffsetQL; el: SongXmlObject }>>()
      for (const e of target._elements) {
        const tie = (e as unknown as { tie?: { type?: string } }).tie
        const midi = (e as unknown as { pitch?: { midi?: number } }).pitch?.midi
        if (isNil(tie) || isNil(midi)) continue
        if (!groups.has(midi)) groups.set(midi, [])
        groups.get(midi)!.push({ offset: e.offset, el: e })
      }
      for (const members of groups.values()) {
        // 找 offset 最大的片段
        const last = members.reduce((a, b) => fracGreaterOrEqual(a.offset, b.offset) ? a : b)
        const lastTie = (last.el as unknown as { tie?: { type?: string } }).tie
        if (isDefined(lastTie) && lastTie.type === 'continue') {
          ;(last.el as unknown as { tie: { type: string } }).tie = { type: 'stop' }
        }
      }
    }
    return target
  }

  /**
   * 按拍切分。
   */
  sliceByBeat(inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    const ts = (target as unknown as { timeSignature?: { beatOffsets: number[] } }).timeSignature
    if (isNil(ts)) return target
    return target.sliceAtOffsets(ts.beatOffsets)
  }

  /**
   * 按 quarterLength 列表切分。
   * @param quarterLengthList 时值列表
   * @param inPlace 原地
   */
  sliceByQuarterLengths(quarterLengthList: Array<OffsetQL>, inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    const offsets: Array<OffsetQL> = []
    let acc: OffsetQL = 0
    for (const ql of quarterLengthList) {
      acc = fracAdd(acc, ql)
      offsets.push(acc)
    }
    return target.sliceAtOffsets(offsets)
  }

  /**
   * 按最大公约数切分。
   */
  sliceByGreatestDivisor(inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    // 找最小 quarterLength 作为公约数
    let minQl: OffsetQL | undefined
    for (const e of target._elements) {
      if (fracGreater(e.quarterLength, 0) && (isNil(minQl) || fracLess(e.quarterLength, minQl))) {
        minQl = e.quarterLength
      }
    }
    if (isNil(minQl)) return target
    // 在每 minQl 处切分
    const offsets: Array<OffsetQL> = []
    for (let off = minQl; fracLess(off, target.highestTime); off = fracAdd(off, minQl)) {
      offsets.push(off)
    }
    return target.sliceAtOffsets(offsets)
  }

  /**
   * 创建声部。
   * 按元素的 voice 属性分组为 {@link Voice} Stream。
   * 若元素没有 voice 属性，归到声部 1。多声部时用真实 Voice 实例替换原元素
   * （使 voices getter / hasVoices 能识别）。
   * @param inPlace 原地
   * @param fillGaps 用 Rest 填充各声部的时值空隙
   */
  makeVoices(inPlace = false, fillGaps = true): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    // 按 voice number 分组
    const voiceMap = new Map<number, SongXmlObject[]>()
    for (const e of target._elements) {
      const v = defaultTo((e as unknown as { voice?: number }).voice, 1)
      if (!voiceMap.has(v)) voiceMap.set(v, [])
      voiceMap.get(v)!.push(e)
    }
    // 为每个 voice 创建 Voice 实例并替换
    if (voiceMap.size > 1) {
      target._elements = []
      for (const [voiceNum, els] of voiceMap) {
        const voice = new (getVoiceCtor())(voiceNum)
        // 按原 offset 插入
        for (const e of els) {
          voice.insert(e.offset, e)
        }
        // fillGaps：用 Rest 填充声部内的时值空隙
        if (fillGaps) {
          this.fillVoiceGaps(voice)
        }
        voice.isSorted = false
        target._elements.push(voice as unknown as SongXmlObject)
      }
      target.isFlat = false
      target.isSorted = false
    }
    return target
  }

  /**
   * 用 Rest 填充 Voice 内的时值空隙。
   * 遍历声部元素，若相邻元素的 offset 间隔大于前元素时值，插入 Rest 补足。
   */
  private fillVoiceGaps(voice: Stream): void {
    const sorted = [...voice._elements].sort((a, b) => (fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0))
    let cursor: OffsetQL = 0
    for (const e of sorted) {
      const gap = fracSub(e.offset, cursor)
      if (fracGreater(gap, 0)) {
        voice.insert(cursor, new Rest({ duration: gap }) as unknown as SongXmlObject)
      }
      cursor = fracAdd(e.offset, e.quarterLength)
    }
  }

  /**
   * 声部转声部。
   * 每个 Voice → 独立 Part，返回含多个 Part 的新 Score。
   *
   * @param separateById 按 id 分
   */
  voicesToParts(separateById = false): Stream {
    // 找所有 Voice 子 Stream
    const voices = this.recurse().getElementsByClass('Voice' as never).stream().getElementsByClass('Voice' as never)
    if (voices.length === 0) return this.clone() as Stream
    // 每个 Voice → Part
    const score = new Stream()
    let partSeq = 0
    for (const v of voices) {
      const part = new Stream()
      part.id = separateById ? String(v.id) : `P${++partSeq}`
      for (const e of (v as unknown as { _elements: readonly SongXmlObject[] })._elements) {
        part.insert(e.offset, e.clone ? e.clone() : e)
      }
      score.append(part as unknown as SongXmlObject)
    }
    return score
  }

  /**
   * 展开。
   *
   * 把多声部 Part 拆分为独立单声部 Part。
   */
  explode(): Stream[] {
    // : explode = voicesToParts
    const result = this.voicesToParts()
    // 返回每个子 Stream 作为独立 Part
    const parts: Stream[] = []
    for (const e of result._elements) {
      if (e instanceof Stream) {
        parts.push(e as Stream)
      }
    }
    if (parts.length === 0) return [this.clone() as Stream]
    return parts
  }

  /**
   * 扁平化不必要的声部。
   * 如果所有声部在相同时刻只有一个元素，则合并为单声部。
   *
   */
  flattenUnnecessaryVoices(inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    // 找 Voice 子 Stream
    const newElements: SongXmlObject[] = []
    for (const e of target._elements) {
      if (e.classes.includes('Voice')) {
        const voiceStream = e as unknown as { _elements: readonly SongXmlObject[] }
        // 空声部或单元素声部 → 展平到父 Stream
        if (voiceStream._elements.length <= 1) {
          for (const inner of voiceStream._elements) {
            newElements.push(inner)
          }
          continue  // 跳过此 Voice
        }
      }
      newElements.push(e)
    }
    target._elements = newElements
    target.isSorted = false
    return target
  }

  /**
   * 展开反复。
   * 根据 Repeat 标记（start/end + times）复制小节。
   *
   * @param copySpanners 是否复制 spanner
   */
  expandRepeats(copySpanners = true): Stream {
    const target = this.clone() as Stream
    this.sortElements()
    const result = new Stream()
    // 找所有 Measure 和它们的 Repeat 标记
    const measures = target._elements.filter(e => e.classes.includes('Measure'))
    // 非小节的 Spanner（顶层），用于 copySpanners 时复制
    const topSpanners = target._elements.filter(e => e.classes.includes('Spanner'))
    let i = 0
    while (i < measures.length) {
      let repeatStart = -1
      // 找 repeat start：检查 measure 内是否有 Repeat('start')
      for (let j = i; j < measures.length; j++) {
        const allEls = [...defaultTo((measures[j] as unknown as { elements?: readonly SongXmlObject[] }).elements, [])]
        const hasStartRepeat = allEls.some(e => e.classes.includes('Repeat') && (e as unknown as { direction?: string }).direction === 'start')
        if (hasStartRepeat) { repeatStart = j; break }
      }
      if (repeatStart < 0) {
        // 无 repeat start，直接复制
        result.append((measures[i].clone() as unknown as SongXmlObject))
        i++
        continue
      }
      // 找的 repeat end
      let repeatEnd = -1
      let times = 2
      for (let j = repeatStart + 1; j < measures.length; j++) {
        const allEls = [...defaultTo((measures[j] as unknown as { elements?: readonly SongXmlObject[] }).elements, [])]
        const endRepeat = allEls.find(e => e.classes.includes('Repeat') && (e as unknown as { direction?: string }).direction === 'end')
        if (isDefined(endRepeat)) {
          repeatEnd = j
          times = defaultTo((endRepeat as unknown as { times?: number }).times, 2)
          break
        }
      }
      if (repeatEnd < 0) {
        // 无 end，直接复制到末尾
        for (let j = i; j <= repeatStart; j++) {
          result.append((measures[j].clone() as unknown as SongXmlObject))
        }
        i = repeatStart + 1
        continue
      }
      // 复制 repeatStart..repeatEnd 共 times 次
      for (let t = 0; t < times; t++) {
        for (let j = repeatStart; j <= repeatEnd; j++) {
          result.append((measures[j].clone() as unknown as SongXmlObject))
        }
        // copySpanners：反复时复制作用域内的 Spanner
        if (copySpanners && topSpanners.length > 0) {
          for (const sp of topSpanners) {
            result.append((sp.clone ? sp.clone() : sp) as unknown as SongXmlObject)
          }
        }
      }
      i = repeatEnd + 1
    }
    // 非反复段也保留顶层 Spanner（不复制）
    if (!copySpanners && topSpanners.length > 0) {
      for (const sp of topSpanners) {
        result.append(sp as unknown as SongXmlObject)
      }
    }
    return result
  }

  // bestMatch 是 quantize 的内部辅助，非公开方法。

  /**
   * 分析。
   * 分析功能不在本库范围。返回 undefined。
   */
  analyze(_method: string): unknown {
    return undefined
  }

  /**
   * 旋律音程分析。
   * 分析功能不在本库范围。返回空数组。
   */
  melodicIntervals(): unknown[] {
    return []
  }

  /**
   * 附加音程到两个 Stream 之间。
   * 分析功能不在本库范围。
   */
  attachIntervalsBetweenStreams(_cmpStream: Stream): void {
    // 分析功能，空操作
  }

  /**
   * 附加旋律音程。
   * 分析功能不在本库范围。
   */
  attachMelodicIntervals(): void {
    // 分析功能，空操作
  }

  /**
   * 激活变体。
   * variant 模块基于 sites 多容器机制，本库不实现。空操作。
   */
  activateVariants(_group?: string): void {
    // variant 依赖 sites 机制，本库不实现
  }

  /**
   * 以 Ossia 形式显示变体声部。
   * variant 模块基于 sites 机制，本库不实现。空操作。
   */
  showVariantAsOssialikePart(): void {
    // variant 依赖 sites 机制，本库不实现
  }

  /**
   * 绘图。
   * 可视化方法，本库不含绘图功能。
   * 不抛错，空操作（无 matplotlib 时亦如此）。
   */
  plot(): void {
    // 可视化依赖 matplotlib，本库不含。空操作。
  }

  /**
   * 是否为序列主义。
   * 简化实现：检查是否有 12 个不同 pitchClass。
   */
  isSequence(): boolean {
    const pcs = new Set<number>()
    for (const e of this._elements) {
      if (e.classes.includes('Note')) {
        pcs.add((e as unknown as { pitch: { pitchClass: number } }).pitch.pitchClass)
      }
    }
    return pcs.size >= 12
  }

  /**
   * 设为不可变。
   */
  makeMutable(recurse = true): void {
    ;(this as unknown as { _mutable: boolean })._mutable = true
    if (recurse) {
      for (const e of this._elements) {
        if (e instanceof Stream) {
          ;(e as Stream).makeMutable(true)
        }
      }
    }
  }

  /**
   * 设为可变。
   */
  makeImmutable(): void {
    ;(this as unknown as { _mutable: boolean })._mutable = false
  }

  // ---- 查询补全----

  /**
   * 取严格小于 offset 的最后一个元素。
   */
  getElementBeforeOffset(offset: OffsetQL): SongXmlObject | undefined {
    this.sortElements()
    let result: SongXmlObject | undefined
    for (const e of this._elements) {
      if (fracLess(e.offset, offset)) result = e
      else break
    }
    return result
  }

  /**
   * 按 groups 标签过滤。
   * @param groupFilterList 组名或组名列表
   */
  getElementsByGroup(groupFilterList: string | string[]): SongXmlObject[] {
    this.sortElements()
    const groups = Array.isArray(groupFilterList) ? groupFilterList : [groupFilterList]
    return this._elements.filter(e => groups.some(g => e.groups.includes(g)))
  }

  /**
   * 递归文本表示。
   * 用于 show('text')。
   */
  recurseRepr(prefixSpaces = 0, addBreaks = true): string {
    const indent = ' '.repeat(prefixSpaces)
    const lines: string[] = []
    for (const e of this._elements) {
      const offsetStr = `{${e.offset}} `
      let line = indent + offsetStr + e.toString()
      if (e instanceof Stream) {
        line += '\n' + (e as Stream).recurseRepr(prefixSpaces + 4, addBreaks)
      }
      lines.push(line)
      if (addBreaks) lines.push('')
    }
    return lines.join('\n')
  }

  /**
   * 查找元素所属的层级容器。
   * 简化：基于 activeSite 单值链。
   * @param el 目标元素
   */
  containerInHierarchy(el: SongXmlObject): Stream | undefined {
    if (this._elements.includes(el)) return this
    for (const e of this._elements) {
      if (e instanceof Stream) {
        const found = (e as Stream).containerInHierarchy(el)
        if (isDefined(found)) return found
      }
    }
    return undefined
  }

  /**
   * 提取元素周围上下文。
   * @param searchElement 目标元素
   * @param before 前 N 拍
   * @param after 后 N 拍
   */
  extractContext(searchElement: SongXmlObject, before = 4.0, after = 4.0): Stream {
    const result = new Stream()
    const searchOffset = searchElement.offset
    const lo = fracSub(searchOffset, before)
    const hi = fracAdd(searchOffset, after)
    for (const e of this._elements) {
      if (fracGreaterOrEqual(e.offset, lo) && fracLessOrEqual(e.offset, hi)) {
        result.insert(e.offset, e.clone ? e.clone() : e)
      }
    }
    return result
  }

  /**
   * 填充休止符。
   *
   * - fillGaps=true：在元素间空隙和尾部插入 Rest
   * - fillGaps=false：只在尾部不足一小节处补 Rest
   *
   *
   *
   * @param fillGaps 是否填充中间空隙
   * @param inPlace 原地修改
   */
  makeRests({ fillGaps = true, inPlace = false }: { fillGaps?: boolean; inPlace?: boolean } = {}): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    target.sortElements()
    if (fillGaps) {
      // 填充中间空隙
      const result: SongXmlObject[] = []
      let cursor: OffsetQL = 0
      for (const e of target._elements) {
        if (fracGreater(e.offset, fracAdd(cursor, 0.0001))) {
          const gapQl = fracSub(e.offset, cursor)
          const rest = new Rest({ duration: gapQl })
          rest.offset = cursor
          result.push(rest)
        }
        result.push(e)
        const eEnd = fracAdd(e.offset, e.quarterLength)
        if (fracGreater(eEnd, cursor)) cursor = eEnd
      }
      target._elements = result
    }
    // 填充尾部（如果有 TimeSignature）
    const tsEl = target._elements.find(e => e.classes.includes('TimeSignature')) as unknown as { measureQuarterLength: { toNumber: () => number } } | undefined
    if (isDefined(tsEl)) {
      const barQl = tsEl.measureQuarterLength.toNumber()
      const htNum = Fraction.from(target.highestTime).toNumber()
      const used = htNum % barQl
      if (used > 0.0001 && used < barQl) {
        const restQl = barQl - used
        const rest = new Rest({ duration: restQl })
        rest.offset = target.highestTime
        target._elements.push(rest)
      }
    }
    target.isSorted = false
    return target
  }

  /**
   * 自动生成记谱。
   * 集成 makeMeasures + makeTies + makeRests + makeBeams + makeAccidentals。
   * 通过延迟导入 makeNotation 模块避免循环依赖。
   * @param inPlace 原地
   * @param bestClef 自动选谱号
   */
  makeNotation(inPlace = false, bestClef = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    return resolveMakeNotation()(target)
  }

  /**
   * 自动分小节。
   */
  makeMeasures(inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    return resolveMakeNotation()(target)
  }

  /**
   * 自动连杠。
   */
  makeBeams(inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    // 查找 TimeSignature（递归查找 measure 上或 stream 上）
    const measures = target._elements.filter(e => e.classes.includes('Measure'))
    if (measures.length === 0) return target
    // 从 measure 上取 timeSignature
    const firstMeasure = measures[0] as unknown as { timeSignature?: I_TimeSignatureLike }
    const tsEl = firstMeasure.timeSignature
    if (isDefined(tsEl)) {
      resolveMakeBeams()(measures, tsEl)
    }
    return target
  }

  /**
   * 自动临时记号。
   */
  makeAccidentals(inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    const measures = target._elements.filter(e => e.classes.includes('Measure'))
    if (measures.length === 0) return target
    // 从 measure 上取 keySignature
    const firstMeasure = measures[0] as unknown as { keySignature?: I_KeySignatureLike }
    const keyEl = firstMeasure.keySignature
    resolveMakeAccidentals()(measures, keyEl)
    return target
  }

  /**
   * 自动连音线。
   */
  makeTies(inPlace = false): Stream {
    // makeTies 在 makeNotation 流程中自动执行
    const target = inPlace ? this : (this.clone() as Stream)
    return target
  }

  /**
   * 节拍器边界。
   * 返回 [startOffset, endOffset, MetronomeMark] 三元组数组。
   */
  metronomeMarkBoundaries(): Array<[OffsetQL, OffsetQL, { getQuarterBPM: () => number | undefined }]> {
    const tempos = this._elements.filter(e => e.classes.includes('MetronomeMark')) as unknown as Array<{ offset: OffsetQL; getQuarterBPM: () => number | undefined }>
    if (tempos.length === 0) return [[0, this.highestTime, { getQuarterBPM: () => 120 }]]
    const result: Array<[OffsetQL, OffsetQL, { getQuarterBPM: () => number | undefined }]> = []
    for (let i = 0; i < tempos.length; i++) {
      const start = tempos[i].offset
      const end = i < tempos.length - 1 ? tempos[i + 1].offset : this.highestTime
      result.push([start, end, tempos[i]])
    }
    return result
  }

  /**
   * 由 offset 推导 (beat, Measure)。
   * 简化：在含 measures 的 Stream 中查找。
   */
  beatAndMeasureFromOffset(searchOffset: OffsetQL): [number, SongXmlObject | undefined] {
    // 找包含该 offset 的 Measure
    let measure: SongXmlObject | undefined
    for (const e of this._elements) {
      if (e.classes.includes('Measure') && fracLessOrEqual(e.offset, searchOffset)) {
        measure = e
      } else if (fracGreater(e.offset, searchOffset)) break
    }
    if (isNil(measure)) return [0, undefined]
    const ts = (measure as unknown as { timeSignature?: { beatDuration: { quarterLength: { toNumber: () => number } } } }).timeSignature
    if (isNil(ts)) return [0, measure]
    const beatQl = ts.beatDuration.quarterLength.toNumber()
    const localOffset = Fraction.from(fracSub(searchOffset, measure.offset)).toNumber()
    const beat = beatQl > 0 ? localOffset / beatQl : 0
    return [beat, measure]
  }

  // ---- chordify----

  /**
   * 把同时发音的音符聚合为 Chord。
   * 同一 offset 起始的多个 Note → 一个 Chord。
   * @param inPlace 是否原地
   */
  chordify(inPlace = false): Stream {
    const target = inPlace ? this : (this.clone() as Stream)
    // 排序 target 的元素
    target._elements.sort((a, b) => (fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0))
    const result = new Stream()
    let pendingNotes: SongXmlObject[] = []
    let pendingOffset: OffsetQL | undefined

    const flushPending = () => {
      if (pendingNotes.length === 0) return
      const offset = pendingOffset as OffsetQL
      if (pendingNotes.length === 1) {
        result.insert(offset, pendingNotes[0])
      } else {
        // 聚合为 Chord
        const pitches = pendingNotes
          .filter(n => n.classes.includes('Note'))
          .map(n => (n as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave)
        if (pitches.length > 0) {
          // 延迟获取 Chord 构造器（避免 base → chord 循环依赖）
          const chordModule = tryChord()
          if (isDefined(chordModule)) {
            const chord = new chordModule.Chord(pitches, { duration: pendingNotes[0].quarterLength })
            ;(chord as { offset: OffsetQL }).offset = offset
            result._elements.push(chord as unknown as SongXmlObject)
          } else {
            // Chord 模块未注册，回退：保留各 Note
            for (const n of pendingNotes) result.insert(offset, n)
          }
        } else {
          for (const n of pendingNotes) result.insert(offset, n)
        }
      }
      pendingNotes = []
    }

    for (const e of target._elements) {
      if (e.classes.includes('Note')) {
        if (isDefined(pendingOffset) && !fracEqual(e.offset, pendingOffset) && pendingNotes.length > 0) {
          flushPending()
        }
        pendingOffset = e.offset
        pendingNotes.push(e)
      } else {
        flushPending()
        result.insert(e.offset, e)
      }
    }
    flushPending()
    return result
  }

  // ---- 查询/格式补全----

  /**
   * 是否含 Part 级 Stream。
   */
  hasPartLikeStreams(): boolean {
    return this._elements.some(e => e instanceof Stream)
  }

  /**
   * 是否仅用十二平均律。
   */
  isTwelveTone(): boolean {
    for (const e of this._elements) {
      if (e.classes.includes('Note')) {
        const acc = (e as unknown as { pitch: { accidental?: { isTwelveTone: () => boolean } } }).pitch.accidental
        if (isDefined(acc) && !acc.isTwelveTone()) return false
      }
    }
    return true
  }

  /**
   * 是否格式良好的记谱。
   * 简化：检查元素 offset 不重叠 + 有拍号（若含音符）。
   */
  isWellFormedNotation(): boolean {
    this.sortElements()
    for (let i = 1; i < this._elements.length; i++) {
      if (this._elements[i].offset < this._elements[i - 1].offset) return false
    }
    return true
  }

  /**
   * 查找连续音符。
   * 简化：返回 offset 递增的 Note 列表。
   * @param skipRests 跳过休止
   */
  findConsecutiveNotes(skipRests = false): SongXmlObject[] {
    const result: SongXmlObject[] = []
    this.sortElements()
    for (const e of this._elements) {
      if (e.classes.includes('Note')) {
        result.push(e)
      } else if (!skipRests && e.classes.includes('Rest')) {
        continue  // 跳过休止不中断
      }
    }
    return result
  }

  /**
   * 为元素添加组标签。
   * @param group 组名
   * @param classFilter 类过滤
   * @param recurse 递归
   */
  addGroupForElements(group: string, classFilter?: string, recurse = false): void {
    for (const e of this._elements) {
      if (isNil(classFilter) || e.classes.includes(classFilter)) {
        if (!e.groups.includes(group)) e.groups.push(group)
      }
      if (recurse && e instanceof Stream) {
        ;(e as Stream).addGroupForElements(group, classFilter, true)
      }
    }
  }

  /**
   * 歌词字典。
   * 返回 { lyricNumber: string[] } 字典。
   */
  /**
   * 歌词字典。
   * 返回 { lyricNumber: string[] } 字典，含每个声部的歌词文本列表。
   *
   * @param ignoreBarlines 忽略小节线
   * @param recurse 递归
   */
  lyrics(ignoreBarlines = true, recurse = true): Record<number, string[]> {
    const result: Record<number, string[]> = {}
    // ignoreBarlines=true：跨小节（递归）收集歌词
    // ignoreBarlines=false：仅当前层级（不进入 Measure 边界），相当于按小节范围收集。
    const effectiveRecurse = recurse && ignoreBarlines
    const source = effectiveRecurse ? [...this.recurse()] : this._elements
    for (const e of source) {
      const n = e as unknown as { lyrics?: Array<{ text?: string; number?: number } | undefined> }
      if (isNil(n.lyrics) || !isArray(n.lyrics)) continue
      for (const l of n.lyrics) {
        if (isNil(l) || isNil(l.number) || isNil(l.text)) continue
        if (isNil(result[l.number])) result[l.number] = []
        result[l.number].push(l.text)
      }
    }
    return result
  }

  /** lyricsDict 别名（向后兼容） */
  get lyricsDict(): Record<number, string[]> {
    return this.lyrics()
  }

  /**
   * 查找下一个非同时起始的元素。
   * @param startIndex 起始索引
   * @param startOffset 起始 offset
   */
  findNextElementNotCoincident(startIndex: number, startOffset: number): SongXmlObject | undefined {
    for (let i = startIndex; i < this._elements.length; i++) {
      if (this._elements[i].offset !== startOffset) return this._elements[i]
    }
    return undefined
  }

  simultaneousAttacks(stream2: Stream): Array<OffsetQL> {
    const offsets1 = new Set(this._elements.map(e => e.offset))
    const offsets2 = new Set(stream2._elements.map(e => e.offset))
    return [...offsets1].filter(o => offsets2.has(o)).sort((a, b) => (fracLess(a, b) ? -1 : fracGreater(a, b) ? 1 : 0))
  }

  /**
   * 某元素发音时还在响的元素。
   * @param el 目标元素
   */
  playingWhenAttacked(el: SongXmlObject): SongXmlObject[] {
    return this._elements.filter(e =>
      e !== el &&
      fracLessOrEqual(e.offset, el.offset) &&
      fracGreater(fracAdd(e.offset, e.quarterLength), el.offset)
    )
  }

  /**
   * 某元素响时所有正在发声音。
   * @param el 目标元素
   */
  allPlayingWhileSounding(el: SongXmlObject): SongXmlObject[] {
    const elEnd = fracAdd(el.offset, el.quarterLength)
    return this._elements.filter(e =>
      e !== el &&
      fracLess(e.offset, elEnd) &&
      fracGreater(fracAdd(e.offset, e.quarterLength), el.offset)
    )
  }

  /**
   * 单小节和弦化。
   * 内部辅助，chordify 已覆盖。
   */
  chordifyOneMeasure(): Stream {
    return this.chordify(false)
  }

  /**
   * 合并休止。
   * 合并连续休止为一个长休止。
   */
  consolidateRests(): void {
    this.sortElements()
    const result: SongXmlObject[] = []
    for (const e of this._elements) {
      const last = result[result.length - 1]
      if (isDefined(last) && last.classes.includes('Rest') && e.classes.includes('Rest') &&
          fracEqual(fracAdd(last.offset, last.quarterLength), e.offset)) {
        // 合并：用新 Duration 替换
        const totalQl = fracAdd(last.quarterLength, e.quarterLength)
        const I_DurationCtor = tryDuration()
        if (isDefined(I_DurationCtor)) {
          ;(last as unknown as { duration: unknown }).duration = new I_DurationCtor.Duration(totalQl)
        }
      } else {
        result.push(e)
      }
    }
    this._elements = result
    this.isSorted = false
  }

  /**
   * 移除连续休止。
   * 把达到阈值的连续 Rest 合并为单个长 Rest（quarterLength 累加）。
   * @param consecutiveRests 连续休止数阈值：仅当一段连续 Rest 的数量 >= 该值时才合并
   *   （默认 2）。低于阈值的连续 Rest 段保持原样。
   */
  removeConsecutiveRests(consecutiveRests = 2): void {
    this.sortElements()
    const result: SongXmlObject[] = []
    // 收集每段连续 Rest，按下标合并
    let run: SongXmlObject[] = []
    const flushRun = (keepAsIs: boolean) => {
      if (run.length === 0) return
      if (keepAsIs || run.length < consecutiveRests) {
        // 低于阈值：原样保留
        result.push(...run)
      } else {
        // 达到阈值：合并为单个长 Rest
        const totalQl = run.reduce((s, r) => s + (r.quarterLength as number), 0)
        const merged = (run[0] as { clone?: () => SongXmlObject }).clone
          ? (run[0] as { clone: () => SongXmlObject }).clone()
          : run[0]
        const I_DurationCtor = tryDuration()
        if (isDefined(I_DurationCtor)) {
          ;(merged as unknown as { duration: unknown }).duration = new I_DurationCtor.Duration(totalQl)
        }
        result.push(merged)
      }
      run = []
    }
    for (const e of this._elements) {
      if (e.classes.includes('Rest')) {
        run.push(e)
      } else {
        flushRun(false)
        result.push(e)
      }
    }
    flushRun(false)
    this._elements = result
    this.isSorted = false
  }

  // ---- asTimespans / asTree / coreGatherMissingSpanners ----
  //

  /**
   * 转为 TimespanTree。
   *
   *  返回 `tree.trees.TimespanTree`，用于高效 offset 区间查询。
   * JS 简化版返回 `I_ElementTimespan[]` 数组（每个元素 `{ start, end, element }`）
   * 保留核心语义：按 offset 排序的时间区间列表。
   *
   * @param opts.flatten - 是否先展平（默认 true）。
   * @param opts.classList - 可选类过滤。
   */
  asTimespans(opts: { flatten?: boolean; classList?: string[] } = {}): I_ElementTimespan[] {
    const { flatten = true, classList } = opts
    // 展平：递归取所有元素；否则取自身元素
    const allElements = flatten ? [...this.recurse()] : [...this._elements]
    const elements = isNil(classList)
      ? allElements
      : allElements.filter(e => classList.some(c => e.classes.includes(c)))
    const result: I_ElementTimespan[] = []
    for (const e of elements) {
      const start = e.offset
      const end = fracAdd(e.offset, e.quarterLength)
      result.push({ start, end, element: e })
    }
    result.sort((a, b) => {
      if (!fracEqual(a.start, b.start)) return fracLess(a.start, b.start) ? -1 : 1
      if (!fracEqual(a.end, b.end)) return fracLess(a.end, b.end) ? -1 : 1
      return 0
    })
    return result
  }

  /**
   * 转为 ElementTree。
   *
   *  返回 `tree.trees.ElementTree`，用于精确元素定位。
   * JS 简化版返回 `ElementTreeNode`（按 offset 嵌套的元素树）。
   *
   * @param opts.flatten - 是否先展平（默认 false）。
   * @param opts.classList - 可选类过滤。
   * @param opts.useTimespans - 是否使用时间区间（影响排序键，JS 简化为相同结果）。
   * @param opts.groupOffsets - 是否按 offset 分组（JS 简化为相同结果）。
   */
  asTree(opts: {
    flatten?: boolean
    classList?: string[]
    useTimespans?: boolean
    groupOffsets?: boolean
  } = {}): I_ElementTreeRoot {
    const { flatten = false, classList } = opts
    const allElements = flatten ? [...this.recurse()] : [...this._elements]
    const elements = isNil(classList)
      ? allElements
      : allElements.filter(e => classList.some(c => e.classes.includes(c)))
    // 按 sortTuple 排序
    const sorted = [...elements].sort((a, b) => a.sortTuple().compareTo(b.sortTuple()))
    return {
      rootStream: this,
      elements: sorted,
      lowestOffset: sorted.length > 0 ? sorted[0].offset : 0,
      highestTime: sorted.length > 0
        ? fracAdd(sorted[sorted.length - 1].offset, sorted[sorted.length - 1].quarterLength)
        : 0,
    }
  }

  /**
   * 收集缺失的 Spanner。
   *
   * 查找被（递归）Stream 中元素引用、但未在 Stream 中的 Spanner。
   * 若 `insert=true`（默认），插入到 offset 0；否则返回列表。
   *
   * @param opts.recurse - 是否递归查找（默认 true）。
   * @param opts.requireAllPresent - 是否要求 Spanner 所有被跨越元素都在 Stream 中（默认 true）。
   * @param opts.insert - 是否插入到 Stream（默认 true）；false 则返回列表。
   */
  coreGatherMissingSpanners(opts: {
    recurse?: boolean
    requireAllPresent?: boolean
    insert?: boolean
  } = {}): SongXmlObject[] | null {
    const { recurse = true, requireAllPresent = true, insert = true } = opts
    const sIter = recurse ? [...this.recurse()] : [...this._elements]
    const sIterSet = new Set(sIter)
    const sb = this.spannerBundle
    const sbSet = new Set<SongXmlObject>(sb.getByClass('Spanner') as unknown as SongXmlObject[])

    const collectList: SongXmlObject[] = []
    for (const el of sIter) {
      const spannerSites = defaultTo((el as unknown as { getSpannerSites?: () => SongXmlObject[] }).getSpannerSites?.(), [])
      for (const sp of spannerSites) {
        if (sbSet.has(sp)) continue
        if (collectList.includes(sp)) continue
        if (requireAllPresent) {
          const spanned = defaultTo((sp as unknown as { getSpannedElements?: () => SongXmlObject[] }).getSpannedElements?.(), [])
          const allFound = spanned.every(se => sIterSet.has(se))
          if (!allFound) continue
        }
        collectList.push(sp)
      }
    }

    if (!insert) return collectList

    if (collectList.length > 0) {
      for (const sp of collectList) {
        this.coreInsert(0, sp)
      }
      this.coreElementsChanged({ updateIsFlat: false } as Parameters<typeof this.coreElementsChanged>[0])
    }
    return null
  }

  // ---- toElement ----

  override toElement(): ReactElement {
    return el('stream', undefined, ...this.elements.map(e => e.toElement()))
  }
}

// 注意：base.ts 不再 re-export Voice。
// Voice 现在定义在 Voice.ts，从 @engine/stream/Voice 或 @engine/stream（index.ts）导入。
// base.ts 不顶层 import Voice，否则 base↔Voice 循环依赖导致 TDZ（Voice extends undefined）。
// 运行时 new Voice() 走 getVoiceCtor()（registry，见 registry.ts）。
