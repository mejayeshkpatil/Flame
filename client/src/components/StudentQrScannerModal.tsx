import { useEffect, useRef, useState } from 'react'
import { Camera, QrCode, X, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react'

interface StudentQrScannerModalProps {
  isOpen: boolean
  onClose: () => void
  onDetected: (code: string) => Promise<void> | void
}

export default function StudentQrScannerModal({ isOpen, onClose, onDetected }: StudentQrScannerModalProps) {
  const [manualCode, setManualCode] = useState('')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let stream: MediaStream | null = null
    let rafId = 0
    let stopped = false

    const startScanner = async () => {
      const BarcodeDetectorCtor = (window as any).BarcodeDetector
      if (!navigator.mediaDevices?.getUserMedia || !BarcodeDetectorCtor) {
        setCameraError('Camera QR detection is unavailable in this browser. Enter or paste the Student QR code below, or use a USB QR scanner.')
        return
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped) {
          stream.getTracks().forEach(t => t.stop())
          return
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
          setCameraActive(true)
          setCameraError(null)

          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] })
          const scanLoop = async () => {
            if (stopped || !videoRef.current) return
            try {
              const barcodes = await detector.detect(videoRef.current)
              if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                await handleApply(barcodes[0].rawValue)
                return
              }
            } catch {
              // Ignore single-frame detection errors
            }
            rafId = requestAnimationFrame(scanLoop)
          }
          rafId = requestAnimationFrame(scanLoop)
        }
      } catch {
        setCameraError('Could not access camera. Please enter or scan the Student QR code manually below.')
      }
    }

    startScanner()

    return () => {
      stopped = true
      if (rafId) cancelAnimationFrame(rafId)
      if (stream) stream.getTracks().forEach(t => t.stop())
      setCameraActive(false)
    }
  }, [isOpen])

  const handleApply = async (code: string) => {
    const trimmed = code.trim()
    if (!trimmed) return
    setSubmitting(true)
    try {
      await onDetected(trimmed)
      setManualCode('')
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-surface-800 text-surface-50 rounded-3xl p-6 w-full max-w-md border border-surface-600/50 shadow-2xl animate-scale-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center">
              <QrCode size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base">Scan Student Membership QR</h3>
              <p className="text-xs text-surface-400">Apply Flame Student Club discount</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-700 text-surface-400">
            <X size={20} />
          </button>
        </div>

        {/* Live Camera Preview */}
        <div className="relative rounded-2xl overflow-hidden bg-surface-900 border border-surface-700 mb-4 aspect-video flex items-center justify-center">
          <video ref={videoRef} className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`} muted playsInline />
          {!cameraActive && (
            <div className="p-5 text-center space-y-2">
              <Camera size={28} className="mx-auto text-surface-400" />
              <p className="text-xs text-surface-400 leading-relaxed">
                {cameraError || 'Starting camera scanner...'}
              </p>
            </div>
          )}
          {cameraActive && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-40 h-40 border-2 border-orange-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          )}
        </div>

        {/* Manual / USB Scanner Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleApply(manualCode)
          }}
          className="space-y-3"
        >
          <label className="block text-xs font-medium text-surface-300">
            Student QR Code or Pass URL
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g. FLAME-STU-DEMO1"
              className="flex-1 bg-surface-900 border border-surface-600 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-orange-500"
              dir="ltr"
              autoFocus
            />
            <button
              type="submit"
              disabled={submitting || !manualCode.trim()}
              className="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5"
            >
              <CheckCircle2 size={16} />
              Apply
            </button>
          </div>
        </form>

        {/* Demo Passes Shortcut */}
        <div className="mt-4 pt-4 border-t border-surface-700/70">
          <p className="text-[11px] text-surface-400 mb-2 flex items-center gap-1">
            <Sparkles size={12} className="text-orange-400" />
            Quick Demo Student QR Passes:
          </p>
          <div className="flex flex-wrap gap-2">
            {['FLAME-STU-DEMO1', 'FLAME-STU-DEMO2'].map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => handleApply(code)}
                className="text-xs px-3 py-1.5 rounded-lg bg-surface-700 hover:bg-orange-500/20 hover:text-orange-300 border border-surface-600 transition-colors font-mono"
              >
                {code}
              </button>
            ))}
          </div>
          {cameraError && (
            <p className="mt-2 text-[11px] text-surface-500 flex items-center gap-1">
              <AlertCircle size={12} />
              Hardware USB QR scanners type directly into the box above.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
