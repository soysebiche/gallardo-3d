/** Ambiente de estadio sintetizado: murmullo, brisa y un oleaje suave de cántico. */
export class StadiumAmbience {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private nodes: AudioNode[] = []
  private swellTimer = 0
  playing = false

  async toggle(): Promise<boolean> {
    if (this.playing) {
      this.stop()
      return false
    }
    await this.start()
    return true
  }

  async start(): Promise<void> {
    if (this.playing) return
    const ctx = new AudioContext()
    this.ctx = ctx
    if (ctx.state === 'suspended') await ctx.resume()

    const master = ctx.createGain()
    master.gain.value = 0.0001
    master.connect(ctx.destination)
    this.master = master

    const crowd = this.noiseBuffer(ctx, 3.2, 'pink')
    const crowdSrc = ctx.createBufferSource()
    crowdSrc.buffer = crowd
    crowdSrc.loop = true
    const crowdFilter = ctx.createBiquadFilter()
    crowdFilter.type = 'bandpass'
    crowdFilter.frequency.value = 680
    crowdFilter.Q.value = 0.55
    const crowdGain = ctx.createGain()
    crowdGain.gain.value = 0.22
    crowdSrc.connect(crowdFilter)
    crowdFilter.connect(crowdGain)
    crowdGain.connect(master)
    crowdSrc.start()

    const breeze = this.noiseBuffer(ctx, 2.4, 'brown')
    const breezeSrc = ctx.createBufferSource()
    breezeSrc.buffer = breeze
    breezeSrc.loop = true
    const breezeFilter = ctx.createBiquadFilter()
    breezeFilter.type = 'lowpass'
    breezeFilter.frequency.value = 420
    const breezeGain = ctx.createGain()
    breezeGain.gain.value = 0.08
    breezeSrc.connect(breezeFilter)
    breezeFilter.connect(breezeGain)
    breezeGain.connect(master)
    breezeSrc.start()

    const chant = ctx.createOscillator()
    chant.type = 'sine'
    chant.frequency.value = 196
    const chantGain = ctx.createGain()
    chantGain.gain.value = 0.0
    const chantFilter = ctx.createBiquadFilter()
    chantFilter.type = 'lowpass'
    chantFilter.frequency.value = 520
    chant.connect(chantFilter)
    chantFilter.connect(chantGain)
    chantGain.connect(master)
    chant.start()

    this.nodes = [crowdSrc, breezeSrc, chant, master, crowdGain, chantGain]
    const now = ctx.currentTime
    master.gain.exponentialRampToValueAtTime(0.55, now + 0.8)
    this.playing = true
    this.scheduleSwell(chantGain)
  }

  stop(): void {
    const ctx = this.ctx
    const master = this.master
    this.playing = false
    window.clearTimeout(this.swellTimer)
    if (!ctx || !master) return
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now)
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.35)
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
      this.nodes = []
    }, 400)
  }

  private scheduleSwell(chantGain: GainNode): void {
    if (!this.playing || !this.ctx) return
    const ctx = this.ctx
    const now = ctx.currentTime
    chantGain.gain.cancelScheduledValues(now)
    chantGain.gain.setValueAtTime(0.0001, now)
    chantGain.gain.exponentialRampToValueAtTime(0.035, now + 1.4)
    chantGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.6)
    this.swellTimer = window.setTimeout(() => this.scheduleSwell(chantGain), 7000 + Math.random() * 5000)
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
