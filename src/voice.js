// Hold-to-talk can be released while the browser is still asking for permission.
export function microphone(acquire, changed, failed) {
  let generation = 0,
    track = null,
    holding = false
  function stop() {
    generation++
    holding = false
    if (track) {
      track.enabled = false
      track.stop()
      track = null
    }
    changed(null, false)
  }
  async function start() {
    if (holding) return
    holding = true
    const mine = ++generation
    changed(null, true)
    try {
      const stream = await acquire()
      if (mine !== generation) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      track = stream.getAudioTracks()[0]
      if (!track) throw Error()
      track.onended = () => {
        if (mine === generation) stop()
      }
      changed(track, false)
    } catch {
      if (mine !== generation) return
      stop()
      failed()
    }
  }
  return { start, stop, active: () => holding }
}
export function holdKeys(event) {
  return (
    (event.code === 'KeyT' || event.key?.toLowerCase() === 't') &&
    !event.repeat &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey &&
    !event.isComposing &&
    !event.target?.isContentEditable &&
    !event.target?.closest?.('input, textarea, select, [contenteditable]')
  )
}

export function createVoice(button, send, refresh, warn) {
  const peers = new Map(),
    muted = new Set()
  let me,
    sessions = {},
    iceServers = [],
    track,
    context,
    source,
    analyser,
    pointer,
    key = false
  let mode = 'free',
    pending = false,
    silent = false
  const capable = !!window.RTCPeerConnection
  const available = () => capable && !!sessions[me]
  const setTrack = (peer) => peer.sender?.replaceTrack(track || null).catch(() => warn('语音发送中断'))
  function change(next, loading) {
    pending = loading
    track = next
    source?.disconnect()
    analyser = source = null
    if (next && context) {
      source = context.createMediaStreamSource(new MediaStream([track]))
      analyser = context.createAnalyser()
      analyser.fftSize = 512
      source.connect(analyser)
    }
    for (const peer of peers.values()) setTrack(peer)
    refresh()
  }
  const mic = microphone(
    () => {
      if (!navigator.mediaDevices?.getUserMedia) throw Error()
      if (window.AudioContext) {
        context ??= new AudioContext()
        context.resume().catch(() => {})
      }
      return navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      })
    },
    change,
    () => warn(window.isSecureContext ? '无法开启麦克风，请检查设备与授权' : '麦克风需要 HTTPS 或本机地址'),
  )
  function release() {
    pointer = undefined
    key = false
    if (mode === 'hold' && mic.active()) mic.stop()
  }
  button.addEventListener('click', () => {
    if (available() && mode === 'free') mic.active() ? mic.stop() : mic.start()
  })
  button.addEventListener('pointerdown', (e) => {
    if (!available() || mode !== 'hold' || e.button !== 0 || mic.active()) return
    e.preventDefault()
    pointer = e.pointerId
    button.setPointerCapture(pointer)
    mic.start()
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, (e) => {
      if (pointer === e.pointerId) release()
    })
  }
  button.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('keydown', (e) => {
    if (available() && mode === 'hold' && !mic.active() && holdKeys(e)) {
      key = true
      mic.start()
    }
  })
  window.addEventListener('keyup', (e) => {
    if (key && (e.code === 'KeyT' || e.key.toLowerCase() === 't')) release()
  })
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release()
  })
  window.addEventListener('pagehide', () => sync())
  const play = (audio) => audio.play().catch(() => {})
  document.addEventListener('pointerdown', () => {
    for (const { audio } of peers.values()) if (audio.paused && audio.srcObject) play(audio)
  })
  function volume() {
    for (const [id, p] of peers) p.audio.muted = silent || muted.has(id)
    refresh()
  }
  function drop(id) {
    const p = peers.get(id)
    if (!p) return
    peers.delete(id)
    clearTimeout(p.retry)
    p.pc.close()
    p.audio.srcObject = null
    p.audio.remove()
  }
  function create(id) {
    const pc = new RTCPeerConnection({ iceServers })
    const audio = document.createElement('audio')
    audio.autoplay = true
    audio.muted = silent || muted.has(id)
    document.body.append(audio)
    const p = { pc, audio, session: sessions[id], queue: Promise.resolve(), candidates: [] }
    peers.set(id, p)
    p.notify = (signal) => {
      if (peers.get(id) === p) send({ type: 'voice', to: id, target: p.session, signal })
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) p.notify({ candidate: e.candidate })
    }
    pc.ontrack = (e) => {
      if (e.track.kind !== 'audio') return
      audio.srcObject = new MediaStream([e.track])
      play(audio)
    }
    pc.onconnectionstatechange = () => {
      if (peers.get(id) !== p) return
      clearTimeout(p.retry)
      if (['failed', 'disconnected'].includes(pc.connectionState)) {
        p.retry = setTimeout(() => {
          if (me < id) restart(id)
          else p.notify({ retry: true })
        }, 4000)
      }
      refresh()
    }
    return p
  }
  async function offer(p) {
    const channel = p.pc.addTransceiver('audio', { direction: 'sendrecv' })
    p.sender = channel.sender
    await setTrack(p)
    await p.pc.setLocalDescription(await p.pc.createOffer())
    p.notify({ description: p.pc.localDescription })
  }
  function restart(id) {
    drop(id)
    const p = create(id)
    p.queue = offer(p).catch(() => warn('语音连接中断，牌局可以继续'))
  }
  function signal({ from, source, signal: data }) {
    const p = peers.get(from)
    if (!p || p.session !== source || !data) return
    p.queue = p.queue
      .then(async () => {
        if (p !== peers.get(from)) return
        if (data.retry && me < from) return restart(from)
        if (data.candidate) {
          if (!p.pc.remoteDescription) p.candidates.push(data.candidate)
          else await p.pc.addIceCandidate(data.candidate)
          return
        }
        const d = data.description
        if (!d || d.type !== (me < from ? 'answer' : 'offer') || /^m=(?!audio )/m.test(d.sdp)) return
        if (d.type === 'offer' && p.pc.remoteDescription) {
          drop(from)
          create(from)
          return signal({ from, source, signal: data })
        }
        await p.pc.setRemoteDescription(d)
        if (d.type === 'offer') {
          const channel = p.pc.getTransceivers()[0]
          channel.direction = 'sendrecv'
          p.sender = channel.sender
          await setTrack(p)
          await p.pc.setLocalDescription(await p.pc.createAnswer())
          p.notify({ description: p.pc.localDescription })
        }
        for (const c of p.candidates.splice(0)) await p.pc.addIceCandidate(c)
      })
      .catch(() => {
        if (peers.get(from) === p) warn('语音暂不可用，牌局可以继续')
      })
  }
  function sync(state) {
    me = state?.me
    sessions = state?.voiceIds ?? {}
    if (!available() && mic.active()) mic.stop()
    for (const [id, p] of peers) if (!available() || p.session !== sessions[id]) drop(id)
    if (available())
      for (const id of Object.keys(sessions)) {
        if (id === me || peers.has(id)) continue
        try {
          if (me < id) restart(id)
          else create(id)
        } catch {
          warn('无法连接语音，牌局可以继续')
        }
      }
  }
  const samples = new Uint8Array(512),
    speakingUntil = new Map()
  setInterval(() => {
    const now = performance.now()
    if (analyser) {
      analyser.getByteTimeDomainData(samples)
      if (samples.some((n) => Math.abs(n - 128) > 6)) speakingUntil.set(me, now + 350)
    } else speakingUntil.delete(me)
    for (const [id, peer] of peers) {
      const receiver = peer.pc.getReceivers()[0]
      const sample = receiver?.getSynchronizationSources?.()[0]
      // Browsers use different time origins. Only a fresh RTP sample can relight the badge.
      if (sample && sample.timestamp !== peer.lastSample && sample.audioLevel > 0.009) {
        peer.lastSample = sample.timestamp
        speakingUntil.set(id, now + 350)
      }
    }
    for (const [id, until] of speakingUntil) if (until < now) speakingUntil.delete(id)
    for (const el of document.querySelectorAll('[data-speaker]')) {
      el.classList.toggle('speaking', speakingUntil.has(el.dataset.speaker))
    }
  }, 60)
  return {
    sync,
    signal,
    muted,
    available,
    configure: (servers) => {
      iceServers = servers
    },
    get mode() {
      return mode
    },
    get silent() {
      return silent
    },
    get status() {
      return !capable
        ? '不支持语音'
        : !sessions[me]
          ? '旁观中'
          : pending
            ? '授权中'
            : track
              ? '已开麦'
              : '已静音'
    },
    get enabled() {
      return !!track
    },
    setMode(value) {
      release()
      mic.stop()
      mode = value
      refresh()
    },
    toggle(id) {
      if (!id) silent = !silent
      else if (muted.has(id)) muted.delete(id)
      else muted.add(id)
      volume()
    },
  }
}
