/**
 * 声部（Voice）。
 *
 * 继承 Stream，额外持有 voiceNumber（1-based）。
 * 用于多声部小节内的声部分离。
 *
 * 循环依赖说明：base.ts 不顶层 import Voice（否则 Voice extends Stream 时
 * Stream 尚未定义 → TDZ）。base.ts 的 makeVoices 通过 getVoiceCtor()（registry）
 * 延迟获取本构造函数。本模块在加载完成后自注册到 registry，使 getVoiceCtor()
 * 在任何导入本模块（或经 measure/index 间接导入）的环境下都能拿到构造函数。
 */

import isDefined from '@engine/common/isDefined'
import { Stream } from '@engine/stream/base'
import { register } from '@engine/registry'
import isNil from 'lodash/isNil'

export class Voice extends Stream {
  static className = 'Voice'
  override readonly isStream = true
  override classSortOrder = 5

  /** 声部号（1-based）。 */
  voiceNumber: number | undefined

  constructor(voiceNumber?: number) {
    super()
    this.voiceNumber = voiceNumber
    if (isDefined(voiceNumber)) this.id = String(voiceNumber)
  }
}

// 自注册构造函数到通用注册中心（registry.ts）。
// getVoiceCtor()（registry.ts）读取此注册。
register('voice', Voice)
