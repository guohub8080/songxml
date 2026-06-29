import { useState, useRef, useEffect, useCallback } from 'react'
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { scoreToMidiBytes } from 'songxml/engine'
import type { Score } from 'songxml/engine'
import { Midi } from '@tonejs/midi'

interface ScoreViewerProps {
  build: () => Score
}

interface NoteEvent {
  time: number
  midi: number
  duration: number
  velocity: number
}

/**
 * 共享乐谱查看器：OSMD 渲染 + MIDI 播放 + MusicXML 下载。
 *
 * 播放用原生 Web Audio API（不依赖 Tone.js 的 Transport/schedule），
 * 直接用 AudioContext.currentTime 精确调度 oscillator，避免 lookAhead/voice-pool 问题。
 */
export default function ScoreViewer({ build }: ScoreViewerProps) {
  const [xml, setXml] = useState('')
  const [showXml, setShowXml] = useState(false)
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState(false)
  const osmdRef = useRef<HTMLDivElement>(null)
  const osmdInstance = useRef<OpenSheetMusicDisplay | null>(null)
  const scoreRef = useRef<Score | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const activeOscsRef = useRef<OscillatorNode[]>([])
  const stopTimerRef = useRef<number | null>(null)

  const buildRef = useRef(build)
  buildRef.current = build

  const rebuild = useCallback(() => {
    try {
      const score = buildRef.current()
      scoreRef.current = score
      const rendered = score.toMusicXML()
      setXml(rendered)
      setError('')
      return rendered
    } catch (e) {
      setError(`构建失败: ${(e as Error).message}`)
      return null
    }
  }, [])

  useEffect(() => {
    if (!osmdRef.current) return
    try {
      osmdInstance.current = new OpenSheetMusicDisplay(osmdRef.current, {
        autoResize: true,
        backend: 'svg',
      })
    } catch (e) {
      setError(`OSMD 初始化失败: ${(e as Error).message}`)
    }
    return () => { stopPlayback() }
  }, [])

  useEffect(() => {
    const rendered = rebuild()
    const osmd = osmdInstance.current
    if (!rendered || !osmd) return
    osmd.load(rendered).then(() => osmd.render()).catch((e: unknown) => {
      setError(`OSMD 渲染失败: ${(e as Error)?.message ?? e}`)
    })
  }, [rebuild])

  /** MIDI note number → 频率 */
  function midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12)
  }

  /** 播放：Score → MIDI 字节 → @tonejs/midi 解析 → Web Audio API 原生播放。 */
  const play = async () => {
    // 重新 build 一个新鲜的 Score，避免被 render() 的副作用污染
    const freshScore = buildRef.current()
    scoreRef.current = freshScore
    try {
      stopPlayback()

      // 完整 MIDI 生成链路
      const bytes = scoreToMidiBytes(scoreRef.current)
      const midi = new Midi(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

      // 收集所有音符
      const allNotes: NoteEvent[] = []
      for (const track of midi.tracks) {
        for (const n of track.notes) {
          allNotes.push({ time: n.time, midi: n.midi, duration: n.duration, velocity: n.velocity })
        }
      }
      if (allNotes.length === 0) {
        setError('无音符可播放')
        return
      }

      // 创建 AudioContext（必须在用户交互后）
      const ctx = new AudioContext()
      // 某些浏览器创建后默认 suspended，必须手动 resume
      if (ctx.state === 'suspended') {
        await ctx.resume()
      }
      audioCtxRef.current = ctx
      const startTime = ctx.currentTime + 0.1 // 100ms 缓冲

      for (const n of allNotes) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.value = midiToFreq(n.midi)

        const noteStart = startTime + n.time
        const noteDur = Math.max(n.duration, 0.1)
        const vol = n.velocity * 0.3 // 缩小音量避免削波

        // ADSR envelope
        gain.gain.setValueAtTime(0, noteStart)
        gain.gain.linearRampToValueAtTime(vol, noteStart + 0.02)         // attack
        gain.gain.linearRampToValueAtTime(vol * 0.7, noteStart + 0.12)   // decay → sustain
        gain.gain.setValueAtTime(vol * 0.7, noteStart + noteDur - 0.1)   // sustain
        gain.gain.linearRampToValueAtTime(0, noteStart + noteDur)         // release

        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(noteStart)
        osc.stop(noteStart + noteDur + 0.05)

        activeOscsRef.current.push(osc)
      }

      setPlaying(true)

      // 播放结束自动停止
      const totalDuration = (midi.duration + 0.5) * 1000
      stopTimerRef.current = window.setTimeout(() => {
        stopPlayback()
      }, totalDuration)
    } catch (e) {
      setError(`播放失败: ${(e as Error).message}`)
    }
  }

  /** 停止播放。 */
  const stopPlayback = () => {
    if (stopTimerRef.current !== null) {
      clearTimeout(stopTimerRef.current)
      stopTimerRef.current = null
    }
    for (const osc of activeOscsRef.current) {
      try { osc.stop() } catch { /* 已停止 */ }
    }
    activeOscsRef.current = []
    if (audioCtxRef.current) {
      audioCtxRef.current.close()
      audioCtxRef.current = null
    }
    setPlaying(false)
  }

  const downloadXml = () => {
    if (!xml) return
    const blob = new Blob([xml], { type: 'application/xml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'score.xml'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const downloadMidi = () => {
    // 重新 build 一个新鲜的 Score，避免被 render() 的副作用（makeNotation 修改 elements offset）污染
    const freshScore = buildRef.current()
    try {
      const bytes = scoreToMidiBytes(freshScore)
      const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: 'audio/midi' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'score.mid'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(`MIDI 导出失败: ${(e as Error).message}`)
    }
  }

  return (
    <div>
      {error && <div style={styles.error}>{error}</div>}
      <div ref={osmdRef} style={styles.score} />

      <div style={styles.actions}>
        {!playing ? (
          <button style={{ ...styles.button, ...styles.playButton }} onClick={play}>▶ 播放 MIDI</button>
        ) : (
          <button style={{ ...styles.button, ...styles.stopButton }} onClick={stopPlayback}>⏹ 停止</button>
        )}
        <button style={styles.button} onClick={downloadXml}>⬇ MusicXML</button>
        <button style={styles.button} onClick={downloadMidi}>⬇ MIDI</button>
        <button style={styles.toggle} onClick={() => setShowXml(s => !s)}>
          {showXml ? '▼ 隐藏 XML' : '▶ 显示 XML'}
        </button>
      </div>
      {showXml && <pre style={styles.xmlPre}>{xml}</pre>}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  error: {
    padding: '8px 12px', background: '#fef2f2', color: '#dc2626',
    borderRadius: 6, fontSize: 13, marginBottom: 12,
  },
  score: { minHeight: 200, overflowX: 'auto' },
  actions: { display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' },
  button: {
    padding: '8px 14px', border: '1px solid #cbd5e1', background: '#fff',
    borderRadius: 6, cursor: 'pointer', fontSize: 13, color: '#1e40af', fontWeight: 500,
  },
  playButton: { background: '#16a34a', color: '#fff', borderColor: '#16a34a' },
  stopButton: { background: '#dc2626', color: '#fff', borderColor: '#dc2626' },
  toggle: {
    padding: '8px 14px', border: '1px solid #cbd5e1', background: '#f1f5f9',
    borderRadius: 6, cursor: 'pointer', fontSize: 13, color: '#475569',
  },
  xmlPre: {
    margin: '12px 0 0', padding: 12, maxHeight: 400, overflow: 'auto',
    fontSize: 11, lineHeight: 1.5, color: '#334155', background: '#f8fafc',
    border: '1px solid #e2e8f0', borderRadius: 6, whiteSpace: 'pre-wrap', wordBreak: 'break-all',
  },
}
