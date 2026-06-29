/**
 * Stream 过滤器模块。
 *
 * **叶子基础模块**：只依赖 base 类型和数字工具，不引用 Stream 运行时。
 *
 * 设计前提：每个音符绝对新建、不被多个 Stream 同时引用
 * offset 直接存元素自身（无 sites/_offsetDict）。因此过滤器的 offset 查询
 * 直接读 `element.offset`，不需要 iterator 提供 stream-scoped offset。
 *
 * 过滤器协议：实现 {@link StreamFilter.matches}，返回 true 保留元素，false 排除。
 * 可抛 {@link StopFilterIteration} 表示后续元素都不可能匹配（短路优化）。
 *
 *
 * - {@link StreamFilter}（基类）
 * - {@link IsFilter}（按实例引用，支持 target 元组 + numToFind 短路）
 * - {@link IsNotFilter}（IsFilter 取反）
 * - {@link IdFilter}（按 id，大小写归一）
 * - {@link ClassFilter}（按类，支持构造器或字符串类名，classList + classSet）
 * - {@link ClassNotFilter}（ClassFilter 取反）
 * - {@link GroupFilter}（按 groups，groupFilterList 列表 OR）
 * - {@link OffsetFilter}（按 offset 区间，完整字段 + isElementOffsetInRange）
 * - {@link OffsetHierarchyFilter}（offset 区间 + 层级偏移）
 */

import type { SongXmlObject } from '@engine/base'
import { Fraction } from '@engine/common/Fraction'
import { fracAdd } from '@engine/common/numberTools'
import isString from 'lodash/isString'
import isNumber from 'lodash/isNumber'
import isNil from 'lodash/isNil'

/**
 * offset 规约到 number。
 * 过滤器只需 number 比较。
 */
function toNumberOffset(value: number | Fraction): number {
  if (value instanceof Fraction) return value.toNumber()
  return value
}

/** 过滤器短路异常。 */
export class StopFilterIteration extends Error {
  static className = 'StopFilterIteration'
  constructor() {
    super('StopFilterIteration')
    this.name = 'StopFilterIteration'
  }
}

/** 类列表项：构造器或字符串类名。 */
export type T_ClassListItem = (new (...args: unknown[]) => SongXmlObject) | string

// ---- 基类 ----

/**
 * 过滤器基类。
 *
 * 子类覆盖 {@link StreamFilter.matches}。默认返回 true（保留所有）。
 * `derivationStr` 记录派生 Stream 的方法名。
 */
export class StreamFilter {
  static className = 'StreamFilter'
  /** 派生方法名。 */
  derivationStr = 'streamFilter'

  /** 重置内部游标。 */
  reset(): void {
    // 基类空实现，子类覆盖
  }

  /**
   * 判定元素是否保留。
   * 返回 true 保留，false 排除。
   * 可抛 {@link StopFilterIteration} 表示后续都不可能匹配。
   *
   * 注意： 的 __call__(item, iterator) 接收 iterator 参数
   * （用于 stream-scoped offset 和 stopAfterEnd）。本简化模型 offset 存元素自身
   * 不需要 iterator，故签名只取 element。
   */
  matches(element: SongXmlObject): boolean {
    return true
  }
}

// ---- IsFilter ----

/**
 * 按实例引用相等过滤。
 *
 * `target` 是元素元组（可多个，OR 关系）。
 * `numToFind` 用于短路：每找到一个减 1，归零后抛 StopFilterIteration。
 */
export class IsFilter extends StreamFilter {
  static className = 'IsFilter'
  override derivationStr = 'is'
  /** 目标元素元组。 */
  target: readonly SongXmlObject[]
  /** 剩余待找数。 */
  numToFind: number

  constructor(target: SongXmlObject | readonly SongXmlObject[] = []) {
    super()
    this.target = Array.isArray(target) ? target : [target]
    this.numToFind = this.target.length
  }

  override reset(): void {
    this.numToFind = this.target.length
  }

  override matches(element: SongXmlObject): boolean {
    if (this.numToFind === 0) {
      // 已找全，短路
      throw new StopFilterIteration()
    }
    if (this.target.includes(element)) {
      this.numToFind -= 1
      return true
    }
    return false
  }
}

/**
 * IsFilter 取反。
 *
 * 排除 target 中的元素，保留其余。numToFind 恒为 Infinity（总可能有更多匹配）。
 */
export class IsNotFilter extends IsFilter {
  static className = 'IsNotFilter'
  override derivationStr = 'isNot'

  constructor(target: SongXmlObject | readonly SongXmlObject[] = []) {
    super(target)
    this.numToFind = Infinity
  }

  override reset(): void {
    // inf - 1 = inf，无需重置
  }

  override matches(element: SongXmlObject): boolean {
    // 取反父类逻辑：注意父类找到会抛 StopFilterIteration（numToFind 恒 inf 不触发）
    return !this.target.includes(element)
  }
}

// ---- IdFilter ----

/**
 * 按 id 过滤。
 *
 * searchId 大小写归一（字符串则 .lower）。
 * 用于 getElementById，只返回单个匹配。
 */
export class IdFilter extends StreamFilter {
  static className = 'IdFilter'
  override derivationStr = 'getElementById'
  /** 搜索 id（已大小写归一）。 */
  searchId: string | number

  constructor(searchId: string | number) {
    super()
    // 字符串则 .lower，数字保持
    this.searchId = isString(searchId) ? searchId.toLowerCase() : searchId
  }

  override matches(element: SongXmlObject): boolean {
    const eid = element.id
    if (eid === this.searchId) return true
    // 字符串 id 则 .lower 比较
    if (isString(eid) && isString(this.searchId)) {
      return eid.toLowerCase() === this.searchId
    }
    return false
  }
}

// ---- ClassFilter ----

/**
 * 判定元素是否属于 classList 中任一类。
 *
 * classList 可含构造器或字符串类名。
 * 用 element.classSet 与 classList 求交集（isdisjoint 取反）。
 */
function classMatches(element: SongXmlObject, classList: readonly T_ClassListItem[]): boolean {
  const classes = element.classes
  for (const c of classList) {
    if (isString(c)) {
      if (classes.includes(c)) return true
    } else {
      if (element instanceof c) return true
    }
  }
  return false
}

/**
 * 按类过滤。
 *
 * classList 可单个或数组，可含构造器或字符串类名。
 */
export class ClassFilter extends StreamFilter {
  static className = 'ClassFilter'
  override derivationStr = 'getElementsByClass'
  /** 目标类列表。 */
  classList: T_ClassListItem[]

  constructor(classList: T_ClassListItem | readonly T_ClassListItem[] = []) {
    super()
    this.classList = Array.isArray(classList) ? [...classList] : [classList]
  }

  override matches(element: SongXmlObject): boolean {
    return classMatches(element, this.classList)
  }
}

/**
 * ClassFilter 取反。
 *
 * 返回**不属于** classList 的元素。
 */
export class ClassNotFilter extends ClassFilter {
  static className = 'ClassNotFilter'
  override derivationStr = 'getElementsNotOfClass'

  override matches(element: SongXmlObject): boolean {
    return !classMatches(element, this.classList)
  }
}

// ---- GroupFilter ----

/**
 * 按 groups 标签过滤。
 *
 * groupFilterList 是标签列表，元素 groups 含任一即匹配（OR）。
 */
export class GroupFilter extends StreamFilter {
  static className = 'GroupFilter'
  override derivationStr = 'getElementsByGroup'
  /** 标签列表。 */
  groupFilterList: string[]

  constructor(groupFilterList: string | readonly string[] = []) {
    super()
    this.groupFilterList = Array.isArray(groupFilterList) ? [...groupFilterList] : [groupFilterList]
  }

  override matches(element: SongXmlObject): boolean {
    const eGroups = element.groups
    for (const groupName of this.groupFilterList) {
      if (eGroups.includes(groupName)) return true
    }
    return false
  }
}

// ---- OffsetFilter ----

/**
 * 按 offset 区间过滤。
 *
 * 完整字段：
 * - offsetStart / offsetEnd：区间边界
 * - includeEndBoundary：是否含右边界
 * - mustFinishInSpan：元素必须**完全**结束在区间内
 * - mustBeginInSpan：元素必须**起始**在区间内
 * - includeElementsThatEndAtStart：是否含恰在 offsetStart 结束的元素
 * - stopAfterEnd：排序流中遇到超 offsetEnd 后短路
 * - zeroLengthSearch：offsetEnd===offsetStart 的零长搜索模式
 */
export class OffsetFilter extends StreamFilter {
  static className = 'OffsetFilter'
  override derivationStr = 'getElementsByOffset'
  offsetStart: number
  offsetEnd: number
  includeEndBoundary: boolean
  mustFinishInSpan: boolean
  mustBeginInSpan: boolean
  includeElementsThatEndAtStart: boolean
  stopAfterEnd: boolean
  zeroLengthSearch: boolean

  constructor(
    offsetStart = 0,
    offsetEnd?: number,
    {
      includeEndBoundary = true,
      mustFinishInSpan = false,
      mustBeginInSpan = true,
      includeElementsThatEndAtStart = true,
      stopAfterEnd = true,
    }: {
      includeEndBoundary?: boolean
      mustFinishInSpan?: boolean
      mustBeginInSpan?: boolean
      includeElementsThatEndAtStart?: boolean
      stopAfterEnd?: boolean
    } = {},
  ) {
    super()
    this.offsetStart = toNumberOffset(offsetStart)
    if (isNil(offsetEnd)) {
      //
      this.offsetEnd = offsetStart
      this.zeroLengthSearch = true
    } else {
      this.offsetEnd = toNumberOffset(offsetEnd)
      this.zeroLengthSearch = offsetEnd <= offsetStart
    }
    this.mustFinishInSpan = mustFinishInSpan
    this.mustBeginInSpan = mustBeginInSpan
    this.includeEndBoundary = includeEndBoundary
    this.includeElementsThatEndAtStart = includeElementsThatEndAtStart
    this.stopAfterEnd = stopAfterEnd
  }

  /**
   * 判定元素是否在 offset 区间内。
   *
   * 完整  的边界判定逻辑。
   * @param element 元素
   * @param offset 元素的 offset（简化模型直接读 element.offset）
   * @param stopAfterEnd 是否在排序流中短路（遇超 offsetEnd 抛 StopFilterIteration）
   */
  isElementOffsetInRange(element: SongXmlObject, offset: number, stopAfterEnd = false): boolean {
    //
    if (offset > this.offsetEnd) {
      if (stopAfterEnd) {
        throw new StopFilterIteration()
      }
      return false
    }

    const dur = element.duration
    const ql = toNumberOffset(dur.quarterLength)
    const elementEnd = offset + ql

    //
    if (elementEnd < this.offsetStart) {
      return false
    }

    //
    const elementIsZeroLength = ql === 0

    //
    if (this.zeroLengthSearch && elementIsZeroLength) {
      return true
    }

    //
    if (this.mustFinishInSpan) {
      if (elementEnd > this.offsetEnd) {
        return false
      }
      if (!this.includeEndBoundary && elementEnd === this.offsetEnd) {
        return false
      }
    }

    //
    if (this.mustBeginInSpan) {
      if (offset < this.offsetStart) {
        return false
      }
      if (!this.includeEndBoundary && offset === this.offsetEnd) {
        return false
      }
    } else if (!elementIsZeroLength && elementEnd === this.offsetEnd && this.zeroLengthSearch) {
      return false
    }

    //
    if (!this.includeEndBoundary && offset === this.offsetEnd) {
      return false
    }

    //
    if (!this.includeElementsThatEndAtStart && elementEnd === this.offsetStart) {
      return false
    }

    return true
  }

  override matches(element: SongXmlObject): boolean {
    // 简化模型：offset 直接读元素自身
    return this.isElementOffsetInRange(element, toNumberOffset(element.offset), this.stopAfterEnd)
  }
}

/**
 * offset 层级过滤。
 *
 * 与 {@link OffsetFilter} 相同的区间判定，但 offset 加上层级偏移
 * （iteratorStartOffsetInHierarchy）。用于 RecursiveIterator。
 */
export class OffsetHierarchyFilter extends OffsetFilter {
  static className = 'OffsetHierarchyFilter'
  override derivationStr = 'getElementsByOffsetInHierarchy'
  /** 层级偏移（子 Stream 在根 Stream 中的起始 offset）。 */
  iteratorStartOffsetInHierarchy = 0

  override matches(element: SongXmlObject): boolean {
    const offset = toNumberOffset(fracAdd(element.offset, this.iteratorStartOffsetInHierarchy))
    return this.isElementOffsetInRange(element, offset, false)
  }
}
