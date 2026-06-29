/**
 * Stream 状态追踪。
 *
 * **叶子基础模块**：向上仅依赖 Stream 类型引用（用于 have* 方法的 pitches/recurse 查询）。
 *
 * StreamStatus 存储 Stream 当前的记谱状态（notation state）。
 * 采用**三态缓存**模式：每个 slot 是 `undefined`（未计算）/ `true` / `false`。
 * 首次访问 property 时懒计算并缓存，外部可强制设置。
 *
 ** 方法。
 * 不含 isSorted（那是 StreamCore 的）、不含 *NeedUpdates（ 无此概念）。
 */

import isDefined from '@engine/common/isDefined'
import type { Stream } from '@engine/stream/base'
import isNil from 'lodash/isNil'

/**
 * StreamStatus。
 *
 * 存储 client Stream 的记谱状态缓存。
 */
export class StreamStatus {
  static className = 'StreamStatus'
  /** 关联的 Stream。 */
  client: Stream | undefined

  // ---- 11 个三态缓存 slot----
  /** 临时记号是否已设置显示（undefined=未计算）。 */
  _accidentals: boolean | undefined = undefined
  /** 连音线是否已设置（undefined=未计算）。 */
  _beams: boolean | undefined = undefined
  /** 是否为 concert pitch（移调后用）。 */
  _concertPitch: boolean | undefined = undefined
  /** 是否脏（需重算）。 */
  _dirty: boolean | undefined = undefined
  /** 等音是否已转换。 */
  _enharmonics: boolean | undefined = undefined
  /** 小节是否已分割。 */
  _measures: boolean | undefined = undefined
  /** 装饰音是否已处理。 */
  _ornaments: boolean | undefined = undefined
  /** 休止符是否已填充。 */
  _rests: boolean | undefined = undefined
  /** 连音线是否已处理。 */
  _ties: boolean | undefined = undefined
  /** 连音括号是否已处理。 */
  _tuplets: boolean | undefined = undefined

  constructor(client?: Stream) {
    this.client = client
  }

  // ---- PUBLIC METHODS----

  /**
   * 临时记号是否已设置显示。
   *
   * 若 client 中任一 pitch 的 accidental.displayStatus 非 None，返回 true。
   * 否则返回 false。
   */
  haveAccidentalsBeenMade(): boolean {
    if (isNil(this.client)) return false
    for (const p of this.client.pitches) {
      const accidental = (p as { accidental?: { displayStatus?: boolean | null } }).accidental
      if (isDefined(accidental) && isDefined(accidental.displayStatus)) {
        return true
      }
    }
    return false
  }

  /**
   * 连音线是否已设置。
   *
   * 若 client 中任一 NotRest（Note/Chord）的 beams 非空，返回 true。
   */
  haveBeamsBeenMade(): boolean {
    if (isNil(this.client)) return false
    // 递归找所有 NotRest，检查 beams
    const recurse = (this.client as unknown as {
      recurse: () => Iterable<{ classes: readonly string[]; beams?: unknown[] }>
    }).recurse
    if (isNil(recurse)) return false
    for (const n of recurse.call(this.client)) {
      if (n.classes.includes('NotRest')) {
        const beams = (n as { beams?: unknown[] }).beams
        if (isDefined(beams) && Array.isArray(beams) && beams.length > 0) {
          return true
        }
      }
    }
    return false
  }

  /**
   * 连音括号是否已设置。
   *
   * 返回三态：
   * - 无任何 tuplet → `undefined`
   * - 有 tuplet 但首 tuplet.type 为 null → `false`
   * - 有 tuplet 且首 tuplet.type 非 null → `true`
   */
  haveTupletBracketsBeenMade(): boolean | undefined {
    if (isNil(this.client)) return undefined
    const recurse = (this.client as unknown as {
      recurse: () => Iterable<{ classes: readonly string[]; duration?: { tuplets: { type: string | null }[] } }>
    }).recurse
    if (isNil(recurse)) return undefined
    let foundTuplet = false
    for (const n of recurse.call(this.client)) {
      if (n.classes.includes('GeneralNote')) {
        const tuplets = n.duration?.tuplets
        if (tuplets && tuplets.length > 0) {
          foundTuplet = true
          if (tuplets[0].type !== null) {
            return true
          }
        }
      }
    }
    if (foundTuplet) return false
    return undefined
  }

  // ---- PUBLIC PROPERTIES----

  /** 临时记号状态。 */
  get accidentals(): boolean | undefined {
    if (isNil(this._accidentals)) {
      this._accidentals = this.haveAccidentalsBeenMade()
    }
    return this._accidentals
  }
  set accidentals(expr: boolean | undefined) {
    this._accidentals = isNil(expr) ? undefined : Boolean(expr)
  }

  /** 连音线状态。 */
  get beams(): boolean | undefined {
    if (isNil(this._beams)) {
      this._beams = this.haveBeamsBeenMade()
    }
    return this._beams
  }
  set beams(expr: boolean | undefined) {
    this._beams = isNil(expr) ? undefined : Boolean(expr)
  }

  /**
   * 连音括号状态。
   * 无 tuplet 时 haveTupletBracketsBeenMade 返回 undefined → 强制设 true（不需括号）。
   */
  get tuplets(): boolean | undefined {
    if (isNil(this._tuplets)) {
      this._tuplets = this.haveTupletBracketsBeenMade()
      // 无 tuplet 时连音括号不需制作
      if (isNil(this._tuplets)) {
        this._tuplets = true
      }
    }
    return this._tuplets
  }
  set tuplets(expr: boolean | undefined) {
    this._tuplets = isNil(expr) ? undefined : Boolean(expr)
  }
}
