import {
  TechnicalIndication,
} from '@engine/articulations/Articulation'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import type { ReactElement } from 'react'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

// ---- Bowing 系列 ----

/** 弓法基类。 */
export class Bowing extends TechnicalIndication {
  static className = 'Bowing'
}

export class UpBow extends Bowing {
  static className = 'UpBow'
  static override readonly xmlTag: string | undefined = 'up-bow'
}

export class DownBow extends Bowing {
  static className = 'DownBow'
  static override readonly xmlTag: string | undefined = 'down-bow'
}

/** 开放弦。 */
export class OpenString extends Bowing {
  static className = 'OpenString'
  static override readonly xmlTag: string | undefined = 'open-string'
}

/** 弦号。 */
export class StringIndication extends Bowing {
  static className = 'StringIndication'
  static override readonly xmlTag: string | undefined = 'string'
  number = 0
}

/** 把位。 */
export class StringThumbPosition extends Bowing {
  static className = 'StringThumbPosition'
}

/** 拨弦基类。 */
export class Pizzicato extends Bowing {
  static className = 'Pizzicato'
}

/** 巴托克拨弦。 */
export class SnapPizzicato extends Pizzicato {
  static className = 'SnapPizzicato'
  static override readonly xmlTag: string | undefined = 'snap-pizzicato'
}

/** 指甲拨弦。 */
export class NailPizzicato extends Pizzicato {
  static className = 'NailPizzicato'
}

// ---- Harmonic 系列 ----

/** 泛音。 */
export class Harmonic extends TechnicalIndication {
  static className = 'Harmonic'
  static override readonly xmlTag: string | undefined = 'harmonic'
}

/** 弦乐泛音。 */
export class StringHarmonic extends Bowing {
  static className = 'StringHarmonic'
  static override readonly xmlTag: string | undefined = 'harmonic'
  harmonicType: 'natural' | 'artificial' = 'natural'
  pitchType: string | undefined
}

// ---- Fingering 系列 ----

/** 指法。 */
export class Fingering extends TechnicalIndication {
  static className = 'Fingering'
  static override readonly xmlTag: string | undefined = 'fingering'
  fingerNumber: number | undefined
  fingeringText: string | undefined
  substitution = false
  alternate = false

  override toElement(): ReactElement {
    const attrs: Record<string, unknown> = {
      'alternate': this.alternate ? 'yes' : 'no',
      'substitution': this.substitution ? 'yes' : 'no',
    }
    const text = defaultTo(this.fingeringText, isDefined(this.fingerNumber) ? String(this.fingerNumber) : '')
    return el('fingering', attrs, text)
  }
}

/** 弦指法。 */
export class StringFingering extends StringIndication {
  static className = 'StringFingering'
  override number = 0
}

// ---- Fret 系列 ----

/** 品位。 */
export class FretIndication extends TechnicalIndication {
  static className = 'FretIndication'
  number = 0
}

/** 拨弦。 */
export class FrettedPluck extends FretIndication {
  static className = 'FrettedPluck'
  static override readonly xmlTag: string | undefined = 'pluck'
}

/** 推弦。 */
export class FretBend extends FretIndication {
  static className = 'FretBend'
  static override readonly xmlTag: string | undefined = 'bend'
  override number = 0
  bendAlter: number | undefined
  preBend = false
  release: number | undefined
  withBar: string | undefined
}

/** 击弦。 */
export class FretTap extends FretIndication {
  static className = 'FretTap'
  static override readonly xmlTag: string | undefined = 'tap'
}

// ---- Wind 系列 ----

/** 管乐基类。 */
export class WindIndication extends TechnicalIndication {
  static className = 'WindIndication'
}

export class WoodwindIndication extends WindIndication {
  static className = 'WoodwindIndication'
}
export class BrassIndication extends WindIndication {
  static className = 'BrassIndication'
}

/** 吐音基类。 */
export class TonguingIndication extends WindIndication {
  static className = 'TonguingIndication'
}

export class DoubleTongue extends TonguingIndication {
  static className = 'DoubleTongue'
  static override readonly xmlTag: string | undefined = 'double-tongue'
}

export class TripleTongue extends TonguingIndication {
  static className = 'TripleTongue'
  static override readonly xmlTag: string | undefined = 'triple-tongue'
}

/** 阻塞音。 */
export class Stopped extends WindIndication {
  static className = 'Stopped'
  static override readonly xmlTag: string | undefined = 'stopped'
}

// ---- Organ 系列 ----

/** 管风琴基类。 */
export class OrganIndication extends TechnicalIndication {
  static className = 'OrganIndication'
  substitution = false
}

export class OrganHeel extends OrganIndication {
  static className = 'OrganHeel'
  static override readonly xmlTag: string | undefined = 'heel'
}

export class OrganToe extends OrganIndication {
  static className = 'OrganToe'
  static override readonly xmlTag: string | undefined = 'toe'
}

// ---- Harp / Handbell ----

export class HarpIndication extends TechnicalIndication {
  static className = 'HarpIndication'
}

/** 竖琴指甲。 */
export class HarpFingerNails extends HarpIndication {
  static className = 'HarpFingerNails'
  static override readonly xmlTag: string | undefined = 'fingernails'
}

/** 手铃。 */
export class HandbellIndication extends TechnicalIndication {
  static className = 'HandbellIndication'
  static override readonly xmlTag: string | undefined = 'handbell'
}
