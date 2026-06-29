import { SongXmlObject } from '@engine/base'
import isDefined from '@engine/common/isDefined'
import { ProtoSongXmlObject } from '@engine/prebase'
import { SongXmlException } from '@engine/exceptions21'
import isNil from 'lodash/isNil'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'

/**
 * 反复记号模块。
 *
 * RepeatMark: 所有反复记号的基类（非 SongXmlObject）。
 * RepeatExpression: Expression 的反复标记（DaCapo/Segno/Coda/Fine 等）。
 *
 * 注意: Repeat（Barline）在 bar/ 模块，不在重复这里。
 */

/** RepeatExpressionException。 */
export class RepeatExpressionException extends SongXmlException {
  static className = 'RepeatExpressionException'
}

/**
 * 反复记号基类。
 * 非 SongXmlObject，仅用于多继承和类型过滤。
 */
export class RepeatMark extends ProtoSongXmlObject {
  static className = 'RepeatMark'
}

/**
 * 反复表达式。
 *
 * 用于文字/符号反复标记（DaCapo/DalSegno/Coda/Segno/Fine 等）。
 * 继承 RepeatMark + Expression（TS 中直接继承 SongXmlObject）。
 */
export class RepeatExpression extends SongXmlObject {
  static className = 'RepeatExpression'
  protected _textExpression: { content: string } | undefined
  protected _textAlternatives: string[] = []
  useSymbol = false

  constructor() {
    super()
    this._textExpression = undefined
  }

  /** 获取文本。 */
  getText(): string | undefined {
    return defaultTo(this._textExpression?.content, undefined)
  }

  /** 设置文本。 */
  setText(value: string): void {
    if (isNil(this._textExpression)) {
      this._textExpression = { content: value }
    } else {
      this._textExpression.content = value
    }
  }

  /** 验证文本。 */
  isValidText(value: string): boolean {
    const stripped = value.replace(/[ .]/g, '').toLowerCase()
    return this._textAlternatives.some(a => a.replace(/[ .]/g, '').toLowerCase() === stripped)
  }

  protected override _reprInternal(): string {
    const content = this.getText()
    if (isNil(content)) return ''
    if (content.length > 16) return `'${content.slice(0, 16)}...'`
    return `'${content}'`
  }

  override toElement(): ReactElement {
    return el('direction', undefined,
      el('direction-type', undefined,
        el('words', undefined, defaultTo(this.getText(), '')),
      ),
    )
  }
}

/** 反复表达式标记。 */
export class RepeatExpressionMarker extends RepeatExpression {
  static className = 'RepeatExpressionMarker'
}

/** Coda 记号。 */
export class Coda extends RepeatExpressionMarker {
  static className = 'Coda'
  constructor(text?: string) {
    super()
    this._textAlternatives = ['Coda', 'to Coda', 'al Coda']
    if (isDefined(text) && this.isValidText(text)) {
      this.setText(text)
      this.useSymbol = false
    } else {
      this.setText('Coda')
      this.useSymbol = true
    }
  }
}

/** Segno 记号。 */
export class Segno extends RepeatExpressionMarker {
  static className = 'Segno'
  constructor() {
    super()
    this._textAlternatives = ['Segno']
    this.setText('Segno')
    this.useSymbol = true
  }
}

/** Fine 记号。 */
export class Fine extends RepeatExpressionMarker {
  static className = 'Fine'
  constructor() {
    super()
    this._textAlternatives = ['fine']
    this.setText('fine')
  }
}

/** 反复表达式命令。 */
export class RepeatExpressionCommand extends RepeatExpression {
  static className = 'RepeatExpressionCommand'
  repeatAfterJump = false

  constructor() {
    super()
  }
}

/** Da Capo。 */
export class DaCapo extends RepeatExpressionCommand {
  static className = 'DaCapo'
  constructor(text?: string) {
    super()
    this._textAlternatives = ['Da Capo', 'D.C.']
    if (isDefined(text) && this.isValidText(text)) {
      this.setText(text)
    } else {
      this.setText('Da Capo')
    }
  }
}

/** Da Capo al Fine。 */
export class DaCapoAlFine extends RepeatExpressionCommand {
  static className = 'DaCapoAlFine'
  constructor(text?: string) {
    super()
    this._textAlternatives = ['Da Capo al Fine', 'D.C. al Fine']
    if (isDefined(text) && this.isValidText(text)) {
      this.setText(text)
    } else {
      this.setText('D.C. al Fine')
    }
  }
}

/** Da Capo al Coda。 */
export class DaCapoAlCoda extends RepeatExpressionCommand {
  static className = 'DaCapoAlCoda'
  constructor(text?: string) {
    super()
    this._textAlternatives = ['Da Capo al Coda', 'D.C. al Coda']
    if (isDefined(text) && this.isValidText(text)) {
      this.setText(text)
    } else {
      this.setText('D.C. al Coda')
    }
  }
}

/** Al Segno。 */
export class AlSegno extends RepeatExpressionCommand {
  static className = 'AlSegno'
  constructor(text?: string) {
    super()
    this._textAlternatives = ['Al Segno', 'To Segno']
    if (isDefined(text) && this.isValidText(text)) {
      this.setText(text)
    } else {
      this.setText('al Segno')
    }
  }
}

/** Dal Segno。 */
export class DalSegno extends RepeatExpressionCommand {
  static className = 'DalSegno'
  constructor(text?: string) {
    super()
    this._textAlternatives = ['Dal Segno', 'D.S.']
    if (isDefined(text) && this.isValidText(text)) {
      this.setText(text)
    } else {
      this.setText('D.S.')
    }
  }
}

/** Dal Segno al Fine。 */
export class DalSegnoAlFine extends RepeatExpressionCommand {
  static className = 'DalSegnoAlFine'
  constructor(text?: string) {
    super()
    this._textAlternatives = ['Dal Segno al Fine', 'D.S. al Fine']
    if (isDefined(text) && this.isValidText(text)) {
      this.setText(text)
    } else {
      this.setText('D.S. al Fine')
    }
  }
}

/** Dal Segno al Coda。 */
export class DalSegnoAlCoda extends RepeatExpressionCommand {
  static className = 'DalSegnoAlCoda'
  constructor(text?: string) {
    super()
    this._textAlternatives = ['Dal Segno al Coda', 'D.S. al Coda']
    if (isDefined(text) && this.isValidText(text)) {
      this.setText(text)
    } else {
      this.setText('D.S. al Coda')
    }
  }
}

// 局部 import
import defaultTo from 'lodash/defaultTo'
