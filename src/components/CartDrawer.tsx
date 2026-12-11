import { FormEvent, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  Minus,
  Plus,
  ScanFace,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import {
  DELIVERY_REGIONS,
  getExpressEta,
  getProductExpressFeeGhs,
  PAYMENT_METHODS,
} from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CartItem,
  KycVerification,
  Order,
  PaymentMethodId,
  PaymentPlanMode,
  StoreSettings,
} from '../types/store';
import { buildWhatsAppUrl } from '../utils/exportData';
import { formatGHS, generateOrderId } from '../utils/format';
import { CustomerProfile } from './AccountModal';
import { PaySmallSmallKycModal } from './PaySmallSmallKycModal';
import { ResilientImage } from './ResilientImage';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  settings: StoreSettings;
  user: User | null;
  profile: CustomerProfile | null;
  kycVerification: KycVerification | null;
  onKycVerified: (kyc: KycVerification) => void;
  onOpenAccount: () => void;
  onUpdateQty: (productId: string, variant: string, delta: number) => void;
  onRemoveItem: (productId: string, variant: string) => void;
  onOrderPlaced: (order: Order) => void;
  onTrackOrder: (orderId: string) => void;
}

const PAY_SMALL_SMALL_PLANS = [
  {
    id: '30_2w',
    title: '30% Down · 2 Weekly Payments',
    downPct: 0.3,
    count: 2,
    tag: 'Most popular',
  },
  {
    id: '40_3w',
    title: '40% Down · 3 Weekly Payments',
    downPct: 0.4,
    count: 3,
    tag: 'Balanced',
  },
  {
    id: '50_4w',
    title: '50% Down · 4 Weekly Payments',
    downPct: 0.5,
    count: 4,
    tag: 'Smallest weekly',
  },
] as const;

type InstallmentPlanId = (typeof PAY_SMALL_SMALL_PLANS)[number]['id'];

type DrawerStep = 'bag' | 'checkout' | 'confirmed';

export function CartDrawer({
  isOpen,
  onClose,
  items,
  settings,
  user,
  profile,
  kycVerification,
  onKycVerified,
  onOpenAccount,
  onUpdateQty,
  onRemoveItem,
  onOrderPlaced,
  onTrackOrder,
}: CartDrawerProps) {
  const [step, setStep] = useState<DrawerStep>('bag');
  const [regionId, setRegionId] = useState(DELIVERY_REGIONS[0].id);
  const [deliverySpeed, setDeliverySpeed] = useState<'standard' | 'express'>('standard');
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlanMode>('full');
  const [installmentPlanId, setInstallmentPlanId] = useState<InstallmentPlanId>('30_2w');
  const [kycModalOpen, setKycModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [gpsCode, setGpsCode] = useState('');
  const [note, setNote] = useState('');
  const [paymentId, setPaymentId] = useState<PaymentMethodId>('mtn_momo');
  const [paymentDetail, setPaymentDetail] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paystackConfigured, setPaystackConfigured] = useState(false);
  const [paystackCheckoutUrl, setPaystackCheckoutUrl] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  // Auto-fill checkout fields from signed-in account profile
  useEffect(() => {
    if (profile?.fullName && !customerName) setCustomerName(profile.fullName);
    else if (user?.displayName && !customerName) setCustomerName(user.displayName);
    if (user?.email && !customerEmail) setCustomerEmail(user.email);
    if (profile?.phone && !phone) setPhone(profile.phone);
    else if (user?.phoneNumber && !phone) setPhone(user.phoneNumber);
    if (profile?.defaultRegionId) setRegionId(profile.defaultRegionId);
    if (profile?.defaultCity && !city) setCity(profile.defaultCity);
    if (profile?.defaultAddress && !address) setAddress(profile.defaultAddress);
    if (profile?.defaultGpsCode && !gpsCode) setGpsCode(profile.defaultGpsCode);
  }, [user, profile]);

  useEffect(() => {
    if (!isOpen) {
      if (step === 'confirmed') {
        setStep('bag');
        setConfirmedOrder(null);
        setPaystackCheckoutUrl(null);
      }
      return;
    }
    fetch('/api/paystack/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { configured?: boolean } | null) => {
        if (d && typeof d.configured === 'boolean') {
          setPaystackConfigured(d.configured);
        }
      })
      .catch(() => undefined);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose, step]);

  if (!isOpen) return null;

  const selectedRegion =
    DELIVERY_REGIONS.find((r) => r.id === regionId) ?? DELIVERY_REGIONS[0];
  const selectedPayment =
    PAYMENT_METHODS.find((m) => m.id === paymentId) ?? PAYMENT_METHODS[0];

  const subtotal = items.reduce(
    (sum, item) => sum + item.priceGhs * item.quantity,
    0,
  );
  const totalUnitCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const expressSurcharge = items.reduce(
    (sum, item) => sum + getProductExpressFeeGhs(item) * item.quantity,
    0,
  );
  const isExpress = deliverySpeed === 'express';
  const freeThreshold = settings.freeDeliveryThresholdGhs;
  const qualifiesFreeDelivery = freeThreshold > 0 && subtotal >= freeThreshold;
  const standardDeliveryFee =
    items.length === 0 ? 0 : qualifiesFreeDelivery ? 0 : selectedRegion.feeGhs;
  const deliveryFee =
    items.length === 0
      ? 0
      : standardDeliveryFee + (isExpress ? expressSurcharge : 0);
  const effectiveEta = isExpress
    ? getExpressEta(selectedRegion.id)
    : selectedRegion.eta;
  const effectiveRegionLabel = isExpress
    ? `${selectedRegion.name} · Express`.slice(0, 80)
    : selectedRegion.name.slice(0, 80);
  const total = subtotal + deliveryFee;
  const selectedInstallmentPlan =
    PAY_SMALL_SMALL_PLANS.find((p) => p.id === installmentPlanId) ??
    PAY_SMALL_SMALL_PLANS[0];
  const isInstallment = paymentPlan === 'installment';
  const depositTodayGhs = isInstallment
    ? Math.round(total * selectedInstallmentPlan.downPct * 100) / 100
    : total;
  const balanceDueGhs = isInstallment
    ? Math.max(0, Math.round((total - depositTodayGhs) * 100) / 100)
    : 0;
  const installmentAmountGhs = isInstallment
    ? Math.round((balanceDueGhs / selectedInstallmentPlan.count) * 100) / 100
    : 0;
  const nextDueDate = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const isAccountVerified = Boolean(user && (user.emailVerified || user.phoneNumber));
  const isKycReady = Boolean(kycVerification?.verified);

  const remainingForFree = Math.max(0, freeThreshold - subtotal);
  const progressPct =
    freeThreshold > 0 ? Math.min(100, (subtotal / freeThreshold) * 100) : 0;

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim() || !city.trim() || !address.trim()) {
      setFormError('Please fill in your name, phone number, city, and delivery address.');
      return;
    }
    if (isInstallment && !isAccountVerified) {
      setFormError(
        'Sign in with a verified Google, Email, or Mobile account to use Pay Small Small.',
      );
      return;
    }
    if (isInstallment && !isKycReady) {
      setFormError(
        'Please complete National ID Card & Live Face Recognition verification before placing a Pay Small Small order.',
      );
      setKycModalOpen(true);
      return;
    }
    if (!paystackConfigured && selectedPayment.inputLabel && !paymentDetail.trim()) {
      setFormError(`Please enter your ${selectedPayment.inputLabel.toLowerCase()}.`);
      return;
    }

    setFormError('');
    setSubmitting(true);
    const orderId = generateOrderId();
    const refPrefix =
      paymentId === 'mtn_momo'
        ? 'MOMO'
        : paymentId === 'telecel_cash'
          ? 'TCASH'
          : paymentId === 'airteltigo_money'
            ? 'ATMON'
            : paymentId === 'bank_card'
              ? 'CARD'
              : 'GIP';

    let finalRef = `${refPrefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    let checkoutUrl: string | null = null;

    // Initialize real Paystack Ghana Checkout transaction if configured on the server
    if (paystackConfigured) {
      try {
        const res = await fetch('/api/paystack/initialize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountGhs: depositTodayGhs,
            email: customerEmail.trim(),
            orderCode: orderId,
            paymentMethod: paymentId,
            description: isInstallment
              ? `ShopNexa GH Pay Small Small Deposit #${orderId} (${selectedInstallmentPlan.title})`
              : `ShopNexa GH Order #${orderId} (${totalUnitCount} items${isExpress ? ' · Express' : ''})`,
          }),
        });
        const data = (await res.json()) as {
          authorizationUrl?: string;
          reference?: string;
          error?: string;
        };
        if (res.ok && data.authorizationUrl) {
          checkoutUrl = data.authorizationUrl;
          if (data.reference && /^[A-Z0-9_-]+$/i.test(data.reference)) {
            finalRef = data.reference.toUpperCase().slice(0, 40);
          }
        } else if (data.error) {
          setFormError(data.error);
          setSubmitting(false);
          return;
        }
      } catch {
        setFormError('Could not connect to Paystack right now. Please try again.');
        setSubmitting(false);
        return;
      }
    }

    const canSyncFirestore = Boolean(
      user && (user.emailVerified || user.phoneNumber),
    );
    let savedToFirestore = false;

    if (canSyncFirestore && user) {
      const orderPayload: Record<string, unknown> = {
        orderCode: orderId,
        userId: user.uid,
        customerName: customerName.trim().slice(0, 100),
        phone: phone.trim().slice(0, 30),
        regionName: effectiveRegionLabel,
        city: city.trim().slice(0, 80),
        address: address.trim().slice(0, 200),
        paymentMethod: paymentId,
        paymentLabel: selectedPayment.shortName.slice(0, 40),
        paymentReference: finalRef,
        subtotalGhs: subtotal,
        deliveryFeeGhs: deliveryFee,
        totalGhs: total,
        paymentPlan,
        depositPaidGhs: depositTodayGhs,
        balanceDueGhs,
        status: 'Preparing Shipment',
        eta: effectiveEta.slice(0, 100),
        items: items.slice(0, 25).map((it) => ({
          productId: it.productId,
          name: it.name,
          category: it.category,
          variant: it.variant,
          priceGhs: it.priceGhs,
          quantity: it.quantity,
        })),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (isInstallment && kycVerification) {
        orderPayload.installmentPlanLabel = selectedInstallmentPlan.title.slice(0, 80);
        orderPayload.installmentCount = selectedInstallmentPlan.count;
        orderPayload.installmentAmountGhs = installmentAmountGhs;
        orderPayload.nextDueDate = nextDueDate;
        orderPayload.kycVerified = true;
        orderPayload.kycSummary = `${kycVerification.idType} ${kycVerification.maskedIdNumber} · Face ${kycVerification.faceMatchScore}%`.slice(
          0,
          140,
        );
      }
      if (gpsCode.trim()) orderPayload.gpsCode = gpsCode.trim().slice(0, 30);
      if (note.trim()) {
        orderPayload.note = (
          isExpress
            ? `[Express +${formatGHS(expressSurcharge)}] ${note.trim()}`
            : note.trim()
        ).slice(0, 300);
      } else if (isExpress) {
        orderPayload.note = `Express Delivery (+${formatGHS(expressSurcharge)} across ${totalUnitCount} item${totalUnitCount === 1 ? '' : 's'})`.slice(0, 300);
      }

      try {
        await setDoc(doc(db, 'orders', orderId), orderPayload);
        savedToFirestore = true;
      } catch (err) {
        setSubmitting(false);
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      }
    }

    const kycSummaryLabel =
      isInstallment && kycVerification
        ? `${kycVerification.idType} ${kycVerification.maskedIdNumber} · Face ${kycVerification.faceMatchScore}%`
        : undefined;

    const newOrder: Order = {
      id: orderId,
      createdAt: new Date().toISOString(),
      userId: user?.uid,
      customerName: customerName.trim(),
      phone: phone.trim(),
      regionName: effectiveRegionLabel,
      city: city.trim(),
      address: address.trim(),
      gpsCode: gpsCode.trim() || undefined,
      note: isExpress
        ? note.trim()
          ? `[Express +${formatGHS(expressSurcharge)}] ${note.trim()}`
          : `Express Delivery (+${formatGHS(expressSurcharge)} per-product fee)`
        : note.trim() || undefined,
      paymentMethod: paymentId,
      paymentLabel: paystackConfigured
        ? `Paystack (${selectedPayment.shortName})`
        : selectedPayment.shortName,
      paymentReference: finalRef,
      subtotalGhs: subtotal,
      deliveryFeeGhs: deliveryFee,
      totalGhs: total,
      paymentPlan,
      depositPaidGhs: depositTodayGhs,
      balanceDueGhs,
      installmentPlanLabel: isInstallment ? selectedInstallmentPlan.title : undefined,
      installmentCount: isInstallment ? selectedInstallmentPlan.count : undefined,
      installmentAmountGhs: isInstallment ? installmentAmountGhs : undefined,
      nextDueDate: isInstallment ? nextDueDate : undefined,
      kycVerified: isInstallment ? true : undefined,
      kycSummary: kycSummaryLabel,
      status: 'Preparing Shipment',
      eta: effectiveEta,
      items: [...items],
      source: savedToFirestore ? 'firestore' : 'local',
    };

    setPaystackCheckoutUrl(checkoutUrl);
    setConfirmedOrder(newOrder);
    onOrderPlaced(newOrder);
    setStep('confirmed');
    setSubmitting(false);
    setPaymentDetail('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl sm:max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#E4E4E7] px-6">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setStep('bag');
                }}
                aria-label="Back to bag"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#111113] transition-colors hover:bg-[#F4F4F5]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <h2 className="font-display text-lg font-semibold text-[#111113]">
              {step === 'bag' && `Your Bag (${items.reduce((s, i) => s + i.quantity, 0)})`}
              {step === 'checkout' && 'Checkout'}
              {step === 'confirmed' && 'Order Confirmed'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#111113]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* STEP 1: BAG */}
        {step === 'bag' && (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                  <ShoppingBag
                    className="h-10 w-10 stroke-[1.4] text-[#A1A1AA]"
                    aria-hidden="true"
                  />
                  <p className="font-display mt-4 text-lg font-semibold text-[#111113]">
                    Your bag is empty
                  </p>
                  <p className="mt-1 max-w-xs text-sm text-[#52525B]">
                    Browse sneakers, ladies &amp; men’s fashion, phones, wigs,
                    foodstuff, and daily essentials ready for fast delivery.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-6 h-10 cursor-pointer rounded-lg bg-[#E02E24] px-5 text-sm font-medium text-white transition-colors hover:bg-[#C42219]"
                  >
                    Start shopping
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Free delivery progress */}
                  <div className="rounded-lg bg-[#F4F4F5] p-3.5">
                    <p className="text-xs font-medium text-[#111113] tabular-nums">
                      {qualifiesFreeDelivery
                        ? 'You qualify for free nationwide delivery.'
                        : `Add ${formatGHS(remainingForFree)} more for free nationwide delivery.`}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4E7]">
                      <div
                        className="h-full rounded-full bg-[#E02E24] transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Items */}
                  <ul className="divide-y divide-[#E4E4E7]">
                    {items.map((item) => (
                      <li
                        key={`${item.productId}-${item.variant}`}
                        className="flex gap-4 py-4 first:pt-0"
                      >
                        <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-[#F4F4F5]">
                          <ResilientImage
                            src={item.image}
                            alt={item.imageAlt}
                            label={item.name}
                            className={item.imageClassName ?? ''}
                          />
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#111113]">
                                {item.name}
                              </p>
                              <p className="mt-0.5 text-xs text-[#52525B]">
                                {item.category} · {item.variant}
                              </p>
                              {isExpress && (
                                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 tabular-nums">
                                  <Zap className="h-3 w-3 text-amber-500" />
                                  <span>
                                    Express: +{formatGHS(getProductExpressFeeGhs(item))}/item
                                    {item.quantity > 1
                                      ? ` (${formatGHS(getProductExpressFeeGhs(item) * item.quantity)})`
                                      : ''}
                                  </span>
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.productId, item.variant)}
                              aria-label={`Remove ${item.name}`}
                              className="cursor-pointer p-1 text-[#71717A] transition-colors hover:text-[#111113]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-3 flex items-center justify-between">
                            <div className="inline-flex h-8 items-center rounded-md border border-[#E4E4E7]">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQty(item.productId, item.variant, -1)
                                }
                                aria-label="Decrease quantity"
                                className="flex h-full w-8 cursor-pointer items-center justify-center text-[#111113] hover:bg-[#F4F4F5]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center text-xs font-medium tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQty(item.productId, item.variant, 1)
                                }
                                aria-label="Increase quantity"
                                className="flex h-full w-8 cursor-pointer items-center justify-center text-[#111113] hover:bg-[#F4F4F5]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <span className="text-sm font-semibold tabular-nums text-[#111113]">
                              {formatGHS(item.priceGhs * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* Quick region estimate */}
                  <div className="border-t border-[#E4E4E7] pt-4">
                    <label
                      htmlFor="bag-region"
                      className="block text-xs font-medium text-[#111113]"
                    >
                      Estimate delivery region
                    </label>
                    <select
                      id="bag-region"
                      value={regionId}
                      onChange={(e) => setRegionId(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-sm text-[#111113]"
                    >
                      {DELIVERY_REGIONS.map((region) => (
                        <option key={region.id} value={region.id}>
                          {region.name} — {formatGHS(region.feeGhs)}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-xs text-[#52525B]">
                      {effectiveEta}
                    </p>

                    {/* Delivery Speed: Standard vs Express (per product) */}
                    <div className="mt-4">
                      <p className="text-xs font-medium text-[#111113]">
                        Delivery speed
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setDeliverySpeed('standard')}
                          className={`cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                            !isExpress
                              ? 'border-[#111113] bg-[#F4F4F5]/70'
                              : 'border-[#E4E4E7] bg-white hover:border-[#A1A1AA]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#111113]">
                              Standard
                            </span>
                            <span className="text-xs font-semibold tabular-nums text-[#111113]">
                              {standardDeliveryFee === 0
                                ? 'Free'
                                : formatGHS(standardDeliveryFee)}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#52525B]">
                            Regular courier schedule
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeliverySpeed('express')}
                          className={`cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                            isExpress
                              ? 'border-[#E02E24] bg-[#FFF1F0]'
                              : 'border-[#E4E4E7] bg-white hover:border-[#E02E24]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E02E24]">
                              <Zap className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                              Express
                            </span>
                            <span className="text-xs font-bold tabular-nums text-[#E02E24]">
                              +{formatGHS(expressSurcharge)}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#52525B] tabular-nums">
                            Priority rider · per item ({totalUnitCount} item
                            {totalUnitCount === 1 ? '' : 's'})
                          </p>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="shrink-0 border-t border-[#E4E4E7] bg-[#FAFAFA] px-6 py-5">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#52525B]">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatGHS(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#52525B]">
                    <span>Standard delivery ({selectedRegion.name.split(' ')[0]})</span>
                    <span className="tabular-nums">
                      {standardDeliveryFee === 0 ? 'Free' : formatGHS(standardDeliveryFee)}
                    </span>
                  </div>
                  {isExpress && (
                    <div className="flex justify-between font-medium text-[#E02E24]">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5 text-amber-500" />
                        Express fee ({totalUnitCount} item{totalUnitCount === 1 ? '' : 's'})
                      </span>
                      <span className="tabular-nums">+{formatGHS(expressSurcharge)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#E4E4E7] pt-2.5 text-base font-semibold text-[#111113]">
                    <span>Total</span>
                    <span className="tabular-nums">{formatGHS(total)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  className="mt-4 h-12 w-full cursor-pointer rounded-lg bg-[#E02E24] px-6 text-sm font-medium text-white transition-colors hover:bg-[#C42219]"
                >
                  Proceed to checkout
                </button>
                <p className="mt-2.5 text-center text-xs text-[#71717A]">
                  Paystack · MTN MoMo · Telecel Cash · AirtelTigo · Card
                </p>
              </div>
            )}
          </>
        )}

        {/* STEP 2: CHECKOUT */}
        {step === 'checkout' && (
          <form
            onSubmit={handleCheckoutSubmit}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Optional sign-in bar for live Firestore sync */}
              {!user ? (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-[#F4F4F5] p-3 text-xs">
                  <span className="text-[#3F3F46]">
                    Sign in with Gmail or mobile to save your order to your
                    account &amp; live tracking.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAccount}
                    className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-white px-3 font-medium text-[#111113] shadow-sm hover:bg-[#FAFAFA]"
                  >
                    <UserIcon className="h-3.5 w-3.5" />
                    <span>Sign in</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#E02E24]">
                  Signed in as {user.email || user.phoneNumber} · Order syncs
                  live to your account.
                </p>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  {formError}
                </div>
              )}

              {/* Contact & Delivery */}
              <div className="space-y-3.5">
                <h3 className="text-sm font-semibold text-[#111113]">
                  01. Delivery Details
                </h3>

                <div>
                  <label htmlFor="chk-name" className="block text-xs font-medium text-[#3F3F46]">
                    Full name *
                  </label>
                  <input
                    id="chk-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Kwame Boateng"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm text-[#111113]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="chk-phone" className="block text-xs font-medium text-[#3F3F46]">
                      Phone / WhatsApp *
                    </label>
                    <input
                      id="chk-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="024 000 0000"
                      className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-email" className="block text-xs font-medium text-[#3F3F46]">
                      Email (for receipt)
                    </label>
                    <input
                      id="chk-email"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="chk-region" className="block text-xs font-medium text-[#3F3F46]">
                      Region *
                    </label>
                    <select
                      id="chk-region"
                      value={regionId}
                      onChange={(e) => setRegionId(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-sm"
                    >
                      {DELIVERY_REGIONS.map((region) => (
                        <option key={region.id} value={region.id}>
                          {region.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="chk-city" className="block text-xs font-medium text-[#3F3F46]">
                      City / Area *
                    </label>
                    <input
                      id="chk-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="East Legon, Accra"
                      className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="chk-address" className="block text-xs font-medium text-[#3F3F46]">
                    Street address / Landmark *
                  </label>
                  <input
                    id="chk-address"
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Near A&C Mall, House No. 12"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="chk-gps" className="block text-xs font-medium text-[#3F3F46]">
                      GhanaPost GPS (optional)
                    </label>
                    <input
                      id="chk-gps"
                      type="text"
                      value={gpsCode}
                      onChange={(e) => setGpsCode(e.target.value)}
                      placeholder="GA-183-8164"
                      className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-note" className="block text-xs font-medium text-[#3F3F46]">
                      Delivery note (optional)
                    </label>
                    <input
                      id="chk-note"
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Call on arrival"
                      className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                    />
                  </div>
                </div>

                {/* Delivery Speed selector in Checkout */}
                <div className="pt-1">
                  <p className="block text-xs font-medium text-[#3F3F46]">
                    Delivery speed *
                  </p>
                  <div className="mt-1.5 space-y-2">
                    <label
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${
                        !isExpress
                          ? 'border-[#111113] bg-[#F4F4F5]/70'
                          : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="deliverySpeed"
                          checked={!isExpress}
                          onChange={() => setDeliverySpeed('standard')}
                          className="mt-0.5 accent-[#111113]"
                        />
                        <div>
                          <span className="block text-xs font-semibold text-[#111113]">
                            Standard Delivery
                          </span>
                          <span className="block text-[11px] text-[#52525B]">
                            {selectedRegion.eta}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-[#111113] shrink-0">
                        {standardDeliveryFee === 0 ? 'Free' : formatGHS(standardDeliveryFee)}
                      </span>
                    </label>

                    <label
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${
                        isExpress
                          ? 'border-[#E02E24] bg-[#FFF1F0]'
                          : 'border-[#E4E4E7] hover:border-[#E02E24]/50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="deliverySpeed"
                          checked={isExpress}
                          onChange={() => setDeliverySpeed('express')}
                          className="mt-0.5 accent-[#E02E24]"
                        />
                        <div>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E02E24]">
                            <Zap className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            Express Priority Delivery (per product)
                          </span>
                          <span className="block text-[11px] text-[#52525B]">
                            {getExpressEta(selectedRegion.id)}
                          </span>
                          <span className="mt-1 block text-[10px] text-[#71717A] tabular-nums">
                            {items
                              .map(
                                (it) =>
                                  `${it.quantity}× ${formatGHS(getProductExpressFeeGhs(it))}`,
                              )
                              .join(' + ')}{' '}
                            = {formatGHS(expressSurcharge)} express fee
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-[#E02E24] shrink-0">
                        +{formatGHS(expressSurcharge)}
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {/* 02. Payment Plan: Pay in Full vs Pay Small Small */}
              <div className="space-y-3 border-t border-[#E4E4E7] pt-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111113]">
                    02. Payment Plan
                  </h3>
                  <span className="text-[11px] font-medium text-[#E02E24]">
                    Pay Small Small available
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentPlan('full');
                      setFormError('');
                    }}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                      !isInstallment
                        ? 'border-[#111113] bg-[#F4F4F5]/80'
                        : 'border-[#E4E4E7] bg-white hover:border-[#A1A1AA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111113]">
                        Pay Full Amount
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#111113]">
                        {formatGHS(total)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#52525B]">
                      Single payment · No ID check needed
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentPlan('installment');
                      setFormError('');
                    }}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                      isInstallment
                        ? 'border-[#E02E24] bg-[#FFF1F0]'
                        : 'border-[#E4E4E7] bg-white hover:border-[#E02E24]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E02E24]">
                        <CalendarClock className="h-3.5 w-3.5" />
                        Pay Small Small
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#E02E24]">
                        From {formatGHS(Math.round(total * 0.3 * 100) / 100)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#52525B]">
                      National ID + Face scan required
                    </p>
                  </button>
                </div>

                {isInstallment && (
                  <div className="space-y-3 rounded-xl border border-[#FDE2E1] bg-[#FFF8F7] p-3.5">
                    <div>
                      <p className="text-xs font-semibold text-[#111113]">
                        Choose Weekly Installment Schedule
                      </p>
                      <div className="mt-2 space-y-1.5">
                        {PAY_SMALL_SMALL_PLANS.map((plan) => {
                          const downAmt = Math.round(total * plan.downPct * 100) / 100;
                          const remAmt = Math.max(0, Math.round((total - downAmt) * 100) / 100);
                          const weeklyAmt = Math.round((remAmt / plan.count) * 100) / 100;
                          const selected = plan.id === installmentPlanId;
                          return (
                            <label
                              key={plan.id}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                                selected
                                  ? 'border-[#E02E24] bg-white'
                                  : 'border-[#E4E4E7] bg-white/70 hover:border-[#E02E24]/40'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name="installmentPlan"
                                  checked={selected}
                                  onChange={() => setInstallmentPlanId(plan.id)}
                                  className="accent-[#E02E24]"
                                />
                                <div>
                                  <span className="font-semibold text-[#111113]">
                                    {plan.title}
                                  </span>
                                  <span className="block text-[11px] text-[#52525B] tabular-nums">
                                    Then {plan.count}× {formatGHS(weeklyAmt)}/week
                                  </span>
                                </div>
                              </div>
                              <span className="shrink-0 font-bold tabular-nums text-[#E02E24]">
                                {formatGHS(downAmt)} today
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* National ID & Live Face Recognition Status */}
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-3">
                      {!isAccountVerified ? (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#3F3F46]">
                            Sign in with Google, Mobile, or verified Email to verify your National ID.
                          </span>
                          <button
                            type="button"
                            onClick={onOpenAccount}
                            className="shrink-0 cursor-pointer rounded-md bg-[#E02E24] px-2.5 py-1.5 font-semibold text-white hover:bg-[#C42219]"
                          >
                            Sign in
                          </button>
                        </div>
                      ) : isKycReady && kycVerification ? (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-start gap-2 text-xs">
                            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            <div>
                              <p className="font-semibold text-emerald-900">
                                ID &amp; Face Verified ({kycVerification.faceMatchScore}% match)
                              </p>
                              <p className="text-[11px] text-emerald-700">
                                {kycVerification.verifiedFullName} · {kycVerification.idType} ({kycVerification.maskedIdNumber})
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setKycModalOpen(true)}
                            className="shrink-0 cursor-pointer rounded-md border border-[#E4E4E7] px-2.5 py-1 text-[11px] font-medium text-[#111113] hover:bg-[#F4F4F5]"
                          >
                            Re-verify
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-2 text-xs">
                            <ScanFace className="mt-0.5 h-4 w-4 shrink-0 text-[#E02E24]" />
                            <div>
                              <p className="font-semibold text-[#111113]">
                                National ID + Face Scan Required
                              </p>
                              <p className="text-[11px] text-[#52525B]">
                                Snap your Ghana Card / Voter’s ID / Passport and take a quick selfie.
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setKycModalOpen(true)}
                            className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#E02E24] px-3 text-xs font-semibold text-white hover:bg-[#C42219]"
                          >
                            <ScanFace className="h-3.5 w-3.5" />
                            <span>Verify ID &amp; Face</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div className="space-y-3 border-t border-[#E4E4E7] pt-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111113]">
                    03. Payment Method
                  </h3>
                  <span className="text-xs text-[#E02E24]">
                    {paystackConfigured ? 'Paystack live' : 'Preview checkout'}
                  </span>
                </div>

                <div className="space-y-2">
                  {PAYMENT_METHODS.map((method) => {
                    const active = method.id === paymentId;
                    return (
                      <label
                        key={method.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                          active
                            ? 'border-[#E02E24] bg-[#E02E24]/[0.04]'
                            : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="paymentMethod"
                          value={method.id}
                          checked={active}
                          onChange={() => {
                            setPaymentId(method.id);
                            setPaymentDetail('');
                            setFormError('');
                          }}
                          className="mt-1 accent-[#E02E24]"
                        />
                        <div className="min-w-0">
                          <span className="block text-sm font-medium text-[#111113]">
                            {method.name}
                          </span>
                          <span className="mt-0.5 block text-xs text-[#52525B]">
                            {method.description}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {!paystackConfigured && (
                  <div className="rounded-lg bg-[#F4F4F5] p-3.5 text-xs leading-relaxed text-[#3F3F46]">
                    <p>{selectedPayment.instruction}</p>
                    {selectedPayment.inputLabel && (
                      <div className="mt-3">
                        <label
                          htmlFor="chk-pay-detail"
                          className="block font-medium text-[#111113]"
                        >
                          {selectedPayment.inputLabel} *
                        </label>
                        <input
                          id="chk-pay-detail"
                          type="text"
                          required
                          value={paymentDetail}
                          onChange={(e) => setPaymentDetail(e.target.value)}
                          placeholder={selectedPayment.inputPlaceholder}
                          className="mt-1 h-10 w-full rounded-lg border border-[#D4D4D8] bg-white px-3 text-sm"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Submit */}
            <div className="shrink-0 border-t border-[#E4E4E7] bg-[#FAFAFA] px-6 py-4">
              {isInstallment ? (
                <div className="mb-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between text-[#52525B]">
                    <span>Order total ({totalUnitCount} item{totalUnitCount === 1 ? '' : 's'})</span>
                    <span className="tabular-nums">{formatGHS(total)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-semibold text-[#111113]">
                    <span>Pay today (Deposit)</span>
                    <span className="tabular-nums text-[#E02E24]">
                      {formatGHS(depositTodayGhs)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#52525B]">
                    <span>
                      Remaining ({selectedInstallmentPlan.count}× {formatGHS(installmentAmountGhs)}/wk)
                    </span>
                    <span className="tabular-nums">{formatGHS(balanceDueGhs)}</span>
                  </div>
                </div>
              ) : (
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="text-[#52525B]">
                    Total ({totalUnitCount} item{totalUnitCount === 1 ? '' : 's'} +{' '}
                    {isExpress ? 'Express delivery' : 'delivery'})
                  </span>
                  <span className="text-base font-semibold tabular-nums text-[#111113]">
                    {formatGHS(total)}
                  </span>
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#E02E24] px-6 text-sm font-medium text-white transition-colors hover:bg-[#C42219] disabled:opacity-60 tabular-nums"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>
                    {paystackConfigured
                      ? `Pay ${isInstallment ? 'deposit ' : ''}with Paystack · ${formatGHS(depositTodayGhs)}`
                      : isInstallment
                        ? `Pay deposit & start plan · ${formatGHS(depositTodayGhs)}`
                        : `Place order · ${formatGHS(total)}`}
                  </span>
                )}
              </button>
              <p className="mt-2 text-center text-[11px] text-[#71717A]">
                {paystackConfigured
                  ? 'You will receive a verified Paystack checkout link for MoMo, Visa/Mastercard, or Bank Transfer.'
                  : 'Preview mode — add your PAYSTACK_SECRET_KEY in Settings → Secrets to enable live payments.'}
              </p>
            </div>
          </form>
        )}

        {/* STEP 3: CONFIRMED RECEIPT */}
        {step === 'confirmed' && confirmedOrder && (
          <div className="flex flex-1 flex-col justify-between overflow-y-auto px-6 py-8">
            <div>
              <CheckCircle2
                className="h-10 w-10 text-[#E02E24]"
                aria-hidden="true"
              />
              <h3 className="font-display mt-4 text-2xl font-semibold tracking-tight text-[#111113]">
                Order #{confirmedOrder.id} Confirmed
              </h3>
              <p className="mt-1.5 text-sm text-[#52525B]">
                {paystackCheckoutUrl
                  ? 'Complete your payment securely on Paystack using the button below to confirm immediate dispatch.'
                  : `Status: ${confirmedOrder.status}. We’ve reserved your items and will confirm dispatch on ${confirmedOrder.phone}.`}
              </p>

              {paystackCheckoutUrl && (
                <a
                  href={paystackCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#E02E24] px-5 text-sm font-medium text-white hover:bg-[#C42219]"
                >
                  <span>Complete payment on Paystack</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}

              <dl className="mt-6 space-y-2.5 border-y border-[#E4E4E7] py-4 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#52525B]">Recipient</dt>
                  <dd className="text-right font-medium text-[#111113]">
                    {confirmedOrder.customerName}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#52525B]">Destination</dt>
                  <dd className="text-right font-medium text-[#111113]">
                    {confirmedOrder.city}, {confirmedOrder.regionName}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#52525B]">Estimated arrival</dt>
                  <dd className="text-right font-medium text-[#111113]">
                    {confirmedOrder.eta}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#52525B]">Payment</dt>
                  <dd className="text-right font-medium text-[#111113]">
                    {confirmedOrder.paymentLabel} · {confirmedOrder.paymentReference}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 pt-1">
                  <dt className="font-semibold text-[#111113]">
                    {confirmedOrder.paymentPlan === 'installment' ? 'Total Order Value' : 'Amount'}
                  </dt>
                  <dd className="text-right font-semibold tabular-nums text-[#E02E24]">
                    {formatGHS(confirmedOrder.totalGhs)}
                  </dd>
                </div>
                {confirmedOrder.paymentPlan === 'installment' && (
                  <>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#52525B]">Deposit Paid Today</dt>
                      <dd className="text-right font-semibold tabular-nums text-emerald-700">
                        {formatGHS(confirmedOrder.depositPaidGhs ?? 0)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#52525B]">Balance Remaining</dt>
                      <dd className="text-right font-semibold tabular-nums text-[#111113]">
                        {formatGHS(confirmedOrder.balanceDueGhs ?? 0)} ({confirmedOrder.installmentCount}× {formatGHS(confirmedOrder.installmentAmountGhs ?? 0)}/wk)
                      </dd>
                    </div>
                    {confirmedOrder.kycSummary && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#52525B]">Verified ID</dt>
                        <dd className="text-right text-xs font-medium text-emerald-700">
                          {confirmedOrder.kycSummary}
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>

              <a
                href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(settings.supportEmail)}&su=${encodeURIComponent(`Help with Order #${confirmedOrder.id}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#E02E24] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Need help? Email {settings.supportEmail}</span>
              </a>
              {(() => {
                const wa = buildWhatsAppUrl(
                  settings.whatsappNumber,
                  `Hello ShopNexa GH, I need help with Order #${confirmedOrder.id}.`,
                );
                return wa ? (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 ml-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#E02E24] hover:underline"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp support</span>
                  </a>
                ) : null;
              })()}
            </div>

            <div className="mt-8 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const id = confirmedOrder.id;
                  onClose();
                  onTrackOrder(id);
                }}
                className="h-11 w-full cursor-pointer rounded-lg bg-[#111113] px-5 text-sm font-medium text-white transition-colors hover:bg-[#27272A]"
              >
                Track order #{confirmedOrder.id}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-11 w-full cursor-pointer rounded-lg border border-[#E4E4E7] bg-white px-5 text-sm font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5]"
              >
                Continue shopping
              </button>
            </div>
          </div>
        )}
      </div>

      <PaySmallSmallKycModal
        isOpen={kycModalOpen}
        onClose={() => setKycModalOpen(false)}
        user={user}
        defaultFullName={customerName || profile?.fullName}
        existingKyc={kycVerification}
        onOpenAccount={onOpenAccount}
        onVerified={(kyc) => {
          onKycVerified(kyc);
          setFormError('');
        }}
      />
    </div>
  );
}
