import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { ProtoSongXmlObject } from '@engine/prebase'
import { EqualSlottedObjectMixin } from '@engine/common/objects'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

/**
 * 连杠模块。
 *
 * Beam: 单条横线连接。
 * Beams: 一组 Beam 的容器。
 */

/** 连杠类型。 */
export type T_BeamType = 'start' | 'continue' | 'stop' | 'partial'

/** 连杠方向（partial 时用*/
export type T_BeamDirection = 'left' | 'right'

/** 旧版兼容的 mode（ MusicXML <beam> 的文本值）。 */
export type T_BeamMode = 'begin' | 'continue' | 'end' | 'forward hook' | 'backward hook'

/** 可连杠的时值类型。 */
export const BEAMABLE_DURATION_TYPES = new Set([
  'eighth', '16th', '32nd', '64th', '128th', '256th', '512th', '1024th',
])

/** type → MusicXML beam 文本。 */
function typeToXml(type: T_BeamType): T_BeamMode {
  switch (type) {
    case 'start': return 'begin'
    case 'continue': return 'continue'
    case 'stop': return 'end'
    case 'partial': return 'forward hook'
    default: return 'continue'
  }
}

/**
 * 单条连杠。
 *
 * 一个 Beam 代表一条横线。一个 16 分音符需要 2 个 Beam。
 */
export class Beam extends ProtoSongXmlObject {
  static className = 'Beam'
  type: T_BeamType | undefined
  direction: T_BeamDirection | undefined
  independentAngle: number | undefined
  number: number | undefined
  id: number

  constructor(type?: T_BeamType, direction?: T_BeamDirection, number?: number) {
    super()
    this.type = type
    this.direction = direction
    this.number = number
    this.id = Math.floor(Math.random() * 1000000)
  }

  /**
   * 相等性比较。
   * 所有属性（type/direction/number/independentAngle）相同才相等。
   *
   */
  equals(other: unknown): boolean {
    if (!(other instanceof Beam)) return false
    return this.type === other.type
      && this.direction === other.direction
      && this.number === other.number
      && this.independentAngle === other.independentAngle
  }

  toElement(): ReactElement {
    const mode = isNil(this.type) ? 'continue' : typeToXml(this.type)
    let text: T_BeamMode | 'forward hook' | 'backward hook' = mode
    if (this.type === 'partial') {
      text = this.direction === 'left' ? 'backward hook' : 'forward hook'
    }
    return el('beam', { number: defaultTo(this.number, 1) }, text)
  }

  protected override _reprInternal(): string {
    let out = `${this.number}/${this.type}`
    if (isDefined(this.direction)) out += `/${this.direction}`
    return out
  }
}

/**
 * 连杠容器。
 *
 * 存储一组 Beam 对象在 beamsList 中。
 */
export class Beams extends ProtoSongXmlObject {
  static className = 'Beams'
  beamsList: Beam[] = []
  feathered = false
  id: number

  constructor() {
    super()
    this.id = Math.floor(Math.random() * 1000000)
  }

  /** 长度（ __len__）。 */
  get length(): number {
    return this.beamsList.length
  }

  /** 迭代。 */
  [Symbol.iterator](): Iterator<Beam> {
    let i = 0
    const list = this.beamsList
    return {
      next() {
        return i < list.length
          ? { value: list[i++], done: false }
          : { value: undefined, done: true }
      },
    }
  }

  /** 按索引取。 */
  getByNumber(n: number): Beam | undefined {
    return this.beamsList.find(b => b.number === n)
  }

  /**
   * 填充 level 条 Beam，全部设为指定 type。
   *
   * @param level 填充到第几层（1-based）
   * @param type 连杠类型
   */
  fill(level: number, type: T_BeamType = 'start'): void {
    this.beamsList = []
    for (let i = 1; i <= level; i++) {
      this.beamsList.push(new Beam(type, undefined, i))
    }
  }

  /**
   * 设置第 n 条 Beam 的 type。
   */
  setAll(type: T_BeamType, number?: number): void {
    for (const b of this.beamsList) {
      if (isNil(number) || b.number === number) {
        b.type = type
      }
    }
  }

  /**
   * 添加一条 Beam。
   * 接受字符串快捷形式（自动建 Beam + 自增 number）或 Beam 对象。
   *
   *     append('stop')  → beamsList[1] = Beam('stop', number=2)
   */
  append(beamOrType: Beam | T_BeamType): void {
    if (beamOrType instanceof Beam) {
      this.beamsList.push(beamOrType)
    } else {
      // 字符串快捷：自动分配 number（当前长度 + 1）
      const num = this.beamsList.length + 1
      this.beamsList.push(new Beam(beamOrType, undefined, num))
    }
  }

  /**
   * 返回所有 Beam 的 number 列表。
   *
   */
  getNumbers(): number[] {
    return this.beamsList.map(b => defaultTo(b.number, 0))
  }

  /**
   * 取第 n 条 Beam 的 type。
   *
   */
  getTypeByNumber(n: number): T_BeamType | undefined {
    const b = this.getByNumber(n)
    return isNil(b) ? undefined : b.type
  }

  /**
   * 设置第 n 条 Beam 的 type/direction。
   *
   */
  setByNumber(n: number, type: T_BeamType, direction?: T_BeamDirection): void {
    let b = this.getByNumber(n)
    if (isNil(b)) {
      b = new Beam(type, direction, n)
      this.beamsList.push(b)
    } else {
      b.type = type
      if (isDefined(direction)) b.direction = direction
    }
  }

  /** 获取 Beam 的 type 列表。 */
  getTypes(): (T_BeamType | undefined)[] {
    return this.beamsList.map(b => b.type)
  }

  /**
   * 相等性比较。
   *
   */
  equals(other: unknown): boolean {
    if (!(other instanceof Beams)) return false
    if (this.beamsList.length !== other.beamsList.length) return false
    return this.beamsList.every((b, i) => b.equals(other.beamsList[i]))
  }

  protected override _reprInternal(): string {
    return this.beamsList.map(b => b.toString()).join('/')
  }

  /** 产出多个 `<beam>` 元素。 */
  toElements(): ReactElement[] {
    return this.beamsList.map(b => b.toElement())
  }
}

// EqualSlottedObjectMixin 继承声明
void EqualSlottedObjectMixin
