/**
 * MeasureParser 的无状态 style/print 辅助方法。
 * 从 toSongXml.ts 原样提取：这些方法不访问任何实例字段（this）
 * 仅读参数 + 互相调用，故降级为模块级纯函数。
 *
 * 原 this.setStyleAttributes → setStyleAttributes，原 this.setPosition → setPosition，依此类推。
 * 类骨架 MeasureParser 中的调用处去掉 this. 前缀即可。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, getAttr } from '../import/xmlUtils'
import { STYLE_NUMERIC_FIELDS } from '../import/importHelpers'
import { numToIntOrFloat } from '@engine/common'

export function setStyleAttributes(
  mxObject: I_XmlNode,
  scoreObj: unknown,
  musicXmlNames: string[],
  attrNames?: string[],
): void {
  const obj = scoreObj as { style?: Record<string, unknown> }
  const names = defaultTo(attrNames, musicXmlNames.map(n => n.replace(/-([a-z])/g, (_, c) => c.toUpperCase())))
  for (let i = 0; i < musicXmlNames.length; i++) {
    const xmlName = musicXmlNames[i]
    const attrName = names[i]
    const value = getAttr(mxObject, xmlName)
    if (isNil(value)) continue
    // 确保 style 对象存在（触发 StyleMixin.style getter 创建）
    const style = obj.style as Record<string, unknown> | undefined
    if (isNil(style)) {
      ;(obj as { style: Record<string, unknown> }).style = {}
    }
    const styleObj = (obj.style as Record<string, unknown>)
    // fontFamily：拆成数组
    if (attrName === 'fontFamily') {
      styleObj[attrName] = value.split(',').map(f => f.trim()).filter(f => f !== '')
      continue
    }
    // 数字属性转 number
    const numVal = parseFloat(value)
    if (!isNaN(numVal) && STYLE_NUMERIC_FIELDS.has(attrName)) {
      styleObj[attrName] = numToIntOrFloat(value)
    } else if (value === 'yes' || value === 'no') {
      styleObj[attrName] = value === 'yes'
    } else {
      styleObj[attrName] = value
    }
  }
}

/** 设置位置属性。 */
export function setPosition(mxObject: I_XmlNode, scoreObj: unknown): void {
  setStyleAttributes(mxObject, scoreObj,
    ['default-x', 'default-y', 'relative-x', 'relative-y'],
    ['absoluteX', 'absoluteY', 'relativeX', 'relativeY'])
}

/**
 * 设置字体属性。
 * font-family 拆成列表；font-style/size/weight 直接转 style。
 */
export function setFont(mxObject: I_XmlNode, scoreObj: unknown): void {
  setStyleAttributes(mxObject, scoreObj,
    ['font-family', 'font-style', 'font-size', 'font-weight'],
    ['fontFamily', 'fontStyle', 'fontSize', 'fontWeight'])
}

/**
 * 设置 print-style。
 * = setPosition + setFont + setColor。
 */
export function setPrintStyle(mxObject: I_XmlNode, scoreObj: unknown): void {
  setPosition(mxObject, scoreObj)
  setFont(mxObject, scoreObj)
  setColor(mxObject, scoreObj)
}

/**
 * 设置 print-style-align。
 * = setPrintStyle + halign/valign（→ alignHorizontal/alignVertical）。
 */
export function setPrintStyleAlign(mxObject: I_XmlNode, scoreObj: unknown): void {
  setPrintStyle(mxObject, scoreObj)
  setStyleAttributes(mxObject, scoreObj,
    ['valign', 'halign'],
    ['alignVertical', 'alignHorizontal'])
}

/**
 * 设置 text-formatting。
 * justify/text-decoration/text-rotation/letter-spacing/line-height/lang/
 * text-direction/enclosure + setPrintStyleAlign。
 */
export function setTextFormatting(mxObject: I_XmlNode, scoreObj: unknown): void {
  setStyleAttributes(mxObject, scoreObj,
    ['justify', 'text-decoration', 'text-rotation', 'letter-spacing',
      'line-height', 'lang', 'text-direction', 'enclosure'],
    ['justify', 'textDecoration', 'textRotation', 'letterSpacing',
      'lineHeight', 'language', 'textDirection', 'enclosure'])
  setPrintStyleAlign(mxObject, scoreObj)
}

/**
 * 设置 line-style。
 * line-shape/line-type/dash-length/space-length；line-type 同时写到对象 lineType 属性。
 */
export function setLineStyle(mxObject: I_XmlNode, scoreObj: unknown): void {
  const lineType = getAttr(mxObject, 'line-type')
  if (isDefined(lineType)) {
    //  hasattr(scoreObj, 'lineType')：JS 中用 'lineType' in obj 判断（含类声明的字段）
    const obj = scoreObj as { lineType?: string }
    if ('lineType' in obj) {
      obj.lineType = lineType
    }
  }
  setStyleAttributes(mxObject, scoreObj,
    ['line-shape', 'line-type', 'dash-length', 'space-length'])
}

/**
 * 设置 placement。
 * 有 .placement 属性的对象直接设；否则设 style.placement。
 */
export function setPlacement(mxObject: I_XmlNode, scoreObj: unknown): void {
  const placement = getAttr(mxObject, 'placement')
  if (isNil(placement)) return
  //  hasattr(scoreObj, 'placement')：JS 中用 'placement' in obj 判断
  const obj = scoreObj as { placement?: string; style?: Record<string, unknown> }
  if ('placement' in obj) {
    obj.placement = placement as never
  } else {
    if (isNil(obj.style)) obj.style = {}
    obj.style.placement = placement
  }
}

/** 设置颜色。 */
export function setColor(mxObject: I_XmlNode, scoreObj: unknown): void {
  const obj = scoreObj as { style?: Record<string, unknown> }
  const color = getAttr(mxObject, 'color')
  if (isDefined(color)) {
    if (isNil(obj.style)) {
      obj.style = {}
    }
    obj.style.color = color
  }
}

/** 设置 print-object。 */
export function setPrintObject(mxObject: I_XmlNode, scoreObj: unknown): void {
  const obj = scoreObj as { style?: Record<string, unknown> }
  const printObject = getAttr(mxObject, 'print-object')
  if (printObject === 'no') {
    if (isNil(obj.style)) {
      obj.style = {}
    }
    obj.style.hideObjectOnPrint = true
  }
}

/**
 * 设置 editorial 信息。
 *
 * 从 <footnote> 和 <level> 子元素提取编辑注释。
 */
export function setEditorial(mxObject: I_XmlNode, scoreObj: unknown): void {
  const mxFootnote = findChild(mxObject, 'footnote')
  const mxLevel = findChild(mxObject, 'level')
  if (isNil(mxFootnote) && isNil(mxLevel)) return  // 最常见情况

  // 创建 Comment
  const commentObj = {
    text: undefined as string | undefined,
    isFootnote: false,
    isReference: false,
    levelInformation: undefined as string | undefined,
  }

  if (isDefined(mxFootnote)) {
    commentObj.text = defaultTo(mxFootnote.textContent, undefined)
    commentObj.isFootnote = true
  }

  if (isDefined(mxLevel)) {
    commentObj.levelInformation = defaultTo(mxLevel.textContent, undefined)
    const referenceAttr = getAttr(mxLevel, 'reference')
    if (referenceAttr === 'yes') {
      commentObj.isReference = true
    }
  }

  // 添加到 editorial（ L548-551）
  const obj = scoreObj as { editorial?: { footnotes: unknown[]; comments: unknown[] } }
  if (isNil(obj.editorial)) {
    ;(scoreObj as { editorial: { footnotes: unknown[]; comments: unknown[] } }).editorial = {
      footnotes: [], comments: [],
    }
  }
  if (commentObj.isFootnote) {
    obj.editorial!.footnotes.push(commentObj)
  } else {
    obj.editorial!.comments.push(commentObj)
  }
}

/**
 * 获取 staff number。
 *
 * <note> 的 staff number 在 <staff> 子元素的 text 中。
 * 其他对象（clef/key/time）在 number 属性中。
 * 缺失时 clef/staff-details → 1，其他 → 0 (NO_STAFF_ASSIGNED)。
 */
export function getStaffNumber(mxObject: I_XmlNode | undefined, defaultStaff = 0): number {
  if (isNil(mxObject)) return 0  // NO_STAFF_ASSIGNED
  // <note> 的 <staff> 子元素
  const mxStaff = findChild(mxObject, 'staff')
  if (isDefined(mxStaff) && isDefined(mxStaff.textContent)) {
    const n = parseInt(mxStaff.textContent, 10)
    return isNaN(n) ? 0 : n
  }
  // number 属性（clef/key/time 等）
  const numAttr = getAttr(mxObject, 'number')
  if (isDefined(numAttr)) {
    const n = parseInt(numAttr, 10)
    return isNaN(n) ? 0 : n
  }
  // 无 number 的 clef/staff-details → 1
  const tag = mxObject.tagName
  if (tag === 'clef' || tag === 'staff-details' || tag === 'staff-layout') {
    return 1
  }
  return defaultStaff  // NO_STAFF_ASSIGNED
}
