import { useState } from 'react';
import { User } from 'firebase/auth';
import {
  ChevronRight,
  Clock,
  Footprints,
  Gift,
  Headphones,
  Heart,
  MapPin,
  RotateCcw,
  Settings,
  Share2,
  ShieldPlus,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Ticket,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { CATEGORIES, DELIVERY_REGIONS, SHOP_LOGO_URL } from '../data/catalog';
import { signInWithGoogle, signOutUser } from '../firebase';
import { Category, Order, PageView, Product, StoreSettings } from '../types/store';
import { buildWhatsAppUrl } from '../utils/exportData';
import { formatGHS } from '../utils/format';
import { GROUP_BUY_DISCOUNT_PCT } from '../utils/groupBuy';
import { CustomerProfile } from './AccountModal';
import { ProductCard } from './ProductCard';

interface AccountViewProps {
  user: User | null;
  isAdmin: boolean;
  profile: CustomerProfile | null;
  orders: Order[];
  products: Product[];
  bagCount: number;
  wishlistIds: string[];
  recentIds: string[];
  followedCategories: Category[];
  settings: StoreSettings;
  onToggleWishlist: (productId: string) => void;
  onToggleFollowCategory: (cat: Category) => void;
  onNavigate: (page: PageView, sectionId?: string) => void;
  onOpenBag: () => void;
  onOpenAccountModal: () => void;
  onOpenProduct: (product: Product) => void;
  onQuickAdd: (product: Product, mode?: 'solo' | 'group') => void;
  onSelectDealShortcut: (mode: 'under_300' | 'top_savings') => void;
  onNotify: (msg: string) => void;
}

type SheetKey =
  | null
  | 'saver'
  | 'wallet'
  | 'coupons'
  | 'wishlist'
  | 'following'
  | 'history'
  | 'delivery'
  | 'support'
  | 'settings';

function maskPhoneOrEmail(user: User | null, profile: CustomerProfile | null): string {
  const phone = profile?.phone?.trim();
  if (phone && phone.length >= 8) {
    const clean = phone.replace(/\s+/g, '');
    return `${clean.slice(0, 3)}-****${clean.slice(-4)}`;
  }
  if (user?.displayName) return user.displayName;
  if (user?.email) {
    const [local, domain] = user.email.split('@');
    if (local.length > 3) {
      return `${local.slice(0, 3)}***@${domain}`;
    }
    return user.email;
  }
  return 'Guest Shopper';
}

export function AccountView({
  user,
  isAdmin,
  profile,
  orders,
  products,
  bagCount,
  wishlistIds,
  recentIds,
  followedCategories,
  settings,
  onToggleWishlist,
  onToggleFollowCategory,
  onNavigate,
  onOpenBag,
  onOpenAccountModal,
  onOpenProduct,
  onQuickAdd,
  onSelectDealShortcut,
  onNotify,
}: AccountViewProps) {
  const [activeSheet, setActiveSheet] = useState<SheetKey>(null);

  const packingCount = orders.filter(
    (o) => o.status === 'Confirmed' || o.status === 'Preparing Shipment',
  ).length;
  const shippedCount = orders.filter((o) => o.status === 'In Transit').length;
  const deliveredCount = orders.filter((o) => o.status === 'Delivered').length;
  const totalSpentGhs = orders.reduce((sum, o) => sum + o.totalGhs, 0);

  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));
  const recentProducts = recentIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const recommended = products.slice(0, 12);

  const handleShareShop = async () => {
    const url = window.location.origin;
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Shop link copied — share with a friend for 12% off Group Buy!');
    } catch {
      onNotify(`Share ${url} with a friend for 12% off Group Buy.`);
    }
  };

  const waSupportUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    "Hello ShopNexa GH (Nex'sshop) Support, I need assistance with my order.",
  );

  return (
    <div className="mx-auto max-w-[960px] pb-24 md:pb-12">
      {/* 1. Profile Header + Saver Pass */}
      <section className="bg-white px-4 pt-6 pb-4 sm:mt-6 sm:rounded-t-2xl sm:border sm:border-b-0 sm:border-[#E4E4E7] sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="relative h-14 w-14 shrink-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Profile avatar'}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-full border border-[#E4E4E7] object-cover"
                />
              ) : (
                <img
                  src={SHOP_LOGO_URL}
                  alt="ShopNexa GH"
                  className="h-14 w-14 rounded-full border border-[#E4E4E7] bg-black object-contain"
                />
              )}
              <span
                title="Mobile verified account"
                className="absolute right-0 bottom-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-sky-500 text-white"
              >
                <Smartphone className="h-2.5 w-2.5" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-bold text-[#111113]">
                {maskPhoneOrEmail(user, profile)}
              </p>
              <p className="truncate text-xs text-[#52525B]">
                {user
                  ? user.email
                  : 'Sign in to sync orders, chat & reviews across devices'}
              </p>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onOpenAccountModal}
              className="h-9 shrink-0 cursor-pointer rounded-lg border border-[#E4E4E7] px-3 text-xs font-medium text-[#111113] hover:bg-[#F5F5F7]"
            >
              Edit Profile
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="h-9 shrink-0 cursor-pointer rounded-lg bg-[#E02E24] px-3.5 text-xs font-semibold text-white hover:bg-[#C42219]"
            >
              Sign in
            </button>
          )}
        </div>

        {/* Saver Pass blush banner */}
        <button
          type="button"
          onClick={() => setActiveSheet('saver')}
          className="mt-4 flex w-full cursor-pointer items-center justify-between rounded-xl bg-gradient-to-r from-[#FFF1F0] to-[#FFE4E1] px-4 py-3 text-left transition-opacity hover:opacity-95"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[#E02E24]">
              Saver Pass
            </span>
            <span className="text-xs text-[#991B1B]">
              · Save {GROUP_BUY_DISCOUNT_PCT}% on every 2-person Group Buy
            </span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#E02E24]" />
        </button>
      </section>

      {/* 2. My Orders strip */}
      <section className="border-t border-[#F4F4F5] bg-white px-4 py-4 sm:border-x sm:border-b sm:border-[#E4E4E7] sm:rounded-b-2xl sm:px-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#111113]">
            My orders
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-[#71717A] hover:text-[#E02E24]"
          >
            <span>All</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-5 gap-1 text-center">
          {[
            {
              label: 'To Pay',
              icon: Wallet,
              count: bagCount,
              onClick: onOpenBag,
            },
            {
              label: 'To Share',
              icon: Share2,
              count: 0,
              onClick: () => void handleShareShop(),
            },
            {
              label: 'Packing',
              icon: Clock,
              count: packingCount,
              onClick: () => onNavigate('orders'),
            },
            {
              label: 'Shipped',
              icon: Truck,
              count: shippedCount,
              onClick: () => onNavigate('orders'),
            },
            {
              label: 'Reviews',
              icon: Star,
              count: deliveredCount,
              onClick: () => onNavigate('chat'),
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.label}
                type="button"
                onClick={tile.onClick}
                className="group relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl py-2 transition-colors hover:bg-[#F5F5F7]"
              >
                <div className="relative">
                  <Icon className="h-5 w-5 text-[#52525B] transition-colors group-hover:text-[#E02E24]" />
                  {tile.count > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E02E24] px-1 text-[10px] font-bold text-white tabular-nums">
                      {tile.count}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium text-[#3F3F46]">
                  {tile.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Nexa Wallet strip */}
      <section className="mt-2.5 bg-white sm:rounded-2xl sm:border sm:border-[#E4E4E7]">
        <button
          type="button"
          onClick={() => setActiveSheet('wallet')}
          className="flex w-full cursor-pointer items-center justify-between px-4 py-4 text-left transition-colors hover:bg-[#FAFAFA] sm:rounded-2xl sm:px-6"
        >
          <span className="font-display text-base font-semibold text-[#111113]">
            Nexa Wallet
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#71717A]">
            <span>Paystack MoMo &amp; Card</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </button>
      </section>

      {/* 4. Red Icon Quick Grid */}
      <section className="mt-2.5 bg-white px-4 py-5 sm:rounded-2xl sm:border sm:border-[#E4E4E7] sm:px-6">
        <div className="grid grid-cols-5 gap-2 text-center">
          {[
            {
              label: 'Coupons',
              icon: Ticket,
              dot: true,
              count: 0,
              onClick: () => setActiveSheet('coupons'),
            },
            {
              label: 'Wishlist',
              icon: Heart,
              dot: false,
              count: wishlistProducts.length,
              onClick: () => setActiveSheet('wishlist'),
            },
            {
              label: 'Following',
              icon: ShieldPlus,
              dot: false,
              count: followedCategories.length,
              onClick: () => setActiveSheet('following'),
            },
            {
              label: 'History',
              icon: Footprints,
              dot: false,
              count: recentProducts.length,
              onClick: () => setActiveSheet('history'),
            },
            {
              label: 'Refunds',
              icon: RotateCcw,
              dot: false,
              count: 0,
              onClick: () => onNavigate('policies'),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl py-1.5 transition-colors hover:bg-[#FFF1F0]/60"
              >
                <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#E02E24] text-white">
                  <Icon className="h-5 w-5" />
                  {item.dot && (
                    <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#E02E24]" />
                  )}
                  {item.count > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-white bg-[#111113] px-1 text-[9px] font-bold text-white tabular-nums">
                      {item.count}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium text-[#3F3F46]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. Orange-Outline Utility Grid */}
      <section className="mt-2.5 bg-white px-4 py-5 sm:rounded-2xl sm:border sm:border-[#E4E4E7] sm:px-6">
        <div className="grid grid-cols-5 gap-x-2 gap-y-4 text-center">
          {[
            {
              label: 'Under 300',
              icon: ShoppingBag,
              onClick: () => onSelectDealShortcut('under_300'),
            },
            {
              label: 'Daily Cash',
              icon: Gift,
              onClick: () => onSelectDealShortcut('top_savings'),
            },
            {
              label: 'Delivery',
              icon: Truck,
              onClick: () => setActiveSheet('delivery'),
            },
            {
              label: 'Addresses',
              icon: MapPin,
              onClick: onOpenAccountModal,
            },
            {
              label: 'Customer Service',
              icon: Headphones,
              onClick: () => onNavigate('chat'),
            },
            {
              label: 'Settings',
              icon: Settings,
              onClick: () => setActiveSheet('settings'),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl py-1.5 transition-colors hover:bg-orange-50/70"
              >
                <Icon className="h-6 w-6 text-[#F97316]" strokeWidth={1.75} />
                <span className="text-[11px] leading-tight font-medium text-[#3F3F46]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. Recommended for You Discovery Feed */}
      <section className="mt-4 px-3 sm:px-0">
        <div className="mb-3 flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[#E02E24]" />
            <h2 className="font-display text-sm font-bold text-[#111113]">
              Recommended for You
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop', 'catalog')}
            className="cursor-pointer text-xs font-medium text-[#E02E24] hover:underline"
          >
            Browse all
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {recommended.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onSelect={onOpenProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </section>

      {/* Interactive Modal Sheet for Profile Tiles */}
      {activeSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
              <h3 className="font-display text-base font-bold text-[#111113]">
                {activeSheet === 'saver' && 'ShopNexa Saver Pass'}
                {activeSheet === 'wallet' && 'Nexa Wallet · Paystack Ghana'}
                {activeSheet === 'coupons' && 'Your Active Deals & Coupons'}
                {activeSheet === 'wishlist' && `Wishlist (${wishlistProducts.length})`}
                {activeSheet === 'following' && 'Followed Categories'}
                {activeSheet === 'history' && `Recently Viewed (${recentProducts.length})`}
                {activeSheet === 'delivery' && 'Nationwide Ghana Delivery Rates'}
                {activeSheet === 'support' && 'Customer Service'}
                {activeSheet === 'settings' && 'Account Settings'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                aria-label="Close"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg hover:bg-[#F5F5F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-[#3F3F46]">
              {activeSheet === 'saver' && (
                <>
                  <div className="rounded-xl bg-[#FFF1F0] p-4 text-[#991B1B]">
                    <p className="font-semibold text-[#E02E24]">
                      Active on every item — no monthly fee
                    </p>
                    <p className="mt-1 text-xs">
                      Start or join any 2-person Group Buy to unlock{' '}
                      <strong>{GROUP_BUY_DISCOUNT_PCT}% off</strong> instantly at checkout.
                    </p>
                  </div>
                  <ul className="space-y-2 text-xs text-[#52525B]">
                    <li>• Automatic {GROUP_BUY_DISCOUNT_PCT}% Group Buy discount on all categories</li>
                    <li>
                      • Free delivery on orders from{' '}
                      {formatGHS(settings.freeDeliveryThresholdGhs)}
                    </li>
                    <li>• 7-day easy size exchange on sneakers &amp; fashion</li>
                    <li>• Direct WhatsApp &amp; in-app Admin Chat support</li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onNavigate('shop', 'catalog');
                    }}
                    className="h-10 w-full cursor-pointer rounded-lg bg-[#E02E24] text-xs font-semibold text-white hover:bg-[#C42219]"
                  >
                    Shop Group Deals
                  </button>
                </>
              )}

              {activeSheet === 'wallet' && (
                <>
                  <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
                    <p className="text-xs text-[#52525B]">Total order value tracked</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111113]">
                      {formatGHS(totalSpentGhs)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#71717A]">
                      {orders.length} order{orders.length === 1 ? '' : 's'} · Payments processed safely in GH₵ via Paystack Ghana.
                    </p>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <p className="font-semibold text-[#111113]">Supported payment methods</p>
                    <p className="text-[#52525B]">
                      MTN Mobile Money · Telecel Cash · AirtelTigo Money · Visa / Mastercard · Ghana Bank Transfer
                    </p>
                  </div>
                </>
              )}

              {activeSheet === 'coupons' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between rounded-xl border border-[#E02E24]/30 bg-[#FFF1F0] p-3.5">
                    <div>
                      <p className="font-display text-sm font-bold text-[#E02E24]">
                        {GROUP_BUY_DISCOUNT_PCT}% OFF Group Buy
                      </p>
                      <p className="text-xs text-[#52525B]">
                        Auto-applied when you tap Join Deal / Start Group Buy
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSheet(null);
                        onNavigate('shop', 'catalog');
                      }}
                      className="h-8 cursor-pointer rounded-md bg-[#E02E24] px-3 text-xs font-semibold text-white"
                    >
                      Use
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3.5">
                    <div>
                      <p className="font-display text-sm font-bold text-[#111113]">
                        Free Ghana Delivery
                      </p>
                      <p className="text-xs text-[#52525B]">
                        Orders {formatGHS(settings.freeDeliveryThresholdGhs)}+ qualify automatically
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700">Active</span>
                  </div>
                </div>
              )}

              {activeSheet === 'wishlist' && (
                wishlistProducts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#71717A]">
                    No saved items yet. Tap the heart icon on any product detail view to save it here.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E4E4E7]">
                    {wishlistProducts.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSheet(null);
                            onOpenProduct(p);
                          }}
                          className="flex min-w-0 cursor-pointer items-center gap-3 text-left"
                        >
                          <img
                            src={p.image}
                            alt={p.imageAlt}
                            className="h-12 w-14 shrink-0 rounded-md object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111113]">
                              {p.name}
                            </p>
                            <p className="text-xs font-bold tabular-nums text-[#E02E24]">
                              {formatGHS(p.priceGhs)}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWishlist(p.id)}
                          className="h-7 cursor-pointer rounded border border-[#E4E4E7] px-2 text-[11px] text-[#52525B] hover:bg-[#F5F5F7]"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              )}

              {activeSheet === 'following' && (
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => {
                    const active = followedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => onToggleFollowCategory(cat)}
                        className={`h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#E02E24] bg-[#FFF1F0] text-[#E02E24]'
                            : 'border-[#E4E4E7] bg-white text-[#3F3F46] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        {active ? `✓ ${cat}` : `+ ${cat}`}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeSheet === 'history' && (
                recentProducts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#71717A]">
                    Items you view while browsing will show up here automatically.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E4E4E7]">
                    {recentProducts.map((p) => (
                      <li key={p.id} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSheet(null);
                            onOpenProduct(p);
                          }}
                          className="flex w-full cursor-pointer items-center gap-3 text-left"
                        >
                          <img
                            src={p.image}
                            alt={p.imageAlt}
                            className="h-12 w-14 shrink-0 rounded-md object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-[#111113]">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-[#52525B]">{p.category}</p>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-[#E02E24]">
                            {formatGHS(p.priceGhs)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              )}

              {activeSheet === 'delivery' && (
                <ul className="divide-y divide-[#E4E4E7] text-xs">
                  {DELIVERY_REGIONS.map((r) => (
                    <li key={r.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div>
                        <p className="font-semibold text-[#111113]">{r.name}</p>
                        <p className="text-[#52525B]">{r.eta}</p>
                      </div>
                      <span className="font-bold tabular-nums text-[#111113]">
                        {formatGHS(r.feeGhs)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {activeSheet === 'settings' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onOpenAccountModal();
                    }}
                    className="flex h-10 w-full cursor-pointer items-center justify-between rounded-lg border border-[#E4E4E7] px-3 text-xs font-medium text-[#111113] hover:bg-[#F5F5F7]"
                  >
                    <span>Delivery Address &amp; Contact</span>
                    <ChevronRight className="h-4 w-4 text-[#71717A]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onNavigate('policies');
                    }}
                    className="flex h-10 w-full cursor-pointer items-center justify-between rounded-lg border border-[#E4E4E7] px-3 text-xs font-medium text-[#111113] hover:bg-[#F5F5F7]"
                  >
                    <span>Refunds, Privacy &amp; Delivery Policy</span>
                    <ChevronRight className="h-4 w-4 text-[#71717A]" />
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSheet(null);
                        onNavigate('admin');
                      }}
                      className="flex h-10 w-full cursor-pointer items-center justify-between rounded-lg border border-[#E02E24]/30 bg-[#FFF1F0] px-3 text-xs font-semibold text-[#E02E24]"
                    >
                      <span>Open Store Admin Dashboard</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                  {waSupportUrl && (
                    <a
                      href={waSupportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-10 w-full items-center justify-between rounded-lg border border-[#E4E4E7] px-3 text-xs font-medium text-[#111113] hover:bg-[#F5F5F7]"
                    >
                      <span>WhatsApp Help ({settings.whatsappNumber})</span>
                      <ChevronRight className="h-4 w-4 text-[#71717A]" />
                    </a>
                  )}
                  {user && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSheet(null);
                        void signOutUser();
                      }}
                      className="mt-2 h-10 w-full cursor-pointer rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Sign out
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
