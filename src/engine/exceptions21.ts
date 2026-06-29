import defaultTo from 'lodash/defaultTo'

/**
 * 异常类。
 *
 * 所有 songxml 异常的基类体系。每个模块定义自己的子异常
 * （如 PitchException、ClefException 等），但跨模块共享的异常定义在此。
 *
 * 不还原的（分析/语料库专用）：
 * - AnalysisException（分析）
 * - TreeException（树索引）
 * - CorpusException（语料库）
 */

/**
 * 所有 songxml 异常的根。
 */
export class SongXmlException extends Error {
  static className = 'SongXmlException'
  constructor(message?: string) {
    super(defaultTo(message, 'songxml exception'))
    this.name = 'SongXmlException'
    Object.setPrototypeOf(this, SongXmlException.prototype)
  }
}

/**
 * Stream 异常。
 * Stream 操作失败时抛出（如元素不存在、不可变 Stream 被修改等）。
 */
export class StreamException extends SongXmlException {
  static className = 'StreamException'
  constructor(message?: string) {
    super(defaultTo(message, 'Stream exception'))
    this.name = 'StreamException'
    Object.setPrototypeOf(this, StreamException.prototype)
  }
}

/**
 * 不可变 Stream 异常。
 * 尝试修改 _mutable=False 的 Stream 时抛出。
 */
export class ImmutableStreamException extends StreamException {
  static className = 'ImmutableStreamException'
  constructor(message?: string) {
    super(defaultTo(message, 'An immutable Stream cannot be changed'))
    this.name = 'ImmutableStreamException'
    Object.setPrototypeOf(this, ImmutableStreamException.prototype)
  }
}

/**
 * Metadata 异常。
 */
export class MetadataException extends SongXmlException {
  static className = 'MetadataException'
  constructor(message?: string) {
    super(defaultTo(message, 'Metadata exception'))
    this.name = 'MetadataException'
    Object.setPrototypeOf(this, MetadataException.prototype)
  }
}

/**
 * Instrument 异常。
 */
export class InstrumentException extends SongXmlException {
  static className = 'InstrumentException'
  constructor(message?: string) {
    super(defaultTo(message, 'Instrument exception'))
    this.name = 'InstrumentException'
    Object.setPrototypeOf(this, InstrumentException.prototype)
  }
}

/**
 * SubConverter 异常。
 * 格式转换失败时抛出。
 */
export class SubConverterException extends SongXmlException {
  static className = 'SubConverterException'
  constructor(message?: string) {
    super(defaultTo(message, 'SubConverter exception'))
    this.name = 'SubConverterException'
    Object.setPrototypeOf(this, SubConverterException.prototype)
  }
}

/**
 * Group 异常。
 * 元素分组操作失败时抛出。
 */
export class GroupException extends SongXmlException {
  static className = 'GroupException'
  constructor(message?: string) {
    super(defaultTo(message, 'Group exception'))
    this.name = 'GroupException'
    Object.setPrototypeOf(this, GroupException.prototype)
  }
}

/**
 * Meter 异常。
 */
export class MeterException extends SongXmlException {
  static className = 'MeterException'
  constructor(message?: string) {
    super(defaultTo(message, 'Meter exception'))
    this.name = 'MeterException'
    Object.setPrototypeOf(this, MeterException.prototype)
  }
}

/**
 * TimeSignature 异常。
 * 拍号操作失败时抛出。
 */
export class TimeSignatureException extends MeterException {
  static className = 'TimeSignatureException'
  constructor(message?: string) {
    super(defaultTo(message, 'TimeSignature exception'))
    this.name = 'TimeSignatureException'
    Object.setPrototypeOf(this, TimeSignatureException.prototype)
  }
}
