import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  Camera,
  Check,
  Copy,
  Droplets,
  Eye,
  Flame,
  Gift,
  Heart,
  MessageCircle,
  Package,
  Send,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trees,
  Tv,
  Upload,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import { PageView, Product, StoreSettings } from '../types/store';
import { formatGHS } from '../utils/format';
import { getBestDiscountPct, getGroupPriceGhs } from '../utils/groupBuy';
import { buildWhatsAppUrl } from '../utils/exportData';
import { PDD_CATEGORY_TABS, PddModalType } from './PddHomeBar';
import { ResilientImage } from './ResilientImage';

interface OrchardState {
  progress: number; // 0..100
  drops: number;
  lastCheckInDay: string;
  harvests: number;
  unlockedCode: string | null;
}

const ORCHARD_STORAGE_KEY = 'shopnexa_orchard_v1';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadOrchard(): OrchardState {
  try {
    const raw = window.localStorage.getItem(ORCHARD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OrchardState>;
      return {
        progress: Math.max(0, Math.min(100, Number(parsed.progress ?? 20))),
        drops: Math.max(0, Number(parsed.drops ?? 40)),
        lastCheckInDay: String(parsed.lastCheckInDay ?? ''),
        harvests: Math.max(0, Number(parsed.harvests ?? 0)),
        unlockedCode: typeof parsed.unlockedCode === 'string' ? parsed.unlockedCode : null,
      };
    }
  } catch {
    // ignore storage read error
  }
  return {
    progress: 20,
    drops: 40,
    lastCheckInDay: '',
    harvests: 0,
    unlockedCode: null,
  };
}

interface PddFeatureModalsProps {
  activeModal: PddModalType;
  onClose: () => void;
  products: Product[];
  settings: StoreSettings;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, mode?: 'solo' | 'group') => void;
  onSelectTab: (tabId: string) => void;
  onSearchWithQuery: (q: string) => void;
  onSelectDealFilter: (mode: 'all' | 'under_300' | 'top_savings') => void;
  onNavigate: (page: PageView, sectionId?: string) => void;
  onOpenBag: () => void;
  onNotify: (msg: string) => void;
}

export function PddFeatureModals({
  activeModal,
  onClose,
  products,
  settings,
  onSelectProduct,
  onQuickAdd,
  onSelectTab,
  onSearchWithQuery,
  onSelectDealFilter,
  onNavigate,
  onOpenBag,
  onNotify,
}: PddFeatureModalsProps) {
  // Flash Sale countdown timer (ticks down to midnight local time)
  const [secondsLeft, setSecondsLeft] = useState(7845);
  useEffect(() => {
    if (activeModal !== 'flash') return;
    const calcLeft = () => {
      const now = new Date();
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      return Math.max(60, Math.floor((end.getTime() - now.getTime()) / 1000));
    };
    setSecondsLeft(calcLeft());
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 1 ? s - 1 : calcLeft()));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeModal]);

  const hrs = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const mins = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const flashDeals = useMemo(() => {
    return [...products]
      .sort((a, b) => getBestDiscountPct(b) - getBestDiscountPct(a))
      .slice(0, 8);
  }, [products]);

  // Top-up state
  const [network, setNetwork] = useState<'MTN' | 'Telecel' | 'AirtelTigo'>('MTN');
  const [topupType, setTopupType] = useState<'Airtime' | 'Data Bundle'>('Airtime');
  const [topupPhone, setTopupPhone] = useState('');
  const [topupAmount, setTopupAmount] = useState(20);

  // Grow Fruit state
  const [orchard, setOrchard] = useState<OrchardState>(() => loadOrchard());
  const [waterSplash, setWaterSplash] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const saveOrchard = (next: OrchardState) => {
    setOrchard(next);
    try {
      window.localStorage.setItem(ORCHARD_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage write error
    }
  };

  const canCheckIn = orchard.lastCheckInDay !== todayKey();

  const handleDailyCheckIn = () => {
    if (!canCheckIn) return;
    saveOrchard({
      ...orchard,
      drops: orchard.drops + 50,
      lastCheckInDay: todayKey(),
    });
    onNotify('Claimed +50 water drops for today!');
  };

  const handleWaterTree = () => {
    if (orchard.drops < 10) {
      onNotify('Not enough drops — claim your daily check-in or browse deals!');
      return;
    }
    setWaterSplash(true);
    window.setTimeout(() => setWaterSplash(false), 500);
    const nextProgress = Math.min(100, orchard.progress + 20);
    if (nextProgress >= 100) {
      const code = `FRUIT25`;
      saveOrchard({
        ...orchard,
        progress: 100,
        drops: orchard.drops - 10,
        harvests: orchard.harvests + 1,
        unlockedCode: code,
      });
      onNotify('Mango tree harvested! Unlocked GH₵ 25 coupon: FRUIT25');
    } else {
      saveOrchard({
        ...orchard,
        progress: nextProgress,
        drops: orchard.drops - 10,
      });
    }
  };

  const handlePlantNewTree = () => {
    saveOrchard({
      ...orchard,
      progress: 0,
      drops: orchard.drops + 20,
    });
    onNotify('New mango tree planted! +20 bonus water drops.');
  };

  const handleCopyCoupon = (code: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(code);
    }
    setCopiedCode(true);
    onNotify(`Copied coupon ${code} — share in checkout note or WhatsApp.`);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  // Visual / Photo Search state
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [uploadedPhotoName, setUploadedPhotoName] = useState('');
  const [photoMatches, setPhotoMatches] = useState<Product[]>([]);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedPhotoUrl(reader.result);
        setUploadedPhotoName(file.name);
        const tokens = file.name
          .toLowerCase()
          .replace(/\.[a-z0-9]+$/, '')
          .split(/[^a-z0-9]+/)
          .filter((t) => t.length >= 3);
        const matched = products.filter((p) => {
          const hay = `${p.name} ${p.category} ${p.shortSpec}`.toLowerCase();
          return tokens.some((t) => hay.includes(t));
        });
        setPhotoMatches((matched.length > 0 ? matched : products.slice(0, 6)).slice(0, 6));
      }
    };
    reader.readAsDataURL(file);
  };

  // Live Streams state
  const streamChannels = useMemo(() => {
    const sneakers = products.filter((p) => p.category === 'Sneakers').slice(0, 4);
    const fashion = products
      .filter((p) => p.category === 'Ladies' || p.category === 'Men' || p.category === 'Clothes')
      .slice(0, 4);
    const beauty = products
      .filter((p) => p.category === 'Wigs' || p.category === 'Pomade & Beauty')
      .slice(0, 4);
    const tech = products
      .filter((p) => p.category === 'Electronics' || p.category === 'Phones')
      .slice(0, 4);

    return [
      {
        id: 'kohene',
        host: 'K.ohene Live Drops',
        title: 'Fresh Pinduoduo Arrivals · Group Buy -12%',
        viewers: 342,
        items: (fashion.length ? fashion : products.slice(0, 4)),
      },
      {
        id: 'sneakers',
        host: 'Accra Sneaker Vault',
        title: 'EU 37–46 High-Tops & Streetwear Try-On',
        viewers: 218,
        items: (sneakers.length ? sneakers : products.slice(0, 4)),
      },
      {
        id: 'beauty',
        host: 'Hair & Glow Studio',
        title: 'Frontal Human Hair, Wigs & Skincare Deals',
        viewers: 189,
        items: (beauty.length ? beauty : products.slice(0, 4)),
      },
      {
        id: 'tech',
        host: 'Nexa Gadgets Live',
        title: 'Phones, Audio & Daily Home Essentials',
        viewers: 154,
        items: (tech.length ? tech : products.slice(0, 4)),
      },
    ];
  }, [products]);

  const [activeChannelIdx, setActiveChannelIdx] = useState(0);
  const [streamLikes, setStreamLikes] = useState(1284);
  const [streamCommentInput, setStreamCommentInput] = useState('');
  const [streamComments, setStreamComments] = useState<
    Array<{ id: string; user: string; text: string }>
  >([
    { id: '1', user: 'Ama K.', text: 'Express delivery to East Legon available?' },
    { id: '2', user: 'K.ohene', text: 'Yes! Pick Express in Bag for same-day priority.' },
    { id: '3', user: 'Yaw M.', text: 'Just joined the 2-person group deal!' },
  ]);

  if (!activeModal) return null;

  const currentChannel = streamChannels[activeChannelIdx] ?? streamChannels[0];
  const featuredStreamItem = currentChannel?.items[0] ?? products[0];

  const handleTopupSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = topupPhone.replace(/\s+/g, '');
    if (cleaned.length < 9) {
      onNotify('Enter a valid Ghana phone number (e.g. 0241234567).');
      return;
    }
    const msg = `Hi ShopNexa GH, I want to buy ${network} ${topupType} of GH₵ ${topupAmount} for number ${cleaned}.`;
    const waUrl = buildWhatsAppUrl(settings.whatsappNumber, msg);
    if (waUrl) {
      const a = document.createElement('a');
      a.href = waUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
    onNotify(`Prepared ${network} ${topupType} (GH₵ ${topupAmount}) for ${cleaned}.`);
  };

  const handleSendStreamComment = (e: FormEvent) => {
    e.preventDefault();
    const text = streamCommentInput.trim();
    if (!text) return;
    setStreamComments((prev) => [
      ...prev.slice(-8),
      { id: String(Date.now()), user: 'You', text },
    ]);
    setStreamCommentInput('');
  };

  const treeStage =
    orchard.progress >= 100
      ? 'Ripe Mango Ready!'
      : orchard.progress >= 70
        ? 'Flowering & Fruiting'
        : orchard.progress >= 40
          ? 'Growing Strong'
          : 'Young Seedling';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F4F4F5] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            {activeModal === 'flash' && (
              <>
                <AlarmClock className="h-5 w-5 text-[#E02E24]" />
                <h2 className="font-display text-base font-bold text-[#111113]">
                  Flash Sale
                </h2>
                <span className="ml-1 rounded-md bg-[#111113] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                  {hrs}:{mins}:{secs}
                </span>
              </>
            )}
            {activeModal === 'topup' && (
              <>
                <Smartphone className="h-5 w-5 text-[#1A8CFF]" />
                <h2 className="font-display text-base font-bold text-[#111113]">
                  Airtime &amp; Data Top Up
                </h2>
              </>
            )}
            {activeModal === 'fruit' && (
              <>
                <Trees className="h-5 w-5 text-[#16A34A]" />
                <h2 className="font-display text-base font-bold text-[#111113]">
                  Grow Fruit Orchard
                </h2>
              </>
            )}
            {activeModal === 'more' && (
              <>
                <Sparkles className="h-5 w-5 text-[#E02E24]" />
                <h2 className="font-display text-base font-bold text-[#111113]">
                  All Channels &amp; Categories
                </h2>
              </>
            )}
            {activeModal === 'camera' && (
              <>
                <Camera className="h-5 w-5 text-[#E02E24]" />
                <h2 className="font-display text-base font-bold text-[#111113]">
                  Visual Photo Search
                </h2>
              </>
            )}
            {activeModal === 'streams' && (
              <>
                <Tv className="h-5 w-5 text-[#E02E24]" />
                <h2 className="font-display text-base font-bold text-[#111113]">
                  ShopNexa Live Streams
                </h2>
                <span className="rounded-full bg-[#E02E24] px-2 py-0.5 text-[10px] font-bold text-white">
                  LIVE
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#F4F4F5] text-[#52525B] hover:bg-[#E4E4E7] hover:text-[#111113]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* 1. FLASH SALE */}
          {activeModal === 'flash' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-[#E02E24] to-[#FF5A36] px-4 py-3 text-white">
                <div>
                  <p className="text-xs font-semibold text-white/90">
                    Limited-time 2-person drops
                  </p>
                  <p className="font-display text-lg font-bold">
                    Up to 35% off + Express Delivery
                  </p>
                </div>
                <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold tabular-nums">
                  Ends in {hrs}h {mins}m
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {flashDeals.map((item, idx) => {
                  const groupPrice = getGroupPriceGhs(item.priceGhs);
                  const pct = getBestDiscountPct(item);
                  const claimed = 62 + ((idx * 11) % 33);
                  return (
                    <div
                      key={item.id}
                      className="flex gap-3 rounded-xl border border-[#EBEBEF] bg-white p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectProduct(item);
                        }}
                        className="h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-[#F5F5F7]"
                      >
                        <ResilientImage
                          src={item.image}
                          alt={item.imageAlt}
                          label={item.name}
                          className={item.imageClassName}
                        />
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectProduct(item);
                            }}
                            className="line-clamp-1 cursor-pointer text-left text-xs font-semibold text-[#111113] hover:text-[#E02E24]"
                          >
                            {item.name}
                          </button>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span className="rounded bg-[#FFF1F0] px-1.5 py-0.5 text-[10px] font-bold text-[#E02E24]">
                              -{pct}%
                            </span>
                            <span className="text-[10px] text-[#71717A] tabular-nums">
                              {claimed}% claimed
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#FFE4E2]">
                            <div
                              className="h-full rounded-full bg-[#E02E24]"
                              style={{ width: `${claimed}%` }}
                            />
                          </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="tabular-nums">
                            <span className="text-sm font-bold text-[#E02E24]">
                              {formatGHS(groupPrice)}
                            </span>
                            <span className="ml-1 text-[10px] text-[#A1A1AA] line-through">
                              {formatGHS(item.compareAtGhs ?? item.priceGhs)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onQuickAdd(item, 'group')}
                            className="h-7 shrink-0 cursor-pointer rounded-md bg-[#E02E24] px-2.5 text-[11px] font-semibold text-white hover:bg-[#C42219]"
                          >
                            Grab
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. TOP UP */}
          {activeModal === 'topup' && (
            <form onSubmit={handleTopupSubmit} className="space-y-4">
              <div className="rounded-xl bg-[#EFF6FF] p-3.5 text-xs text-[#1E40AF]">
                Fast Ghana airtime &amp; non-expiry data bundles processed via WhatsApp &amp;
                MoMo ({settings.whatsappNumber}).
              </div>

              <div>
                <p className="text-xs font-semibold text-[#3F3F46]">Select Network</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'MTN', color: 'border-[#FACC15] bg-[#FEFCE8] text-[#854D0E]' },
                      { id: 'Telecel', color: 'border-[#EF4444] bg-[#FEF2F2] text-[#991B1B]' },
                      { id: 'AirtelTigo', color: 'border-[#3B82F6] bg-[#EFF6FF] text-[#1E3A8A]' },
                    ] as const
                  ).map((net) => (
                    <button
                      key={net.id}
                      type="button"
                      onClick={() => setNetwork(net.id)}
                      className={`h-11 cursor-pointer rounded-xl border-2 text-xs font-bold transition-all ${
                        network === net.id
                          ? net.color
                          : 'border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#D4D4D8]'
                      }`}
                    >
                      {net.id}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['Airtime', 'Data Bundle'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopupType(t)}
                    className={`h-9 cursor-pointer rounded-lg text-xs font-semibold transition-colors ${
                      topupType === t
                        ? 'bg-[#111113] text-white'
                        : 'bg-[#F4F4F5] text-[#52525B] hover:text-[#111113]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div>
                <label
                  htmlFor="topup-phone"
                  className="block text-xs font-semibold text-[#3F3F46]"
                >
                  Phone Number
                </label>
                <input
                  id="topup-phone"
                  type="tel"
                  required
                  value={topupPhone}
                  onChange={(e) => setTopupPhone(e.target.value)}
                  placeholder="e.g. 024 123 4567"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E4E4E7] px-3.5 text-sm tabular-nums focus:border-[#1A8CFF] focus:outline-none"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-[#3F3F46]">Select Amount (GH₵)</p>
                <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {[5, 10, 20, 30, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTopupAmount(amt)}
                      className={`h-11 cursor-pointer rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                        topupAmount === amt
                          ? 'border-[#1A8CFF] bg-[#EFF6FF] text-[#1A8CFF]'
                          : 'border-[#E4E4E7] bg-white text-[#111113] hover:bg-[#F5F5F7]'
                      }`}
                    >
                      ₵{amt}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1A8CFF] text-sm font-semibold text-white hover:bg-[#0D7AE6]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>
                  Top up {network} {topupType} · {formatGHS(topupAmount)}
                </span>
              </button>
            </form>
          )}

          {/* 3. GROW FRUIT */}
          {activeModal === 'fruit' && (
            <div className="space-y-4">
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#DCFCE7] via-[#F0FDF4] to-[#FEF9C3] p-6 text-center">
                <div className="mx-auto flex items-center justify-between text-xs font-semibold text-[#166534]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1 tabular-nums">
                    <Droplets className="h-3.5 w-3.5 text-[#0EA5E9]" />
                    {orchard.drops} drops
                  </span>
                  <span className="rounded-full bg-white/85 px-3 py-1 tabular-nums">
                    Harvests: {orchard.harvests}
                  </span>
                </div>

                <div className="my-5 flex flex-col items-center">
                  <div
                    className={`flex h-24 w-24 items-center justify-center rounded-full bg-[#22C55E]/15 transition-transform duration-300 ${
                      waterSplash ? 'scale-110' : 'scale-100'
                    }`}
                  >
                    <Trees
                      className={`text-[#16A34A] transition-all duration-300 ${
                        orchard.progress >= 70
                          ? 'h-16 w-16'
                          : orchard.progress >= 40
                            ? 'h-12 w-12'
                            : 'h-9 w-9'
                      }`}
                    />
                  </div>
                  <p className="mt-2 font-display text-lg font-bold text-[#14532D]">
                    {treeStage}
                  </p>
                  <p className="text-xs text-[#166534]">
                    Water your mango tree to unlock a GH₵ 25 coupon!
                  </p>
                </div>

                <div className="mx-auto max-w-sm">
                  <div className="flex justify-between text-[11px] font-semibold text-[#166534] tabular-nums">
                    <span>Growth</span>
                    <span>{orchard.progress}%</span>
                  </div>
                  <div className="mt-1 h-3 overflow-hidden rounded-full bg-white/90 p-0.5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#16A34A] transition-all duration-300"
                      style={{ width: `${orchard.progress}%` }}
                    />
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {orchard.progress >= 100 ? (
                    <button
                      type="button"
                      onClick={handlePlantNewTree}
                      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#16A34A] px-5 text-sm font-semibold text-white hover:bg-[#15803D]"
                    >
                      <Trees className="h-4 w-4" />
                      <span>Plant New Tree (+20 drops)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleWaterTree}
                      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 text-sm font-semibold text-white hover:bg-[#0284C7]"
                    >
                      <Droplets className="h-4 w-4" />
                      <span>Water Tree (-10 drops)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!canCheckIn}
                    onClick={handleDailyCheckIn}
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-semibold text-[#166534] ring-1 ring-[#16A34A]/30 hover:bg-[#F0FDF4] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <Gift className="h-4 w-4" />
                    <span>{canCheckIn ? 'Daily Check-in (+50)' : 'Checked in today'}</span>
                  </button>
                </div>
              </div>

              {orchard.unlockedCode && (
                <div className="flex items-center justify-between rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3">
                  <div>
                    <p className="text-xs font-bold text-[#14532D]">
                      Reward Unlocked: GH₵ 25 Off
                    </p>
                    <p className="text-[11px] text-[#166534]">
                      Code:{' '}
                      <span className="font-mono font-bold">{orchard.unlockedCode}</span>{' '}
                      (mention in checkout note)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCoupon(orchard.unlockedCode!)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#16A34A] px-3 text-xs font-semibold text-white hover:bg-[#15803D]"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 4. MORE CHANNELS */}
          {activeModal === 'more' && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#71717A]">Quick Channels</p>
                <div className="mt-2.5 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {[
                    {
                      label: 'Express Delivery',
                      icon: Zap,
                      bg: 'bg-[#FFF7ED] text-[#EA580C]',
                      action: () => {
                        onClose();
                        onOpenBag();
                      },
                    },
                    {
                      label: 'Mega Save',
                      icon: Flame,
                      bg: 'bg-[#FDF2F8] text-[#DB2777]',
                      action: () => {
                        onSelectDealFilter('top_savings');
                        onClose();
                      },
                    },
                    {
                      label: 'Under GH₵ 300',
                      icon: Gift,
                      bg: 'bg-[#FFF1F0] text-[#E02E24]',
                      action: () => {
                        onSelectDealFilter('under_300');
                        onClose();
                      },
                    },
                    {
                      label: 'Track Orders',
                      icon: Package,
                      bg: 'bg-[#EFF6FF] text-[#2563EB]',
                      action: () => {
                        onClose();
                        onNavigate('orders');
                      },
                    },
                    {
                      label: 'Buyers Chat',
                      icon: MessageCircle,
                      bg: 'bg-[#F0FDF4] text-[#16A34A]',
                      action: () => {
                        onClose();
                        onNavigate('chat');
                      },
                    },
                    {
                      label: 'My Account',
                      icon: UserIcon,
                      bg: 'bg-[#F5F3FF] text-[#7C3AED]',
                      action: () => {
                        onClose();
                        onNavigate('account');
                      },
                    },
                    {
                      label: 'Shopping Bag',
                      icon: ShoppingBag,
                      bg: 'bg-[#FEFCE8] text-[#CA8A04]',
                      action: () => {
                        onClose();
                        onOpenBag();
                      },
                    },
                    {
                      label: 'All Deals',
                      icon: Sparkles,
                      bg: 'bg-[#F4F4F5] text-[#18181B]',
                      action: () => {
                        onSelectTab('all');
                        onSelectDealFilter('all');
                        onClose();
                      },
                    },
                  ].map((ch) => {
                    const Icon = ch.icon;
                    return (
                      <button
                        key={ch.label}
                        type="button"
                        onClick={ch.action}
                        className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-[#F4F4F5] bg-white p-3 text-center transition-colors hover:border-[#E4E4E7] hover:bg-[#FAFAFA]"
                      >
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${ch.bg}`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="text-[11px] font-medium text-[#27272A]">
                          {ch.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#71717A]">All Categories</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {PDD_CATEGORY_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(tab.id);
                        onClose();
                      }}
                      className="cursor-pointer rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1.5 text-xs font-medium text-[#18181B] transition-colors hover:border-[#E02E24] hover:bg-[#FFF1F0] hover:text-[#E02E24]"
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. CAMERA / VISUAL SEARCH */}
          {activeModal === 'camera' && (
            <div className="space-y-4">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#FAFAFA] px-4 py-7 text-center transition-colors hover:border-[#E02E24] hover:bg-[#FFF5F5]"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFE8E6] text-[#E02E24]">
                  <Upload className="h-5 w-5" />
                </span>
                <p className="text-sm font-semibold text-[#111113]">
                  Upload or snap a product photo
                </p>
                <p className="text-xs text-[#71717A]">
                  Pick any image to find matching items in ShopNexa GH
                </p>
              </button>

              {uploadedPhotoUrl && (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 rounded-xl border border-[#E4E4E7] bg-white p-2.5">
                    <img
                      src={uploadedPhotoUrl}
                      alt="Uploaded search reference"
                      className="h-14 w-14 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#111113]">
                        {uploadedPhotoName}
                      </p>
                      <p className="text-[11px] text-[#71717A]">
                        Showing {photoMatches.length} similar items
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {photoMatches.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectProduct(item);
                        }}
                        className="cursor-pointer rounded-xl border border-[#EBEBEF] p-1.5 text-left hover:border-[#E02E24]"
                      >
                        <div className="aspect-square overflow-hidden rounded-lg bg-[#F5F5F7]">
                          <ResilientImage
                            src={item.image}
                            alt={item.imageAlt}
                            label={item.name}
                            className={item.imageClassName}
                          />
                        </div>
                        <p className="mt-1 truncate text-[11px] font-medium text-[#111113]">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-bold text-[#E02E24] tabular-nums">
                          {formatGHS(getGroupPriceGhs(item.priceGhs))}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-[#71717A]">
                  Popular visual searches
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[
                    'frontal human hair',
                    'sneakers',
                    'hoodie',
                    'dress',
                    'phone',
                    'bag',
                    'watch',
                    'rice',
                  ].map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        onSearchWithQuery(term);
                        onClose();
                      }}
                      className="cursor-pointer rounded-full bg-[#F4F4F5] px-3 py-1.5 text-xs font-medium text-[#27272A] hover:bg-[#FFE8E6] hover:text-[#E02E24]"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 6. LIVE STREAMS */}
          {activeModal === 'streams' && currentChannel && featuredStreamItem && (
            <div className="space-y-4">
              {/* Channel switcher */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {streamChannels.map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveChannelIdx(idx)}
                    className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      idx === activeChannelIdx
                        ? 'bg-[#E02E24] text-white'
                        : 'bg-[#F4F4F5] text-[#3F3F46] hover:bg-[#E4E4E7]'
                    }`}
                  >
                    {ch.host}
                  </button>
                ))}
              </div>

              {/* Live Stage Card */}
              <div className="relative overflow-hidden rounded-2xl bg-[#111113]">
                <div className="aspect-[16/10] w-full sm:aspect-[16/9]">
                  <ResilientImage
                    src={featuredStreamItem.image}
                    alt={featuredStreamItem.imageAlt}
                    label={featuredStreamItem.name}
                    className="opacity-90"
                  />
                </div>
                <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/65 to-transparent p-3 text-white">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#E02E24] px-1.5 py-0.5 text-[10px] font-bold">
                      LIVE
                    </span>
                    <span className="text-xs font-semibold">{currentChannel.host}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] tabular-nums">
                    <Eye className="h-3 w-3" />
                    {currentChannel.viewers} watching
                  </span>
                </div>

                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3.5 text-white">
                  <div className="min-w-0">
                    <p className="text-[11px] text-white/80">{currentChannel.title}</p>
                    <p className="truncate text-sm font-bold">
                      {featuredStreamItem.name}
                    </p>
                    <p className="text-xs font-bold text-[#FFD2CF] tabular-nums">
                      Live Group Deal:{' '}
                      {formatGHS(getGroupPriceGhs(featuredStreamItem.priceGhs))}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStreamLikes((l) => l + 1)}
                      className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full bg-white/15 px-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-[#E02E24]"
                    >
                      <Heart className="h-3.5 w-3.5 fill-current" />
                      <span className="tabular-nums">{streamLikes}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickAdd(featuredStreamItem, 'group')}
                      className="h-9 cursor-pointer rounded-full bg-[#E02E24] px-4 text-xs font-bold text-white hover:bg-[#C42219]"
                    >
                      Buy Now
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Comments */}
              <div className="rounded-xl border border-[#EBEBEF] bg-[#FAFAFA] p-3">
                <div className="max-h-24 space-y-1.5 overflow-y-auto text-xs">
                  {streamComments.map((c) => (
                    <p key={c.id} className="text-[#3F3F46]">
                      <span className="font-semibold text-[#111113]">{c.user}:</span>{' '}
                      {c.text}
                    </p>
                  ))}
                </div>
                <form onSubmit={handleSendStreamComment} className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={streamCommentInput}
                    onChange={(e) => setStreamCommentInput(e.target.value)}
                    placeholder="Ask the host about sizes or delivery..."
                    className="h-9 flex-1 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs focus:border-[#E02E24] focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Send comment"
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-[#E02E24] text-white hover:bg-[#C42219]"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>

              {/* Pinned products in stream */}
              <div>
                <p className="text-xs font-semibold text-[#71717A]">
                  Pinned in this stream
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {currentChannel.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(item);
                      }}
                      className="cursor-pointer rounded-xl border border-[#EBEBEF] bg-white p-1.5 text-left hover:border-[#E02E24]"
                    >
                      <div className="aspect-square overflow-hidden rounded-lg bg-[#F5F5F7]">
                        <ResilientImage
                          src={item.image}
                          alt={item.imageAlt}
                          label={item.name}
                          className={item.imageClassName}
                        />
                      </div>
                      <p className="mt-1 truncate text-[11px] font-medium text-[#111113]">
                        {item.name}
                      </p>
                      <p className="text-xs font-bold text-[#E02E24] tabular-nums">
                        {formatGHS(getGroupPriceGhs(item.priceGhs))}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
