import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import isNil from 'lodash/isNil'

/** 连音线方向（  `note.Tie`）。 */
export type T_TieType = 'start' | 'stop' | 'continue'

/**
 * 连音线（  `note.Tie`）。
 * MusicXML：每个 note 最多两条 `<tie>`（一条 start 一条 stop）。
 */
export class Tie {
  static className = 'Tie'
  readonly type: T_TieType

  constructor(type: T_TieType) {
    this.type = type
  }

  /** 听感延音：note 直接子元素 `<tie>`。 */
  toElement(): ReactElement {
    return el('tie', { type: this.type })
  }

  /**
   * 视觉连音线：`<notations><tied/></notations>`。
   * OSMD / MuseScore 等乐谱软件靠它画出连音弧线（`<tie>` 只是听感延音，不画线）。
   */
  toNotationElement(): ReactElement {
    return el('notations', undefined, el('tied', { type: this.type }))
  }
}
