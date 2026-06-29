import { writeMidi, type MidiData, type MidiEvent } from 'midi-file'
import isDefined from '@engine/common/isDefined'
import { fracAdd } from '@engine/common/numberTools'
import type { Score } from '@engine/stream/Score'
import type { Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Instrument } from '@engine/instrument'
import defaultTo from 'lodash/defaultTo'
import isNil from 'lodash/isNil'

/**
 * MIDI 导出。
 *
 * 完整功能：
 * - channel 自动分配（1-9, 11-16，10 保留给打击乐）
 * - programChange（从 Instrument.midiProgram）
 * - tie 合并（tied notes → 单个 NOTE_ON/OFF 跨越两端）
 * - velocity（从 Note.volume）
 * - tempo（conductor track 的 set_tempo meta-event）
 * - track name
 * - end of track
 */

/** ticks per quarter。 */
export const PPQ = 10080

/** 起始延迟 ticks。 */
export const TICKS_AT_START = PPQ

/** 默认 BPM。 */
const DEFAULT_BPM = 120

/** 默认力度。 */
const DEFAULT_VELOCITY = 90

/** 可用 MIDI channel（1-9, 11-16，10 保留给打击乐）。 */
const AVAILABLE_CHANNELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15]

/**
 * 把 Score 转为 MIDI 二进制（Uint8Array）。
 *  ObjectToMidiFile → streamToMidiFile。
 */
export function scoreToMidiBytes(score: Score): Uint8Array {
  const parts = score.parts
  const tracks: MidiEvent[][] = []

  // track 0: conductor（tempo）
  tracks.push(buildConductorTrack(score))

  // channel 分配
  const usedChannels: number[] = []
  let channelIdx = 0

  // 每个 Part → 一个 track
  for (const part of parts) {
    // 分配 channel
    let channel = 0
    const instrument = findInstrument(part)
    if (isDefined(instrument) && isDefined(instrument.midiChannel)) {
      channel = instrument.midiChannel
    } else {
      channel = AVAILABLE_CHANNELS[channelIdx % AVAILABLE_CHANNELS.length]
      channelIdx++
    }
    if (!usedChannels.includes(channel)) usedChannels.push(channel)

    tracks.push(buildPartTrack(part, channel, instrument))
  }

  const midiData: MidiData = {
    header: {
      format: 1,
      numTracks: tracks.length,
      ticksPerBeat: PPQ,
    },
    tracks,
  }

  const bytes = writeMidi(midiData)
  return new Uint8Array(bytes)
}

/** 从 Part 中找 Instrument。 */
function findInstrument(part: Part): Instrument | undefined {
  return part.elements.find(e => e instanceof Instrument) as Instrument | undefined
}

/**
 * 构建 conductor track。
 */
function buildConductorTrack(score: Score): MidiEvent[] {
  const events: MidiEvent[] = []

  // 收集 tempo
  const tempos = defaultTo(score.parts[0]?.elements.filter(e => e instanceof MetronomeMark) as MetronomeMark[], [])
  if (tempos.length === 0) {
    events.push(makeTempoEvent(0, DEFAULT_BPM))
  } else {
    let lastTick = 0
    for (const mm of tempos) {
      const tick = Math.round(Number(mm.offset) * PPQ)
      const bpm = defaultTo(mm.getQuarterBPM(), defaultTo(mm.bpm, DEFAULT_BPM))
      events.push(makeTempoEvent(tick - lastTick, bpm))
      lastTick = tick
    }
  }

  // time signature
  const firstPart = score.parts[0]
  if (isDefined(firstPart)) {
    const ts = firstPart.elements.find(e => e instanceof TimeSignature) as TimeSignature | undefined
    if (isDefined(ts)) {
      const beats = (ts as unknown as { beats: number }).beats
      const beatType = (ts as unknown as { beatType: number }).beatType
      events.push({
        deltaTime: 0,
        type: 'timeSignature',
        meta: true,
        numerator: beats,
        denominator: beatType,
        metronome: PPQ,
        thirtyseconds: 8,
      })
    }
  }

  // endOfTrack deltaTime=0
  events.push({ deltaTime: 0, type: 'endOfTrack', meta: true })
  return events
}

/**
 * 构建 Part track。
 *
 * 完整功能：trackName + programChange + tie合并 + velocity。
 */
function buildPartTrack(part: Part, channel: number, instrument?: Instrument): MidiEvent[] {
  const events: MidiEvent[] = []

  // 1. track name
  const partName = defaultTo(part.name, part.id)
  events.push({
    deltaTime: 0,
    type: 'trackName',
    meta: true,
    text: partName,
  })

  // 2. programChange
  const programNumber = (isDefined(instrument) && isDefined(instrument.midiProgram))
    ? instrument.midiProgram
    : 0
  events.push({
    deltaTime: 0,
    type: 'programChange',
    channel,
    programNumber,
  })

  // 3. 收集所有 note 事件（含 tie 合并）
  interface Packet { tick: number; event: MidiEvent }
  const packets: Packet[] = []
  // 记录正在响的音：noteNumber → offPacket（用于 tie 合并，延长 NOTE_OFF）
  const soundingMap = new Map<number, Packet>()

  for (const e of part.elements) {
    if (e instanceof Note) {
      const midi = e.pitch.midi
      if (e.tie?.type === 'stop' || e.tie?.type === 'continue') {
        // tie stop/continue：延长前一个同名音的 NOTE_OFF 到当前音的末尾
        const offPacket = soundingMap.get(midi)
        if (isDefined(offPacket)) {
          offPacket.tick = Math.round(Number(fracAdd(e.offset, e.quarterLength)) * PPQ)
          continue // 不生成新的 NOTE_ON/OFF
        }
      }
      // 正常音或 tie start：生成新的 NOTE_ON/OFF
      addNotePackets(packets, e, Number(e.offset), Number(e.quarterLength), channel)
      // 记录此音的 NOTE_OFF packet（tie start 时供后续 stop 延长）
      if (e.tie?.type === 'start' || e.tie?.type === 'continue') {
        const offTick = Math.round(Number(fracAdd(e.offset, e.quarterLength)) * PPQ)
        const offPacket = packets.find(p =>
          p.tick === offTick && p.event.type === 'noteOff'
          && (p.event as { noteNumber: number }).noteNumber === midi,
        )
        if (isDefined(offPacket)) soundingMap.set(midi, offPacket)
      }
    } else if (e instanceof Chord) {
      // 和弦：每个音同时 NOTE_ON，同时 NOTE_OFF
      for (const n of e.notes) {
        addNotePackets(packets, n, Number(e.offset), Number(e.quarterLength), channel)
      }
    }
    // Rest 不产生事件
  }

  // 按 tick 排序
  packets.sort((a, b) => a.tick - b.tick)

  // 4. 转 delta time
  let lastTick = 0
  for (const p of packets) {
    const delta = Math.max(0, p.tick - lastTick)
    events.push({ ...p.event, deltaTime: delta })
    lastTick = p.tick
  }

  // 5. end of track（deltaTime=0，紧跟最后一个事件）
  events.push({ deltaTime: 0, type: 'endOfTrack', meta: true })
  return events
}

/** 给一个 Note 添加 NOTE_ON + NOTE_OFF 包。 */
function addNotePackets(
  packets: Array<{ tick: number; event: MidiEvent }>,
  note: Note,
  offset: number,
  quarterLength: number,
  channel: number,
): void {
  const midi = note.pitch.midi
  const onTick = Math.round(offset * PPQ)
  const offTick = onTick + Math.round(quarterLength * PPQ)

  // velocity 从 Note.volume（如果设了）
  const velocity = getNoteVelocity(note)

  packets.push({
    tick: onTick,
    event: {
      deltaTime: 0,
      type: 'noteOn',
      channel,
      noteNumber: midi,
      velocity,
    },
  })
  packets.push({
    tick: offTick,
    event: {
      deltaTime: 0,
      type: 'noteOff',
      channel,
      noteNumber: midi,
      velocity: 0,
    },
  })
}

/** 获取 note velocity（从 volume， translate*/
function getNoteVelocity(note: Note): number {
  if (note.hasVolumeInformation()) {
    const vel = note.volume.velocity
    if (isDefined(vel)) return vel
  }
  return DEFAULT_VELOCITY
}

/** 构建 set_tempo meta-event。 */
function makeTempoEvent(deltaTime: number, bpm: number): MidiEvent {
  const microsecondsPerBeat = Math.round(60_000_000 / bpm)
  return {
    deltaTime,
    type: 'setTempo',
    meta: true,
    microsecondsPerBeat,
  }
}
