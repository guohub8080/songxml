import isNil from 'lodash/isNil'
import isDefined from '@engine/common/isDefined'
import type { SongXmlObject } from '@engine/base'

/**
 * 衍生追踪。
 *
 * 记录一个对象是从哪个对象、通过什么方法衍生来的。
 * clone/deepcopy/getElementsByClass 等操作自动设置。
 *
 * 简化：不还原 weakref（TS 无内存泄漏顾虑，client 直接强引用）。
 * 不还原 pickle（__getstate__/__setstate__）。
 */

/** Derivation 持有的对象类型。 */
export type T_DerivableObject = SongXmlObject & { derivation: Derivation }

/**
 * 对象 → 唯一 id 的映射。
 * 用 WeakMap 避免内存泄漏，每个对象分配递增序号。
 */
const objectIdMap = new WeakMap<object, number>()
let objectIdSeq = 1
function objectId(obj: object): number {
  let id = objectIdMap.get(obj)
  if (isNil(id)) {
    id = objectIdSeq++
    objectIdMap.set(obj, id)
  }
  return id
}

/**
 * 衍生方法包装器。
 *
 *  用装饰器；TS 装饰器需 experimentalDecorators 配置
 * 这里改为普通高阶函数：包装一个方法，自动设置 result.derivation.origin/method。
 *
 * 用法：
 * ```ts
 * const allGreenWrapped = derivationMethod(function(this: T, n) { ... return n2 })
 * ```
 */
export function derivationMethod<T extends SongXmlObject>(
  fn: (this: T, ...args: unknown[]) => T,
  methodName = fn.name,
): (this: T, ...args: unknown[]) => T {
  return function (this: T, ...args: unknown[]): T {
    const result = fn.apply(this, args)
    const deriv = (result as T_DerivableObject).derivation
    deriv.origin = this
    deriv.method = methodName
    return result
  }
}

export class Derivation {
  static className = 'Derivation'
  /** 拥有此 Derivation 的对象（ _client）。 */
  private _client: SongXmlObject | undefined
  /** 衍生来源对象（ _origin）。 */
  private _origin: SongXmlObject | undefined
  /** origin 的内存 id。 */
  private _originId: number | undefined
  /** 衍生方法名（ _method），如 '__deepcopy__'、'getElementsByClass'。 */
  private _method: string | undefined

  constructor(client?: SongXmlObject) {
    this._client = client
  }

  /** 拥有者。 */
  get client(): SongXmlObject | undefined {
    return this._client
  }
  set client(value: SongXmlObject | undefined) {
    this._client = value
  }

  /** 衍生方法名。 */
  get method(): string | undefined {
    return this._method
  }
  set method(value: string | undefined) {
    this._method = value
  }

  /** 衍生来源。 */
  get origin(): SongXmlObject | undefined {
    return this._origin
  }
  set origin(value: SongXmlObject | undefined) {
    this._origin = value
    this._originId = isNil(value) ? undefined : objectId(value)
  }

  /**
   * origin 的唯一 id（递增序号），用于无需解包 origin 对象的快速比较。
   */
  get originId(): number | undefined {
    return this._originId
  }

  /**
   * 衍生链迭代器。
   * 从 origin 开始，沿 origin 一直追溯到根。
   */
  *chain(): Generator<SongXmlObject> {
    let current = this._origin
    while (isDefined(current)) {
      yield current
      const d = (current as T_DerivableObject).derivation
      current = isNil(d) ? undefined : d.origin
    }
  }

  /**
   * 根衍生来源。
   * 沿 chain 追溯到最后一个。
   */
  get rootDerivation(): SongXmlObject | undefined {
    let root: SongXmlObject | undefined
    for (const o of this.chain()) {
      root = o
    }
    return root
  }

  /** 可读表示。 */
  toString(): string {
    const via = isNil(this._method) ? '' : ` via '${this._method}'`
    const clientStr = isNil(this._client) ? 'None' : this._client.toString()
    const originStr = isNil(this._origin) ? 'None' : this._origin.toString()
    return `<Derivation of ${clientStr} from ${originStr}${via}>`
  }
}
