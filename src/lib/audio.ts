/** Ambiente procedural del Gallardo: brisa de Lima o hinchada de día de partido. */
export class StadiumAmbience {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private quietGain: GainNode | null = null
  private matchGain: GainNode | null = null
  private bowlGain: GainNode | null = null
  private nodes: AudioNode[] = []
  private swellTimer = 0
  private drumTimer = 0
  private matchday = false
  private reception = false
  private insideBowl = true
  playing = false

  async toggle(): Promise<boolean> {
    if (this.playing) {
      this.stop()
      return false
    }
    await this.start()
    return true
  }

  setMatchday(on: boolean): void {
    this.matchday = on
    this.applyMix(0.45)
  }

  setReception(on: boolean): void {
    this.reception = on
    if (on) this.matchday = true
    this.applyMix(0.4)
  }

  setInsideBowl(inside: boolean): void {
    this.insideBowl = inside
    this.applyMix(0.35)
  }

  async start(): Promise<void> {
    if (this.playing) return
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioCtx()
    this.ctx = ctx
    if (ctx.state === 'suspended') await ctx.resume()

    const master = ctx.createGain()
    master.gain.value = 0.0001
    master.connect(ctx.destination)
    this.master = master

    const quietGain = ctx.createGain()
    quietGain.gain.value = this.matchday ? 0.0001 : 1
    quietGain.connect(master)
    this.quietGain = quietGain

    const matchGain = ctx.createGain()
    matchGain.gain.value = this.matchday ? 1 : 0.0001
    matchGain.connect(master)
    this.matchGain = matchGain

    const bowlGain = ctx.createGain()
    bowlGain.gain.value = this.insideBowl ? 1 : 0.42
    bowlGain.connect(matchGain)
    this.bowlGain = bowlGain

    this.buildQuietBed(ctx, quietGain)
    this.buildMatchBed(ctx, bowlGain)

    const now = ctx.currentTime
    master.gain.exponentialRampToValueAtTime(0.62, now + 0.9)
    this.playing = true
    this.scheduleSwell()
    this.scheduleDrum()
  }

  stop(): void {
    const ctx = this.ctx
    const master = this.master
    this.playing = false
    window.clearTimeout(this.swellTimer)
    window.clearTimeout(this.drumTimer)
    if (!ctx || !master) return
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now)
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.45)
    window.setTimeout(() => {
      this.nodes.forEach((node) => {
        try {
          if ('stop' in node && typeof node.stop === 'function') node.stop()
        } catch {
          /* already stopped */
        }
        node.disconnect()
      })
      void ctx.close()
      this.ctx = null
      this.master = null
      this.quietGain = null
      this.matchGain = null
      this.bowlGain = null
      this.nodes = []
    }, 500)
  }

  private applyMix(seconds: number): void {
    if (!this.playing || !this.ctx || !this.quietGain || !this.matchGain || !this.bowlGain) return
    const now = this.ctx.currentTime
    const fade = (node: GainNode, value: number) => {
      node.gain.cancelScheduledValues(now)
      node.gain.setValueAtTime(Math.max(node.gain.value, 0.0001), now)
      node.gain.exponentialRampToValueAtTime(Math.max(value, 0.0001), now + seconds)
    }
    const crowdOn = this.matchday || this.reception
    fade(this.quietGain, crowdOn ? 0.08 : 1)
    fade(this.matchGain, crowdOn ? (this.reception ? 1.12 : 1) : 0.0001)
    fade(this.bowlGain, this.insideBowl ? 1 : 0.4)
  }

  private buildQuietBed(ctx: AudioContext, dest: GainNode): void {
    const breeze = this.loopNoise(ctx, 3.1, 'brown')
    const breezeFilter = ctx.createBiquadFilter()
    breezeFilter.type = 'lowpass'
    breezeFilter.frequency.value = 380
    const breezeGain = ctx.createGain()
    breezeGain.gain.value = 0.11
    breeze.src.connect(breezeFilter)
    breezeFilter.connect(breezeGain)
    breezeGain.connect(dest)

    const city = this.loopNoise(ctx, 2.6, 'pink')
    const cityFilter = ctx.createBiquadFilter()
    cityFilter.type = 'bandpass'
    cityFilter.frequency.value = 240
    cityFilter.Q.value = 0.7
    const cityGain = ctx.createGain()
    cityGain.gain.value = 0.045
    city.src.connect(cityFilter)
    cityFilter.connect(cityGain)
    cityGain.connect(dest)

    const river = ctx.createOscillator()
    river.type = 'sine'
    river.frequency.value = 92
    const riverGain = ctx.createGain()
    riverGain.gain.value = 0.012
    const riverFilter = ctx.createBiquadFilter()
    riverFilter.type = 'lowpass'
    riverFilter.frequency.value = 180
    river.connect(riverFilter)
    riverFilter.connect(riverGain)
    riverGain.connect(dest)
    river.start()

    this.nodes.push(breeze.src, city.src, river, breezeGain, cityGain, riverGain)
  }

  private buildMatchBed(ctx: AudioContext, dest: GainNode): void {
    const crowd = this.loopNoise(ctx, 3.4, 'pink')
    const crowdFilter = ctx.createBiquadFilter()
    crowdFilter.type = 'bandpass'
    crowdFilter.frequency.value = 720
    crowdFilter.Q.value = 0.48
    const crowdGain = ctx.createGain()
    crowdGain.gain.value = 0.26
    crowd.src.connect(crowdFilter)
    crowdFilter.connect(crowdGain)
    crowdGain.connect(dest)

    const body = this.loopNoise(ctx, 2.8, 'brown')
    const bodyFilter = ctx.createBiquadFilter()
    bodyFilter.type = 'lowpass'
    bodyFilter.frequency.value = 280
    const bodyGain = ctx.createGain()
    bodyGain.gain.value = 0.16
    body.src.connect(bodyFilter)
    bodyFilter.connect(bodyGain)
    bodyGain.connect(dest)

    this.nodes.push(crowd.src, body.src, crowdGain, bodyGain)
  }

  private scheduleSwell(): void {
    if (!this.playing || !this.ctx || !this.matchGain) return
    if (this.matchday || this.reception) this.playCheer()
    if (this.reception) this.playChant()
    this.swellTimer = window.setTimeout(() => this.scheduleSwell(), this.reception ? 2800 + Math.random() * 1800 : 5200 + Math.random() * 4800)
  }

  private scheduleDrum(): void {
    if (!this.playing || !this.ctx) return
    if (this.matchday || this.reception) this.playBombo()
    if (this.reception && Math.random() > 0.45) {
      window.setTimeout(() => {
        if (this.playing && this.reception) this.playBombo(0.72)
      }, 180)
    }
    const wait = this.reception ? 430 : this.matchday ? 620 : 1800
    this.drumTimer = window.setTimeout(() => this.scheduleDrum(), wait)
  }

  private playCheer(): void {
    const ctx = this.ctx
    const dest = this.bowlGain
    if (!ctx || !dest) return
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(ctx, 1.8, 'pink')
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 980
    filter.Q.value = 0.6
    const gain = ctx.createGain()
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.35)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.7)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(dest)
    src.start()
    src.stop(now + 1.8)
  }

  private playBombo(level = 1): void {
    const ctx = this.ctx
    const dest = this.bowlGain
    if (!ctx || !dest) return
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(this.reception ? 98 : 92, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(46, ctx.currentTime + 0.18)
    const gain = ctx.createGain()
    const now = ctx.currentTime
    const peak = (this.reception ? 0.3 : 0.22) * level
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)
    osc.connect(gain)
    gain.connect(dest)
    osc.start(now)
    osc.stop(now + 0.3)
  }

  private playChant(): void {
    const ctx = this.ctx
    const dest = this.bowlGain
    if (!ctx || !dest) return
    const now = ctx.currentTime
    const notes = [196, 220, 247, 220]
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.value = freq
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 780
      filter.Q.value = 1.1
      const gain = ctx.createGain()
      const t = now + i * 0.28
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.055, t + 0.05)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26)
      osc.connect(filter)
      filter.connect(gain)
      gain.connect(dest)
      osc.start(t)
      osc.stop(t + 0.28)
    })
  }

  private loopNoise(ctx: AudioContext, seconds: number, color: 'pink' | 'brown'): { src: AudioBufferSourceNode } {
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer(ctx, seconds, color)
    src.loop = true
    src.start()
    return { src }
  }

  private noiseBuffer(ctx: AudioContext, seconds: number, color: 'pink' | 'brown'): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let b0 = 0
    let b1 = 0
    let b2 = 0
    let brown = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      if (color === 'brown') {
        brown = (brown + 0.02 * white) / 1.02
        data[i] = brown * 3.2
      } else {
        b0 = 0.99765 * b0 + white * 0.099046
        b1 = 0.963 * b1 + white * 0.2965164
        b2 = 0.57 * b2 + white * 1.0526913
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11
      }
    }
    return buffer
  }
}
