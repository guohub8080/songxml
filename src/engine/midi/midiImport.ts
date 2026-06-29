/**
 * MIDI 导入。
 *
 * 核心入口：{@link parseMidiBytes}，接收 MIDI 二进制（Uint8Array），返回 Score。
 *
 * 流程（对称于 midiExport.ts）：
 * 1. parseMidi(bytes) → MidiData（header + tracks）
 * 2. track 0（conductor）→ 提取 setTempo → MetronomeMark
 * 3. 其余 track → Part：NOTE_ON/NOTE_OFF 配对 → Note（ticks → quarterLength）
 *
 * 浏览器/Node 通用，输入纯二进制 Uint8Array。
 */

import isDefined from '@engine/common/isDefined'
import { parseMidi, type MidiData, type MidiEvent } from 'midi-file'
import type { ReactElement } from 'react'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { KeySignature } from '@engine/key/KeySignature'
import { Instrument, Piano, instrumentFromMidiProgram } from '@engine/instrument'
import { SongXmlObject } from '@engine/base'
import { el } from '@engine/musicxml/renderToXml'
import defaultTo from 'lodash/defaultTo'
import isNil from 'lodash/isNil'
import isNumber from 'lodash/isNumber'

/** 默认 ticks per quarter（与导出端一致）。 */
const DEFAULT_PPQ = 10080

/** pending noteOn 记录。 */
interface PendingNoteOn {
  tick: number
  noteNumber: number
  velocity: number
  channel: number
}

/** 已配对完成的音。 */
interface BuiltNote {
  tick: number
  durationTicks: number
  noteNumber: number
  velocity: number
}

/**
 * 解析 MIDI 二进制为 Score（ midiFileToStreamScore）。
 * @param bytes MIDI 文件二进制（Uint8Array 或 number[]）
 */
export function parseMidiBytes(bytes: ArrayLike<number>): Score {
  const midiData = parseMidi(bytes)
  const score = new Score()
  const ppq = defaultTo(midiData.header.ticksPerBeat, DEFAULT_PPQ)
  if (!isNumber(ppq) || ppq <= 0) {
    throw new Error(`Invalid MIDI: ticksPerBeat=${String(midiData.header.ticksPerBeat)}`)
  }

  const tracks = midiData.tracks
  if (tracks.length === 0) return score

  //  midiTracksToStreams（translate
  // 1. 识别 conductor track（无 note 事件的 track）
  // 2. 从 conductor track 提取 tempo/timeSig/keySig
  // 3. 为每个有 note 的 track 创建 Part
  // 4. 将 conductor 事件插入到每个 Part

  const conductorEvents: ConductorEvent[] = []
  let firstTrackWithNotes: MidiEvent[] | undefined

  for (const track of tracks) {
    const hasNotes = track.some(ev => ev.type === 'noteOn' || ev.type === 'noteOff')
    if (hasNotes) {
      if (isNil(firstTrackWithNotes)) {
        firstTrackWithNotes = track
      }
    } else {
      // conductor track：提取 tempo/timeSig/keySig
      extractConductorEvents(track, ppq, conductorEvents)
    }
  }

  const metronome = conductorEvents.find(e => e.type === 'tempo')?.obj as MetronomeMark | undefined

  // 为每个有 note 的 track 创建 Part
  let partSeq = 0
  for (const track of tracks) {
    // 跳过空 track 或纯 endOfTrack
    if (track.length === 0 || (track.length === 1 && track[0].type === 'endOfTrack')) continue
    // 跳过无 note 的 conductor track（除非单 track format 0）
    const hasNotes = track.some(ev => ev.type === 'noteOn' || ev.type === 'noteOff')
    if (!hasNotes && tracks.length > 1) continue

    partSeq++
    const buildResult = buildPart(track, ppq, `P${partSeq}`)
    const part = buildResult.part
    const voicesRequired = buildResult.voicesRequired

    // 插入 conductor 事件到 Part
    // TimeSignature/KeySignature 插入所有 Part；MetronomeMark 仅第一个 Part
    const isFirst = track === firstTrackWithNotes
    for (const ce of conductorEvents) {
      if (ce.type === 'tempo') {
        // tempo 只插入到第一个 Part
        if (isFirst && isDefined(ce.obj)) {
          part.insert(ce.offset, ce.obj as never)
        }
      } else {
        // timeSig/keySig 插入到所有 Part
        if (isDefined(ce.obj)) {
          //
          const eventCopy = (ce.obj as { clone?: () => SongXmlObject }).clone
            ? (ce.obj as { clone: () => SongXmlObject }).clone()
            : ce.obj
          part.insert(ce.offset, eventCopy as never)
        }
      }
    }

    // 后处理：quantize → makeMeasures → makeVoices → makeTies → makeRests
    //
    // 1. quantizePost：量化 offset 和 duration
    //    使用默认 divisors [4, 3] 支持 16 分音符和三连音
    part.quantize({ divisors: [4, 3], inPlace: true, recurse: false })

    // 2. makeMeasures：用 TimeSignature 自动分小节
    //    makeMeasures 内部会调用 makeTies + makeRests
    part.makeMeasures(true)

    // 2b. makeVoices：若 voicesRequired，为每个 Measure 创建 Voice
    if (voicesRequired) {
      const measures = part.getElementsByClassName('Measure')
      for (const m of measures) {
        const measure = m as unknown as { makeVoices?: (inPlace?: boolean, fillGaps?: boolean) => void }
        measure.makeVoices?.(true, false)
      }
    }

    // 3. makeTies：连接跨小节的同音
    //    （makeMeasures 已包含 makeTies，此处确保执行）
    // 4. makeRests：填充间隙为休止符
    //    （makeMeasures 已包含 makeRests，此处确保执行）

    score.append(part)
  }

  return score
}

/** conductor 事件（从无 note 的 track 提取）。 */
interface ConductorEvent {
  type: 'tempo' | 'timeSig' | 'keySig'
  offset: number
  obj: SongXmlObject | undefined
}

/** 判断是否 meta 事件（midi-file 库 meta 为可选字段）。 */
function isMeta(ev: MidiEvent): boolean {
  return 'meta' in ev && (ev as { meta?: boolean }).meta === true
}

/**
 * 从 track 提取第一个 setTempo meta-event → MetronomeMark。
 *  midiTrackToStream 的 tempo 处理。
 */
function extractTempo(track: MidiEvent[], ppq: number): MetronomeMark | undefined {
  let tick = 0
  for (const ev of track) {
    tick += defaultTo(ev.deltaTime, 0)
    if (isMeta(ev) && ev.type === 'setTempo') {
      const setTempoEv = ev as MidiEvent & { microsecondsPerBeat: number }
      // microsecondsPerBeat → BPM = 60_000_000 / microsecondsPerBeat
      const bpm = Math.round(60_000_000 / setTempoEv.microsecondsPerBeat)
      const mm = new MetronomeMark({ number: bpm })
      mm.offset = tick / ppq
      return mm
    }
  }
  return undefined
}

/**
 * 从 conductor track（无 note 事件）提取所有 conductor 事件
 * 。
 *
 * 提取 setTempo → MetronomeMark，timeSignature → TimeSignature，keySignature → KeySignature。
 */
function extractConductorEvents(track: MidiEvent[], ppq: number, output: ConductorEvent[]): void {
  let tick = 0
  for (const ev of track) {
    tick += defaultTo(ev.deltaTime, 0)
    if (isMeta(ev)) {
      const offset = tick / ppq
      if (ev.type === 'setTempo') {
        const setTempoEv = ev as MidiEvent & { microsecondsPerBeat: number }
        const bpm = Math.round(60_000_000 / setTempoEv.microsecondsPerBeat)
        const mm = new MetronomeMark({ number: bpm })
        mm.offset = offset
        output.push({ type: 'tempo', offset, obj: mm })
      } else if (ev.type === 'timeSignature') {
        //
        const tsEv = ev as MidiEvent & { numerator: number; denominator: number }
        const ts = new TimeSignature({ beats: tsEv.numerator, beatType: tsEv.denominator })
        ts.offset = offset
        output.push({ type: 'timeSig', offset, obj: ts })
      } else if (ev.type === 'keySignature') {
        //
        const ksEv = ev as MidiEvent & { key: number; scale: number }
        // MIDI key: 0=C major, -7=C flat major, +7=C sharp major
        // scale: 0=major, 1=minor
        const fifths = ksEv.key
        const isMinor = ksEv.scale === 1
        const ks = new KeySignature({ fifths })
        ks.offset = offset
        output.push({ type: 'keySig', offset, obj: ks })
        void isMinor
      }
    }
  }
}

/** buildPart 返回值。 */
interface BuildPartResult {
  part: Part
  voicesRequired: boolean
}

/**
 * 把一个 MIDI track 转换为 Part。
 * NOTE_ON/NOTE_OFF 配对 → Note（velocity → volume，note number → pitch）。
 *
 *  midiTrackToStream（translate
 * - 同 tick 起始的音 → Chord
 * - 同 tick 起始但结束时间不同 → voicesRequired=true
 */
function buildPart(track: MidiEvent[], ppq: number, partId: string): BuildPartResult {
  // 1. track name
  const trackName = findTrackName(track)
  const part = new Part({ id: partId, name: trackName })

  // 2. programChange → Instrument（含 channel 映射）
  const programNumber = findProgramChange(track)
  const channels = findChannels(track)
  if (isDefined(programNumber)) {
    const inst = instrumentFromProgram(programNumber)
    // 设置 midiChannel
    if (channels.length > 0) {
      ;(inst as unknown as { midiChannel: number }).midiChannel = channels[0]
    }
    part.append(inst)
  } else {
    part.append(new Piano())
  }

  // 3. controller 事件
  // CC#7 = volume, CC#10 = pan, CC#64 = sustain pedal 等。
  const controllers = extractControllers(track)
  // CC#7 (volume) → 按时间线计算每个时刻的 volume 值
  const volTimeline: Array<{ tick: number; value: number }> = controllers
    .filter(c => c.controller === 7)
    .map(c => ({ tick: c.tick, value: c.value }))
  // CC#64 (sustain pedal) → 创建 PedalSpanner 配对
  const sustainEvents = controllers.filter(c => c.controller === 64)

  // 4. NOTE_ON/NOTE_OFF 配对
  const pending: PendingNoteOn[] = []
  const builtNotes: BuiltNote[] = []

  let tick = 0
  // pitch bend 事件
  const pitchBends: Array<{ tick: number; value: number; channel: number }> = []
  for (const ev of track) {
    tick += defaultTo(ev.deltaTime, 0)
    // pitch bend
    if (ev.type === 'pitchBend') {
      const pbEv = ev as MidiEvent & { value: number; channel: number }
      pitchBends.push({ tick, value: pbEv.value, channel: pbEv.channel })
    }
    if (ev.type === 'noteOn') {
      const noteOnEv = ev as MidiEvent & { noteNumber: number; velocity: number; channel: number }
      if (noteOnEv.velocity === 0) {
        // velocity=0 的 noteOn 等价于 noteOff
        closeNote(pending, noteOnEv.noteNumber, tick, builtNotes)
      } else {
        pending.push({
          tick,
          noteNumber: noteOnEv.noteNumber,
          velocity: noteOnEv.velocity,
          channel: noteOnEv.channel,
        })
      }
    } else if (ev.type === 'noteOff') {
      const noteOffEv = ev as MidiEvent & { noteNumber: number; channel: number }
      closeNote(pending, noteOffEv.noteNumber, tick, builtNotes)
    }
  }

  // 4. 按 tick 排序
  builtNotes.sort((a, b) => a.tick - b.tick)

  // 4b. 检测 voicesRequired
  // 若同一 chunkTolerance 内起始的音有不同结束时间，需要多 voice
  const chunkTolerance = Math.floor(ppq / 4)  // 16 分音符容差
  let voicesRequired = false
  for (let i = 0; i < builtNotes.length; i++) {
    const tickStart = builtNotes[i].tick
    const tickEnd = builtNotes[i].tick + builtNotes[i].durationTicks
    for (let j = i + 1; j < builtNotes.length; j++) {
      if (Math.abs(builtNotes[j].tick - tickStart) >= chunkTolerance) break
      const tOffSub = builtNotes[j].tick + builtNotes[j].durationTicks
      if (Math.abs(tOffSub - tickEnd) > chunkTolerance) {
        voicesRequired = true
        break
      }
    }
    if (voicesRequired) break
  }

  // 5. 同一 tick 起始的多个音 → Chord，否则 → Note
  const grouped = groupByTick(builtNotes)
  for (const group of grouped) {
    const offsetQl = group[0].tick / ppq
    const durationQl = group[0].durationTicks / ppq
    if (group.length === 1) {
      const n = group[0]
      const note = noteFromMidi(n.noteNumber, durationQl, n.velocity)
      // CC#7 (volume) → 按 note 起始时刻查最近的 CC#7 值，缩放 velocity
      if (volTimeline.length > 0) {
        const ccVol = getActiveCCValue(volTimeline, group[0].tick)
        if (isDefined(ccVol) && ccVol > 0) {
          // : velocity = noteOnVelocity * (ccVol / 127)
          // CC#7 是 channel volume，影响该 channel 所有音符的响度
          const scaledVel = Math.round(n.velocity * (ccVol / 127))
          const vol = (note as unknown as { volume: { velocity: number } }).volume
          if (isDefined(vol)) {
            vol.velocity = Math.max(1, Math.min(127, scaledVel))
          }
        }
      }
      part.insert(offsetQl, note)
    } else {
      // 多音同时发响 → Chord
      const pitches = group.map(n => midiToPitchName(n.noteNumber))
      const chord = new Chord(pitches, { duration: durationQl > 0 ? durationQl : 0.5 })
      const avgVel = Math.round(group.reduce((s, n) => s + n.velocity, 0) / group.length)
      chord.volume.velocity = avgVel
      part.insert(offsetQl, chord)
    }
  }

  // 6. CC#64 sustain pedal → 实际创建 Pedal direction
  // : CC#64 value >= 64 → pedal start, value < 64 → pedal stop
  // 创建 PedalSpanner 并通过 bundle 配对 start/stop
  for (const cc of sustainEvents) {
    const offsetQl = cc.tick / ppq
    if (cc.value >= 64) {
      // Pedal start: 创建 direction 型 spanner
      const pedalStart = new PedalSpanner()
      pedalStart.pedalType = 'start'
      part.insert(offsetQl, pedalStart as never)
    } else {
      // Pedal stop
      const pedalStop = new PedalSpanner()
      pedalStop.pedalType = 'stop'
      part.insert(offsetQl, pedalStop as never)
    }
  }

  // 7. pitch bend → 创建 expression 元素
  // : 每个 pitch bend 事件创建一个 PitchBend expression 插入到 offset
  for (const pb of pitchBends) {
    const offsetQl = pb.tick / ppq
    // 创建 PitchBend expression
    const bendExpr = new PitchBendExpression(pb.value)
    part.insert(offsetQl, bendExpr as never)
  }

  return { part, voicesRequired }
}

/**
 * PedalSpanner。
 * MIDI CC#64 sustain pedal 的 start/stop 配对。
 */
class PedalSpanner extends SongXmlObject {
  static className = 'PedalSpanner'
  pedalType: string = 'start'
  override get classes(): readonly string[] { return ['Pedal', 'Spanner', 'SongXmlObject'] }
  override toElement(): ReactElement {
    return el('direction', { placement: 'below' },
      el('direction-type', undefined, el('pedal', { type: this.pedalType })))
  }
}

/**
 * PitchBendExpression。
 * MIDI pitch bend 事件的 expression 表示。
 */
class PitchBendExpression extends SongXmlObject {
  static className = 'PitchBendExpression'
  value: number
  constructor(value: number) {
    super()
    this.value = value
  }
  override get classes(): readonly string[] { return ['PitchBend', 'Expression', 'SongXmlObject'] }
  override toElement(): ReactElement {
    return el('direction', undefined,
      el('direction-type', undefined, el('words', undefined, `Pitch Bend: ${this.value}`)))
  }
}

/** 获取指定 tick 处生效的 CC 值（最近的 CC 事件）。 */
function getActiveCCValue(timeline: Array<{ tick: number; value: number }>, tick: number): number | undefined {
  let result: number | undefined
  for (const cc of timeline) {
    if (cc.tick <= tick) result = cc.value
    else break
  }
  return result
}

/** 关闭一个 pending note（noteOn 找到 noteOff）。 */
function closeNote(pending: PendingNoteOn[], noteNumber: number, endTick: number, built: BuiltNote[]): void {
  const idx = pending.findIndex(n => n.noteNumber === noteNumber)
  if (idx === -1) return
  const noteOn = pending[idx]
  pending.splice(idx, 1)
  built.push({
    tick: noteOn.tick,
    durationTicks: Math.max(0, endTick - noteOn.tick),
    noteNumber: noteOn.noteNumber,
    velocity: noteOn.velocity,
  })
}

/** 按 tick 分组（同时起始的音归为一组，用于构建 Chord）。 */
function groupByTick(notes: BuiltNote[]): BuiltNote[][] {
  const groups: BuiltNote[][] = []
  let currentTick = -1
  let currentGroup: BuiltNote[] = []
  for (const n of notes) {
    if (n.tick !== currentTick) {
      if (currentGroup.length > 0) groups.push(currentGroup)
      currentGroup = [n]
      currentTick = n.tick
    } else {
      currentGroup.push(n)
    }
  }
  if (currentGroup.length > 0) groups.push(currentGroup)
  return groups
}

/** 从 MIDI note number + duration 构建 Note。 */
function noteFromMidi(noteNumber: number, durationQl: number, velocity: number): Note {
  const pitchName = midiToPitchName(noteNumber)
  const note = new Note(pitchName, { duration: durationQl > 0 ? durationQl : 0.5 })
  note.volume.velocity = velocity
  return note
}

/**
 * MIDI note number → pitch name（如 60 → 'C4'）。
 * 使用科学音高记号（middle C = 60 = C4）。
 */
export function midiToPitchName(noteNumber: number): string {
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  const pc = ((noteNumber % 12) + 12) % 12
  const octave = Math.floor(noteNumber / 12) - 1
  return `${NAMES[pc]}${octave}`
}

/** 找 track name meta-event。 */
function findTrackName(track: MidiEvent[]): string | undefined {
  for (const ev of track) {
    if (isMeta(ev) && ev.type === 'trackName') {
      const nameEv = ev as MidiEvent & { text: string }
      return nameEv.text
    }
  }
  return undefined
}

/** 找第一个 programChange 的 programNumber。 */
function findProgramChange(track: MidiEvent[]): number | undefined {
  for (const ev of track) {
    if (ev.type === 'programChange') {
      const pcEv = ev as MidiEvent & { programNumber: number }
      return pcEv.programNumber
    }
  }
  return undefined
}

/**
 * 提取 MIDI channel 信息。
 * 返回 track 中使用的所有 channel 号（去重）。
 */
function findChannels(track: MidiEvent[]): number[] {
  const channels = new Set<number>()
  for (const ev of track) {
    if ('channel' in ev && isNumber((ev as { channel?: number }).channel)) {
      channels.add((ev as { channel: number }).channel)
    }
  }
  return [...channels]
}

/**
 * 提取 controller 事件。
 * 返回 { controller, value, tick } 列表。
 */
interface ControllerEvent {
  controller: number
  value: number
  tick: number
}

function extractControllers(track: MidiEvent[]): ControllerEvent[] {
  const result: ControllerEvent[] = []
  let tick = 0
  for (const ev of track) {
    tick += defaultTo(ev.deltaTime, 0)
    if (ev.type === 'controller') {
      const ctrlEv = ev as MidiEvent & { controllerNumber: number; value: number }
      result.push({
        controller: ctrlEv.controllerNumber,
        value: ctrlEv.value,
        tick,
      })
    }
  }
  return result
}

/** programNumber → 乐器实例。 */
function instrumentFromProgram(programNumber: number): Instrument {
  return instrumentFromMidiProgram(programNumber)
}

// 保持 MidiData 类型引用（未来扩展多格式处理时用）
void (undefined as unknown as MidiData)
