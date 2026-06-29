import defaultTo from "lodash/defaultTo"
import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import isNil from 'lodash/isNil'

/**
 * 表情记号基类。
 *
 * 主要分支：
 * - RehearsalMark（排练标记）
 * - TextExpression（文字表情）
 * - Ornament（装饰音）→ Trill/Mordent/Turn/Appoggiatura/Tremolo...
 * - Fermata（延长号）
 *
 * MusicXML 导出：子类通过 {@link Expression.xmlTag} 声明 tag
 * 产出 `<ornaments><tag /></ornations>` 等。
 */

/** 放置位置。 */
export type T_ExpressionPlacement = 'above' | 'below'

export class Expression extends SongXmlObject {
  static className = 'Expression'
  /** MusicXML tag 名（子类覆盖）。 */
  static readonly xmlTag: string | undefined = undefined

  placement: T_ExpressionPlacement | undefined
  tieAttach: 'first' | 'last' | 'all' = 'first'

  constructor(placement?: T_ExpressionPlacement) {
    super()
    this.placement = placement
  }

  /** 类名 → 可读名。 */
  get name(): string {
    return camelToSpace(this.constructor.name)
  }

  /**
   * 产出单个 ornament 元素（如 `<trill-mark placement="above" />`）。
   * 不含 `<ornaments>` 容器——容器由 Note.buildNotations 包裹。
   *  toMusicXml expressionToXml。
   */
  override toElement(): ReactElement {
    const ctor = this.constructor as typeof Expression
    const tag = ctor.xmlTag
    if (isNil(tag)) return el('other-ornament')
    const attrs: Record<string, unknown> = {}
    if (isDefined(this.placement)) attrs.placement = this.placement
    return el(tag, attrs)
  }

  protected override _reprInternal(): string {
    return this.name
  }
}

/** 排练标记。 */
export class RehearsalMark extends Expression {
  static className = 'RehearsalMark'
  static override readonly xmlTag: string | undefined = 'rehearsal'
  override classSortOrder = -30

  content: string | number | undefined
  numbering: 'alphabetical' | 'roman' | 'number' | undefined

  constructor(content?: string | number) {
    super()
    this.content = content
  }

  override toElement(): ReactElement {
    return el('rehearsal',
      { 'default-y': 40, 'font-weight': 'bold', 'font-size': 12 },
      String(defaultTo(this.content, '')),
    )
  }
}

/** 文字表情。 */
export class TextExpression extends Expression {
  static className = 'TextExpression'
  override classSortOrder = -30

  content: string | undefined

  constructor(content?: string) {
    super()
    this.content = content
  }

  override toElement(): ReactElement {
    return el('direction',
      { placement: defaultTo(this.placement, 'below') },
      el('direction-type', undefined,
        el('words', undefined, defaultTo(this.content, '')),
      ),
    )
  }
}

/** 装饰音基类。 */
export class Ornament extends Expression {
  static className = 'Ornament'
  connectedToPrevious = true
  autoScale = true
}

/** 延长号。 */
export class Fermata extends Expression {
  static className = 'Fermata'
  static override readonly xmlTag: string | undefined = 'fermata'
  shape: 'normal' | 'angled' | 'square' | 'double-angled' | 'double-square' = 'normal'
  type: 'upright' | 'inverted' = 'inverted'

  constructor() {
    super()
    this.tieAttach = 'last'
  }

  override toElement(): ReactElement {
    // MusicXML: <fermata type="upright|inverted">[shape]</fermata>
    const children: ReactElement[] = []
    if (this.shape !== 'normal') {
      children.push(el(this.shape === 'double-angled' ? 'double-angled' : this.shape))
    } else {
      children.push(el('fermata-content', undefined, ''))
    }
    return el('fermata', { type: this.type })
  }
}

/** camelCase → 'space name'。 */
function camelToSpace(s: string): string {
  return s.replace(/([A-Z])/g, ' $1').trim().toLowerCase()
}
