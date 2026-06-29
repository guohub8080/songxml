import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { ProtoSongXmlObject } from '@engine/prebase'
import type { Duration } from '@engine/duration/Duration'
import { tryWriteRegistry } from '@engine/registry'
import type { Style } from '@engine/style'
import { Style as StyleClass } from '@engine/style'
import type { Editorial } from '@engine/editorial'
import { Editorial as EditorialClass } from '@engine/editorial'
import { Derivation } from '@engine/derivation'
import { SortTuple } from '@engine/sorting'
import { numToIntOrFloat, fracAdd, fracLessOrEqual, fracEqual } from '@engine/common/numberTools'
import type { OffsetQL } from '@engine/common/numberTools'
import { Fraction } from '@engine/common/Fraction'
import isNil from 'lodash/isNil'
import isNumber from 'lodash/isNumber'
import isArray from 'lodash/isArray'
import isString from 'lodash/isString'
import isFunction from 'lodash/isFunction'
import defaultTo from 'lodash/defaultTo'

/**
 * converter 调度层的 write 注册表（解 base ↔ converter 循环依赖）。
 *
 * converter 模块加载时把其 write 函数注册到通用注册中心（@engine/registry），
 * base.write 通过它委托。
 * 未注册时回退到 toMusicXmlString（仅 musicxml 字符串）。
 */
export interface I_WriteRegistry {
  write: (obj: unknown, fmt: string, fp?: string) => string | Uint8Array
}

/**
 * Spanner 的结构化类型（避免从 @engine/spanner/Spanner import 导致循环依赖）。
 * Spanner 继承 SongXmlObject，反向引用只需用到 classes 字段。
 */
export interface I_SpannerLike {
  classes: readonly string[]
}

/**
 * 递归搜索类型。
 * - flatten: 展平后向前搜索
 * - elementsOnly: 仅在 Stream 自身元素中向前搜索
 * - elementsFirst: 先在 Stream 自身搜索，再展平搜索
 */
export type T_RecurseType = 'flatten' | 'elementsOnly' | 'elementsFirst'

/**
 * 上下文站点元组。
 */
export interface I_ContextTuple {
  site: SongXmlObject
  offset: OffsetQL
  recurseType: T_RecurseType
}

/**
 * 上下文站点排序元组。
 * offset 字段为 SortTuple（精确排序）。
 */
export interface I_ContextSortTuple {
  site: SongXmlObject
  offset: SortTuple
  recurseType: T_RecurseType
}

/**
 * 可放入 Stream 的乐谱对象基类。
 *
 * 继承 {@link ProtoSongXmlObject}，额外持有：
 * - {@link SongXmlObject.id}：元素 id
 * - {@link SongXmlObject.offset}：时间位置
 * - {@link SongXmlObject.classSortOrder}：类排序权重
 * - {@link SongXmlObject.priority}：次级排序权重
 * - {@link SongXmlObject.groups}：分组标签
 * - {@link SongXmlObject.style}：样式对象
 * - {@link SongXmlObject.editorial}：编辑标注
 * - {@link SongXmlObject.derivation}：衍生追踪
 * - {@link SongXmlObject.duration} / {@link SongXmlObject.quarterLength}：时值
 * - {@link SongXmlObject.sortTuple}：排序元组
 * - {@link SongXmlObject.mergeAttributes}：属性合并
 *
 * 简化：offset 存元素自身（不还原 sites/activeSite/weakref 多容器机制）。
 */
export abstract class SongXmlObject extends ProtoSongXmlObject {
  static className = 'SongXmlObject'
  /** 是否为 Stream（Stream 子类覆盖为 true）。 */
  readonly isStream: boolean = false

  /** 元素 id。 */
  id: string | number | undefined = undefined

  /** 时间位置（quarter 单位）。OffsetQL = Fraction | number。 */
  offset: OffsetQL = 0

  /** 排序权重。clef=0 < key=2 < time=6 < note=20。 */
  classSortOrder: number = 20

  /** 同 offset 时的次级排序权重。默认 0。 */
  priority: number = 0

  /** 分组标签。 */
  groups: string[] = []

  /** 是否末尾元素。0=正常, 1=末尾。 */
  atEnd: number = 0

  /**
   * 所属 Stream 引用。
   * 由 Stream.append/coreInsert 回填，供 next/previous/getContextByClass 反向查找。
   * 不还原完整 sites 多容器机制（一个元素只属于一个 Stream）。
   */
  activeSite: SongXmlObject | undefined = undefined

  /**
   * 反向 spanner 引用。
   *
   * 元素通过 `sites` 多容器索引反查"我被哪些 spanner 跨越"：
   * 元素被 coreAppend 进某 spanner 的 spannerStorage Stream 时
   * 该 Stream 登记进元素的 sites，getSpannerSites 再按 class 筛选。
   *
   * JS 没有 sites 多容器机制（activeSite 是单值），故用此专用数组登记：
   * Spanner.addSpannedElements 时把自身 push 进被跨越元素的此数组。
   * 这不污染 activeSite 语义（一个元素仍只属于一个 Stream）。
   */
  spannerSites: I_SpannerLike[] = []

  /** 样式对象（延迟创建）。 */
  protected _style: Style | undefined

  /** 编辑标注（延迟创建）。 */
  protected _editorial: Editorial | undefined

  /** 衍生追踪。 */
  protected _derivation: Derivation | undefined

  /** 时值对象（延迟创建）。 */
  protected _duration: Duration | undefined

  /** 默认 Style 类（子类可覆盖为 NoteStyle/TextStyle 等）。 */
  protected get _styleClass(): new () => Style {
    return StyleClass
  }

  // ---- equality ----

  /** 比较属性（子类覆盖指定哪些属性参与比较）。 */
  static equalityAttributes: readonly string[] = ['quarterLength']

  equals(other: unknown): boolean {
    if (!(other instanceof SongXmlObject)) return false
    if (this.constructor !== other.constructor) return false
    // 比较 equalityAttributes 中的每个属性
    const attrs = (this.constructor as typeof SongXmlObject).equalityAttributes
    for (const attr of attrs) {
      const a = (this as unknown as Record<string, unknown>)[attr]
      const b = (other as unknown as Record<string, unknown>)[attr]
      if (a !== b) return false
    }
    return true
  }

  // ---- style ----

  /** 是否已有 Style 对象。 */
  get hasStyleInformation(): boolean {
    return isDefined(this._style)
  }

  /** 获取/创建 Style 对象（延迟创建）。 */
  get style(): Style {
    if (isNil(this._style)) {
      this._style = new this._styleClass()
    }
    return this._style
  }
  set style(value: Style) {
    this._style = value
  }

  // ---- editorial ----

  /** 是否已有 Editorial 对象。 */
  get hasEditorialInformation(): boolean {
    return isDefined(this._editorial)
  }

  /** 获取/创建 Editorial 对象（延迟创建）。 */
  get editorial(): Editorial {
    if (isNil(this._editorial)) {
      this._editorial = new EditorialClass()
    }
    return this._editorial
  }

  // ---- derivation ----

  /** 衍生追踪对象（延迟创建）。 */
  get derivation(): Derivation {
    if (isNil(this._derivation)) {
      this._derivation = new Derivation(this)
    }
    return this._derivation
  }

  // ---- duration ----

  /** 时值对象（延迟创建）。子类用实例字段或 getter 覆盖。 */
  get duration(): Duration {
    // 子类（Note 等）覆盖此方法返回实际 Duration
    // 基类默认返回 undefined 时值（属性对象）
    return this._duration as Duration
  }
  set duration(value: Duration) {
    this._duration = value
  }

  /** quarterLength（以 quarter=1.0 为单位）。OffsetQL = Fraction | number。属性对象返回 0。 */
  get quarterLength(): OffsetQL {
    return 0
  }

  // ---- sortTuple ----

  /**
   * 返回排序元组。
   *
   * 用于 Stream 内排序：atEnd → offset → priority → classSortOrder → isNotGrace → insertIndex。
   */
  sortTuple(): SortTuple {
    const isNotGrace = 1 // 装饰音覆盖为 0
    return new SortTuple(
      this.atEnd,
      this.offset,
      this.priority,
      this.classSortOrder,
      isNotGrace,
      0, // insertIndex（简化：不追踪全局计数器）
    )
  }

  // ---- mergeAttributes ----

  /**
   * 从另一个对象合并静态属性（id/groups）。
   * 用于 clone/copy 操作。
   */
  mergeAttributes(other: SongXmlObject): void {
    if (isDefined(other.id)) {
      this.id = other.id
    }
    this.groups = [...other.groups]
  }

  // ---- clone ----

  /**
   * 深拷贝。
   *
   * 简化版：用 JSON 序列化或手动构造。
   * 子类应覆盖此方法实现正确的克隆。
   */
  clone(): this {
    const new_ = Object.create(Object.getPrototypeOf(this))
    for (const key of Object.keys(this)) {
      const val = (this as unknown as Record<string, unknown>)[key]
      if (Array.isArray(val)) {
        ;(new_ as unknown as Record<string, unknown>)[key] = [...val]
      } else if (val instanceof Object && !isFunction(val)) {
        // 值对象克隆（简化：浅拷贝）
        ;(new_ as unknown as Record<string, unknown>)[key] = val
      } else {
        ;(new_ as unknown as Record<string, unknown>)[key] = val
      }
    }
    // 重置 derivation
    new_._derivation = new Derivation(new_)
    new_._derivation.origin = this
    new_._derivation.method = '__deepcopy__'
    return new_
  }

  // ---- offset 相关 ----

  /**
   * 获取在此 Stream 内的 offset（简化版，直接返回 this.offset）。
   *  base
   */
  getOffsetBySite(_site?: unknown): OffsetQL {
    return this.offset
  }

  /**
   * 设置 offset。
   */
  setOffsetBySite(_site: unknown, offset: OffsetQL): void {
    this.offset = offset
  }

  /**
   * 获取在层级结构中的绝对 offset。
   * 简化：无层级结构，直接返回 offset。
   */
  getOffsetInHierarchy(_site?: unknown): OffsetQL {
    return this.offset
  }

  // ---- 导航----
  // 利用 activeSite（单值，最后加入的 Stream）反查。

  /**
   * 取此元素在所属 Stream 中的下一个元素。
   * @param className 可选类名过滤（只取该类）
   */
  next(className?: string): SongXmlObject | undefined {
    const site = this.activeSite
    if (isNil(site)) return undefined
    const elements = (site as unknown as { elements: readonly SongXmlObject[] }).elements
    const idx = elements.indexOf(this)
    if (idx < 0 || idx >= elements.length - 1) return undefined
    if (isNil(className)) return elements[idx + 1]
    for (let i = idx + 1; i < elements.length; i++) {
      if (elements[i].classes.includes(className)) return elements[i]
    }
    return undefined
  }

  /**
   * 取此元素在所属 Stream 中的上一个元素。
   */
  previous(className?: string): SongXmlObject | undefined {
    const site = this.activeSite
    if (isNil(site)) return undefined
    const elements = (site as unknown as { elements: readonly SongXmlObject[] }).elements
    const idx = elements.indexOf(this)
    if (idx <= 0) return undefined
    if (isNil(className)) return elements[idx - 1]
    for (let i = idx - 1; i >= 0; i--) {
      if (elements[i].classes.includes(className)) return elements[i]
    }
    return undefined
  }

  /**
   * 沿所属 Stream 查找某类的对象。
   * 简化：在 activeSite 的元素中按 offset 查（先向前、再向后）。
   * @param className 类名
   */
  getContextByClass(className: string): SongXmlObject | undefined {
    const site = this.activeSite
    if (isNil(site)) return undefined
    const elements = (site as unknown as { elements: readonly SongXmlObject[] }).elements
    const idx = elements.indexOf(this)
    // 先向后（offset >= 当前）找
    for (let i = idx >= 0 ? idx : 0; i < elements.length; i++) {
      if (elements[i].classes.includes(className)) return elements[i]
    }
    // 再向前
    for (let i = (idx >= 0 ? idx - 1 : elements.length - 1); i >= 0; i--) {
      if (elements[i].classes.includes(className)) return elements[i]
    }
    return undefined
  }

  /**
   * 取所有该类上下文。
   */
  getAllContextsByClass(className: string): SongXmlObject[] {
    const site = this.activeSite
    if (isNil(site)) return []
    const elements = (site as unknown as { elements: readonly SongXmlObject[] }).elements
    return elements.filter(e => e.classes.includes(className))
  }

  // ---- spanner 反向查询----

  /**
   * 反查跨越本元素的 Spanner。
   *
   * 原实现靠 `sites.getSitesByClass('SpannerStorage')` 动态遍历 sites
   * JS 改为读取 {@link spannerSites} 预登记数组（由 Spanner.addSpannedElements 维护）。
   *
   * @param classFilterList 可选，按 spanner 类名过滤（如 `['Slur']`、`'Crescendo'`）。
   * @returns 跨越本元素的 Spanner 列表。
   */
  getSpannerSites(classFilterList?: string | string[]): I_SpannerLike[] {
    if (isNil(classFilterList)) {
      return this.spannerSites
    }
    const wanted = Array.isArray(classFilterList) ? classFilterList : [classFilterList]
    return this.spannerSites.filter(sp =>
      wanted.some(c => sp.classes.includes(c)),
    )
  }

  // ---- clearCache----

  /**
   * 清除派生缓存。
   * 基类默认空操作；Stream/Duration 等子类覆盖以清各自缓存。
   */
  clearCache(): void {
    // 基类空实现，子类覆盖
  }

  // ---- beat / measureNumber / seconds----
  // 这些属性需要从所属 Stream 的 TimeSignature/MetronomeMark 推导。
  // 简化：若 activeSite 有信息则返回，否则 undefined。

  /**
   * 小节号。
   * 若所属 Stream 是 Measure，返回其 number；否则 undefined。
   */
  get measureNumber(): number | undefined {
    const site = this.activeSite
    if (isDefined(site) && 'number' in site) {
      const n = (site as unknown as { number: number }).number
      return isNumber(n) ? n : undefined
    }
    return undefined
  }

  /**
   * 节拍位置。
   * 简化：基于 offset 和所属 Measure 的 TimeSignature.beatDuration 计算。
   */
  get beat(): number | undefined {
    const site = this.activeSite
    if (isNil(site)) return undefined
    const ts = (site as unknown as { timeSignature?: { beatDuration: { quarterLength: { toNumber: () => number } } } }).timeSignature
    if (isNil(ts)) return undefined
    const beatQl = ts.beatDuration.quarterLength.toNumber()
    if (beatQl <= 0) return undefined
    // 相对 Stream 的 offset（简化：用 this.offset）
    const offset = this.offset instanceof Fraction ? this.offset.toNumber() : this.offset
    return offset / beatQl
  }

  /** 节拍字符串。 */
  get beatStr(): string | undefined {
    const b = this.beat
    return isNil(b) ? undefined : String(Math.floor(b) + 1) + '.' + String(Math.round(((b - Math.floor(b)) * beatQlForStr(this)) + 1))
  }

  /** 一拍的 Duration。 */
  get beatDuration(): Duration | undefined {
    const site = this.activeSite
    if (isNil(site)) return undefined
    const ts = (site as unknown as { timeSignature?: { beatDuration: Duration } }).timeSignature
    return isNil(ts) ? undefined : ts.beatDuration
  }

  /** 节拍强度。 */
  get beatStrength(): number | undefined {
    const site = this.activeSite
    if (isNil(site)) return undefined
    const ts = (site as unknown as { timeSignature?: { beatOffsets: number[] } }).timeSignature
    if (isNil(ts)) return undefined
    const offsets = ts.beatOffsets
    // 若 offset 恰在某拍起点，强度 1.0；否则较弱
    return offsets.some(o => fracEqual(o, this.offset)) ? 1.0 : 0.5
  }

  /**
   * 秒数。
   * 简化：基于 quarterLength 和所属 Stream 的 MetronomeMark 计算。
   */
  get seconds(): number | undefined {
    const site = this.activeSite
    if (isNil(site)) return undefined
    const mm = (site as unknown as { _tempo?: number })._tempo
    if (isNil(mm) || mm <= 0) return undefined
    const ql = this.quarterLength instanceof Fraction ? this.quarterLength.toNumber() : this.quarterLength
    return (60 / mm) * ql
  }

  /** 秒数字符串。 */
  get secondsStr(): string | undefined {
    const s = this.seconds
    return isNil(s) ? undefined : String(Math.round(s * 100) / 100)
  }

  // ---- split----
  // 基类提供默认实现，依赖子类（Note/Chord/Rest）的具体切分。

  /**
   * 在指定 quarterLength 处切分元素。
   * 返回 { left, right }：left 时值=quarterLength，right 时值=剩余。
   * 基类默认返回自身两份（子类 Note/Chord/Rest 覆盖真正切分）。
   */
  splitAtQuarterLength(quarterLength: OffsetQL): { left: SongXmlObject; right: SongXmlObject } {
    void quarterLength
    return { left: this, right: this }
  }

  /**
   * 按多个 quarterLength 切分。
   * 返回切分后的元素数组。
   */
  splitByQuarterLengths(quarterLengths: OffsetQL[]): SongXmlObject[] {
    if (quarterLengths.length === 0) return [this]
    const result: SongXmlObject[] = []
    let remaining: SongXmlObject = this.clone()
    for (const ql of quarterLengths) {
      if (fracLessOrEqual(remaining.quarterLength, ql)) {
        result.push(remaining)
        return result
      }
      const { left, right } = remaining.splitAtQuarterLength(ql)
      result.push(left)
      remaining = right
    }
    result.push(remaining)
    return result
  }

  /**
   * 在每个 Duration 组件边界切分。
   * 基类默认返回自身（子类覆盖）。
   */
  splitAtDurations(): { left: SongXmlObject; right: SongXmlObject } {
    return { left: this, right: this }
  }

  // ---- write/show----
  // 委托给序列化器（Score 已有 render/toMidi；通用对象包装为 Score）。

  /**
   * 写出为指定格式字符串。
   *
   * 默认 'musicxml'：走 GeneralObjectExporter。'midi' 在 Score 上调用 toMidi。
   * 本方法不直接依赖 converter 调度层（避免 base ↔ converter 循环依赖）
   * converter.write 作为顶层 API 单独提供，二者产出等价。
   * fp 参数保留兼容但浏览器环境不落盘（由外层处理下载）。
   */
  write(format: string = 'musicxml', fp?: string): string | Uint8Array {
    // 优先委托 converter 调度层（注册表注入，解循环依赖
    const registry = tryWriteRegistry()
    if (isDefined(registry)) {
      return registry.write(this, format, fp)
    }
    // 回退：converter 未加载时（如纯对象模型场景）
    if (format === 'midi') {
      throw new Error('write(midi) 需 converter 调度层或 Score.toMidi()')
    }
    const data = this.toMusicXmlString()
    // fp 传入时：浏览器环境不支持写文件，由外层处理下载
    void fp
    return data
  }

  /** show：同 write 但返回字符串。 */
  show(format: 'musicxml' = 'musicxml'): string {
    const data = this.write(format)
    return isString(data) ? data : `<${data.length} bytes>`
  }

  /**
   * 转为 MusicXML 字符串（内部辅助，避免循环依赖）。
   */
  protected toMusicXmlString(): string {
    // 通用对象无法直接序列化；子类（Score 等）覆盖此方法
    return `<!-- ${this.constructor.name} cannot be written to MusicXML directly -->`
  }

  /**
   * 容器层级。
   * 返回从根 Stream 到此元素的容器链。简化：基于 activeSite 单值。
   */
  containerHierarchy(): SongXmlObject[] {
    const chain: SongXmlObject[] = []
    let current: SongXmlObject | undefined = this.activeSite
    while (isDefined(current)) {
      chain.unshift(current)
      current = (current as { activeSite?: SongXmlObject }).activeSite
    }
    return chain
  }

  /**
   * 是否格式良好。
   * 基类默认 true；子类可覆盖做具体校验。
   */
  wellFormed(): boolean {
    return true
  }

  // ---- contextSites / informSites / purgeLocations / purgeOrphans ----
  //
  // contextSites 完整实现基于 sites 多容器机制 + derivation.chain，较为复杂；
  // 本库做了简化：基于 activeSite 单值链（Stream.containerHierarchy 的逆过程），
  // 返回 { site, offset, recurseType } 元组数组。

  /**
   * 生成器风格的上下文站点列表。
   *
   *  通过 sites 多容器 + derivation.chain 遍历；JS 简化：沿 activeSite 链向上。
   * 返回 `{ site, offset, recurseType }` 数组：
   * - 第一个站点是 self（offset=0，recurseType='elementsFirst'）
   * 之后逐级向外（activeSite 链），每级 offset 累加。
   *
   * @param opts.sortByCreationTime - 不支持（JS 单值 activeSite 无多站点）。
   * @param opts.returnSortTuples - 若 true，offset 字段返回 SortTuple。
   */
  *contextSites(opts: {
    sortByCreationTime?: boolean | 'reverse'
    returnSortTuples?: boolean
    followDerivation?: boolean
  } = {}): Generator<I_ContextTuple | I_ContextSortTuple, void, undefined> {
    const returnSortTuples = defaultTo(opts.returnSortTuples, false)
    // callerFirst: self 作为第一个站点
    if (this.isStream) {
      // Stream 自身的 contextSites 第一个元素是 self
      if (returnSortTuples) {
        const st = (this as unknown as { sortTuple: () => SortTuple }).sortTuple()
          .modify({ offset: 0, priority: Number.NEGATIVE_INFINITY })
        yield { site: this, offset: st, recurseType: 'elementsFirst' } as I_ContextSortTuple
      } else {
        yield { site: this, offset: 0, recurseType: 'elementsFirst' } as I_ContextTuple
      }
    }
    // 沿 activeSite 链向上（简化版 sites.yieldSites）
    let current: SongXmlObject | undefined = this.activeSite
    let accumulatedOffset: OffsetQL = this.offset
    const visited = new Set<SongXmlObject>([this])
    while (isDefined(current)) {
      if (visited.has(current)) break
      visited.add(current)
      const isStreamObj = (current as unknown as { isStream?: boolean }).isStream === true
      if (isStreamObj) {
        const recurseType = defaultTo((current as unknown as { recursionType?: T_RecurseType }).recursionType, 'flatten')
        if (returnSortTuples) {
          const st = (current as unknown as { sortTuple?: () => SortTuple }).sortTuple?.()
          if (isDefined(st)) {
            yield {
              site: current,
              offset: st.modify({ offset: accumulatedOffset }),
              recurseType,
            } as I_ContextSortTuple
          }
        } else {
          yield { site: current, offset: accumulatedOffset, recurseType } as I_ContextTuple
        }
      }
      // 累加 offset（父级 offset + 当前 offset）
      accumulatedOffset = fracAdd(defaultTo(current.offset, 0) as OffsetQL, accumulatedOffset)
      current = (current as { activeSite?: SongXmlObject }).activeSite
    }
  }

  /**
   * 通知所属站点元素已变更。
   *
   *  遍历 sites.get 调用每个 Stream 的 coreElementsChanged。
   * JS 简化：仅通知 activeSite（单值）。
   *
   * @param changedInformation - 变更信息（未使用，保留签名兼容）。
   */
  informSites(changedInformation?: Record<string, unknown>): void {
    void changedInformation
    const site = this.activeSite
    if (isDefined(site) && isFunction((site as unknown as { coreElementsChanged?: () => void }).coreElementsChanged)) {
      ;(site as unknown as { coreElementsChanged: () => void }).coreElementsChanged()
    }
  }

  /**
   * 清除已不存在的 location 引用。
   *
   *  调用 sites.purgeLocations 清理失效的弱引用 location。
   * JS 简化版（单值 activeSite，无弱引用 location 列表）：no-op，保留签名兼容。
   *
   * @param rescanIsDead - 是否重新扫描死引用（未使用）。
   */
  purgeLocations(rescanIsDead = false): void {
    void rescanIsDead
    // JS 单值 activeSite 模型无 location 列表，无需清理。
  }

  /**
   * 清除孤儿站点。
   *
   *  遍历 sites.yieldSites，移除不再包含本元素的 Stream 引用。
   * JS 简化版（单值 activeSite）：若 activeSite 不再包含本元素，置空。
   *
   * @param excludeStorageStreams - 是否排除 SpannerStorage/VariantStorage（默认 true）。
   */
  purgeOrphans(excludeStorageStreams = true): void {
    void excludeStorageStreams
    const site = this.activeSite
    if (isNil(site)) return
    const isStreamObj = (site as unknown as { isStream?: boolean }).isStream === true
    if (!isStreamObj) return
    // 若 activeSite 不再包含本元素，清除引用
    const elements = (site as unknown as { _elements?: SongXmlObject[] })._elements
    if (isArray(elements) && !elements.includes(this)) {
      this.activeSite = undefined
    }
  }

  // ---- 其他工具 ----

  /**
   * 将数字转为整数或浮点。
   */
  protected static _numToIntOrFloat = numToIntOrFloat

  /** 序列化为 MusicXML JSX 元素（子类必须覆盖）。 */
  abstract toElement(): ReactElement

  protected override _reprInternal(): string {
    if (this.id !== undefined) return `id=${this.id}`
    return super._reprInternal()
  }
}

/** beatStr 辅助：取 beatDuration 的 quarterLength（避免循环）。 */
function beatQlForStr(el: SongXmlObject): number {
  const bd = (el as unknown as { beatDuration?: { quarterLength: { toNumber: () => number } } }).beatDuration
  return isNil(bd) ? 1 : bd.quarterLength.toNumber()
}
