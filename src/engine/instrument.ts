import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import { Pitch } from '@engine/pitch/Pitch'
import isNil from 'lodash/isNil'

/**
 * 乐器模块。
 *
 * Instrument 基类 + 全家族（键盘/弦乐/管乐/铜管/打击/声乐/指挥）。
 * 每个乐器设 instrumentName/abbreviation/midiProgram/lowestNote/highestNote。
 *
 * 数据表驱动：用 GM MIDI 编号 + 名称/缩写。
 */

/** 乐器数据条目。 */
interface InstrumentData {
  name: string
  abbr: string
  midiProgram: number
  sound?: string
  lowest?: string
  highest?: string
}

/** Instrument 基类。 */
export class Instrument extends SongXmlObject {
  static className = 'Instrument'
  override classSortOrder = -25
  partId: string | undefined
  partName: string | undefined
  partAbbreviation: string | undefined
  printPartName: boolean | undefined
  printPartAbbreviation: boolean | undefined
  instrumentId: string | undefined
  instrumentName: string | undefined
  instrumentAbbreviation: string | undefined
  midiProgram: number | undefined
  midiChannel: number | undefined
  instrumentSound: string | undefined
  lowestNote: Pitch | undefined
  highestNote: Pitch | undefined
  transposition: unknown
  inGMPercMap = false
  soundfontFn: string | undefined

  constructor(instrumentName?: string) {
    super()
    this.instrumentName = instrumentName
  }

  /** 最佳名称。 */
  bestName(): string | undefined {
    return defaultTo(defaultTo(defaultTo(this.partName, this.partAbbreviation), this.instrumentName), this.instrumentAbbreviation)
  }

  toString(): string {
    const parts: string[] = []
    if (isDefined(this.partId)) parts.push(`${this.partId}: `)
    if (isDefined(this.partName) && this.partName !== this.instrumentName) parts.push(`${this.partName}: `)
    if (isDefined(this.instrumentName)) parts.push(this.instrumentName)
    return parts.join('')
  }

  protected override _reprInternal(): string {
    return `'${this.toString()}'`
  }

  override toElement(): ReactElement {
    // 产出 <score-instrument>（在 part-list 内用）
    const children: ReactElement[] = [
      el('instrument-name', undefined, defaultTo(this.instrumentName, '')),
    ]
    if (isDefined(this.instrumentAbbreviation)) {
      children.push(el('instrument-abbreviation', undefined, this.instrumentAbbreviation))
    }
    if (isDefined(this.midiProgram)) {
      children.push(
        el('midi-instrument',
          { 'midi-program': this.midiProgram + 1 },
          el('midi-channel', undefined, defaultTo(this.midiChannel, 0) + 1),
        ),
      )
    }
    return el('score-instrument', { id: defaultTo(this.instrumentId, defaultTo(this.partId, 'I1')) }, ...children)
  }
}

import defaultTo from 'lodash/defaultTo'

// ---- 工具：从数据表生成乐器类 ----

function makeInstrumentClass(name: string, data: InstrumentData): typeof Instrument {
  return class extends Instrument {
    constructor() {
      super(data.name)
      this.instrumentAbbreviation = data.abbr
      this.midiProgram = data.midiProgram
      if (data.sound) this.instrumentSound = data.sound
      if (data.lowest) this.lowestNote = new Pitch(data.lowest)
      if (data.highest) this.highestNote = new Pitch(data.highest)
    }
  }
}

// ---- 键盘乐器 ----
export class KeyboardInstrument extends Instrument {
  static className = 'KeyboardInstrument'
  constructor() { super('Keyboard'); this.instrumentAbbreviation = 'Kb'; this.instrumentSound = 'keyboard.piano' }
}
export class Piano extends KeyboardInstrument {
  static className = 'Piano'
  constructor() { super(); this.instrumentName = 'Piano'; this.instrumentAbbreviation = 'Pno'; this.midiProgram = 0; this.lowestNote = new Pitch('A0'); this.highestNote = new Pitch('C8') }
}
export class ElectricPiano extends Piano {
  static className = 'ElectricPiano'
  constructor() { super(); this.instrumentName = 'Electric Piano'; this.instrumentAbbreviation = 'EPno'; this.midiProgram = 2 }
}
export class Harpsichord extends KeyboardInstrument {
  static className = 'Harpsichord'
  constructor() { super(); this.instrumentName = 'Harpsichord'; this.instrumentAbbreviation = 'Hpschd'; this.midiProgram = 6; this.instrumentSound = 'keyboard.harpsichord'; this.lowestNote = new Pitch('F1'); this.highestNote = new Pitch('F6') }
}
export class Clavichord extends KeyboardInstrument {
  static className = 'Clavichord'
  constructor() { super(); this.instrumentName = 'Clavichord'; this.instrumentAbbreviation = 'Clv'; this.midiProgram = 7 }
}
export class Celesta extends KeyboardInstrument {
  static className = 'Celesta'
  constructor() { super(); this.instrumentName = 'Celesta'; this.instrumentAbbreviation = 'Clst'; this.midiProgram = 8 }
}
export class Sampler extends KeyboardInstrument {
  static className = 'Sampler'
  constructor() { super(); this.instrumentName = 'Sampler'; this.instrumentAbbreviation = 'Samp'; this.midiProgram = 55 }
}

// ---- 管风琴 ----
export class Organ extends KeyboardInstrument {
  static className = 'Organ'
  constructor() { super(); this.instrumentName = 'Organ'; this.instrumentAbbreviation = 'Org'; this.midiProgram = 19; this.instrumentSound = 'keyboard.organ' }
}
export class PipeOrgan extends Organ {
  static className = 'PipeOrgan'
  constructor() { super(); this.instrumentName = 'Pipe Organ'; this.midiProgram = 19 }
}
export class ElectricOrgan extends Organ {
  static className = 'ElectricOrgan'
  constructor() { super(); this.instrumentName = 'Electric Organ'; this.midiProgram = 17 }
}
export class ReedOrgan extends Organ {
  static className = 'ReedOrgan'
  constructor() { super(); this.instrumentName = 'Reed Organ'; this.midiProgram = 20 }
}
export class Accordion extends Organ {
  static className = 'Accordion'
  constructor() { super(); this.instrumentName = 'Accordion'; this.midiProgram = 21; this.instrumentSound = 'keyboard.accordion' }
}
export class Harmonica extends Instrument {
  static className = 'Harmonica'
  constructor() { super('Harmonica'); this.instrumentAbbreviation = 'Hmca'; this.midiProgram = 22; this.instrumentSound = 'wind.reed.harmonica' }
}

// ---- 弦乐 ----
export class StringInstrument extends Instrument {
  static className = 'StringInstrument'
  constructor() { super('Strings'); this.instrumentAbbreviation = 'Str' }
}
export class Violin extends StringInstrument {
  static className = 'Violin'
  constructor() { super(); this.instrumentName = 'Violin'; this.instrumentAbbreviation = 'Vln'; this.midiProgram = 40; this.instrumentSound = 'strings.violin'; this.lowestNote = new Pitch('G3'); this.highestNote = new Pitch('A7') }
}
export class Viola extends StringInstrument {
  static className = 'Viola'
  constructor() { super(); this.instrumentName = 'Viola'; this.instrumentAbbreviation = 'Vla'; this.midiProgram = 41; this.instrumentSound = 'strings.viola'; this.lowestNote = new Pitch('C3'); this.highestNote = new Pitch('E6') }
}
export class Violoncello extends StringInstrument {
  static className = 'Violoncello'
  constructor() { super(); this.instrumentName = 'Violoncello'; this.instrumentAbbreviation = 'Vc'; this.midiProgram = 42; this.instrumentSound = 'strings.cello'; this.lowestNote = new Pitch('C2'); this.highestNote = new Pitch('E5') }
}
export class Contrabass extends StringInstrument {
  static className = 'Contrabass'
  constructor() { super(); this.instrumentName = 'Contrabass'; this.instrumentAbbreviation = 'Cb'; this.midiProgram = 43; this.instrumentSound = 'strings.contrabass'; this.lowestNote = new Pitch('E1'); this.highestNote = new Pitch('C4') }
}
export class Harp extends StringInstrument {
  static className = 'Harp'
  constructor() { super(); this.instrumentName = 'Harp'; this.instrumentAbbreviation = 'Hp'; this.midiProgram = 46; this.instrumentSound = 'pluck.harp' }
}
export class Guitar extends StringInstrument {
  static className = 'Guitar'
  constructor() { super(); this.instrumentName = 'Guitar'; this.instrumentAbbreviation = 'Gtr'; this.midiProgram = 24; this.instrumentSound = 'pluck.guitar'; this.lowestNote = new Pitch('E2'); this.highestNote = new Pitch('E6') }
}
export class AcousticGuitar extends Guitar {
  static className = 'AcousticGuitar'
  constructor() { super(); this.instrumentName = 'Acoustic Guitar'; this.midiProgram = 24; this.instrumentSound = 'pluck.guitar.acoustic' }
}
export class ElectricGuitar extends Guitar {
  static className = 'ElectricGuitar'
  constructor() { super(); this.instrumentName = 'Electric Guitar'; this.midiProgram = 26; this.instrumentSound = 'pluck.guitar.electric' }
}
export class AcousticBass extends StringInstrument {
  static className = 'AcousticBass'
  constructor() { super(); this.instrumentName = 'Acoustic Bass'; this.midiProgram = 32 }
}
export class ElectricBass extends StringInstrument {
  static className = 'ElectricBass'
  constructor() { super(); this.instrumentName = 'Electric Bass'; this.midiProgram = 33 }
}
export class Mandolin extends StringInstrument {
  static className = 'Mandolin'
  constructor() { super(); this.instrumentName = 'Mandolin'; this.instrumentAbbreviation = 'Mdln'; this.midiProgram = 105 }
}
export class Ukulele extends StringInstrument {
  static className = 'Ukulele'
  constructor() { super(); this.instrumentName = 'Ukulele'; this.instrumentAbbreviation = 'Uk'; this.midiProgram = 110 }
}
export class Banjo extends StringInstrument {
  static className = 'Banjo'
  constructor() { super(); this.instrumentName = 'Banjo'; this.instrumentAbbreviation = 'Bj'; this.midiProgram = 105 }
}
export class Lute extends StringInstrument {
  static className = 'Lute'
  constructor() { super(); this.instrumentName = 'Lute'; this.instrumentAbbreviation = 'Lt' }
}
export class Sitar extends StringInstrument {
  static className = 'Sitar'
  constructor() { super(); this.instrumentName = 'Sitar'; this.instrumentAbbreviation = 'St'; this.midiProgram = 104 }
}
export class Shamisen extends StringInstrument {
  static className = 'Shamisen'
  constructor() { super(); this.instrumentName = 'Shamisen'; this.instrumentAbbreviation = 'Shm'; this.midiProgram = 106 }
}
export class Koto extends StringInstrument {
  static className = 'Koto'
  constructor() { super(); this.instrumentName = 'Koto'; this.instrumentAbbreviation = 'Kt'; this.midiProgram = 107 }
}

// ---- 木管 ----
export class WoodwindInstrument extends Instrument {
  static className = 'WoodwindInstrument'
  constructor() { super('Woodwind'); this.instrumentAbbreviation = 'Ww' }
}
export class Flute extends WoodwindInstrument {
  static className = 'Flute'
  constructor() { super(); this.instrumentName = 'Flute'; this.instrumentAbbreviation = 'Fl'; this.midiProgram = 73; this.instrumentSound = 'wind.flutes.flute'; this.lowestNote = new Pitch('C4'); this.highestNote = new Pitch('D7') }
}
export class Piccolo extends Flute {
  static className = 'Piccolo'
  constructor() { super(); this.instrumentName = 'Piccolo'; this.instrumentAbbreviation = 'Pic'; this.midiProgram = 72; this.instrumentSound = 'wind.flutes.piccolo' }
}
export class Recorder extends Flute {
  static className = 'Recorder'
  constructor() { super(); this.instrumentName = 'Recorder'; this.instrumentAbbreviation = 'Rec'; this.midiProgram = 74 }
}
export class PanFlute extends Flute {
  static className = 'PanFlute'
  constructor() { super(); this.instrumentName = 'Pan Flute'; this.instrumentAbbreviation = 'Pf'; this.midiProgram = 75 }
}
export class Ocarina extends Flute {
  static className = 'Ocarina'
  constructor() { super(); this.instrumentName = 'Ocarina'; this.instrumentAbbreviation = 'Oc'; this.midiProgram = 79 }
}
export class Oboe extends WoodwindInstrument {
  static className = 'Oboe'
  constructor() { super(); this.instrumentName = 'Oboe'; this.instrumentAbbreviation = 'Ob'; this.midiProgram = 68; this.instrumentSound = 'wind.reed.oboe'; this.lowestNote = new Pitch('B-3'); this.highestNote = new Pitch('A5') }
}
export class EnglishHorn extends WoodwindInstrument {
  static className = 'EnglishHorn'
  constructor() { super(); this.instrumentName = 'English Horn'; this.instrumentAbbreviation = 'EH'; this.midiProgram = 69 }
}
export class Clarinet extends WoodwindInstrument {
  static className = 'Clarinet'
  constructor() { super(); this.instrumentName = 'Clarinet'; this.instrumentAbbreviation = 'Cl'; this.midiProgram = 71; this.instrumentSound = 'wind.reed.clarinet'; this.lowestNote = new Pitch('E3'); this.highestNote = new Pitch('B-6') }
}
export class BassClarinet extends Clarinet {
  static className = 'BassClarinet'
  constructor() { super(); this.instrumentName = 'Bass Clarinet'; this.instrumentAbbreviation = 'BCl'; this.midiProgram = 71 }
}
export class Bassoon extends WoodwindInstrument {
  static className = 'Bassoon'
  constructor() { super(); this.instrumentName = 'Bassoon'; this.instrumentAbbreviation = 'Bsn'; this.midiProgram = 70; this.instrumentSound = 'wind.reed.bassoon'; this.lowestNote = new Pitch('B-1'); this.highestNote = new Pitch('E-5') }
}
export class Contrabassoon extends Bassoon {
  static className = 'Contrabassoon'
  constructor() { super(); this.instrumentName = 'Contrabassoon'; this.instrumentAbbreviation = 'Cbsn'; this.midiProgram = 70 }
}
export class Saxophone extends WoodwindInstrument {
  static className = 'Saxophone'
  constructor() { super(); this.instrumentName = 'Saxophone'; this.instrumentAbbreviation = 'Sax'; this.midiProgram = 65; this.instrumentSound = 'wind.reed.saxophone' }
}
export class SopranoSaxophone extends Saxophone {
  static className = 'SopranoSaxophone'
  constructor() { super(); this.instrumentName = 'Soprano Saxophone'; this.instrumentAbbreviation = 'SSax'; this.midiProgram = 64 }
}
export class AltoSaxophone extends Saxophone {
  static className = 'AltoSaxophone'
  constructor() { super(); this.instrumentName = 'Alto Saxophone'; this.instrumentAbbreviation = 'ASax'; this.midiProgram = 65 }
}
export class TenorSaxophone extends Saxophone {
  static className = 'TenorSaxophone'
  constructor() { super(); this.instrumentName = 'Tenor Saxophone'; this.instrumentAbbreviation = 'TSax'; this.midiProgram = 66 }
}
export class BaritoneSaxophone extends Saxophone {
  static className = 'BaritoneSaxophone'
  constructor() { super(); this.instrumentName = 'Baritone Saxophone'; this.instrumentAbbreviation = 'Bsax'; this.midiProgram = 67 }
}

// ---- 铜管 ----
export class BrassInstrument extends Instrument {
  static className = 'BrassInstrument'
  constructor() { super('Brass'); this.instrumentAbbreviation = 'Br' }
}
export class Horn extends BrassInstrument {
  static className = 'Horn'
  constructor() { super(); this.instrumentName = 'Horn'; this.instrumentAbbreviation = 'Hn'; this.midiProgram = 60; this.instrumentSound = 'brass.french-horn'; this.lowestNote = new Pitch('B1'); this.highestNote = new Pitch('F5') }
}
export class Trumpet extends BrassInstrument {
  static className = 'Trumpet'
  constructor() { super(); this.instrumentName = 'Trumpet'; this.instrumentAbbreviation = 'Tpt'; this.midiProgram = 56; this.instrumentSound = 'brass.trumpet'; this.lowestNote = new Pitch('E3'); this.highestNote = new Pitch('D6') }
}
export class Trombone extends BrassInstrument {
  static className = 'Trombone'
  constructor() { super(); this.instrumentName = 'Trombone'; this.instrumentAbbreviation = 'Tbn'; this.midiProgram = 57; this.instrumentSound = 'brass.trombone'; this.lowestNote = new Pitch('E2'); this.highestNote = new Pitch('B-4') }
}
export class BassTrombone extends Trombone {
  static className = 'BassTrombone'
  constructor() { super(); this.instrumentName = 'Bass Trombone'; this.instrumentAbbreviation = 'BTbn'; this.midiProgram = 57 }
}
export class Tuba extends BrassInstrument {
  static className = 'Tuba'
  constructor() { super(); this.instrumentName = 'Tuba'; this.instrumentAbbreviation = 'Tba'; this.midiProgram = 58; this.instrumentSound = 'brass.tuba'; this.lowestNote = new Pitch('D1'); this.highestNote = new Pitch('F4') }
}

// ---- 打击乐 ----
export class Percussion extends Instrument {
  static className = 'Percussion'
  constructor() { super('Percussion'); this.instrumentAbbreviation = 'Perc' }
}
export class Timpani extends Percussion {
  static className = 'Timpani'
  constructor() { super(); this.instrumentName = 'Timpani'; this.instrumentAbbreviation = 'Timp'; this.midiProgram = 47; this.instrumentSound = 'drum.timpani' }
}
export class Vibraphone extends Percussion {
  static className = 'Vibraphone'
  constructor() { super(); this.instrumentName = 'Vibraphone'; this.instrumentAbbreviation = 'Vbp'; this.midiProgram = 11; this.instrumentSound = 'pitched-percussion.vibraphone' }
}
export class Marimba extends Percussion {
  static className = 'Marimba'
  constructor() { super(); this.instrumentName = 'Marimba'; this.instrumentAbbreviation = 'Mrb'; this.midiProgram = 12; this.instrumentSound = 'pitched-percussion.marimba' }
}
export class Xylophone extends Percussion {
  static className = 'Xylophone'
  constructor() { super(); this.instrumentName = 'Xylophone'; this.instrumentAbbreviation = 'Xyl'; this.midiProgram = 13; this.instrumentSound = 'pitched-percussion.xylophone' }
}
export class Glockenspiel extends Percussion {
  static className = 'Glockenspiel'
  constructor() { super(); this.instrumentName = 'Glockenspiel'; this.instrumentAbbreviation = 'Glp'; this.midiProgram = 9 }
}
export class SteelDrum extends Percussion {
  static className = 'SteelDrum'
  constructor() { super(); this.instrumentName = 'Steel Drum'; this.instrumentAbbreviation = 'StDr'; this.midiProgram = 114 }
}

// ---- 声乐 ----
export class Vocalist extends Instrument {
  static className = 'Vocalist'
  constructor() { super('Voice'); this.instrumentAbbreviation = 'V' }
}
export class Soprano extends Vocalist {
  static className = 'Soprano'
  constructor() { super(); this.instrumentName = 'Soprano'; this.instrumentAbbreviation = 'S'; this.midiProgram = 52 }
}
export class Alto extends Vocalist {
  static className = 'Alto'
  constructor() { super(); this.instrumentName = 'Alto'; this.instrumentAbbreviation = 'A'; this.midiProgram = 53 }
}
export class Tenor extends Vocalist {
  static className = 'Tenor'
  constructor() { super(); this.instrumentName = 'Tenor'; this.instrumentAbbreviation = 'T'; this.midiProgram = 54 }
}
export class Baritone extends Vocalist {
  static className = 'Baritone'
  constructor() { super(); this.instrumentName = 'Baritone'; this.instrumentAbbreviation = 'Bar'; this.midiProgram = 54 }
}
export class Bass extends Vocalist {
  static className = 'Bass'
  constructor() { super(); this.instrumentName = 'Bass'; this.instrumentAbbreviation = 'B'; this.midiProgram = 55 }
}
export class Choir extends Vocalist {
  static className = 'Choir'
  constructor() { super(); this.instrumentName = 'Choir'; this.instrumentAbbreviation = 'Chr'; this.midiProgram = 52 }
}

// ---- 指挥 ----
export class Conductor extends Instrument {
  static className = 'Conductor'
  constructor() { super('Conductor'); this.instrumentAbbreviation = 'Cond' }
}

// ---- GM 128 补全----
// 这 12 个类在原实现缺失，补齐后才能完整映射 0-127。数据 实测。

/** TubularBells（程序 14， MRO: PitchedPercussion>Percussion）。 */
export class TubularBells extends Percussion {
  static className = 'TubularBells'
  constructor() {
    super()
    this.instrumentName = 'Tubular Bells'
    this.instrumentAbbreviation = 'Tbells'
    this.midiProgram = 14
    this.instrumentSound = 'pitched-percussion.tubular-bells'
  }
}
/** Dulcimer（程序 15， MRO: PitchedPercussion）。 */
export class Dulcimer extends Percussion {
  static className = 'Dulcimer'
  constructor() {
    super()
    this.instrumentName = 'Dulcimer'
    this.instrumentAbbreviation = 'Dlc'
    this.midiProgram = 15
    this.instrumentSound = 'pluck.dulcimer'
  }
}
/** FretlessBass（程序 35， MRO: Guitar>StringInstrument）。 */
export class FretlessBass extends Guitar {
  static className = 'FretlessBass'
  constructor() {
    super()
    this.instrumentName = 'Fretless Bass'
    this.instrumentAbbreviation = 'Fretl b'
    this.midiProgram = 35
    this.instrumentSound = 'pluck.bass.fretless'
    this.lowestNote = new Pitch('E1')
  }
}
/** Shakuhachi（程序 77， MRO: Flute>WoodwindInstrument）。 */
export class Shakuhachi extends Flute {
  static className = 'Shakuhachi'
  constructor() {
    super()
    this.instrumentName = 'Shakuhachi'
    this.instrumentAbbreviation = 'Shk Fl'
    this.midiProgram = 77
    this.instrumentSound = 'wind.flutes.shakuhachi'
    this.lowestNote = new Pitch('C4')
  }
}
/** Whistle（程序 78， MRO: Flute>WoodwindInstrument）。 */
export class Whistle extends Flute {
  static className = 'Whistle'
  constructor() {
    super()
    this.instrumentName = 'Whistle'
    this.instrumentAbbreviation = 'Whs'
    this.midiProgram = 78
    this.instrumentSound = 'wind.flutes.whistle'
    this.lowestNote = new Pitch('C4')
  }
}
/** Kalimba（程序 108， MRO: PitchedPercussion）。 */
export class Kalimba extends Percussion {
  static className = 'Kalimba'
  constructor() {
    super()
    this.instrumentName = 'Kalimba'
    this.instrumentAbbreviation = 'Kal'
    this.midiProgram = 108
    this.instrumentSound = 'pitched-percussion.kalimba'
  }
}
/** Bagpipes（程序 109， MRO: WoodwindInstrument）。 */
export class Bagpipes extends WoodwindInstrument {
  static className = 'Bagpipes'
  constructor() {
    super()
    this.instrumentName = 'Bagpipes'
    this.instrumentAbbreviation = 'Bag'
    this.midiProgram = 109
    this.instrumentSound = 'wind.pipes.bagpipes'
  }
}
/** Shehnai（程序 111， MRO: WoodwindInstrument）。 */
export class Shehnai extends WoodwindInstrument {
  static className = 'Shehnai'
  constructor() {
    super()
    this.instrumentName = 'Shehnai'
    this.instrumentAbbreviation = 'Shn'
    this.midiProgram = 111
    this.instrumentSound = 'wind.reed.shenai'
  }
}
/** Agogo（程序 113， MRO: UnpitchedPercussion>Percussion）。 */
export class Agogo extends Percussion {
  static className = 'Agogo'
  constructor() {
    super()
    this.instrumentName = 'Agogo'
    this.instrumentAbbreviation = 'Ago'
    this.midiProgram = 113
    this.instrumentSound = 'metal.bells.agogo'
  }
}
/** Woodblock（程序 115， MRO: UnpitchedPercussion>Percussion）。 */
export class Woodblock extends Percussion {
  static className = 'Woodblock'
  constructor() {
    super()
    this.instrumentName = 'Woodblock'
    this.instrumentAbbreviation = 'Wd Bl'
    this.midiProgram = 115
    this.instrumentSound = 'wood.wood-block'
  }
}
/** Taiko（程序 116， MRO: UnpitchedPercussion>Percussion）。 */
export class Taiko extends Percussion {
  static className = 'Taiko'
  constructor() {
    super()
    this.instrumentName = 'Taiko'
    this.instrumentAbbreviation = 'Tko'
    this.midiProgram = 116
    this.instrumentSound = 'drum.taiko'
  }
}
/** TomTom（无固定程序， MRO: UnpitchedPercussion>Percussion）。 */
export class TomTom extends Percussion {
  static className = 'TomTom'
  constructor() {
    super()
    this.instrumentName = 'Tom-Tom'
    this.instrumentAbbreviation = 'Tom'
    this.instrumentSound = 'drum.tom-tom'
  }
}

// ---- 模块级工厂函数----

/**
 * midiProgram → 乐器类的映射表（GM 128 全表）。
 *
 * 严格 `instrumentFromMidiProgram` 实测返回的类（dev_temp/ref_gm128
 * 无专用类的程序号， 归到「族」类（如合成音色 80-103/118-127 → Sampler
 * 弦乐合奏 44-45/48-51 → StringInstrument，铜管合奏 61-63 → BrassInstrument
 * 人声 53-54 → Vocalist）。
 */
const MIDI_TO_CLASS: Record<number, new () => Instrument> = {
  0: Piano,            // Acoustic Grand Piano
  1: Piano,            // Bright Acoustic Piano
  2: ElectricPiano,    // Electric Grand Piano
  3: Piano,            // Honky-tonk Piano
  4: ElectricPiano,    // Electric Piano 1
  5: ElectricPiano,    // Electric Piano 2
  6: Harpsichord,      // Harpsichord
  7: Clavichord,       // Clavichord
  8: Celesta,          // Celesta
  9: Glockenspiel,     // Glockenspiel
  10: Glockenspiel,    // Music Box
  11: Vibraphone,      // Vibraphone
  12: Marimba,         // Marimba
  13: Xylophone,       // Xylophone
  14: TubularBells,    // Tubular Bells
  15: Dulcimer,        // Dulcimer
  16: ElectricOrgan,   // Drawbar Organ
  17: ElectricOrgan,   // Percussive Organ
  18: ElectricOrgan,   // Rock Organ
  19: PipeOrgan,       // Church Organ
  20: ReedOrgan,       // Reed Organ
  21: Accordion,       // Accordion
  22: Harmonica,       // Harmonica
  23: Accordion,       // Tango Accordion
  24: AcousticGuitar,  // Acoustic Guitar (nylon)
  25: AcousticGuitar,  // Acoustic Guitar (steel)
  26: ElectricGuitar,  // Electric Guitar (jazz)
  27: ElectricGuitar,  // Electric Guitar (clean)
  28: ElectricGuitar,  // Electric Guitar (muted)
  29: ElectricGuitar,  // Overdriven Guitar
  30: ElectricGuitar,  // Distortion Guitar
  31: ElectricGuitar,  // Guitar Harmonics
  32: AcousticBass,    // Acoustic Bass
  33: ElectricBass,    // Electric Bass (finger)
  34: ElectricBass,    // Electric Bass (pick)
  35: FretlessBass,    // Fretless Bass
  36: ElectricBass,    // Slap Bass 1
  37: ElectricBass,    // Slap Bass 2
  38: ElectricBass,    // Synth Bass 1
  39: ElectricBass,    // Synth Bass 2
  40: Violin,          // Violin
  41: Viola,           // Viola
  42: Violoncello,     // Cello
  43: Contrabass,      // Contrabass
  44: StringInstrument, // Tremolo Strings
  45: StringInstrument, // Pizzicato Strings
  46: Harp,            // Orchestral Harp
  47: Timpani,         // Timpani
  48: StringInstrument, // String Ensemble 1
  49: StringInstrument, // String Ensemble 2
  50: StringInstrument, // Synth Strings 1
  51: StringInstrument, // Synth Strings 2
  52: Choir,           // Choir Aahs
  53: Vocalist,        // Voice Oohs
  54: Vocalist,        // Synth Voice
  55: Sampler,         // Orchestra Hit
  56: Trumpet,         // Trumpet
  57: Trombone,        // Trombone
  58: Tuba,            // Tuba
  59: Trumpet,         // Muted Trumpet
  60: Horn,            // French Horn
  61: BrassInstrument, // Brass Section
  62: BrassInstrument, // Synth Brass 1
  63: BrassInstrument, // Synth Brass 2
  64: SopranoSaxophone, // Soprano Saxophone
  65: AltoSaxophone,   // Alto Saxophone
  66: TenorSaxophone,  // Tenor Saxophone
  67: BaritoneSaxophone, // Baritone Saxophone
  68: Oboe,            // Oboe
  69: EnglishHorn,     // English Horn
  70: Bassoon,         // Bassoon
  71: Clarinet,        // Clarinet
  72: Piccolo,         // Piccolo
  73: Flute,           // Flute
  74: Recorder,        // Recorder
  75: PanFlute,        // Pan Flute
  76: PanFlute,        // Blown Bottle
  77: Shakuhachi,      // Shakuhachi
  78: Whistle,         // Whistle
  79: Ocarina,         // Ocarina
  80: Sampler, 81: Sampler, 82: Sampler, 83: Sampler, // Lead synths
  84: Sampler, 85: Sampler, 86: Sampler, 87: Sampler, // Pad synths
  88: Sampler, 89: Sampler, 90: Sampler, 91: Sampler, // (FX/合成)
  92: Sampler, 93: Sampler, 94: Sampler, 95: Sampler,
  96: Sampler, 97: Sampler, 98: Sampler, 99: Sampler, 100: Sampler,
  101: Sampler, 102: Sampler, 103: Sampler,            // Drum synths
  104: Sitar,          // Sitar
  105: Banjo,          // Banjo
  106: Shamisen,       // Shamisen
  107: Koto,           // Koto
  108: Kalimba,        // Kalimba
  109: Bagpipes,       // Bagpipe
  110: Violin,         // Fiddle
  111: Shehnai,        // Shehnai
  112: Glockenspiel,   // Tinkle Bell
  113: Agogo,          // Agogo
  114: SteelDrum,      // Steel Drums
  115: Woodblock,      // Woodblock
  116: Taiko,          // Taiko Drum
  117: TomTom,         // Melodic Tom
  118: Sampler, 119: Sampler, 120: Sampler, 121: Sampler, // Synth Drum 等
  122: Sampler, 123: Sampler, 124: Sampler, 125: Sampler,
  126: Sampler, 127: Sampler,                            // 音效
}

/**
 * 由 MIDI program number 创建乐器。
 * @param midiProgram 0-127
 */
export function instrumentFromMidiProgram(midiProgram: number): Instrument {
  const Klass = MIDI_TO_CLASS[midiProgram]
  const inst = isNil(Klass) ? new Piano() : new Klass()
  inst.midiProgram = midiProgram
  return inst
}

/**
 * 由字符串名创建乐器。
 * 遍历所有已定义的乐器类按 instrumentName（不区分大小写）匹配
 * 支持常见别名（cello→Violoncello、french horn→Horn 等）
 * 未找到则返回乐器名为输入字符串的 Piano（ 行为）。
 * @param name 乐器名（如 'violin'、'Piano'、'cello'、'french horn'）
 */
export function fromString(name: string): Instrument {
  const lower = name.toLowerCase()
  // 常见别名 → 规范 instrumentName
  const ALIASES: Record<string, string> = {
    'cello': 'Violoncello',
    'french horn': 'Horn',
    'horn': 'Horn',
    'db': 'Contrabass',
    'double bass': 'Contrabass',
    'vibes': 'Vibraphone',
    'rec': 'Recorder',
  }
  const target = defaultTo(ALIASES[lower], lower).toLowerCase()
  // 遍历所有已定义的乐器类（包含 GM 128 全家族）
  const candidates = [
    Piano, ElectricPiano, Harpsichord, Clavichord, Celesta, Sampler, Organ, PipeOrgan,
    ElectricOrgan, ReedOrgan, Accordion, Harmonica, Violin, Viola, Violoncello, Contrabass,
    Harp, Guitar, AcousticGuitar, ElectricGuitar, AcousticBass, ElectricBass, Mandolin,
    Ukulele, Banjo, Lute, Sitar, Shamisen, Koto, FretlessBass,
    Flute, Piccolo, Recorder, PanFlute, Ocarina, Oboe, EnglishHorn, Clarinet, BassClarinet,
    Bassoon, Contrabassoon, Saxophone, SopranoSaxophone, AltoSaxophone, TenorSaxophone,
    BaritoneSaxophone, Shakuhachi, Whistle, Bagpipes, Shehnai,
    Horn, Trumpet, Trombone, BassTrombone, Tuba,
    Percussion, Timpani, Vibraphone, Marimba, Xylophone, Glockenspiel, SteelDrum,
    TubularBells, Dulcimer, Kalimba, Agogo, Woodblock, Taiko, TomTom,
    Vocalist, Soprano, Alto, Tenor, Baritone, Bass, Choir, Conductor,
  ]
  for (const Klass of candidates) {
    const inst = new Klass()
    if (isDefined(inst.instrumentName) && inst.instrumentName.toLowerCase() === target) {
      return inst
    }
  }
  // 未找到：返回 Piano，但保留输入名
  const inst = new Piano()
  inst.instrumentName = name
  return inst
}
