/**
 * 对象工具类。
 *
 * 原实现用 `__slots__` 限制属性。
 * TS 没有等价物，这些 mixin 主要用于性能优化和序列化控制。
 * 在 TS 中简化为空基类或简单接口。
 */

/**
 * SlottedObjectMixin。
 * 原实现用 `__slots__` 防止动态属性。TS 无此机制，简化为空类（保留继承结构）。
 */
export class SlottedObjectMixin {
  static className = 'SlottedObjectMixin'
}

/**
 * EqualSlottedObjectMixin。
 * 继承 SlottedObjectMixin，增加基于 slots 的 equality。
 * TS 里用 equals 方法约定。
 */
export class EqualSlottedObjectMixin extends SlottedObjectMixin {
  static className = 'EqualSlottedObjectMixin'
  /** 子类覆盖：比较关键属性。 */
  equals(other: unknown): boolean {
    return this === other
  }
}

/**
 * FrozenObject。
 * 不可变对象基类。TS 里用 readonly 约束。
 */
export class FrozenObject extends EqualSlottedObjectMixin {
  static className = 'FrozenObject'
}
