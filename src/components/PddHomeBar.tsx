import { useEffect, useState } from 'react';
import {
  AlarmClock,
  Camera,
  Flame,
  Gift,
  Percent,
  Search,
  Smartphone,
  Sparkles,
  Trees,
  X,
} from 'lucide-react';
import { Category, Product } from '../types/store';
import { formatGHS } from '../utils/format';
import { getBestDiscountPct, getGroupPriceGhs } from '../utils/groupBuy';
import { ResilientImage } from './ResilientImage';

export interface PddCategoryTab {
  id: string;
  label: string;
  categories?: Category[];
  keywords?: string[];
  globalOnly?: boolean;
}

export const PDD_CATEGORY_TABS: PddCategoryTab[] = [
  { id: 'all', label: 'All' },
  {
    id: 'mens-clothing',
    label: "Men's Clothing",
    categories: ['Men', 'Classic Men', 'Clothes'],
  },
  {
    id: 'shoes-bags',
    label: 'Shoes & Bags',
    categories: ['Sneakers'],
    keywords: ['bag', 'backpack', 'tote', 'crossbody', 'wallet', 'slide', 'sandal', 'shoe', 'sneaker', 'boot', 'loafer'],
  },
  {
    id: 'womens-clothing',
    label: "Women's Clothing",
    categories: ['Ladies', 'Clothes'],
  },
  {
    id: 'wigs-hair',
    label: 'Wigs & Hair',
    categories: ['Wigs'],
    keywords: ['hair', 'wig', 'frontal', 'lace', 'braid'],
  },
  {
    id: 'accessories',
    label: 'Accessories',
    categories: ['Accessories'],
  },
  {
    id: 'beauty',
    label: 'Beauty',
    categories: ['Pomade & Beauty', 'Wigs'],
    keywords: ['serum', 'cream', 'pomade', 'lotion', 'perfume', 'lip', 'makeup', 'beauty', 'oil', 'brush'],
  },
  {
    id: 'underwear',
    label: 'Underwear',
    categories: ['Clothes', 'Ladies', 'Men'],
    keywords: ['boxer', 'brief', 'bra', 'lounge', 'sock', 'vest', 'tee', 'cotton', 'short'],
  },
  {
    id: 'home-improvement',
    label: 'Home Improvement',
    categories: ['Daily Use'],
    keywords: ['lamp', 'light', 'tool', 'hook', 'shelf', 'organizer', 'rack', 'home', 'storage'],
  },
  {
    id: 'food-grocery',
    label: 'Food & Grocery',
    categories: ['Foodstuff'],
  },
  {
    id: 'home-textiles',
    label: 'Home Textiles',
    categories: ['Daily Use'],
    keywords: ['bed', 'sheet', 'towel', 'pillow', 'curtain', 'blanket', 'mat', 'cloth'],
  },
  {
    id: 'car-accessories',
    label: 'Car Accessories',
    categories: ['Accessories', 'Electronics'],
    keywords: ['car', 'holder', 'charger', 'cable', 'mount', 'vacuum', 'led'],
  },
  {
    id: 'mom-baby',
    label: 'Mom & Baby',
    categories: ['Kids & Boys'],
    keywords: ['kid', 'boy', 'girl', 'baby', 'child', 'school', 'family'],
  },
  {
    id: 'furniture',
    label: 'Furniture',
    categories: ['Daily Use'],
    keywords: ['chair', 'table', 'desk', 'rack', 'stand', 'shelf', 'stool', 'storage'],
  },
  {
    id: 'medicine',
    label: 'Medicine',
    categories: ['Pomade & Beauty', 'Daily Use'],
    keywords: ['balm', 'herbal', 'care', 'oil', 'first aid', 'vitamin', 'soap', 'health', 'wash'],
  },
  {
    id: 'home-appliances',
    label: 'Home Appliances',
    categories: ['Electronics', 'Daily Use'],
    keywords: ['blender', 'kettle', 'fan', 'iron', 'cooker', 'fryer', 'humidifier', 'appliance', 'kitchen'],
  },
  {
    id: 'computers',
    label: 'Computers',
    categories: ['Electronics', 'Phones'],
    keywords: ['laptop', 'mouse', 'keyboard', 'tablet', 'usb', 'hub', 'stand', 'ssd', 'monitor'],
  },
  {
    id: 'entertainment',
    label: 'Entertainment',
    categories: ['Electronics', 'Phones'],
    keywords: ['speaker', 'earbud', 'headphone', 'game', 'projector', 'audio', 'watch', 'bluetooth', 'camera'],
  },
  {
    id: 'global',
    label: 'Global',
    globalOnly: true,
  },
  {
    id: 'special-food',
    label: 'Special Food',
    categories: ['Foodstuff'],
    keywords: ['oil', 'rice', 'spice', 'honey', 'cocoa', 'gari', 'shito', 'pepper', 'snack', 'drink'],
  },
];

export type PddModalType =
  | null
  | 'flash'
  | 'topup'
  | 'fruit'
  | 'more'
  | 'camera'
  | 'streams';

const SEARCH_PLACEHOLDERS = [
  'frontal human hair',
  'high-top basketball sneakers',
  'vintage hoodie & cargo shorts',
  'smartwatch & wireless earbuds',
  'rice, cooking oil & groceries',
];

interface PddHomeBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onOpenModal: (modal: Exclude<PddModalType, null>) => void;
  onActivateBudgetDeals: () => void;
  budgetDealsActive: boolean;
  megaSaveProducts: Product[];
  onSelectProduct: (product: Product) => void;
  onViewAllMegaSave: () => void;
}

export function matchesPddTab(product: Product, tab: PddCategoryTab): boolean {
  if (tab.id === 'all') return true;
  if (tab.globalOnly) {
    return product.id.startsWith('snx-pdd-') || product.featured;
  }
  const hay = `${product.name} ${product.shortSpec} ${product.description}`.toLowerCase();
  if (tab.keywords && tab.keywords.some((kw) => hay.includes(kw))) {
    return true;
  }
  if (tab.categories && tab.categories.includes(product.category)) {
    return true;
  }
  return false;
}

export function PddHomeBar({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  activeTabId,
  onSelectTab,
  onOpenModal,
  onActivateBudgetDeals,
  budgetDealsActive,
  megaSaveProducts,
  onSelectProduct,
  onViewAllMegaSave,
}: PddHomeBarProps) {
  const [placeholderIdx, setPlaceholderIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPlaceholderIdx((prev) => (prev + 1) % SEARCH_PLACEHOLDERS.length);
    }, 4000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="bg-[#F5F5F7]">
      {/* White Top Search + Category Tabs + 5-Shortcut Icon Row */}
      <section className="border-b border-[#EBEBEF] bg-white">
        <div className="mx-auto max-w-[1320px] px-3 pt-2.5 sm:px-6 lg:px-8">
          {/* Pinduoduo-style Gray Pill Search Bar with Camera Button */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit();
            }}
            className="flex h-10 items-center gap-2 rounded-xl bg-[#EFEFF1] px-3 ring-1 ring-transparent transition-all focus-within:bg-white focus-within:ring-[#E02E24] sm:h-11 sm:px-4"
          >
            <Search
              className="h-4 w-4 shrink-0 text-[#8E8E93]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={SEARCH_PLACEHOLDERS[placeholderIdx]}
              aria-label="Search products"
              className="h-full w-full bg-transparent text-sm text-[#111113] placeholder:text-[#8E8E93] focus:outline-none"
            />
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#D4D4D8] text-[#111113] hover:bg-[#A1A1AA]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenModal('camera')}
              title="Search by photo"
              aria-label="Search by photo"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#52525B] transition-colors hover:bg-black/5 hover:text-[#E02E24]"
            >
              <Camera className="h-5 w-5" />
            </button>
          </form>

          {/* Horizontal Scrollable Category Tabs (exact Pinduoduo underline indicator) */}
          <div
            role="tablist"
            aria-label="Marketplace categories"
            className="mt-2 flex items-center gap-5 overflow-x-auto border-b border-[#F4F4F5] pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-6"
          >
            {PDD_CATEGORY_TABS.map((tab) => {
              const isActive = activeTabId === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(tab.id)}
                  className={`relative shrink-0 cursor-pointer pt-1.5 pb-2.5 text-[14px] whitespace-nowrap transition-colors sm:text-[15px] ${
                    isActive
                      ? 'font-bold text-[#E02E24]'
                      : 'font-medium text-[#18181B] hover:text-[#E02E24]'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 left-0 h-[2.5px] rounded-full bg-[#E02E24]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* 5-Column Feature Shortcut Row: Flash Sale | Top up | Grow Fruit | ₵9.9 Deals | More */}
          <div className="grid grid-cols-5 gap-1 py-3.5 sm:gap-4 sm:py-4">
            {/* 1. Flash Sale */}
            <button
              type="button"
              onClick={() => onOpenModal('flash')}
              className="group flex cursor-pointer flex-col items-center gap-1.5 text-center"
            >
              <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FF4D3D] text-white shadow-sm transition-transform duration-150 group-hover:scale-105 sm:h-12 sm:w-12">
                <AlarmClock className="h-6 w-6" strokeWidth={2.2} />
                <span className="absolute -top-1.5 -right-2 rounded-full bg-[#E02E24] px-1.5 py-0.5 text-[8px] font-extrabold tracking-tight text-white ring-2 ring-white">
                  HOT
                </span>
              </div>
              <span className="text-[11px] font-medium text-[#3F3F46] group-hover:text-[#E02E24] sm:text-xs">
                Flash Sale
              </span>
            </button>

            {/* 2. Top up */}
            <button
              type="button"
              onClick={() => onOpenModal('topup')}
              className="group flex cursor-pointer flex-col items-center gap-1.5 text-center"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1A8CFF] text-white shadow-sm transition-transform duration-150 group-hover:scale-105 sm:h-12 sm:w-12">
                <Smartphone className="h-6 w-6" strokeWidth={2.2} />
              </div>
              <span className="text-[11px] font-medium text-[#3F3F46] group-hover:text-[#1A8CFF] sm:text-xs">
                Top up
              </span>
            </button>

            {/* 3. Grow Fruit */}
            <button
              type="button"
              onClick={() => onOpenModal('fruit')}
              className="group flex cursor-pointer flex-col items-center gap-1.5 text-center"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#22C55E] text-white shadow-sm transition-transform duration-150 group-hover:scale-105 sm:h-12 sm:w-12">
                <Trees className="h-6 w-6" strokeWidth={2.2} />
              </div>
              <span className="text-[11px] font-medium text-[#3F3F46] group-hover:text-[#16A34A] sm:text-xs">
                Grow Fruit
              </span>
            </button>

            {/* 4. ₵9.9 Deals (Budget Steals) */}
            <button
              type="button"
              onClick={onActivateBudgetDeals}
              className="group flex cursor-pointer flex-col items-center gap-1.5 text-center"
            >
              <div
                className={`flex h-11 w-12 flex-col items-center justify-center rounded-2xl border transition-transform duration-150 group-hover:scale-105 sm:h-12 sm:w-14 ${
                  budgetDealsActive
                    ? 'border-[#E02E24] bg-[#FFF1F0] ring-2 ring-[#E02E24]/25'
                    : 'border-[#FFD5D2] bg-[#FFF5F5]'
                }`}
              >
                <span className="text-[11px] font-extrabold leading-none text-[#E02E24] tabular-nums sm:text-xs">
                  ₵9.9+
                </span>
                <span className="mt-1 rounded-full bg-[#E02E24] px-1.5 py-[1px] text-[8px] font-bold tracking-wide text-white">
                  DEALS
                </span>
              </div>
              <span
                className={`text-[11px] font-medium sm:text-xs ${
                  budgetDealsActive
                    ? 'font-bold text-[#E02E24]'
                    : 'text-[#3F3F46] group-hover:text-[#E02E24]'
                }`}
              >
                ₵9.9 Deals
              </span>
            </button>

            {/* 5. More (4-mini-icon cluster) */}
            <button
              type="button"
              onClick={() => onOpenModal('more')}
              className="group flex cursor-pointer flex-col items-center gap-1.5 text-center"
            >
              <div className="grid h-11 w-11 grid-cols-2 gap-1 rounded-2xl bg-[#F4F4F5] p-1.5 transition-transform duration-150 group-hover:scale-105 sm:h-12 sm:w-12">
                <span className="flex items-center justify-center rounded-md bg-[#8B5CF6] text-white">
                  <Sparkles className="h-2.5 w-2.5" />
                </span>
                <span className="flex items-center justify-center rounded-md bg-[#16A34A] text-white">
                  <Gift className="h-2.5 w-2.5" />
                </span>
                <span className="flex items-center justify-center rounded-md bg-[#EF4444] text-white">
                  <Percent className="h-2.5 w-2.5" />
                </span>
                <span className="flex items-center justify-center rounded-md bg-[#EC4899] text-white">
                  <Flame className="h-2.5 w-2.5" />
                </span>
              </div>
              <span className="text-[11px] font-medium text-[#3F3F46] group-hover:text-[#111113] sm:text-xs">
                More
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Mega Save · Authentic Horizontal Strip */}
      {megaSaveProducts.length > 0 && (
        <section className="mt-2 border-y border-[#EBEBEF] bg-white">
          <div className="mx-auto max-w-[1320px] px-3 py-3 sm:px-6 lg:px-8">
            <div className="flex items-stretch gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-4">
              {/* Left Sticky-style Mega Save Brand Block */}
              <button
                type="button"
                onClick={onViewAllMegaSave}
                className="flex w-[86px] shrink-0 cursor-pointer flex-col items-center justify-center border-r border-[#F4F4F5] pr-3 text-center transition-opacity hover:opacity-85 sm:w-[116px] sm:pr-4"
              >
                <span className="font-display text-[17px] font-black italic leading-[1.02] tracking-tight text-[#F41F6F] sm:text-xl">
                  Mega
                  <br />
                  Save
                </span>
                <span className="mt-1.5 text-[10px] font-semibold text-[#18181B] sm:text-[11px]">
                  Mega Save
                </span>
                <span className="mt-0.5 text-[10px] font-bold text-[#B47B00] sm:text-[11px]">
                  Authentic
                </span>
              </button>

              {/* Horizontal Row of Mega Save Deals */}
              <div className="flex flex-1 items-start gap-2.5 sm:grid sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 sm:gap-3">
                {megaSaveProducts.map((item) => {
                  const groupPrice = getGroupPriceGhs(item.priceGhs);
                  const pct = getBestDiscountPct(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectProduct(item)}
                      className="group flex w-[84px] shrink-0 cursor-pointer flex-col items-center text-center sm:w-auto"
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F8F8FA] p-1">
                        <ResilientImage
                          src={item.image}
                          alt={item.imageAlt}
                          label={item.name}
                          className={`rounded-lg transition-transform duration-200 group-hover:scale-105 ${item.imageClassName ?? ''}`}
                        />
                        {pct >= 20 && (
                          <span className="absolute top-1 left-1 rounded bg-[#F41F6F] px-1 py-0.5 text-[9px] font-bold leading-none text-white tabular-nums">
                            -{pct}%
                          </span>
                        )}
                      </div>
                      <span className="mt-1.5 text-[12px] font-bold text-[#E02E24] tabular-nums sm:text-[13px]">
                        {formatGHS(groupPrice)}
                      </span>
                      <span className="hidden max-w-full truncate text-[10px] text-[#71717A] sm:block">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
