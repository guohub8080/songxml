import { Ornament, Expression } from '@engine/expressions/Expression'
import { Spanner } from '@engine/spanner/Spanner'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { Pitch } from '@engine/pitch/Pitch'
import isNil from 'lodash/isNil'
import type { SongXmlObject } from '@engine/base'

// ---- Trill 系列 ----

/** 颤音。 */
export class Trill extends Ornament {
  static className = 'Trill'
  static override readonly xmlTag: string | undefined = 'trill-mark'
  /** 方向。 */
  direction: 'up' | 'down' = 'up'
  /** 上方音的临时记号。 */
  accidental: Pitch | undefined
  /** 是否有收尾音。 */
  nachschlag = false

  constructor() {
    super('above')
    this.tieAttach = 'all'
  }
}

/** 反向颤音。 */
export class InvertedTrill extends Trill {
  static className = 'InvertedTrill'
  override direction: 'up' | 'down' = 'down'
}

/** 半音颤音。 */
export class HalfStepTrill extends Trill {
  static className = 'HalfStepTrill'
}

/** 全音颤音。 */
export class WholeStepTrill extends Trill {
  static className = 'WholeStepTrill'
}

/** 震音。 */
export class Shake extends Trill {
  static className = 'Shake'
  static override readonly xmlTag: string | undefined = 'shake'
}

// ---- Mordent 系列 ----

/** 波音基类。 */
export class GeneralMordent extends Ornament {
  static className = 'GeneralMordent'
  /** 方向。 */
  direction = ''
  /** 上方音的临时记号。 */
  accidental: Pitch | undefined

  constructor() {
    super('above')
  }
}

/** 下波音。 */
export class Mordent extends GeneralMordent {
  static className = 'Mordent'
  static override readonly xmlTag: string | undefined = 'mordent'
  override direction = 'down'
}

/** 半音下波音。 */
export class HalfStepMordent extends Mordent {
  static className = 'HalfStepMordent'
}

/** 全音下波音。 */
export class WholeStepMordent extends Mordent {
  static className = 'WholeStepMordent'
}

/** 上波音。 */
export class InvertedMordent extends GeneralMordent {
  static className = 'InvertedMordent'
  static override readonly xmlTag: string | undefined = 'inverted-mordent'
  override direction = 'up'
}

/** 半音上波音。 */
export class HalfStepInvertedMordent extends InvertedMordent {
  static className = 'HalfStepInvertedMordent'
}

/** 全音上波音。 */
export class WholeStepInvertedMordent extends InvertedMordent {
  static className = 'WholeStepInvertedMordent'
}

// ---- Turn 系列 ----

/** 回音。 */
export class Turn extends Ornament {
  static className = 'Turn'
  static override readonly xmlTag: string | undefined = 'turn'
  /** 上方音的临时记号。 */
  upperAccidental: Pitch | undefined
  /** 下方音的临时记号。 */
  lowerAccidental: Pitch | undefined
  /** 延迟时间（单位 quarterLength）。 */
  delay: number = 0
  /** 是否反向。 */
  isInverted = false

  constructor() {
    super('above')
    this.tieAttach = 'all'
  }
}

/** 反向回音。 */
export class InvertedTurn extends Turn {
  static className = 'InvertedTurn'
  static override readonly xmlTag: string | undefined = 'inverted-turn'
  override isInverted = true
}

// ---- Appoggiatura 系列 ----

/** 倚音基类。 */
export class GeneralAppoggiatura extends Ornament {
  static className = 'GeneralAppoggiatura'
  direction = ''
}

/** 下倚音。 */
export class Appoggiatura extends GeneralAppoggiatura {
  static className = 'Appoggiatura'
  override direction = 'down'
}

export class HalfStepAppoggiatura extends Appoggiatura {
  static className = 'HalfStepAppoggiatura'
}
export class WholeStepAppoggiatura extends Appoggiatura {
  static className = 'WholeStepAppoggiatura'
}

/** 上倚音。 */
export class InvertedAppoggiatura extends GeneralAppoggiatura {
  static className = 'InvertedAppoggiatura'
  override direction = 'up'
}

export class HalfStepInvertedAppoggiatura extends InvertedAppoggiatura {
  static className = 'HalfStepInvertedAppoggiatura'
}
export class WholeStepInvertedAppoggiatura extends InvertedAppoggiatura {
  static className = 'WholeStepInvertedAppoggiatura'
}

// ---- 其他装饰音 ----

/** 颤音滑奏。 */
export class Schleifer extends Ornament {
  static className = 'Schleifer'
  static override readonly xmlTag: string | undefined = 'schleifer'
}

/** 震音标记。 */
export class Tremolo extends Ornament {
  static className = 'Tremolo'
  static override readonly xmlTag: string | undefined = 'tremolo'
  measured = true
  numberOfMarks = 3

  override toElement(): ReactElement {
    // 单音符 tremolo 用 type="single"
    return el('tremolo',
      { type: 'single' },
      String(this.numberOfMarks),
    )
  }
}

/**
 * 延音震音。
 *
 * 跨多个音符的 tremolo，作为 Spanner 实现（而非 expression）。
 * 通过 spannerBundle 配对 start/stop。
 */
export class TremoloSpanner extends Spanner {
  static className = 'TremoloSpanner'
  placement: 'above' | 'below' | undefined
  measured = true
  private _numberOfMarks = 3

  /** 震音标记数（0-8）。*/
  get numberOfMarks(): number { return this._numberOfMarks }
  set numberOfMarks(value: number) {
    if (value < 0 || value > 8) {
      throw new Error('Number of marks must be a number from 0 to 8')
    }
    this._numberOfMarks = value
  }

  /** 产出 start 端的 <tremolo type="start"> 元素。 */
  toStartElement(): ReactElement {
    return el('tremolo', { type: 'start' }, String(this._numberOfMarks))
  }

  /** 产出 stop 端的 <tremolo type="stop"> 元素。 */
  toStopElement(): ReactElement {
    return el('tremolo', { type: 'stop' }, String(this._numberOfMarks))
  }

  override toElement(): ReactElement {
    return this.toStartElement()
  }

  override get classes(): readonly string[] {
    return ['TremoloSpanner', 'Spanner', 'SongXmlObject', 'ProtoSongXmlObject']
  }
}

/** 琶音记号。 */
export class ArpeggioMark extends Expression {
  static className = 'ArpeggioMark'
  static override readonly xmlTag: string | undefined = 'arpeggiate'
  arpeggioType: 'normal' | 'up' | 'down' | 'non-arpeggio' = 'normal'

  override toElement(): ReactElement {
    if (this.arpeggioType === 'non-arpeggio') {
      return el('non-arpeggiate', { type: 'top' })
    }
    const attrs: Record<string, unknown> = {}
    if (this.arpeggioType === 'up') attrs.direction = 'up'
    if (this.arpeggioType === 'down') attrs.direction = 'down'
    return el('arpeggiate', attrs)
  }
}

/**
 * 多声部琶音 spanner。
 *
 * 跨多 staff/voice 的琶音。spanner 包含所有同时琶音的 Chord/Note。
 * arpeggioType: 'normal'/'up'/'down'/'non-arpeggio'。导出时给每个 spanned
 * note/chord 注入 `<arpeggiate number="1"/>`。
 */
export class ArpeggioMarkSpanner extends Spanner {
  static className = 'ArpeggioMarkSpanner'
  /** 琶音类型。 */
  type: 'normal' | 'up' | 'down' | 'non-arpeggio' = 'normal'

  constructor(
    spannedElements?: SongXmlObject | SongXmlObject[],
    arpeggioType: 'normal' | 'up' | 'down' | 'non-arpeggio' = 'normal',
  ) {
    super(spannedElements)
    if (arpeggioType !== 'normal' && arpeggioType !== 'up'
      && arpeggioType !== 'down' && arpeggioType !== 'non-arpeggio') {
      throw new Error(
        `Arpeggio type must be "normal", "up", "down", or "non-arpeggio", not ${arpeggioType}`)
    }
    this.type = arpeggioType
  }

  override get classes(): readonly string[] {
    return ['ArpeggioMarkSpanner', 'Spanner', 'SongXmlObject', 'ProtoSongXmlObject']
  }

  /**
   * 产出每个 spanned note 上的 `<arpeggiate number="1"/>`。
   *
   */
  toStartElement(): ReactElement {
    if (this.type === 'non-arpeggio') {
      return el('non-arpeggiate', { type: 'top' })
    }
    const attrs: Record<string, unknown> = { number: 1 }
    if (this.type === 'up') attrs.direction = 'up'
    if (this.type === 'down') attrs.direction = 'down'
    return el('arpeggiate', attrs)
  }

  toStopElement(): ReactElement {
    // arpeggiate 无 stop 端（与 TremoloSpanner 不同），stop 时返回空占位
    return this.toStartElement()
  }
}
