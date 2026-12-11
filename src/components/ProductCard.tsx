import { Ticket, Users } from 'lucide-react';
import { Product } from '../types/store';
import { formatGHS } from '../utils/format';
import {
  getBestDiscountPct,
  getGroupPriceGhs,
  getSoldSummary,
} from '../utils/groupBuy';
import { ResilientImage } from './ResilientImage';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product, mode?: 'solo' | 'group') => void;
}

export function ProductCard({
  product,
  onSelect,
  onQuickAdd,
}: ProductCardProps) {
  const groupPrice = getGroupPriceGhs(product.priceGhs);
  const discountPct = getBestDiscountPct(product);
  const soldLabel = getSoldSummary(product);
  const couponOff = Math.max(0, Math.round(product.priceGhs - groupPrice));
  const showCouponStyle = discountPct >= 14 && couponOff > 0;
  const needsSizePick =
    product.category === 'Sneakers' && product.variants.length > 1;

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#EBEBEF] transition-transform duration-150 hover:-translate-y-0.5">
      <div>
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="relative block w-full cursor-pointer overflow-hidden bg-[#F8F8FA] text-left focus-visible:ring-2 focus-visible:ring-[#E02E24] focus-visible:ring-offset-1"
          aria-label={`View deal for ${product.name}`}
        >
          <div className="aspect-square w-full overflow-hidden bg-[#F8F8FA]">
            <ResilientImage
              src={product.image}
              alt={product.imageAlt}
              label={product.name}
              className={`transition-transform duration-200 group-hover:scale-[1.03] ${product.imageClassName ?? ''}`}
            />
          </div>
        </button>

        <div className="px-2.5 pt-2 sm:px-3 sm:pt-2.5">
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="block w-full cursor-pointer truncate text-left text-[13px] font-medium leading-snug text-[#111113] transition-colors hover:text-[#E02E24] sm:text-[14px]"
          >
            {product.name}
          </button>

          {showCouponStyle ? (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#E02E24] tabular-nums">
              <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-[#E02E24] text-white">
                <Ticket className="h-2.5 w-2.5" aria-hidden="true" />
              </span>
              <span>GH₵ {couponOff} off</span>
            </p>
          ) : (
            <p className="mt-1 truncate text-[11px] text-[#8E8E93]">
              Instant refund if not shipped
            </p>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-1.5 px-2.5 pb-2.5 sm:px-3 sm:pb-3">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="flex min-w-0 cursor-pointer flex-wrap items-baseline gap-x-1 gap-y-0.5 text-left tabular-nums"
        >
          {showCouponStyle && (
            <span className="text-[10px] font-medium text-[#E02E24] sm:text-[11px]">
              With Coupon
            </span>
          )}
          <span className="font-display text-[15px] font-bold leading-none text-[#E02E24] sm:text-[17px]">
            {formatGHS(groupPrice)}
          </span>
          <span className="text-[10px] text-[#8E8E93] sm:text-[11px]">
            {soldLabel}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onQuickAdd(product, 'group')}
          title={needsSizePick ? 'Pick size' : 'Join 2-person deal'}
          aria-label={needsSizePick ? `Pick size for ${product.name}` : `Join deal for ${product.name}`}
          className="hidden h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#E02E24] px-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#C42219] sm:inline-flex"
        >
          <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{needsSizePick ? 'Size' : 'Deal'}</span>
        </button>
      </div>
    </article>
  );
}
