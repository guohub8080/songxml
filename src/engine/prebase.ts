/**
 * 通用根类。
 *
 * 所有乐谱对象（值对象与可放入 Stream 的对象）的根。
 * 本身不持有实例字段，只提供：
 * - {@link ProtoSongXmlObject.classes}：类的继承链名（用于按类型分发）
 * - {@link ProtoSongXmlObject.classSet}：类名集合（快速 contains 检查）
 * - {@link ProtoSongXmlObject.toString}：可读表示
 */

import defaultTo from 'lodash/defaultTo'

export abstract class ProtoSongXmlObject {
  static className = 'ProtoSongXmlObject'
  /**
   * 返回该对象的类继承链（从自身到根），类名字符串数组。
   */
  get classes(): readonly string[] {
    return collectClassNames(this)
  }

  /**
   * 返回类名集合（含类名和构造器）。
   * 用于 `classSet.includes(className)` 快速判断。
   */
  get classSet(): Set<string> {
    return new Set(this.classes)
  }

  /** 该对象是否属于某个类（按构造器判断）。 */
  isClass<T>(klass: abstract new (...args: unknown[]) => T): this is T {
    return this instanceof klass
  }

  /** 可读表示：<类名 内部描述>。子类覆盖 _reprInternal 定制。 */
  toString(): string {
    const ctor = this.constructor as { name: string }
    const internal = this._reprInternal()
    return `<${ctor.name}${internal ? ' ' + internal : ''}>`
  }

  /** 内部描述，子类覆盖。默认返回空。 */
  protected _reprInternal(): string {
    return ''
  }
}

/**
 * 沿原型链收集类名（等价于方法解析顺序的名称链）。
 *
 * minify 安全：优先用 static className（用 hasOwnProperty 判断是该类自己声明的，非继承）
 * 回退到 constructor.name（开发环境）。
 */
const classNameCache = new WeakMap<object, readonly string[]>()

function collectClassNames(obj: object): readonly string[] {
  const cached = classNameCache.get(obj.constructor as object)
  if (cached) return cached
  const names: string[] = []
  let proto: object | null = Object.getPrototypeOf(obj)
  while (proto !== null && proto !== Object.prototype) {
    const ctor = (proto as { constructor?: Function }).constructor
    if (ctor) {
      const ownDesc = Object.getOwnPropertyDescriptor(ctor, 'className')
      const ownName = ownDesc?.value as string | undefined
      const name = defaultTo(ownName, ctor.name)
      if (name) names.push(name)
    }
    proto = Object.getPrototypeOf(proto)
  }
  classNameCache.set(obj.constructor as object, names)
  return names
}
