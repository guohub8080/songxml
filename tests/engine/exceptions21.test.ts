import { describe, it, expect } from 'vitest'
import {
  SongXmlException,
  StreamException,
  ImmutableStreamException,
  MetadataException,
  InstrumentException,
  SubConverterException,
  GroupException,
  MeterException,
  TimeSignatureException,
} from '@engine/exceptions21'

describe('exceptions21', () => {
  it('SongXmlException 是 Error 子类', () => {
    const e = new SongXmlException()
    expect(e).toBeInstanceOf(Error)
    expect(e).toBeInstanceOf(SongXmlException)
    expect(e.name).toBe('SongXmlException')
  })

  it('自定义 message', () => {
    const e = new SongXmlException('出错了')
    expect(e.message).toBe('出错了')
  })

  it('默认 message', () => {
    const e = new SongXmlException()
    expect(e.message).toBe('songxml exception')
  })

  it('StreamException 继承 SongXmlException', () => {
    const e = new StreamException('stream error')
    expect(e).toBeInstanceOf(SongXmlException)
    expect(e).toBeInstanceOf(StreamException)
    expect(e.message).toBe('stream error')
  })

  it('ImmutableStreamException 继承 StreamException，默认 message', () => {
    const e = new ImmutableStreamException()
    expect(e).toBeInstanceOf(StreamException)
    expect(e.message).toBe('An immutable Stream cannot be changed')
  })

  it('MetadataException / InstrumentException', () => {
    expect(new MetadataException()).toBeInstanceOf(SongXmlException)
    expect(new InstrumentException()).toBeInstanceOf(SongXmlException)
  })

  it('TimeSignatureException 继承 MeterException 继承 SongXmlException', () => {
    const e = new TimeSignatureException('bad time sig')
    expect(e).toBeInstanceOf(MeterException)
    expect(e).toBeInstanceOf(SongXmlException)
    expect(e.message).toBe('bad time sig')
  })

  it('SubConverterException / GroupException', () => {
    expect(new SubConverterException()).toBeInstanceOf(SongXmlException)
    expect(new GroupException()).toBeInstanceOf(SongXmlException)
  })

  it('可以被 catch 且保留类型', () => {
    try {
      throw new StreamException('test')
    } catch (e) {
      expect(e).toBeInstanceOf(StreamException)
      expect((e as StreamException).message).toBe('test')
    }
  })
})
