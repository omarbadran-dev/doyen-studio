// Records the microphone and hands over what whisper.cpp reads: a 16 kHz mono
// WAV file, in base64. The sound never leaves the computer.

const RATE = 16000

/** Starts recording. The function it returns stops, and gives the recording. */
export async function record(): Promise<() => Promise<string>> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const recorder = new MediaRecorder(stream)
  const pieces: Blob[] = []
  recorder.ondataavailable = (event) => pieces.push(event.data)
  recorder.start()
  return () =>
    new Promise((resolve, reject) => {
      recorder.onstop = () => {
        for (const track of stream.getTracks()) track.stop()
        toWav(new Blob(pieces, { type: recorder.mimeType })).then(resolve, reject)
      }
      recorder.stop()
    })
}

/** Browsers record in their own formats, so the sound is decoded and written again. */
async function toWav(recording: Blob): Promise<string> {
  const context = new AudioContext()
  const sound = await context.decodeAudioData(await recording.arrayBuffer()).finally(() => context.close())
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * RATE)), RATE)
  const source = offline.createBufferSource()
  source.buffer = sound
  source.connect(offline.destination)
  source.start()
  return base64(wav((await offline.startRendering()).getChannelData(0)))
}

function wav(samples: Float32Array): Uint8Array {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (at: number, word: string) => {
    for (let i = 0; i < word.length; i++) out.setUint8(at + i, word.charCodeAt(i))
  }
  text(0, 'RIFF')
  out.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  out.setUint32(16, 16, true) // the size of this part
  out.setUint16(20, 1, true) // plain samples
  out.setUint16(22, 1, true) // one channel
  out.setUint32(24, RATE, true)
  out.setUint32(28, RATE * 2, true) // bytes each second
  out.setUint16(32, 2, true) // bytes each sample
  out.setUint16(34, 16, true) // bits each sample
  text(36, 'data')
  out.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true)
  return new Uint8Array(out.buffer)
}

function base64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}
