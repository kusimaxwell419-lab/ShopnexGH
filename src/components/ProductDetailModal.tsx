import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  Truck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { getProductExpressFeeGhs } from '../data/catalog';
import { Product } from '../types/store';
import { formatGHS } from '../utils/format';
import {
  getBestDiscountPct,
  getGroupPriceGhs,
  getGroupSavingsGhs,
  getOpenTeamCity,
  getSoldSummary,
  GROUP_BUY_DISCOUNT_PCT,
} from '../utils/groupBuy';
import { ResilientImage } from './ResilientImage';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToBag: (
    product: Product,
    variant: string,
    quantity: number,
    mode?: 'solo' | 'group',
  ) => void;
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
  onChatReview?: (product: Product) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToBag,
  isWishlisted = false,
  onToggleWishlist,
  onChatReview,
}: ProductDetailModalProps) {
  const [selectedVariant, setSelectedVariant] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [addedMode, setAddedMode] = useState<'solo' | 'group' | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const gallery = useMemo(() => {
    if (!product) return [];
    const list: string[] = [];
    if (product.image) list.push(product.image);
    if (Array.isArray(product.images)) {
      for (const src of product.images) {
        if (src && !list.includes(src)) list.push(src);
      }
    }
    return list;
  }, [product]);

  useEffect(() => {
    if (product) {
      setSelectedVariant(product.variants[0] ?? 'Standard');
      setQuantity(1);
      setAddedMode(null);
      setActiveImageIdx(0);
      setCopiedInvite(false);
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (gallery.length > 1 && e.key === 'ArrowRight') {
        setActiveImageIdx((i) => (i + 1) % gallery.length);
      }
      if (gallery.length > 1 && e.key === 'ArrowLeft') {
        setActiveImageIdx((i) => (i - 1 + gallery.length) % gallery.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose, gallery.length]);

  if (!product) return null;

  const activeImage = gallery[activeImageIdx] ?? product.image;
  const groupPrice = getGroupPriceGhs(product.priceGhs);
  const savings = getGroupSavingsGhs(product.priceGhs);
  const discountPct = getBestDiscountPct(product);
  const soldLabel = getSoldSummary(product);
  const teamCity = getOpenTeamCity(product.id);

  const handleAdd = (mode: 'solo' | 'group') => {
    onAddToBag(product, selectedVariant, quantity, mode);
    setAddedMode(mode);
    window.setTimeout(() => {
      setAddedMode(null);
      onClose();
    }, 320);
  };

  const shareText = `Join my 2-person Group Buy on ShopNexa GH for ${product.name} at ${formatGHS(groupPrice)} (${GROUP_BUY_DISCOUNT_PCT}% off!): ${
    typeof window !== 'undefined' ? window.location.href : ''
  }`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      setCopiedInvite(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/95 text-[#111113] shadow-sm transition-colors hover:bg-[#F5F5F7]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
          {/* Left: Product Gallery */}
          <div className="flex flex-col bg-[#F5F5F7] lg:col-span-6">
            <div className="relative aspect-[4/3] w-full flex-1 overflow-hidden lg:min-h-[400px]">
              <ResilientImage
                src={activeImage}
                alt={`${product.imageAlt}${gallery.length > 1 ? ` — photo ${activeImageIdx + 1} of ${gallery.length}` : ''}`}
                label={product.name}
                className={product.imageClassName ?? ''}
              />

              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveImageIdx(
                        (i) => (i - 1 + gallery.length) % gallery.length,
                      )
                    }
                    aria-label="Previous product photo"
                    className="absolute top-1/2 left-3 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#111113] shadow-sm transition-colors hover:bg-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveImageIdx((i) => (i + 1) % gallery.length)
                    }
                    aria-label="Next product photo"
                    className="absolute top-1/2 right-3 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#111113] shadow-sm transition-colors hover:bg-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="absolute right-3 bottom-3 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white">
                    {activeImageIdx + 1} / {gallery.length}
                  </span>
                </>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto border-t border-[#E4E4E7] bg-white p-3">
                {gallery.map((src, idx) => (
                  <button
                    key={`${src.slice(0, 48)}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    aria-pressed={idx === activeImageIdx}
                    className={`h-14 w-16 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-colors ${
                      idx === activeImageIdx
                        ? 'border-[#E02E24]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={src}
                      alt={`${product.name} thumbnail ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Contiguous Pinduoduo-Style Purchase Module */}
          <div className="flex flex-col justify-between p-5 sm:p-7 lg:col-span-6">
            <div>
              {/* Price banner bar */}
              <div className="rounded-xl bg-[#E02E24] px-4 py-3 text-white">
                <div className="flex items-baseline justify-between gap-3 tabular-nums">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-display text-2xl font-bold sm:text-3xl">
                      {formatGHS(groupPrice)}
                    </span>
                    <span className="text-xs text-white/80 line-through">
                      {formatGHS(product.compareAtGhs ?? product.priceGhs)}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-white/95 whitespace-nowrap">
                    Save {formatGHS(savings)} (-{discountPct}%)
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-white/90">
                  2-Person Group Buy price · Solo price {formatGHS(product.priceGhs)}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#52525B] tabular-nums">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {product.rating.toFixed(1)}★ ({product.reviewCount})
                </span>
                <span aria-hidden="true">·</span>
                <span>{soldLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#E02E24]">
                  {product.inStockCount} in stock
                </span>
              </div>

              <h2
                id="pdp-title"
                className="font-display mt-1.5 text-xl font-semibold tracking-tight text-[#111113] text-balance sm:text-2xl"
              >
                {product.name}
              </h2>

              <p className="mt-2.5 text-sm leading-relaxed text-[#3F3F46]">
                {product.description}
              </p>

              {/* Open 2-Person Team Box */}
              <div className="mt-4 flex flex-col justify-between gap-2.5 rounded-xl border border-[#FDE2E1] bg-[#FFF8F7] px-3.5 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#111113]">
                    <Users className="h-3.5 w-3.5 text-[#E02E24]" aria-hidden="true" />
                    <span>Open team from {teamCity} · 1 spot left</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#52525B]">
                    Join now or invite a friend to lock {GROUP_BUY_DISCOUNT_PCT}% off instantly.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 text-[11px] font-medium text-[#111113] hover:border-[#E02E24] hover:text-[#E02E24]"
                  >
                    <Share2 className="h-3 w-3" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="inline-flex h-8 cursor-pointer items-center rounded-md border border-[#E4E4E7] bg-white px-2.5 text-[11px] font-medium text-[#111113] hover:border-[#E02E24] hover:text-[#E02E24]"
                  >
                    {copiedInvite ? 'Copied!' : 'Copy link'}
                  </button>
                </div>
              </div>

              {/* Variant / Size selector */}
              <div className="mt-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#111113]">
                  <span>{product.variantLabel}</span>
                  <span className="font-semibold text-[#E02E24]">
                    {selectedVariant}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {product.variants.map((variant) => {
                    const active = variant === selectedVariant;
                    return (
                      <button
                        key={variant}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-[#E02E24] bg-[#FFF1F0] font-semibold text-[#E02E24]'
                            : 'border-[#E4E4E7] bg-white text-[#111113] hover:border-[#111113]'
                        }`}
                      >
                        {variant}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity stepper */}
              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs font-medium text-[#111113]">Quantity</span>
                <div className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E7] bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-full w-9 cursor-pointer items-center justify-center text-[#111113] transition-colors hover:bg-[#F5F5F7]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center text-xs font-semibold tabular-nums text-[#111113]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => Math.min(product.inStockCount, q + 1))
                    }
                    aria-label="Increase quantity"
                    className="flex h-full w-9 cursor-pointer items-center justify-center text-[#111113] transition-colors hover:bg-[#F5F5F7]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Signature Pinduoduo Split Dual-Action Buy Bar */}
              <div className="mt-5 grid grid-cols-2 overflow-hidden rounded-xl border border-[#E02E24]">
                <button
                  type="button"
                  onClick={() => handleAdd('solo')}
                  className="flex h-13 cursor-pointer flex-col items-center justify-center bg-[#FFF1F0] px-3 text-[#C42219] transition-colors hover:bg-[#FFE4E1] tabular-nums"
                >
                  {addedMode === 'solo' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                      <Check className="h-4 w-4" /> Added Solo
                    </span>
                  ) : (
                    <>
                      <span className="text-sm font-bold leading-tight">
                        {formatGHS(product.priceGhs * quantity)}
                      </span>
                      <span className="text-[11px] font-medium">Buy Solo</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleAdd('group')}
                  className="flex h-13 cursor-pointer flex-col items-center justify-center bg-[#E02E24] px-3 text-white transition-colors hover:bg-[#C42219] tabular-nums"
                >
                  {addedMode === 'group' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                      <Check className="h-4 w-4" /> Joined Deal
                    </span>
                  ) : (
                    <>
                      <span className="text-sm font-bold leading-tight">
                        {formatGHS(groupPrice * quantity)}
                      </span>
                      <span className="text-[11px] font-semibold">
                        Start Group Buy (-{GROUP_BUY_DISCOUNT_PCT}%)
                      </span>
                    </>
                  )}
                </button>
              </div>

              {(onToggleWishlist || onChatReview) && (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {onToggleWishlist && (
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product.id)}
                      className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                        isWishlisted
                          ? 'border-[#E02E24] bg-[#FFF1F0] text-[#E02E24]'
                          : 'border-[#E4E4E7] bg-white text-[#3F3F46] hover:bg-[#F5F5F7]'
                      }`}
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${isWishlisted ? 'fill-[#E02E24]' : ''}`}
                      />
                      <span>{isWishlisted ? 'Saved in Wishlist' : 'Save to Wishlist'}</span>
                    </button>
                  )}
                  {onChatReview && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onChatReview(product);
                      }}
                      className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-medium text-[#111113] transition-colors hover:border-[#E02E24]/40 hover:bg-[#FFF1F0] hover:text-[#E02E24]"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#E02E24]" />
                      <span>Chat / Send Review</span>
                    </button>
                  )}
                </div>
              )}

              {/* Highlights */}
              {product.highlights.length > 0 && (
                <ul className="mt-5 space-y-1.5 border-t border-[#E4E4E7] pt-4 text-xs leading-relaxed text-[#3F3F46]">
                  {product.highlights.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#E02E24]"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Delivery & warranty footnote */}
            <div className="mt-5 space-y-1.5 border-t border-[#E4E4E7] pt-3.5 text-xs text-[#52525B]">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 shrink-0 text-[#E02E24]" aria-hidden="true" />
                <span>Same-day Accra delivery · 1–3 days nationwide to Tamale</span>
              </div>
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span>
                  Express priority delivery:{' '}
                  <strong className="font-semibold tabular-nums text-[#111113]">
                    +{formatGHS(getProductExpressFeeGhs(product))}/item
                  </strong>{' '}
                  (choose in Bag / Checkout)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 shrink-0 text-[#E02E24]" aria-hidden="true" />
                <span>
                  Pay Small Small:{' '}
                  <strong className="font-semibold tabular-nums text-[#111113]">
                    From {formatGHS(Math.round(groupPrice * quantity * 0.3 * 100) / 100)} down (30%)
                  </strong>{' '}
                  · National ID + Face verified
                </span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#E02E24]" aria-hidden="true" />
                <span>
                  {product.warrantyNote} · SKU {product.sku}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
