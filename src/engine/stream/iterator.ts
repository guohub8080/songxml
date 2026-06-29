/**
 * Stream 迭代器模块。
 *
 * StreamIterator: 用于遍历 Stream 的迭代器，支持过滤/递归。
 * RecursiveIterator: 递归遍历嵌套 Stream。
 * StreamFilter: 过滤器基类。
 */

import type { SongXmlObject } from '@engine/base'
import type { Stream } from '@engine/stream/base'
import {
  StreamFilter,
  StopFilterIteration,
  ClassFilter,
  OffsetFilter,
} from '@engine/stream/filters'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import isFunction from 'lodash/isFunction'

/**
 * Stream 迭代器。
 *
 * 支持：
 * - 非递归遍历
 * - 按类过滤（getElementsByClass）
 * - 按 offset 范围过滤
 * - 链式过滤
 * - .stream 返回新 Stream
 * - .first / .last
 * - activeSite 设置（简化）
 */
export class StreamIterator<T extends SongXmlObject = SongXmlObject> {
  static className = 'StreamIterator'
  srcStream: Stream
  srcStreamElements: readonly SongXmlObject[]
  elementIndex = 0
  streamLength: number
  overrideDerivation: string | undefined

  /** 过滤器列表。 */
  protected filters: StreamFilter[] = []

  constructor(srcStream: Stream, filters: StreamFilter[] = []) {
    this.srcStream = srcStream
    this.srcStreamElements = srcStream.elements
    this.streamLength = this.srcStreamElements.length
    this.filters = filters
  }

  /**
   * 创建一个既是迭代器又完全数组兼容的代理对象（ StreamIterator 的 array-like 行为）。
   *
   *  的 StreamIterator 支持 `notes[0]`、`notes.length`、`for n in notes`、
   * `notes.stream` 同时存在。用 Proxy 把数组下标访问代理到 getFilteredElements
   * 使 `notes[0]`、`[...notes]`、`for...of`、`.length`、`.map` 全部可用
   * 同时保留 `.getElementsByClass` 链式、`.stream`、`.first` 等迭代器方法。
   */
  asArrayLike(): StreamIterator<T> & T[] {
    const self = this
    return new Proxy(self as unknown as object, {
      get(target, prop, receiver) {
        // 数字索引 → getFilteredElements 项
        if (isString(prop) && /^-?\d+$/.test(prop)) {
          const idx = Number(prop)
          const els = self.getFilteredElements()
          return idx < 0 ? els[els.length + idx] : els[idx]
        }
        // 数组方法（map/filter/find/some/forEach 等）→ 委托到 getFilteredElements
        if (isString(prop) && prop in Array.prototype) {
          const els = self.getFilteredElements()
          const fn = (Array.prototype as unknown as Record<string, unknown>)[prop]
          if (isFunction(fn)) {
            return (...args: unknown[]) => (fn as (...a: unknown[]) => unknown).apply(els, args)
          }
        }
        return Reflect.get(target, prop, receiver)
      },
      has(target, prop) {
        if (isString(prop) && /^\d+$/.test(prop)) {
          return Number(prop) < self.getFilteredElements().length
        }
        return Reflect.has(target, prop)
      },
    }) as unknown as StreamIterator<T> & T[]
  }

  /** 迭代（ __iter__）。 */
  [Symbol.iterator](): Iterator<T> {
    const elements = this.getFilteredElements()
    let i = 0
    return {
      next() {
        if (i < elements.length) {
          return { value: elements[i++] as T, done: false }
        }
        return { value: undefined as unknown as T, done: true }
      },
    }
  }

  /**
   * 获取过滤后的元素列表。
   * 捕获 {@link StopFilterIteration}
   * 遇到短路信号即停止处理剩余元素。
   */
  getFilteredElements(): SongXmlObject[] {
    let elements = [...this.srcStreamElements]
    for (const filter of this.filters) {
      const result: SongXmlObject[] = []
      for (const e of elements) {
        let keep: boolean
        try {
          keep = filter.matches(e)
        } catch (err) {
          if (err instanceof StopFilterIteration) break
          throw err
        }
        if (keep) result.push(e)
      }
      elements = result
    }
    return elements
  }

  /** 按类过滤（ .getElementsByClass）。返回新迭代器（保留递归性）。 */
  getElementsByClass<K extends SongXmlObject>(klass: new (...args: unknown[]) => K): StreamIterator<K> {
    const classFilter = new ClassFilter(klass)
    return this.cloneWithFilter(classFilter) as unknown as StreamIterator<K>
  }

  /**
   * 按 offset 范围过滤（ .getElementsByOffset）。
   *  的 OffsetFilter 完整语义。
   */
  getElementsByOffset(
    offsetStart: number,
    offsetEnd?: number,
    includeEndBoundary = true,
  ): this {
    return this.cloneWithFilter(
      new OffsetFilter(offsetStart, offsetEnd, { includeEndBoundary })
    ) as this
  }

  /**
   * 添加自定义过滤器。
   * 返回新迭代器（链式）。
   */
  addFilter(filter: StreamFilter): StreamIterator<T> {
    return this.cloneWithFilter(filter)
  }

  /**
   * 批量添加过滤器。
   */
  addFilters(filters: StreamFilter[]): StreamIterator<T> {
    let result: StreamIterator<T> = this
    for (const f of filters) {
      result = result.cloneWithFilter(f)
    }
    return result
  }

  /**
   * 返回追加过滤器后的同型克隆（子类覆盖以保留递归性等特性）。
   * 基类：新建 StreamIterator（共享 filters + 快照元素）。
   */
  protected cloneWithFilter(filter: StreamFilter): StreamIterator<T> {
    const newFilters = [...this.filters, filter]
    const cloned = new StreamIterator<T>(this.srcStream, newFilters)
    // 共享已计算的元素快照（RecursiveIterator 会在子类覆盖此方法保留递归快照）
    cloned.srcStreamElements = this.srcStreamElements
    cloned.streamLength = this.srcStreamElements.length
    return cloned
  }

  /** 第一个元素（ .first）。 */
  first(): T | undefined {
    const elements = this.getFilteredElements()
    return elements[0] as T | undefined
  }

  /** 最后一个元素（ .last）。 */
  last(): T | undefined {
    const elements = this.getFilteredElements()
    return elements[elements.length - 1] as T | undefined
  }

  /** 返回新 Stream（ .stream）。 */
  stream(): Stream {
    const newStream = new (this.srcStream.constructor as new () => Stream)()
    const elements = this.getFilteredElements()
    for (const e of elements) {
      newStream.append(e)
    }
    return newStream
  }

  /** 长度。 */
  get length(): number {
    return this.getFilteredElements().length
  }

  /** 按索引取（ __getitem__）。 */
  get(index: number): T | undefined {
    const elements = this.getFilteredElements()
    return elements[index] as T | undefined
  }

  /** 转数组。 */
  toArray(): T[] {
    return this.getFilteredElements() as T[]
  }

  /** map（ .map）。 */
  map<U>(fn: (e: T) => U): U[] {
    return this.getFilteredElements().map(e => fn(e as T))
  }

  /** forEach（ .forEach）。 */
  forEach(fn: (e: T) => void): void {
    this.getFilteredElements().forEach(e => fn(e as T))
  }
}

/**
 * 递归迭代器。
 *
 * 递归遍历嵌套 Stream 的所有元素。
 */
export class RecursiveIterator<T extends SongXmlObject = SongXmlObject> extends StreamIterator<T> {
  static className = 'RecursiveIterator'
  private recursiveElements: SongXmlObject[]

  constructor(srcStream: Stream, filters: StreamFilter[] = []) {
    super(srcStream, filters)
    this.recursiveElements = this.collectRecursive(srcStream)
    this.srcStreamElements = this.recursiveElements
    this.streamLength = this.recursiveElements.length
  }

  /**
   * 覆盖：链式过滤时保留递归性（共享已收集的递归元素快照）。
   */
  protected override cloneWithFilter(filter: StreamFilter): StreamIterator<T> {
    const newFilters = [...this.filters, filter]
    const cloned = new RecursiveIterator<T>(this.srcStream, newFilters)
    // 共享递归快照，避免重复递归收集
    cloned.recursiveElements = this.recursiveElements
    cloned.srcStreamElements = this.recursiveElements
    cloned.streamLength = this.recursiveElements.length
    return cloned
  }

  /** 递归收集所有元素。 */
  private collectRecursive(stream: Stream): SongXmlObject[] {
    const result: SongXmlObject[] = []
    const stack: SongXmlObject[] = [...stream.elements]
    while (stack.length > 0) {
      const e = stack.shift()!
      result.push(e)
      // 如果是 Stream，递归
      if (e.classes.includes('Stream')) {
        const subStream = e as unknown as Stream
        stack.unshift(...subStream.elements)
      }
    }
    return result
  }
}

// ---- 过滤器（从 filters.ts 叶子模块导入）----
// filters.ts 是叶子基础模块（只依赖 base 类型）。
// 重导出以保持向后兼容（旧代码从 iterator 导入过滤器）。
export {
  StreamFilter, StopFilterIteration,
  ClassFilter, ClassNotFilter,
  OffsetFilter, OffsetHierarchyFilter,
  IdFilter, IsFilter, IsNotFilter, GroupFilter,
} from '@engine/stream/filters'

