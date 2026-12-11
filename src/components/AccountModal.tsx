import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Check, Loader2, LogOut, Mail, Phone, User as UserIcon, X } from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import { DELIVERY_REGIONS } from '../data/catalog';

export interface CustomerProfile {
  fullName: string;
  email: string;
  phone: string;
  defaultRegionId: string;
  defaultCity: string;
  defaultAddress: string;
  defaultGpsCode?: string;
}

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  profile: CustomerProfile | null;
  onProfileSaved: (profile: CustomerProfile) => void;
  onNotify: (msg: string) => void;
  initialEmail?: string;
  initialAuthTab?: AuthTab;
  initialRegisterMode?: boolean;
}

type AuthTab = 'gmail' | 'email' | 'phone';

function normalizeGhanaPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('233')) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 10) {
    return `+233${digits.slice(1)}`;
  }
  return `+233${digits}`;
}

export function AccountModal({
  isOpen,
  onClose,
  user,
  profile,
  onProfileSaved,
  onNotify,
  initialEmail,
  initialAuthTab,
  initialRegisterMode,
}: AccountModalProps) {
  const [authTab, setAuthTab] = useState<AuthTab>(initialAuthTab ?? 'gmail');
  const [isRegisterMode, setIsRegisterMode] = useState(Boolean(initialRegisterMode));

  // Email / password state
  const [fullNameInput, setFullNameInput] = useState('');
  const [emailInput, setEmailInput] = useState(initialEmail ?? '');
  const [passwordInput, setPasswordInput] = useState('');
  const [phoneRegisterInput, setPhoneRegisterInput] = useState('');

  // Phone OTP state
  const [phoneLoginInput, setPhoneLoginInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] =
    useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  // Signed-in profile state
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profRegion, setProfRegion] = useState(DELIVERY_REGIONS[0].id);
  const [profCity, setProfCity] = useState('');
  const [profAddress, setProfAddress] = useState('');
  const [profGps, setProfGps] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (!isOpen || user) return;
    if (initialEmail) setEmailInput(initialEmail);
    if (initialAuthTab) setAuthTab(initialAuthTab);
    if (typeof initialRegisterMode === 'boolean') {
      setIsRegisterMode(initialRegisterMode);
    }
  }, [isOpen, user, initialEmail, initialAuthTab, initialRegisterMode]);

  useEffect(() => {
    if (!user) return;
    setProfName(profile?.fullName || user.displayName || '');
    setProfPhone(profile?.phone || user.phoneNumber || '');
    setProfRegion(profile?.defaultRegionId || DELIVERY_REGIONS[0].id);
    setProfCity(profile?.defaultCity || '');
    setProfAddress(profile?.defaultAddress || '');
    setProfGps(profile?.defaultGpsCode || '');
  }, [user, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const friendlyAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'This sign-in method is not enabled yet in Firebase Console. Use "Continue with Google (Gmail)" right now, or enable Email/Password / Phone in Firebase Authentication.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Switch to Sign In.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'Incorrect email or password. Please check and try again.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'Password should be at least 6 characters.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Sign-in popup was closed before completing.';
    }
    if (msg.includes('auth/invalid-phone-number')) {
      return 'Enter a valid Ghana mobile number (e.g. 024 000 0000 or +233 24 000 0000).';
    }
    if (msg.includes('auth/invalid-verification-code')) {
      return 'The 6-digit SMS code is incorrect. Please check and try again.';
    }
    return msg;
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const cred = await signInWithGoogle();
      onNotify(`Signed in as ${cred.user.email || cred.user.displayName}`);
    } catch (err) {
      setErrorMsg(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      if (isRegisterMode) {
        if (fullNameInput.trim().length < 2) {
          setErrorMsg('Please enter your full name.');
          setBusy(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(
          auth,
          emailInput.trim(),
          passwordInput,
        );
        await updateProfile(cred.user, { displayName: fullNameInput.trim() });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Ignore verification email rate limits
        }
        const saved: CustomerProfile = {
          fullName: fullNameInput.trim().slice(0, 100),
          email: (cred.user.email || emailInput.trim()).slice(0, 160),
          phone: phoneRegisterInput.trim().slice(0, 30),
          defaultRegionId: DELIVERY_REGIONS[0].id,
          defaultCity: '',
          defaultAddress: '',
        };
        await setDoc(doc(db, 'users', cred.user.uid), {
          ...saved,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onProfileSaved(saved);
        onNotify('Account created! Check your inbox to verify your email.');
      } else {
        const cred = await signInWithEmailAndPassword(
          auth,
          emailInput.trim(),
          passwordInput,
        );
        onNotify(`Welcome back, ${cred.user.displayName || cred.user.email}`);
        onClose();
      }
    } catch (err) {
      setErrorMsg(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const formatted = normalizeGhanaPhone(phoneLoginInput);
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'snx-recaptcha-container', {
          size: 'invisible',
        });
      }
      const result = await signInWithPhoneNumber(
        auth,
        formatted,
        recaptchaRef.current,
      );
      setConfirmationResult(result);
      setInfoMsg(`Verification code sent by SMS to ${formatted}.`);
    } catch (err) {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // Ignore
        }
        recaptchaRef.current = null;
      }
      setErrorMsg(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const cred = await confirmationResult.confirm(otpCode.trim());
      setConfirmationResult(null);
      setOtpCode('');
      onNotify(`Signed in with ${cred.user.phoneNumber}`);
    } catch (err) {
      setErrorMsg(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    const userPath = `users/${user.uid}`;
    try {
      const ref = doc(db, 'users', user.uid);
      const existingSnap = await getDoc(ref);
      const cleanProfile: CustomerProfile = {
        fullName: (profName.trim() || user.displayName || 'Customer').slice(0, 100),
        email: (user.email || '').slice(0, 160),
        phone: profPhone.trim().slice(0, 30),
        defaultRegionId: profRegion,
        defaultCity: profCity.trim().slice(0, 80),
        defaultAddress: profAddress.trim().slice(0, 200),
        ...(profGps.trim() ? { defaultGpsCode: profGps.trim().slice(0, 30) } : {}),
      };

      await setDoc(
        ref,
        {
          ...cleanProfile,
          createdAt: existingSnap.exists()
            ? existingSnap.data().createdAt
            : serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      onProfileSaved(cleanProfile);
      setInfoMsg('Saved! Your mobile number and address will auto-fill at checkout.');
      onNotify('Account profile saved');
    } catch (err) {
      setErrorMsg('Could not save profile right now.');
      handleFirestoreError(err, OperationType.WRITE, userPath);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account modal"
          className="absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111113]"
        >
          <X className="h-5 w-5" />
        </button>

        {/* SIGNED OUT: LOGIN / CREATE ACCOUNT */}
        {!user ? (
          <div>
            <p className="text-xs font-medium text-[#0C4A32]">ShopNexa GH Account</p>
            <h2
              id="account-modal-title"
              className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#111113]"
            >
              Sign in or create account
            </h2>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Save your Ghana mobile number, delivery address, and track every
              order across devices.
            </p>

            {/* Auth method selector tabs */}
            <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-lg bg-[#F4F4F5] p-1">
              {[
                { id: 'gmail' as AuthTab, label: 'Gmail' },
                { id: 'email' as AuthTab, label: 'Email' },
                { id: 'phone' as AuthTab, label: 'Mobile' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setAuthTab(t.id);
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`h-9 cursor-pointer rounded-md text-xs font-medium transition-colors ${
                    authTab === t.id
                      ? 'bg-white text-[#111113] shadow-sm'
                      : 'text-[#52525B] hover:text-[#111113]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-800"
              >
                {errorMsg}
              </p>
            )}
            {infoMsg && (
              <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                {infoMsg}
              </p>
            )}

            {/* TAB 1: GOOGLE / GMAIL */}
            {authTab === 'gmail' && (
              <div className="mt-6 space-y-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleSignIn()}
                  className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white transition-colors hover:bg-[#083523] disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>Continue with Google (Gmail)</span>
                    </>
                  )}
                </button>
                <p className="text-center text-xs text-[#71717A]">
                  Fastest option — after signing in, you can save your MoMo /
                  mobile number for 1-tap checkout.
                </p>
              </div>
            )}

            {/* TAB 2: EMAIL & PASSWORD */}
            {authTab === 'email' && (
              <form onSubmit={handleEmailSubmit} className="mt-5 space-y-3.5">
                {isRegisterMode && (
                  <>
                    <div>
                      <label htmlFor="acc-name" className="block text-xs font-medium text-[#3F3F46]">
                        Full name *
                      </label>
                      <input
                        id="acc-name"
                        type="text"
                        required
                        value={fullNameInput}
                        onChange={(e) => setFullNameInput(e.target.value)}
                        placeholder="e.g. Ama Mensah"
                        className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="acc-reg-phone" className="block text-xs font-medium text-[#3F3F46]">
                        Mobile number (optional)
                      </label>
                      <input
                        id="acc-reg-phone"
                        type="tel"
                        value={phoneRegisterInput}
                        onChange={(e) => setPhoneRegisterInput(e.target.value)}
                        placeholder="e.g. 024 000 0000"
                        className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="acc-email" className="block text-xs font-medium text-[#3F3F46]">
                    Gmail / Email address *
                  </label>
                  <input
                    id="acc-email"
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@gmail.com"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="acc-pass" className="block text-xs font-medium text-[#3F3F46]">
                    Password *
                  </label>
                  <input
                    id="acc-pass"
                    type="password"
                    required
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white hover:bg-[#083523] disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isRegisterMode ? (
                    'Create account'
                  ) : (
                    'Sign in'
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsRegisterMode((m) => !m);
                    setErrorMsg('');
                  }}
                  className="block w-full cursor-pointer pt-1 text-center text-xs font-medium text-[#52525B] underline hover:text-[#111113]"
                >
                  {isRegisterMode
                    ? 'Already have an account? Sign in'
                    : 'New to ShopNexa GH? Create an account'}
                </button>
              </form>
            )}

            {/* TAB 3: MOBILE NUMBER SMS OTP */}
            {authTab === 'phone' && (
              <div className="mt-5">
                {!confirmationResult ? (
                  <form onSubmit={handleSendOtp} className="space-y-3.5">
                    <div>
                      <label htmlFor="acc-phone" className="block text-xs font-medium text-[#3F3F46]">
                        Ghana mobile number *
                      </label>
                      <input
                        id="acc-phone"
                        type="tel"
                        required
                        value={phoneLoginInput}
                        onChange={(e) => setPhoneLoginInput(e.target.value)}
                        placeholder="024 000 0000 or +233 24 000 0000"
                        className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white hover:bg-[#083523] disabled:opacity-60"
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Phone className="h-4 w-4" aria-hidden="true" />
                          <span>Send SMS code</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                    <div>
                      <label htmlFor="acc-otp" className="block text-xs font-medium text-[#3F3F46]">
                        6-digit SMS code *
                      </label>
                      <input
                        id="acc-otp"
                        type="text"
                        inputMode="numeric"
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tracking-widest tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white hover:bg-[#083523] disabled:opacity-60"
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        'Verify & sign in'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmationResult(null)}
                      className="block w-full cursor-pointer text-center text-xs text-[#52525B] underline"
                    >
                      Use a different number
                    </button>
                  </form>
                )}
                <div id="snx-recaptcha-container" />
              </div>
            )}
          </div>
        ) : (
          /* SIGNED IN: ACCOUNT PROFILE */
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F4F4F5] text-[#0C4A32]">
                <UserIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="account-modal-title"
                  className="font-display truncate text-lg font-semibold text-[#111113]"
                >
                  {user.displayName || profile?.fullName || 'Your Account'}
                </h2>
                <p className="truncate text-xs text-[#52525B]">
                  {user.email || user.phoneNumber}
                </p>
              </div>
            </div>

            {user.email && !user.emailVerified && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Please verify your email via the link sent to {user.email} to
                sync live orders.
              </div>
            )}

            {errorMsg && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                {errorMsg}
              </p>
            )}
            {infoMsg && (
              <p className="mt-4 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <Check className="h-4 w-4 shrink-0" />
                <span>{infoMsg}</span>
              </p>
            )}

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-3.5">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-medium text-[#3F3F46]">
                  Full name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="prof-phone" className="block text-xs font-medium text-[#3F3F46]">
                  Ghana Mobile / MoMo number
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={profPhone}
                  onChange={(e) => setProfPhone(e.target.value)}
                  placeholder="e.g. 024 000 0000"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-region" className="block text-xs font-medium text-[#3F3F46]">
                    Default region
                  </label>
                  <select
                    id="prof-region"
                    value={profRegion}
                    onChange={(e) => setProfRegion(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-2 text-sm"
                  >
                    {DELIVERY_REGIONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prof-city" className="block text-xs font-medium text-[#3F3F46]">
                    City / Area
                  </label>
                  <input
                    id="prof-city"
                    type="text"
                    value={profCity}
                    onChange={(e) => setProfCity(e.target.value)}
                    placeholder="e.g. East Legon"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prof-addr" className="block text-xs font-medium text-[#3F3F46]">
                  Street address / Landmark
                </label>
                <input
                  id="prof-addr"
                  type="text"
                  value={profAddress}
                  onChange={(e) => setProfAddress(e.target.value)}
                  placeholder="House No., street, or landmark"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="prof-gps" className="block text-xs font-medium text-[#3F3F46]">
                  GhanaPost GPS (optional)
                </label>
                <input
                  id="prof-gps"
                  type="text"
                  value={profGps}
                  onChange={(e) => setProfGps(e.target.value)}
                  placeholder="e.g. GA-183-8164"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white hover:bg-[#083523] disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save details'}
              </button>
            </form>

            <button
              type="button"
              onClick={async () => {
                await signOutUser();
                onNotify('Signed out');
                onClose();
              }}
              className="mt-4 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E4E4E7] text-xs font-medium text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111113]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
