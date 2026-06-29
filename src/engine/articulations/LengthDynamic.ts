import {
  LengthArticulation, DynamicArticulation, PitchArticulation, Articulation,
} from '@engine/articulations/Articulation'

// ---- LengthArticulation 叶类 ----

/** 强调音。 */
export class Staccato extends LengthArticulation {
  static className = 'Staccato'
  static override readonly xmlTag: string | undefined = 'staccato'
  override volumeShift = 0.05
  override lengthShift = 0.7
}

/** 特断音。 */
export class Staccatissimo extends Staccato {
  static className = 'Staccatissimo'
  static override readonly xmlTag: string | undefined = 'staccatissimo'
  override lengthShift = 0.5
}

/**
 * 跳弓。
 *  多继承 Staccato + Accent：lengthShift=staccato(0.7)，volumeShift=accent(0.1)。
 *
 */
export class Spiccato extends Staccato {
  static className = 'Spiccato'
  static override readonly xmlTag: string | undefined = 'staccato'
  override volumeShift = 0.1  // Accent 的 volumeShift
  override lengthShift = 0.7  // Staccato 的 lengthShift
}

/** 持续音。 */
export class Tenuto extends LengthArticulation {
  static className = 'Tenuto'
  static override readonly xmlTag: string | undefined = 'tenuto'
  override volumeShift = -0.05
  override lengthShift = 1.1
}

/** 半连半跳。 */
export class DetachedLegato extends LengthArticulation {
  static className = 'DetachedLegato'
  static override readonly xmlTag: string | undefined = 'detached-legato'
  override lengthShift = 0.9
}

/** 呼吸记号。 */
export class BreathMark extends LengthArticulation {
  static className = 'BreathMark'
  static override readonly xmlTag: string | undefined = 'breath-mark'
  override lengthShift = 0.7
}

// ---- DynamicArticulation 叶类 ----

/** 重音。 */
export class Accent extends DynamicArticulation {
  static className = 'Accent'
  static override readonly xmlTag: string | undefined = 'accent'
  override volumeShift = 0.1
}

/** 强重音。 */
export class StrongAccent extends Accent {
  static className = 'StrongAccent'
  static override readonly xmlTag: string | undefined = 'strong-accent'
  override volumeShift = 0.15
}

/** 强调。 */
export class Stress extends DynamicArticulation {
  static className = 'Stress'
  static override readonly xmlTag: string | undefined = 'stress'
  override volumeShift = 0.05
  override lengthShift = 1.1
}

/** 弱化。 */
export class Unstress extends DynamicArticulation {
  static className = 'Unstress'
  static override readonly xmlTag: string | undefined = 'unstress'
  override volumeShift = -0.05
}

/** 休止。 */
export class Caesura extends Articulation {
  static className = 'Caesura'
  static override readonly xmlTag: string | undefined = 'caesura'
}

// ---- PitchArticulation 叶类（IndeterminateSlide 系列）----

/** 不确定滑音基类。 */
export class IndeterminateSlide extends PitchArticulation {
  static className = 'IndeterminateSlide'
}

export class Scoop extends IndeterminateSlide {
  static className = 'Scoop'
  static override readonly xmlTag = 'scoop'
}

export class Plop extends IndeterminateSlide {
  static className = 'Plop'
  static override readonly xmlTag = 'plop'
}

/** 上升滑音。 */
export class Doit extends IndeterminateSlide {
  static className = 'Doit'
  static override readonly xmlTag = 'doit'
  override tieAttach: 'first' | 'last' = 'last'
}

/** 下滑音。 */
export class Falloff extends IndeterminateSlide {
  static className = 'Falloff'
  static override readonly xmlTag = 'falloff'
  override tieAttach: 'first' | 'last' = 'last'
}
