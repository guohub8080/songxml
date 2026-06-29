import { ProtoSongXmlObject } from '@engine/prebase'
import isDefined from '@engine/common/isDefined'
import { Style } from '@engine/style'
import isNil from 'lodash/isNil'

/**
 * 编辑标注。
 *
 * 继承 ProtoSongXmlObject，并模拟 dict 行为。
 * TS 用 Record<string, unknown> 存任意键值。
 *
 * 预定义列表字段（首次访问自动初始化为 []）：
 * - footnotes, comments
 *
 * 预定义 None 字段（首次访问自动初始化为 undefined）：
 * - ficta, harmonicInterval, melodicInterval
 */

/** 预定义列表字段。 */
const PREDEFINED_LISTS = ['footnotes', 'comments'] as const

/** 预定义 None 字段。 */
const PREDEFINED_NONES = ['ficta', 'harmonicInterval', 'melodicInterval'] as const

export class Editorial extends ProtoSongXmlObject {
  static className = 'Editorial'
  /** 动态键值存储（模拟 dict 基类）。 */
  private _data: Record<string, unknown> = {}

  /** 获取任意属性。 */
  get(name: string): unknown {
    if (name in this._data) return this._data[name]
    if ((PREDEFINED_LISTS as readonly string[]).includes(name)) {
      this._data[name] = []
      return this._data[name]
    }
    if ((PREDEFINED_NONES as readonly string[]).includes(name)) {
      this._data[name] = undefined
      return undefined
    }
    return undefined
  }

  /** 设置任意属性。 */
  set(name: string, value: unknown): void {
    this._data[name] = value
  }

  /** 删除属性。 */
  delete(name: string): void {
    if (name in this._data) {
      delete this._data[name]
    } else {
      throw new Error(`No such attribute: ${name}`)
    }
  }

  /** 是否有数据。 */
  get hasData(): boolean {
    return Object.keys(this._data).length > 0
  }

  /** 所有键。 */
  keys(): string[] {
    return Object.keys(this._data)
  }

  protected override _reprInternal(): string {
    return JSON.stringify(this._data)
  }
}

/**
 * 注释/脚注。
 *
 * 附在音符上的文字注释。可以是脚注或参考文献。
 * 继承 ProtoSongXmlObject，并混入 StyleMixin。
 * TS 用 applyMixins 混入 StyleMixin 的 style/hasStyleInformation。
 */
export class Comment extends ProtoSongXmlObject {
  static className = 'Comment'
  text: string | undefined
  isFootnote = false
  isReference = false
  levelInformation: string | undefined

  // StyleMixin 字段（混入）
  protected _style: Style | undefined
  protected _editorial: unknown
  protected get _styleClass(): new () => Style { return Style }

  constructor(text?: string) {
    super()
    this.text = text
  }

  /** 是否已有 Style。 */
  get hasStyleInformation(): boolean {
    return isDefined(this._style)
  }
  /** 获取/创建 Style。 */
  get style(): Style {
    if (isNil(this._style)) {
      this._style = new this._styleClass()
    }
    return this._style
  }
  set style(value: Style) {
    this._style = value
  }

  protected override _reprInternal(): string {
    if (isNil(this.text)) return ''
    if (this.text.length < 20) return `'${this.text}'`
    return `'${this.text.slice(0, 17)}...'`
  }
}
