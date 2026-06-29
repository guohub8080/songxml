/**
 * MeasureParser 的通用微方法（无状态）。
 * 从 toSongXml.ts 提取：parseMeasureNumbers/synchronizeIds/setAttributeFromAttribute。
 * 均为纯函数，不访问实例字段。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'

import { type I_XmlNode, getAttr } from '../../import/xmlUtils'

/**
 * 解析小节号。
 * 把 number 属性拆为 number（整数）+ numberSuffix（如 'b'）。
 */
export function parseMeasureNumbers(mNumRaw?: string): { number: number; suffix: string } | undefined {
  if (isNil(mNumRaw)) return undefined
  const m = mNumRaw.match(/^(\d+)(.*)$/)
  if (isNil(m)) return undefined
  return { number: parseInt(m[1], 10), suffix: m[2] }
}

/**
 * 同步 mxObject 的 id 属性到 songxml 对象。
 * 简化：仅当 mxObject 有 id 属性时设置到 scoreObj.id。
 */
export function synchronizeIds(mxObject: I_XmlNode, scoreObj: { id?: string }): void {
  const idAttr = getAttr(mxObject, 'id')
  if (isDefined(idAttr)) {
    scoreObj.id = idAttr
  }
}

/**
 * 从 mxObject 的属性设到 scoreObj 的同名/指定属性。
 *
 * 例：setAttributeFromAttribute(d, mxDirection, 'placement', 'placement')。
 * @param scoreObj 目标对象
 * @param mxObject XML 节点
 * @param xmlName MusicXML 属性名
 * @param attrName  属性名（默认 = xmlName）
 */
export function setAttributeFromAttribute(
  scoreObj: Record<string, unknown>,
  mxObject: I_XmlNode,
  xmlName: string,
  attrName: string = xmlName,
): void {
  const value = getAttr(mxObject, xmlName)
  if (isDefined(value)) {
    scoreObj[attrName] = value
  }
}
