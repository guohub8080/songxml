/**
 * 样式模块。
 *
 * Style: 颜色/字体/位置/大小等显示属性。
 * 子类: NoteStyle, TextStyle, TextStylePlacement, BezierStyle, LineStyle, StreamStyle, BeamStyle
 * StyleMixin: 给非 SongXmlObject 的类（Lyric/Accidental）提供 style/editorial 支持。
 */

import isDefined from '@engine/common/isDefined'
import { ProtoSongXmlObject } from '@engine/prebase'
import { SongXmlException } from '@engine/exceptions21'
import { numToIntOrFloat } from '@engine/common/numberTools'
import isString from 'lodash/isString'
import isNil from 'lodash/isNil'

/** 文字格式异常。 */
export class TextFormatException extends SongXmlException {
  static className = 'TextFormatException'
  constructor(message?: string) {
    super(message)
    this.name = 'TextFormatException'
    Object.setPrototypeOf(this, TextFormatException.prototype)
  }
}

/** 围框类型枚举。 */
export type T_Enclosure =
  | 'rectangle' | 'square' | 'oval' | 'circle' | 'bracket' | 'triangle'
  | 'diamond' | 'pentagon' | 'hexagon' | 'heptagon' | 'octagon' | 'nonagon'
  | 'decagon' | 'inverted-bracket' | 'none'

/** 合法围框值集合。 */
const VALID_ENCLOSURES = new Set<T_Enclosure>([
  'rectangle', 'square', 'oval', 'circle', 'bracket', 'triangle',
  'diamond', 'pentagon', 'hexagon', 'heptagon', 'octagon', 'nonagon',
  'decagon', 'inverted-bracket', 'none',
])

/**
 * 样式基类。
 *
 * 记录对象的显示属性：位置/颜色/大小/围框等。
 */
export class Style extends ProtoSongXmlObject {
  static className = 'Style'
  size: number | undefined
  relativeX: number | undefined
  relativeY: number | undefined
  absoluteX: number | undefined
  private _absoluteY: number | undefined
  private _enclosure: T_Enclosure | undefined
  fontRepresentation: unknown
  color: string | undefined
  units: string = 'tenths'
  hideObjectOnPrint = false
  dashLength: number | undefined
  spaceLength: number | undefined

  /** 围框。 */
  get enclosure(): T_Enclosure | undefined {
    return this._enclosure
  }
  set enclosure(value: T_Enclosure | string | undefined) {
    if (isNil(value)) {
      this._enclosure = value
    } else if (isString(value)) {
      const lower = value.toLowerCase() as T_Enclosure
      if (!VALID_ENCLOSURES.has(lower)) {
        throw new TextFormatException(`Not a supported enclosure: '${value}'`)
      }
      this._enclosure = lower
    } else {
      this._enclosure = value
    }
  }

  /** 垂直位置。 */
  get absoluteY(): number | undefined {
    return this._absoluteY
  }
  set absoluteY(value: number | 'above' | 'below' | undefined) {
    if (isNil(value)) {
      this._absoluteY = undefined
    } else if (value === 'above') {
      this._absoluteY = 10
    } else if (value === 'below') {
      this._absoluteY = -70
    } else {
      this._absoluteY = numToIntOrFloat(value)
    }
  }
}

/**
 * 音符样式。
 * 增加 stemStyle / accidentalStyle / noteSize。
 */
export class NoteStyle extends Style {
  static className = 'NoteStyle'
  stemStyle: Style | undefined
  accidentalStyle: Style | undefined
  noteSize: 'cue' | 'grace' | 'graceCue' | 'large' | undefined
}

/**
 * 文字样式。
 * 增加字体/对齐/行高等文字格式属性。
 */
export class TextStyle extends Style {
  static className = 'TextStyle'
  private _fontFamily: string[] | undefined
  private _fontSize: number | string | undefined
  private _fontStyle: 'italic' | 'normal' | 'bold' | 'bolditalic' | undefined
  private _fontWeight: 'normal' | 'bold' | undefined
  private _letterSpacing: number | 'normal' | undefined
  lineHeight: number | undefined
  textDirection: string | undefined
  textRotation: number | undefined
  language: string | undefined
  textDecoration: string | undefined
  private _justify: 'left' | 'center' | 'right' | 'full' | undefined
  private _alignHorizontal: 'left' | 'right' | 'center' | undefined
  private _alignVertical: 'top' | 'middle' | 'bottom' | 'baseline' | undefined

  get fontFamily(): string[] {
    if (isNil(this._fontFamily)) this._fontFamily = []
    return this._fontFamily
  }
  set fontFamily(value: string[] | string) {
    if (Array.isArray(value)) {
      this._fontFamily = value
    } else {
      this._fontFamily = value.split(',').map(f => f.trim())
    }
  }

  get fontSize(): number | string | undefined {
    return this._fontSize
  }
  set fontSize(value: number | string | undefined) {
    if (isDefined(value) && !isString(value)) {
      this._fontSize = numToIntOrFloat(value)
    } else {
      this._fontSize = value
    }
  }

  get fontStyle(): 'italic' | 'normal' | 'bold' | 'bolditalic' | undefined {
    return this._fontStyle
  }
  set fontStyle(value: 'italic' | 'normal' | 'bold' | 'bolditalic' | string | undefined) {
    if (isNil(value)) {
      this._fontStyle = undefined
    } else {
      const lower = value.toLowerCase() as 'italic' | 'normal' | 'bold' | 'bolditalic'
      if (!['italic', 'normal', 'bold', 'bolditalic'].includes(lower)) {
        throw new TextFormatException(`Not a supported fontStyle: '${value}'`)
      }
      this._fontStyle = lower
    }
  }

  get fontWeight(): 'normal' | 'bold' | undefined {
    return this._fontWeight
  }
  set fontWeight(value: 'normal' | 'bold' | string | undefined) {
    if (isNil(value)) {
      this._fontWeight = undefined
    } else {
      const lower = value.toLowerCase() as 'normal' | 'bold'
      if (!['normal', 'bold'].includes(lower)) {
        throw new TextFormatException(`Not a supported fontWeight: ${value}`)
      }
      this._fontWeight = lower
    }
  }

  get justify(): 'left' | 'center' | 'right' | 'full' | undefined {
    return this._justify
  }
  set justify(value: 'left' | 'center' | 'right' | 'full' | string | undefined) {
    if (isNil(value)) {
      this._justify = undefined
    } else {
      const lower = value.toLowerCase() as 'left' | 'center' | 'right' | 'full'
      if (!['left', 'center', 'right', 'full'].includes(lower)) {
        throw new TextFormatException(`Not a supported justification: '${value}'`)
      }
      this._justify = lower
    }
  }

  get alignHorizontal(): 'left' | 'right' | 'center' | undefined {
    return this._alignHorizontal
  }
  set alignHorizontal(value: 'left' | 'right' | 'center' | undefined) {
    if (isNil(value) || ['left', 'right', 'center'].includes(value)) {
      this._alignHorizontal = value
    } else {
      throw new TextFormatException(`Invalid horizontal align: '${value}'`)
    }
  }

  get alignVertical(): 'top' | 'middle' | 'bottom' | 'baseline' | undefined {
    return this._alignVertical
  }
  set alignVertical(value: 'top' | 'middle' | 'bottom' | 'baseline' | undefined) {
    if (isNil(value) || ['top', 'middle', 'bottom', 'baseline'].includes(value)) {
      this._alignVertical = value
    } else {
      throw new TextFormatException(`Invalid vertical align: '${value}'`)
    }
  }

  get letterSpacing(): number | 'normal' | undefined {
    return this._letterSpacing
  }
  set letterSpacing(value: number | 'normal' | string | undefined) {
    if (value === 'normal' || isNil(value)) {
      this._letterSpacing = value
    } else {
      this._letterSpacing = parseFloat(String(value))
    }
  }
}

/** 文字样式 + 位置。 */
export class TextStylePlacement extends TextStyle {
  static className = 'TextStylePlacement'
  placement: 'above' | 'below' | undefined
}

/** 贝塞尔曲线样式。 */
export class BezierStyle extends Style {
  static className = 'BezierStyle'
  bezierOffset: number | undefined
  bezierOffset2: number | undefined
  bezierX: number | undefined
  bezierY: number | undefined
  bezierX2: number | undefined
  bezierY2: number | undefined
}

/** 线条样式。 */
export class LineStyle extends Style {
  static className = 'LineStyle'
  lineShape: 'straight' | 'curved' | undefined
  lineType: 'solid' | 'dashed' | 'dotted' | 'wavy' | undefined
}

/** Stream 样式。 */
export class StreamStyle extends Style {
  static className = 'StreamStyle'
  lineWidths: Array<[string, number]> = []
  noteSizes: Array<[string, number]> = []
  distances: Array<[string, number]> = []
  otherAppearances: Array<[string, number]> = []
  musicFont: TextStyle | undefined
  wordFont: TextStyle | undefined
  lyricFonts: TextStyle[] = []
  lyricLanguages: string[] = []
  printPartName = true
  printPartAbbreviation = true
  measureNumbering: 'none' | 'measure' | 'system' | undefined
  measureNumberStyle: Style | undefined
}

/** 连杠样式。 */
export class BeamStyle extends Style {
  static className = 'BeamStyle'
  fan: 'all' | 'backward' | 'forward' | undefined
}

/**
 * StyleMixin。
 *
 * 给非 SongXmlObject 的类（Lyric/Accidental 等）提供 style/editorial 支持。
 * SongXmlObject 自己有等价代码（不继承此 mixin）。
 */
export class StyleMixin {
  static className = 'StyleMixin'
  protected _style: Style | undefined
  protected _editorial: unknown

  /** 默认 Style 类（子类可覆盖）。 */
  protected get _styleClass(): new () => Style {
    return Style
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

  /** 是否已有 Editorial。 */
  get hasEditorialInformation(): boolean {
    return isDefined(this._editorial)
  }
}
