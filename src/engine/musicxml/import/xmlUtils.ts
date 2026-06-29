/**
 * XML 解析工具（模块级纯函数）。
 * 从 toSongXml.ts 原样提取，供 MusicXmlParser / PartParser / MeasureParser 共用。
 *
 * 注意：I_XmlNode.textContent 是 string（domToXmlNode 中 trim 后的空串而非 undefined）。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'
import isUndefined from 'lodash/isUndefined'

import { numToIntOrFloat } from '@engine/common/numberTools'
import type { TextStyle } from '@engine/style'
import { MusicXMLImportException } from './exceptions'

/** XML 节点接口（兼容浏览器 DOM 和简化对象）。 */
export interface I_XmlNode {
  tagName: string
  attributes: Record<string, string>
  children: I_XmlNode[]
  textContent: string
}

/** XML 节点查找辅助。 */
export function findChild(node: I_XmlNode, tagName: string): I_XmlNode | undefined {
  return node.children.find(c => c.tagName === tagName)
}

export function findChildren(node: I_XmlNode, tagName: string): I_XmlNode[] {
  return node.children.filter(c => c.tagName === tagName)
}

export function findText(node: I_XmlNode, tagName: string): string | undefined {
  const child = findChild(node, tagName)
  return defaultTo(child?.textContent, undefined)
}

/**
 * 清理 MusicXML 文本。
 * strip + 把换行替换为空格；undefined/空串原样返回。
 */
export function cleanXmlText(badStr: string | undefined): string | undefined {
  if (isNil(badStr)) return undefined
  const trimmed = badStr.trim()
  if (trimmed === '') return undefined
  return trimmed.replace(/\n/g, ' ')
}

export function getAttr(node: I_XmlNode, name: string): string | undefined {
  return defaultTo(node.attributes[name], undefined)
}

/**
 * 取元素的 textContent 并 strip。
 * 返回 undefined 表示无元素或空文本。
 */
export function strippedText(mxObj: I_XmlNode | undefined): string | undefined {
  if (isNil(mxObj)) return undefined
  const t = mxObj.textContent.trim()
  return t === '' ? undefined : t
}

/**
 * 把 'yes'/'no' 字符串转为 boolean。
 * 'yes'→true, 'no'→false, 其他/undefined→false。
 */
export function yesNoToBoolean(value: string | undefined): boolean {
  return value === 'yes'
}

/**
 * 把字符串转 int 或 float。
 * '5'→5, '5.0'→5, '5.5'→5.5, 'abc'→NaN。
 */
export function floatOrIntStr(value: string): number {
  const f = parseFloat(value)
  return Number.isInteger(f) ? Math.round(f) : f
}

/**
 * 把 font-family/style/size/weight 从 mxObject 设到 TextStyle。
 */
export function applyFontAttrs(mxObject: I_XmlNode, ts: TextStyle): void {
  const fontFamily = getAttr(mxObject, 'font-family')
  if (isDefined(fontFamily)) {
    ts.fontFamily = fontFamily.split(',').map(f => f.trim()).filter(f => f !== '')
  }
  const fontStyle = getAttr(mxObject, 'font-style')
  if (isDefined(fontStyle)) ts.fontStyle = fontStyle as never
  const fontSize = getAttr(mxObject, 'font-size')
  if (isDefined(fontSize)) ts.fontSize = numToIntOrFloat(fontSize)
  const fontWeight = getAttr(mxObject, 'font-weight')
  if (isDefined(fontWeight)) ts.fontWeight = fontWeight as never
}

/**
 * 从 mxObject 的子元素 text 设置到 scoreObj 属性。
 *
 * @param scoreObj 目标对象
 * @param mxObject XML 节点
 * @param tagName 子元素标签名
 * @param attrName 属性名（默认 = tagName）
 * @param transform 可选转换函数
 */
export function setAttributeFromTagText(
  scoreObj: Record<string, unknown>,
  mxObject: I_XmlNode,
  tagName: string,
  attrName: string = tagName,
  transform?: (v: string) => unknown,
): void {
  const text = strippedText(findChild(mxObject, tagName))
  if (isNil(text)) return
  scoreObj[attrName] = isNil(transform) ? text : transform(text)
}

// ---- XML 解析（使用 DOMParser 或正则回退）----

/**
 * 解析 XML 字符串为 I_XmlNode 树。
 * 浏览器用 DOMParser，Node 用正则回退。
 */
export function parseXml(xmlText: string): I_XmlNode {
  // 尝试 DOMParser
  if (!isUndefined((globalThis as Record<string, unknown>).DOMParser)) {
    const parser = new DOMParser()
    const doc = parser.parseFromString(xmlText, 'text/xml')
    return domToXmlNode(doc.documentElement)
  }
  // 回退：简易正则解析
  return regexParseXml(xmlText)
}

function domToXmlNode(el: Element): I_XmlNode {
  const attributes: Record<string, string> = {}
  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i]
    attributes[attr.name] = attr.value
  }
  const children: I_XmlNode[] = []
  let textContent = ''
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i]
    if (child.nodeType === 1) {
      children.push(domToXmlNode(child as Element))
    } else if (child.nodeType === 3) {
      textContent += child.textContent
    }
  }
  return {
    tagName: el.tagName,
    attributes,
    children,
    textContent: textContent.trim(),
  }
}

/**
 * 简易 XML 解析（Node 无 DOMParser 时用）。
 * 递归下降解析器，正确处理嵌套结构。
 */
function regexParseXml(xmlText: string): I_XmlNode {
  // 去掉 <?xml?> 声明、注释、DOCTYPE
  const cleaned = xmlText
    .replace(/<\?[^>]*\?>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim()
  const parser = new SimpleXmlParser(cleaned)
  const result = parser.parseElement()
  if (isNil(result)) throw new MusicXMLImportException('Failed to parse XML')
  return result
}

/**
 * 基于位置追踪的递归下降 XML 解析器。
 * 正确处理嵌套、自闭合标签、属性、文本内容。
 */
class SimpleXmlParser {
  static className = 'SimpleXmlParser'
  private pos = 0
  constructor(private readonly text: string) {}

  /** 解析一个元素节点（从当前位置的 '<' 开始）。 */
  parseElement(): I_XmlNode | undefined {
    this.skipWhitespace()
    if (this.peek() !== '<') return undefined
    // 读取开始标签
    const openTag = this.readUntil('>')
    if (isNil(openTag)) return undefined
    this.pos += openTag.length + 1 // 跳过 '>' 本身

    // 解析标签名和属性
    const tagContent = openTag.substring(1) // 去掉开头的 '<'
    const isSelfClosing = tagContent.endsWith('/')
    const tagBody = isSelfClosing ? tagContent.slice(0, -1) : tagContent
    const { tagName, attributes } = this.parseTag(tagBody)

    if (isSelfClosing) {
      return { tagName, attributes, children: [], textContent: '' }
    }

    // 解析子内容直到匹配的关闭标签
    const children: I_XmlNode[] = []
    let textContent = ''
    const closeTag = `</${tagName}>`

    while (this.pos < this.text.length) {
      // 检查是否到达关闭标签
      if (this.text.substring(this.pos, this.pos + closeTag.length) === closeTag) {
        this.pos += closeTag.length
        return { tagName, attributes, children, textContent: textContent.trim() }
      }
      // 注释
      if (this.text.substring(this.pos, this.pos + 4) === '<!--') {
        const endIdx = this.text.indexOf('-->', this.pos + 4)
        this.pos = endIdx === -1 ? this.text.length : endIdx + 3
        continue
      }
      // 子元素
      if (this.peek() === '<') {
        const child = this.parseElement()
        if (isDefined(child)) {
          children.push(child)
        } else {
          // 无法解析，跳过此 '<'
          this.pos++
        }
      } else {
        // 文本内容（读到下一个 '<'）
        const nextLt = this.text.indexOf('<', this.pos)
        if (nextLt === -1) {
          textContent += this.text.substring(this.pos)
          this.pos = this.text.length
        } else {
          textContent += this.text.substring(this.pos, nextLt)
          this.pos = nextLt
        }
      }
    }
    // 缺少关闭标签，尽力返回
    return { tagName, attributes, children, textContent: textContent.trim() }
  }

  /** 从标签体（不含 '<>'）解析 tagName + attributes。 */
  private parseTag(body: string): { tagName: string; attributes: Record<string, string> } {
    const trimmed = body.trim()
    const spaceIdx = trimmed.search(/\s/)
    const tagName = spaceIdx === -1 ? trimmed : trimmed.substring(0, spaceIdx)
    const attributes: Record<string, string> = {}
    const attrRegex = /([\w:-]+)\s*=\s*"([^"]*)"/g
    let attrMatch
    while ((attrMatch = attrRegex.exec(trimmed)) !== null) {
      attributes[attrMatch[1]] = attrMatch[2]
    }
    return { tagName, attributes }
  }

  private peek(): string {
    return this.pos < this.text.length ? this.text[this.pos] : ''
  }

  private skipWhitespace(): void {
    while (this.pos < this.text.length && /\s/.test(this.text[this.pos])) {
      this.pos++
    }
  }

  /** 读取直到指定字符（不含），返回不含该字符的子串。 */
  private readUntil(ch: string): string | undefined {
    const idx = this.text.indexOf(ch, this.pos)
    if (idx === -1) return undefined
    return this.text.substring(this.pos, idx)
  }
}
