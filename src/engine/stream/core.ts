import { SongXmlObject } from '@engine/base'
import type { T_RecurseType } from '@engine/base'
import { StreamException } from '@engine/exceptions21'
import { opFrac, fracAdd, fracEqual, fracGreater, fracLess } from '@engine/common/numberTools'
import type { OffsetQL } from '@engine/common/numberTools'
import isNumber from 'lodash/isNumber'
import defaultTo from 'lodash/defaultTo'
import { StreamStyle } from '@engine/style'
import type { Style } from '@engine/style'

/**
 * Stream 内部数据结构核心。
 *
 * **叶子基础模块**（向上仅依赖 base）：
 * - `_elements` + `_endElements` 的存储与底层操作（insert/storeAtEnd/remove/replace）
 * - 排序状态（isSorted）/ 扁平标志（isFlat）
 * - offset 规约（opFrac）
 *
 * 简化：offset 直接存元素自身（不还原 `_offsetDict`/sites/weakref 多容器机制
 * 设计前提是"一个音符只属于一个 Stream"）。
 *
 * Stream（base.ts）在此基础上构建 append/insert/remove 等高层语义。
 */
export abstract class StreamCore extends SongXmlObject {
  static className = 'StreamCore'
  /** 是否为 Stream（实例属性，Stream 子类覆盖为 true）。 isStream。 */
  readonly isStream: boolean = false

  /** Stream 默认使用 StreamStyle（含 printPartName/printPartAbbreviation/measureNumbering 等）。 */
  protected override get _styleClass(): new () => Style {
    return StreamStyle
  }

  /**
   * 递归搜索类型。
   * Stream 基类默认 'elementsFirst'；Part 覆盖为 'flatten'；Score 覆盖为 'elementsOnly'。
   * 用于 contextSites 决定在站点中如何搜索上下文。
   */
  recursionType: T_RecurseType = 'elementsFirst'

  /** 有序元素列表（插入序，非保证排序）。 _elements。 */
  protected _elements: SongXmlObject[] = []

  /** 末尾元素列表（如 final barline）。 */
  protected _endElements: SongXmlObject[] = []

  /** _elements 是否已排序。 isSorted。 */
  protected isSorted = true

  /** 是否无嵌套 Stream（flat）。 isFlat。 */
  isFlat = true

  /**
   * 最高时间缓存。
   * undefined=未缓存，下次 highestTime getter 重算。
   */
  protected _cachedHighestTime: OffsetQL | undefined = undefined

  /**
   * highestTime 访问器（Stream 子类提供实际计算，此处为类型占位）。
   *
   */
  get highestTime(): OffsetQL {
    // Stream 覆盖此方法返回实际计算值；此处兜底
    if (this._cachedHighestTime !== undefined) return this._cachedHighestTime
    let max: OffsetQL = 0
    for (const e of this._elements) {
      const end = fracAdd(e.offset, e.quarterLength)
      if (fracGreater(end, max)) max = end
    }
    return max
  }

  /**
   * 设置 highestTime 缓存。
   */
  protected _setHighestTime(value: OffsetQL): void {
    this._cachedHighestTime = value
  }

  /** 元素个数（含末尾元素）。 */
  get length(): number {
    return this._elements.length + this._endElements.length
  }

  /** 主体元素数（不含末尾元素， coreLength）。 */
  get coreLength(): number {
    return this._elements.length
  }

  /** 取所有主体元素（插入序，不含末尾元素）。 */
  get elements(): readonly SongXmlObject[] {
    return this._elements
  }

  /** 取所有末尾元素。 */
  get endElements(): readonly SongXmlObject[] {
    return this._endElements
  }

  /** 取所有元素（主体 + 末尾）。 */
  get allElements(): readonly SongXmlObject[] {
    return [...this._elements, ...this._endElements]
  }

  /**
   * 底层插入器。
   *
   * 在指定 offset 插入元素，不推进 highestTime。
   * 回填 activeSite（单值， sites.activeSite 简化版）。
   * 自动调用 {@link coreElementsChanged} 维护脏状态。
   */
  coreInsert(offset: OffsetQL, element: SongXmlObject): void {
    this.coreSetElementOffset(element, offset, { addElement: false })
    this.coreSelfActiveSite(element)
    this._elements.push(element)
    this.coreElementsChanged()
  }

  /**
   * 底层追加。
   *
   * 在 highestTime 处追加，推进 highestTime。
   */
  coreAppend(element: SongXmlObject): void {
    const ht = this.highestTime
    this.coreSetElementOffset(element, ht, { addElement: false })
    this.coreSelfActiveSite(element)
    this._elements.push(element)
    // 推进 highestTime：无 duration 的元素（如 Dynamic）不推进 offset
    const elQl = element.quarterLength
    if (isNumber(elQl) && elQl > 0) {
      this._setHighestTime(fracAdd(ht, elQl))
    }
    this.coreElementsChanged()
  }

  /**
   * 设置元素 offset。
   *
   * 简化模型：offset 直接存元素自身（无 _offsetDict）。
   * @param addElement 若为 true，表示元素即将被加入（offsetDict 占位）
   * @param setActiveSite 是否回填 activeSite
   */
  coreSetElementOffset(
    element: SongXmlObject,
    offset: OffsetQL,
    { addElement = false, setActiveSite = true }: { addElement?: boolean; setActiveSite?: boolean } = {},
  ): void {
    element.offset = opFrac(offset)
    if (setActiveSite) {
      this.coreSelfActiveSite(element)
    }
    void addElement
  }

  /**
   * 设置 activeSite。
   * 简化模型：单值字段（最后被加入的 Stream）。
   */
  coreSelfActiveSite(element: SongXmlObject): void {
    ;(element as { activeSite?: StreamCore }).activeSite = this
  }

  /**
   * 元素变更后的统一处理。
   *
   * 清 isSorted、重算 isFlat、清缓存。所有变异操作都应调用此方法。
   * @param updateIsFlat 是否重算 isFlat（默认 true）
   * @param clearIsSorted 是否清 isSorted（默认 true）
   * @param keepIndex 是否保留 index 缓存（默认 false）
   */
  coreElementsChanged({
    updateIsFlat = true,
    clearIsSorted = true,
    keepIndex = false,
  }: {
    updateIsFlat?: boolean
    clearIsSorted?: boolean
    keepIndex?: boolean
  } = {}): void {
    if (clearIsSorted) {
      this.isSorted = false
    }
    if (updateIsFlat) {
      this.isFlat = true
      // 任一元素是 Stream 则非 flat
      for (const e of this._elements) {
        if (e instanceof StreamCore) {
          this.isFlat = false
          break
        }
      }
    }
    // 清缓存（_cache 在  是 dict，此处 _cachedOffsetMap 等）
    this.clearCache()
    void keepIndex
  }

  /**
   * 清除派生缓存。
   * 子类可覆盖以清除更多缓存。
   */
  clearCache(): void {
    // 基类：清 highestTime 缓存（下次 highestTime getter 重算）
    this._cachedHighestTime = undefined
  }

  /**
   * 按 JS 引用查找元素。
   * 在 _elements 和 _endElements 中查找，返回匹配元素或 undefined。
   */
  coreGetElementByMemoryLocation(obj: SongXmlObject): SongXmlObject | undefined {
    for (const e of this._elements) {
      if (e === obj) return e
    }
    for (const e of this._endElements) {
      if (e === obj) return e
    }
    return undefined
  }

  /**
   * 添加元素前的校验。
   *
   * 校验：不能把 Stream 自身加入自身（自包含），元素必须是 SongXmlObject。
   * @param checkRedundancy 是否检查重复（简化：不查，因音符绝对新建）
   */
  coreGuardBeforeAddElement(element: SongXmlObject, { checkRedundancy = true }: { checkRedundancy?: boolean } = {}): void {
    if (element === this) {
      throw new StreamException('Cannot place a Stream inside itself (or a Stream inside a derived Stream).')
    }
    void checkRedundancy
  }

  /**
   * 复制为派生。
   *
   * 克隆本 Stream 并设置 derivation.method/origin。
   * @param methodName 派生方法名（如 'flat'、'transpose'）
   * @param recurse 是否递归设置子元素的 derivation
   * @param deep 是否深拷贝（默认 true）
   */
  coreCopyAsDerivation(methodName: string, { recurse = true, deep = true }: { recurse?: boolean; deep?: boolean } = {}): this {
    const post = this.clone() as this
    post.derivation.method = methodName
    post.derivation.origin = this
    if (recurse && deep) {
      // 递归设置子元素 derivation
      for (const e of post._elements) {
        e.derivation.method = methodName
        e.derivation.origin = defaultTo(this.coreGetElementByMemoryLocation(e), e)
      }
    }
    return post
  }

  /**
   * 底层末尾存储。
   * push 到 _endElements。不设置 atEnd（末尾语义由 classSortOrder/sortTuple 决定）。
   */
  coreStoreAtEnd(element: SongXmlObject): void {
    this._endElements.push(element)
  }

  /**
   * 底层移除。
   * 从 _elements 或 _endElements 中移除元素。返回是否找到并移除。
   */
  coreRemove(element: SongXmlObject): boolean {
    let idx = this._elements.indexOf(element)
    if (idx >= 0) {
      this._elements.splice(idx, 1)
      this.isSorted = false
      return true
    }
    idx = this._endElements.indexOf(element)
    if (idx >= 0) {
      this._endElements.splice(idx, 1)
      return true
    }
    return false
  }

  /**
   * 底层替换。
   * 用 newElement 替换 oldElement（在 _elements 或 _endElements 中）。
   * 返回是否找到并替换。
   */
  coreReplace(oldElement: SongXmlObject, newElement: SongXmlObject): boolean {
    let idx = this._elements.indexOf(oldElement)
    if (idx >= 0) {
      newElement.offset = opFrac(oldElement.offset)
      ;(newElement as { activeSite?: StreamCore }).activeSite = this
      this._elements[idx] = newElement
      this.isSorted = false
      return true
    }
    idx = this._endElements.indexOf(oldElement)
    if (idx >= 0) {
      this._endElements[idx] = newElement
      return true
    }
    return false
  }

  /** 元素在当前 Stream 内的 offset。简化版直接读 element.offset。 */
  elementOffset(element: SongXmlObject): OffsetQL {
    return element.offset
  }

  /** 按 offset 排序 _elements（惰性调用）。 */
  protected sortElements(): void {
    if (this.isSorted) return
    this._elements.sort((a, b) => {
      if (!fracEqual(a.offset, b.offset)) {
        return fracLess(a.offset, b.offset) ? -1 : 1
      }
      return a.classSortOrder - b.classSortOrder
    })
    this.isSorted = true
  }
}

// opFrac 实现已迁至 @engine/common/numberTools.ts（canonicalizeFloat），
// 集中所有分数/浮点处理。
// 新代码应直接用 @engine/common/numberTools 的 canonicalizeFloat。
