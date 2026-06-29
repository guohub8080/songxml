import { describe, it, expect } from 'vitest'
import {
  Converter,
  ConverterMusicXML,
  ConverterMidi,
  ArchiveManager,
  parse,
  parseData,
  registerSubConverter,
  unregisterSubConverter,
  resetSubConverters,
} from '@engine/converter'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'

const SAMPLE_XML = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>P1</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>10080</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>10080</duration><type>quarter</type></note>
  </measure></part>
</score-partwise>`

describe('Converter 调度层', () => {
  it('formatFromHeader：xml → musicxml，MThd → midi', () => {
    const c = new Converter()
    expect(c.formatFromHeader('<?xml version="1.0"?><score-partwise')).toBe('musicxml')
    expect(c.formatFromHeader('MThd...')).toBe('midi')
    expect(c.formatFromHeader('garbage')).toBeUndefined()
  })

  it('regularizeFormat：xml→musicxml，mid→midi', () => {
    expect(Converter.regularizeFormat('xml')).toBe('musicxml')
    expect(Converter.regularizeFormat('mid')).toBe('midi')
    expect(Converter.regularizeFormat('midi')).toBe('midi')
  })

  it('getFormatFromFileExtension：.mxl/.xml→musicxml，.mid→midi', () => {
    const c = new Converter()
    expect(c.getFormatFromFileExtension('foo.mxl')).toBe('musicxml')
    expect(c.getFormatFromFileExtension('foo.xml')).toBe('musicxml')
    expect(c.getFormatFromFileExtension('foo.mid')).toBe('midi')
  })

  it('parseData：MusicXML 字符串 → Score', () => {
    const s = parseData(SAMPLE_XML) as Score
    expect(s.parts.length).toBe(1)
  })

  it('parse：字符串数据嗅探（非文件路径）→ Score', () => {
    const s = parse(SAMPLE_XML) as Score
    expect(s.parts.length).toBe(1)
  })

  it('parse：直接传 Score → 原样返回', () => {
    const score = new Score()
    expect(parse(score)).toBe(score)
  })

  it('ConverterMidi.parseData：MThd 头嗅探为 midi', () => {
    const c = new Converter()
    expect(c.formatFromHeader('MThd\u0000\u0000\u0000\u0006')).toBe('midi')
  })

  it('write：musicxml → XML 字符串', () => {
    const score = new Score()
    const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); score.append(p)
    const { data, ext } = new Converter().write(score, 'musicxml')
    expect(ext).toBe('musicxml')
    expect(typeof data).toBe('string')
    expect(data as string).toContain('<score-partwise')
  })

  it('registerSubConverter / unregisterSubConverter / resetSubConverters', () => {
    class FakeSub extends ConverterMusicXML {
      static override readonly registerFormats = ['fake'] as const
    }
    registerSubConverter(FakeSub)
    const c = new Converter()
    // 'fake' 格式现在可解析
    expect(() => c.setSubConverterFromFormat('fake')).not.toThrow()
    unregisterSubConverter('fake')
    expect(() => c.setSubConverterFromFormat('fake')).toThrow()
    resetSubConverters()
    // 默认 musicxml + midi 仍可用
    expect(() => c.setSubConverterFromFormat('musicxml')).not.toThrow()
    expect(() => c.setSubConverterFromFormat('midi')).not.toThrow()
  })

  it('ArchiveManager：非归档数据 isArchive=false', () => {
    const am = new ArchiveManager(new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f]))  // "hello"
    expect(am.isArchive()).toBe(false)
  })

  it('ConverterMusicXML registerFormats/InputExtensions', () => {
    expect(ConverterMusicXML.registerFormats).toContain('musicxml')
    expect(ConverterMusicXML.registerInputExtensions).toContain('mxl')
    expect(ConverterMidi.registerFormats).toEqual(['midi'])
  })
})
