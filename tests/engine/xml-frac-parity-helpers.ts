interface ParsedNote {
  step: string
  duration: string
  type: string
  tuplet: string
  tie?: string
}

export function parseStringToXml(xml: string, _kind: string): ParsedNote[] {
  // jsdom 环境提供 DOMParser（vitest 已配 environment: 'jsdom'）
  const parser = new DOMParser()
  const doc = parser.parseFromString(xml, 'application/xml')
  const notes: ParsedNote[] = []
  const noteNodes = doc.getElementsByTagName('note')
  for (let i = 0; i < noteNodes.length; i++) {
    const n = noteNodes.item(i)!
    const getTag = (tag: string): string => {
      const els = n.getElementsByTagName(tag)
      return els.length > 0 ? (els.item(0)!.textContent ?? '') : ''
    }
    const stepEl = n.getElementsByTagName('step')
    let step = '?'
    if (stepEl.length > 0) step = stepEl.item(0)!.textContent ?? '?'
    else if (n.getElementsByTagName('rest').length > 0) step = 'rest'
    const tm = n.getElementsByTagName('time-modification')
    let tuplet = ''
    if (tm.length > 0) {
      const an = tm.item(0)!.getElementsByTagName('actual-notes').item(0)!.textContent
      const nn = tm.item(0)!.getElementsByTagName('normal-notes').item(0)!.textContent
      tuplet = `${an}/${nn}`
    }
    const tieEl = n.getElementsByTagName('tie')
    const tie = tieEl.length > 0 ? (tieEl.item(0)!.getAttribute('type') ?? undefined) : undefined
    notes.push({ step, duration: getTag('duration'), type: getTag('type'), tuplet, tie })
  }
  return notes
}
