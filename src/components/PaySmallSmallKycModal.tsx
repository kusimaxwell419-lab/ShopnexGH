import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { KycVerification, NationalIdType } from '../types/store';

interface PaySmallSmallKycModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  defaultFullName?: string;
  existingKyc: KycVerification | null;
  onOpenAccount: () => void;
  onVerified: (kyc: KycVerification) => void;
}

const ID_TYPE_OPTIONS: Array<{ value: NationalIdType; hint: string }> = [
  { value: 'Ghana Card (NIA)', hint: 'GHA-XXXXXXXXX-X' },
  { value: "Voter's ID", hint: 'EC Ghana Voter ID' },
  { value: "Driver's License", hint: 'DVLA Smart Card' },
  { value: 'Passport', hint: 'Bio-data photo page' },
];

type KycStep = 'id' | 'face' | 'result';

function compressImageToDataUrl(file: File, maxDim = 920): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function captureVideoFrame(video: HTMLVideoElement, mirror = false, maxDim = 920): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const w = Math.max(1, Math.round(vw * scale));
  const h = Math.max(1, Math.round(vh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.84);
}

export function PaySmallSmallKycModal({
  isOpen,
  onClose,
  user,
  defaultFullName,
  existingKyc,
  onOpenAccount,
  onVerified,
}: PaySmallSmallKycModalProps) {
  const [step, setStep] = useState<KycStep>('id');
  const [idType, setIdType] = useState<NationalIdType>('Ghana Card (NIA)');
  const [idImage, setIdImage] = useState<string>('');
  const [selfieImage, setSelfieImage] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMode, setCameraMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    idType: NationalIdType;
    verifiedFullName: string;
    maskedIdNumber: string;
    matchConfidence: number;
    reason: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const idFileInputRef = useRef<HTMLInputElement | null>(null);
  const selfieFileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (facing: 'environment' | 'user') => {
      stopCamera();
      setCameraError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live camera is not supported on this browser. Please upload a photo instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraMode(facing);
        setCameraActive(true);
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            void videoRef.current.play().catch(() => undefined);
          }
        });
      } catch {
        setCameraError(
          facing === 'user'
            ? 'Camera access was blocked or unavailable. Allow camera access or upload a clear selfie below.'
            : 'Camera access was blocked or unavailable. Allow camera access or upload your ID photo below.',
        );
      }
    },
    [stopCamera],
  );

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setVerifyError('');
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      stopCamera();
    };
  }, [isOpen, onClose, stopCamera]);

  if (!isOpen) return null;

  const isAccountEligible = Boolean(user && (user.emailVerified || user.phoneNumber));

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'id' | 'selfie',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCameraError('');
    setVerifyError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      if (target === 'id') {
        setIdImage(compressed);
        stopCamera();
      } else {
        setSelfieImage(compressed);
        stopCamera();
      }
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Could not load image. Try JPG or PNG.',
      );
    }
  };

  const handleCaptureFromCamera = (target: 'id' | 'selfie') => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrame(videoRef.current, target === 'selfie');
    if (!dataUrl) {
      setCameraError('Camera is still warming up. Wait a moment and capture again.');
      return;
    }
    if (target === 'id') {
      setIdImage(dataUrl);
    } else {
      setSelfieImage(dataUrl);
    }
    stopCamera();
  };

  const handleRunVerification = async () => {
    if (!user || !isAccountEligible) {
      setVerifyError('Please sign in with a verified Google/Email or Mobile account first.');
      return;
    }
    if (!idImage || !selfieImage) {
      setVerifyError('Capture both your National ID card and a clear face selfie first.');
      return;
    }

    setVerifying(true);
    setVerifyError('');
    setVerifyResult(null);

    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/kyc/verify-id-face', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          idImage,
          selfieImage,
          idType,
          expectedName: defaultFullName?.trim() || user.displayName || '',
        }),
      });

      const data = (await res.json()) as {
        verified?: boolean;
        idType?: NationalIdType;
        verifiedFullName?: string;
        maskedIdNumber?: string;
        matchConfidence?: number;
        reason?: string;
        error?: string;
      };

      if (!res.ok) {
        setVerifyError(
          data.error || 'Could not complete ID & face verification. Please try again.',
        );
        setVerifying(false);
        return;
      }

      const nextResult = {
        verified: data.verified === true,
        idType: (data.idType as NationalIdType) || idType,
        verifiedFullName: data.verifiedFullName || defaultFullName || 'Verified Shopper',
        maskedIdNumber: data.maskedIdNumber || 'ID-****-VERIFIED',
        matchConfidence: Number(data.matchConfidence ?? 0),
        reason: data.reason || 'Verification completed.',
      };

      setVerifyResult(nextResult);
      setStep('result');

      if (nextResult.verified) {
        const kycPayload = {
          userId: user.uid,
          idType: nextResult.idType,
          verifiedFullName: nextResult.verifiedFullName.slice(0, 100),
          maskedIdNumber: nextResult.maskedIdNumber.slice(0, 32),
          faceMatchScore: Math.max(70, Math.min(100, Math.round(nextResult.matchConfidence))),
          verified: true,
          verifiedAt: serverTimestamp(),
        };

        try {
          await setDoc(doc(db, 'kyc_verifications', user.uid), kycPayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `kyc_verifications/${user.uid}`);
        }

        onVerified({
          userId: user.uid,
          idType: nextResult.idType,
          verifiedFullName: kycPayload.verifiedFullName,
          maskedIdNumber: kycPayload.maskedIdNumber,
          faceMatchScore: kycPayload.faceMatchScore,
          verified: true,
          verifiedAt: new Date().toISOString(),
        });
      }
    } catch {
      setVerifyError('Network error during verification. Please check your connection and retry.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Pay Small Small National ID and Face Verification"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E4E4E7] bg-[#FFF8F7] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E02E24] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#111113]">
                Pay Small Small Verification
              </h2>
              <p className="text-[11px] text-[#52525B]">
                National ID Card + Live Face Recognition check
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close verification modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#52525B] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!isAccountEligible && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <p className="font-semibold">Verified Account Required</p>
              <p className="mt-1 text-amber-800">
                Sign in with Google, Mobile SMS OTP, or a verified Email to unlock Pay Small Small installments.
              </p>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                  onOpenAccount();
                }}
                className="mt-2.5 inline-flex h-8 cursor-pointer items-center rounded-lg bg-[#E02E24] px-3 text-xs font-semibold text-white hover:bg-[#C42219]"
              >
                Sign in / Verify Account
              </button>
            </div>
          )}

          {existingKyc?.verified && step !== 'result' && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">
                    Verified: {existingKyc.idType} ({existingKyc.maskedIdNumber})
                  </p>
                  <p className="text-[11px] text-emerald-700">
                    {existingKyc.verifiedFullName} · Face match {existingKyc.faceMatchScore}%
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="shrink-0 cursor-pointer rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
              >
                Use Verified ID
              </button>
            </div>
          )}

          {/* Step pills */}
          <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-medium">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setStep('id');
              }}
              className={`cursor-pointer rounded-lg border py-2 ${
                step === 'id'
                  ? 'border-[#E02E24] bg-[#FFF1F0] font-semibold text-[#E02E24]'
                  : idImage
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-[#E4E4E7] text-[#52525B]'
              }`}
            >
              1. National ID {idImage ? '✓' : ''}
            </button>
            <button
              type="button"
              disabled={!idImage}
              onClick={() => {
                stopCamera();
                setStep('face');
              }}
              className={`cursor-pointer rounded-lg border py-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                step === 'face'
                  ? 'border-[#E02E24] bg-[#FFF1F0] font-semibold text-[#E02E24]'
                  : selfieImage
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-[#E4E4E7] text-[#52525B]'
              }`}
            >
              2. Live Face {selfieImage ? '✓' : ''}
            </button>
            <div
              className={`rounded-lg border py-2 ${
                step === 'result'
                  ? 'border-[#E02E24] bg-[#FFF1F0] font-semibold text-[#E02E24]'
                  : 'border-[#E4E4E7] text-[#71717A]'
              }`}
            >
              3. Match Result
            </div>
          </div>

          {verifyError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{verifyError}</span>
            </div>
          )}

          {/* STEP 1: NATIONAL ID CARD */}
          {step === 'id' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#111113]">
                  Select National ID Type
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {ID_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setIdType(opt.value)}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition-colors ${
                        idType === opt.value
                          ? 'border-[#E02E24] bg-[#FFF1F0]'
                          : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                      }`}
                    >
                      <span className="block text-xs font-semibold text-[#111113]">
                        {opt.value}
                      </span>
                      <span className="block text-[10px] text-[#71717A]">
                        {opt.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* ID Capture / Preview Area */}
              <div className="overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#FAFAFA]">
                {cameraActive && cameraMode === 'environment' ? (
                  <div className="relative aspect-[16/10] w-full bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-white/80" />
                    <div className="absolute right-3 bottom-3 left-3 flex items-center justify-between gap-2">
                      <span className="rounded-md bg-black/65 px-2.5 py-1 text-[11px] text-white">
                        Fit {idType} inside frame
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCaptureFromCamera('id')}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#E02E24] px-3.5 text-xs font-semibold text-white shadow hover:bg-[#C42219]"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Capture ID</span>
                      </button>
                    </div>
                  </div>
                ) : idImage ? (
                  <div className="relative aspect-[16/10] w-full bg-[#111113]">
                    <img
                      src={idImage}
                      alt="Captured National ID"
                      className="h-full w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setIdImage('')}
                      className="absolute top-2.5 right-2.5 inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-black/75 px-2.5 text-[11px] font-medium text-white hover:bg-black"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Retake</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 p-6 text-center">
                    <CreditCard className="h-8 w-8 text-[#E02E24]" />
                    <p className="text-xs font-semibold text-[#111113]">
                      Scan front of your {idType}
                    </p>
                    <p className="max-w-xs text-[11px] text-[#71717A]">
                      Make sure your portrait photo and full name are sharp and glare-free.
                    </p>
                  </div>
                )}
              </div>

              {cameraError && (
                <p className="text-xs font-medium text-amber-700">{cameraError}</p>
              )}

              <input
                ref={idFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleFileUpload(e, 'id')}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void startCamera('environment')}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white text-xs font-semibold text-[#111113] hover:bg-[#F4F4F5]"
                >
                  <Camera className="h-4 w-4 text-[#E02E24]" />
                  <span>{cameraActive ? 'Restart Camera' : 'Open Camera'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => idFileInputRef.current?.click()}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white text-xs font-semibold text-[#111113] hover:bg-[#F4F4F5]"
                >
                  <Upload className="h-4 w-4 text-[#E02E24]" />
                  <span>Upload ID Photo</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!idImage}
                onClick={() => {
                  stopCamera();
                  setStep('face');
                  void startCamera('user');
                }}
                className="h-11 w-full cursor-pointer rounded-xl bg-[#E02E24] text-sm font-semibold text-white transition-colors hover:bg-[#C42219] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Next: Face Recognition
              </button>
            </div>
          )}

          {/* STEP 2: LIVE FACE RECOGNITION */}
          {step === 'face' && (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#FAFAFA]">
                {cameraActive && cameraMode === 'user' ? (
                  <div className="relative aspect-[4/3] w-full bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="h-full w-full -scale-x-100 object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-48 w-40 rounded-full border-2 border-dashed border-emerald-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                    </div>
                    <div className="absolute right-3 bottom-3 left-3 flex items-center justify-between gap-2">
                      <span className="rounded-md bg-black/70 px-2.5 py-1 text-[11px] text-white">
                        Center face inside oval
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCaptureFromCamera('selfie')}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#E02E24] px-3.5 text-xs font-semibold text-white shadow hover:bg-[#C42219]"
                      >
                        <ScanFace className="h-4 w-4" />
                        <span>Capture Face</span>
                      </button>
                    </div>
                  </div>
                ) : selfieImage ? (
                  <div className="relative aspect-[4/3] w-full bg-[#111113]">
                    <img
                      src={selfieImage}
                      alt="Captured face selfie"
                      className="h-full w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSelfieImage('');
                        void startCamera('user');
                      }}
                      className="absolute top-2.5 right-2.5 inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-black/75 px-2.5 text-[11px] font-medium text-white hover:bg-black"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Retake Selfie</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 p-6 text-center">
                    <ScanFace className="h-9 w-9 text-[#E02E24]" />
                    <p className="text-xs font-semibold text-[#111113]">
                      Live Face Recognition Selfie
                    </p>
                    <p className="max-w-xs text-[11px] text-[#71717A]">
                      Remove dark sunglasses or hats and face a bright light so we can match your face with your {idType}.
                    </p>
                  </div>
                )}
              </div>

              {cameraError && (
                <p className="text-xs font-medium text-amber-700">{cameraError}</p>
              )}

              <input
                ref={selfieFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleFileUpload(e, 'selfie')}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void startCamera('user')}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white text-xs font-semibold text-[#111113] hover:bg-[#F4F4F5]"
                >
                  <Camera className="h-4 w-4 text-[#E02E24]" />
                  <span>{cameraActive ? 'Restart Selfie Cam' : 'Open Face Camera'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => selfieFileInputRef.current?.click()}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white text-xs font-semibold text-[#111113] hover:bg-[#F4F4F5]"
                >
                  <Upload className="h-4 w-4 text-[#E02E24]" />
                  <span>Upload Selfie</span>
                </button>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setStep('id');
                  }}
                  className="h-11 cursor-pointer rounded-xl border border-[#E4E4E7] px-4 text-xs font-semibold text-[#111113] hover:bg-[#F4F4F5]"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!selfieImage || verifying || !isAccountEligible}
                  onClick={() => void handleRunVerification()}
                  className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E02E24] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C42219] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Matching Face &amp; ID...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>Verify ID &amp; Face</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: VERIFICATION RESULT */}
          {step === 'result' && verifyResult && (
            <div className="space-y-4 py-2">
              {verifyResult.verified ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
                  <h3 className="font-display mt-3 text-lg font-semibold text-[#111113]">
                    Identity &amp; Face Verified
                  </h3>
                  <p className="mt-1 text-xs text-[#3F3F46]">{verifyResult.reason}</p>

                  <dl className="mt-4 space-y-1.5 rounded-xl bg-white p-3.5 text-left text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#71717A]">Verified Name</dt>
                      <dd className="font-semibold text-[#111113]">
                        {verifyResult.verifiedFullName}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#71717A]">Document</dt>
                      <dd className="font-semibold text-[#111113]">
                        {verifyResult.idType} ({verifyResult.maskedIdNumber})
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#71717A]">Face Match Score</dt>
                      <dd className="font-bold text-emerald-700 tabular-nums">
                        {verifyResult.matchConfidence}% Match
                      </dd>
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      onClose();
                    }}
                    className="mt-4 h-11 w-full cursor-pointer rounded-xl bg-[#E02E24] text-sm font-semibold text-white hover:bg-[#C42219]"
                  >
                    Continue to Pay Small Small
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
                  <AlertCircle className="mx-auto h-11 w-11 text-[#E02E24]" />
                  <h3 className="font-display mt-3 text-lg font-semibold text-[#111113]">
                    Verification Did Not Pass
                  </h3>
                  <p className="mt-1 text-xs text-red-800">{verifyResult.reason}</p>
                  <p className="mt-2 text-xs font-semibold tabular-nums text-[#52525B]">
                    Match Score: {verifyResult.matchConfidence}% (Minimum 70% required)
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('id');
                        setVerifyResult(null);
                      }}
                      className="h-10 cursor-pointer rounded-xl border border-[#E4E4E7] bg-white text-xs font-semibold text-[#111113] hover:bg-[#F4F4F5]"
                    >
                      Retake ID Card
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStep('face');
                        setVerifyResult(null);
                        void startCamera('user');
                      }}
                      className="h-10 cursor-pointer rounded-xl bg-[#E02E24] text-xs font-semibold text-white hover:bg-[#C42219]"
                    >
                      Retake Face Selfie
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="text-center text-[10px] leading-relaxed text-[#71717A]">
            Privacy notice: Only your masked ID reference and face match score are saved to your account. Raw ID card photos and camera selfies are never stored.
          </p>
        </div>
      </div>
    </div>
  );
}
