import defaultTo from "lodash/defaultTo"
import isDefined from '@engine/common/isDefined'
import type { ReactElement, ReactNode } from 'react'
import { createElement, isValidElement } from 'react'
import { XML_DECLARATION } from '@engine/common/constants'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import isNumber from 'lodash/isNumber'
import isBoolean from 'lodash/isBoolean'
import isArray from 'lodash/isArray'

/**
 * 创建一个 MusicXML 元素（JSX 节点）。
 *
 * MusicXML 的标签名是 kebab-case（如 `score-partwise`、`beat-type`），不是合法的 JS 标识符
 * 无法直接用 JSX 字面量书写。库内部统一用本工厂函数以字符串标签名构造元素
 * 再由 {@link renderToXml} 序列化为 XML 字符串。
 *
 * @param tag  XML 标签名，如 `'note'`、`'pitch'`、`'score-partwise'`
 * @param attrs XML 属性（键名也是 kebab-case）；值为 null/undefined/false 时跳过
 * @param children 子节点（字符串 / 数字 / 元素 / 数组）
 */
export function el(
  tag: string,
  attrs?: Record<string, unknown>,
  ...children: ReactNode[]
): ReactElement {
  return createElement(tag, attrs, ...children) as ReactElement
}

/**
 * 将 MusicXML JSX 元素树序列化为完整的 XML 文档字符串。
 *
 * - 产出严格合法的 XML（自闭合标签、属性转义、文本转义）
 * - 顶部带 `<?xml?>` 声明
 * - 纯函数，不依赖 DOM / React DOM，Node 与浏览器结果一致
 */
export function renderToXml(element: ReactElement): string {
  return XML_DECLARATION + serialize(element)
}

/** 序列化为 XML 片段（不带 `<?xml?>` 头），用于内联子树。 */
export function renderToXmlFragment(node: ReactNode): string {
  return serialize(node)
}

function serialize(node: ReactNode): string {
  if (isString(node)) return escapeText(node)
  if (isNumber(node)) return String(node)
  if (isNil(node) || isBoolean(node)) return ''

  if (isArray(node)) return node.map(serialize).join('')

  if (isReactElement(node)) {
    const { type, props } = node
    const tagName = isString(type)
      ? type
      : defaultTo(
          defaultTo(
            (type as { displayName?: string; name?: string }).displayName,
            (type as { name?: string }).name,
          ),
          'fragment',
        )

    const { children, ...attrs } = defaultTo(props, {}) as Record<string, unknown> & { children?: ReactNode }
    const attrString = serializeAttributes(attrs)
    const inner = serialize(children)

    return inner === ''
      ? `<${tagName}${attrString} />`
      : `<${tagName}${attrString}>${inner}</${tagName}>`
  }

  return ''
}

function serializeAttributes(attrs: Record<string, unknown>): string {
  return Object.entries(attrs)
    .filter(([, v]) => isDefined(v) && v !== false)
    // 输出属性时按字母序排列。
    // 为保持稳定的输出顺序，这里也按 key 排序。
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => ` ${k}="${escapeAttr(String(v))}"`)
    .join('')
}

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;')
}

function isReactElement(node: unknown): node is {
  type: unknown
  props: Record<string, unknown> & { children?: ReactNode }
} {
  // 用 React 自带的 isValidElement，兼容 React 18 (react.element) 与 19 (react.transitional.element) 的不同 symbol。
  return isValidElement(node)
}
