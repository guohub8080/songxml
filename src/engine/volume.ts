import defaultTo from 'lodash/defaultTo'
import isDefined from '@engine/common/isDefined'
import { ProtoSongXmlObject } from '@engine/prebase'
import { SlottedObjectMixin } from '@engine/common/objects'
import { SongXmlException } from '@engine/exceptions21'
import isNumber from 'lodash/isNumber'
import isNil from 'lodash/isNil'

/**
 * 音量模块。
 *
 * Volume: 音符的力度/振幅/velocity 表示。
 * 住在 NotRest（Note/Chord）上。
 *
 * **叶子模块**：volume 只依赖 prebase/common/exceptions。
 * getDynamicContext 通过 client 的 activeSite 查 Dynamic（运行时按需）
 * 不静态依赖 Dynamic 类（避免循环：Dynamic 也引用 base）。
 */

/** VolumeException。 */
export class VolumeException extends SongXmlException {
  static className = 'VolumeException'
  constructor(message?: string) {
    super(defaultTo(message, 'Volume exception'))
    this.name = 'VolumeException'
    Object.setPrototypeOf(this, VolumeException.prototype)
  }
}

/** Volume 配置。 */
export interface I_VolumeConfig {
  velocity?: number
  velocityScalar?: number
  velocityIsRelative?: boolean
  client?: unknown
}

/** client 上查 Dynamic 的接口（避免静态依赖 Dynamic 类）。 */
interface DynamicClient {
  /** 音量 client 拥有的装饰法列表（NotRest）。 */
  articulations?: Array<{ volumeShift: number; classes?: readonly string[] }>
  /** 沿 activeSite 上下文查某类对象。 */
  getContextByClass?(klass: string): unknown
}

/** Dynamic 对象的最小接口（用于 getDynamicContext 返回值）。 */
interface DynamicLike {
  volumeScalar: number
  value?: string
}

/**
 * 音量。
 *
 * 继承 ProtoSongXmlObject + SlottedObjectMixin。
 * 核心属性：velocity (0-127), velocityScalar (0-1), realized, cachedRealized。
 */
export class Volume extends ProtoSongXmlObject {
  static className = 'Volume'
  /** 拥有此 Volume 的对象（Note/Chord）。 */
  client: DynamicClient | undefined

  /** 内部存储：velocityScalar (0-1)。velocity 从此派生。 */
  private _velocityScalar: number | undefined
  /** 缓存的 realized 值。 */
  private _cachedRealized: number | undefined
  /** velocity 是否相对（受 dynamics/articulations 影响）。 */
  velocityIsRelative: boolean

  constructor(config: I_VolumeConfig = {}) {
    super()
    this.client = config.client as DynamicClient | undefined
    this._velocityScalar = undefined
    this._cachedRealized = undefined
    this.velocityIsRelative = defaultTo(config.velocityIsRelative, true)

    if (isDefined(config.velocity)) {
      this.velocity = config.velocity
    } else if (isDefined(config.velocityScalar)) {
      this.velocityScalar = config.velocityScalar
    }
  }

  // ---- velocity----

  /** MIDI velocity (0-127, 整数)。 */
  get velocity(): number | undefined {
    if (isNil(this._velocityScalar)) return undefined
    let v = this._velocityScalar * 127
    if (v > 127) v = 127
    else if (v < 0) v = 0
    return Math.round(v)
  }
  set velocity(value: number | undefined) {
    if (isNil(value)) {
      this._velocityScalar = undefined
    } else if (!isNumber(value)) {
      throw new VolumeException(`value provided for velocity must be a number, not ${value}`)
    } else if (value <= 0) {
      this._velocityScalar = 0.0
    } else if (value >= 127) {
      this._velocityScalar = 1.0
    } else {
      this._velocityScalar = value / 127.0
    }
  }

  // ---- velocityScalar----

  /** velocity 标量 (0-1)。 */
  get velocityScalar(): number | undefined {
    return this._velocityScalar
  }
  set velocityScalar(value: number | undefined) {
    if (isNil(value)) {
      this._velocityScalar = undefined
      return
    }
    if (!isNumber(value)) {
      throw new VolumeException(`value provided for velocityScalar must be a number, not ${value}`)
    }
    let scalar: number
    if (value < 0) scalar = 0.0
    else if (value > 1) scalar = 1.0
    else scalar = value
    this._velocityScalar = scalar
  }

  // ---- getDynamicContext----

  /**
   * 返回此 Volume 所在音符附近的 Dynamic 上下文。
   * 通过 client.getContextByClass('Dynamic') 查找。无则返回 undefined。
   */
  getDynamicContext(): DynamicLike | undefined {
    if (isNil(this.client)) return undefined
    const found = this.client.getContextByClass?.('Dynamic')
    return found as DynamicLike | undefined
  }

  // ---- getRealizedStr----

  /**
   * realized 的四舍五入字符串。
   */
  getRealizedStr(
    useDynamicContext: boolean | DynamicLike = true,
    useVelocity = true,
    useArticulations: boolean | Array<{ volumeShift: number; classes?: readonly string[] }> = true,
    baseLevel = 0.5,
    clip = true,
  ): string {
    const val = this.getRealized(useDynamicContext, useVelocity, useArticulations, baseLevel, clip)
    return String(Math.round(val * 100) / 100)
  }

  // ---- getRealized----

  /**
   * 获取最终实现的力度标量 (0-1)。
   *
   * 综合 velocity + dynamicContext + articulations。
   * - useVelocity：velocity 标量翻倍作用于 baseLevel
   * - useDynamicContext：动态查找 Dynamic，其 volumeScalar 翻倍缩放当前值
   * - useArticulations：各装饰法的 volumeShift 累加
   * - velocityIsRelative=false 时 velocity 完全决定输出
   * - clip 限制到 [0,1]
   */
  getRealized(
    useDynamicContext: boolean | DynamicLike = true,
    useVelocity = true,
    useArticulations: boolean | Array<{ volumeShift: number; classes?: readonly string[] }> = true,
    baseLevel = 0.5,
    clip = true,
  ): number {
    let val = baseLevel
    //
    if (useVelocity) {
      if (isDefined(this._velocityScalar)) {
        if (!this.velocityIsRelative) {
          // velocity 非相对时完全决定输出
          val = this._velocityScalar
        } else {
          val = val * (this._velocityScalar * 2.0)
        }
      } else {
        //
        val += 0.20866
      }
    }

    //
    if (this.velocityIsRelative) {
      //
      if (useDynamicContext !== false) {
        let dm: DynamicLike | undefined
        if (useDynamicContext !== true) {
          // 直接传入的 Dynamic 对象
          dm = useDynamicContext
        } else if (isDefined(this.client)) {
          dm = this.getDynamicContext()  // 可能 undefined
        }
        if (isDefined(dm)) {
          //
          val = val * (dm.volumeScalar * 2.0)
        }
      }
      //
      if (useArticulations !== false) {
        let am: Array<{ volumeShift: number; classes?: readonly string[] }>
        if (Array.isArray(useArticulations)) {
          am = useArticulations  // 直接传入的列表
        } else if (isDefined(this.client)) {
          am = defaultTo(this.client.articulations, [])
        } else {
          am = []
        }
        for (const a of am) {
          //
          if (isDefined(a.volumeShift)) {
            val += a.volumeShift
          }
        }
      }
    }

    //
    if (clip) {
      if (val > 1) val = 1.0
      else if (val < 0) val = 0.0
    }
    //
    this._cachedRealized = val
    return val
  }

  // ---- 缓存----

  /** 缓存的 realized。 */
  get cachedRealized(): number {
    if (isNil(this._cachedRealized)) {
      this._cachedRealized = this.getRealized()
    }
    return this._cachedRealized
  }

  /** 缓存 realized 的字符串形式。 */
  get cachedRealizedStr(): string {
    return String(Math.round(this.cachedRealized * 100) / 100)
  }

  /** realized。 */
  get realized(): number {
    return this.getRealized()
  }

  // ---- mergeAttributes----

  /** 从另一个 Volume 合并属性（不合并 client*/
  mergeAttributes(other: Volume): void {
    if (isDefined(other)) {
      this._velocityScalar = other._velocityScalar
      this.velocityIsRelative = other.velocityIsRelative
    }
  }

  // ---- repr ----

  protected override _reprInternal(): string {
    return `realized=${Math.round(this.realized * 100) / 100}`
  }
}

// SlottedObjectMixin 继承声明
void SlottedObjectMixin
