import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { SHOP_LOGO_URL } from '../data/catalog';
import { PageView } from '../types/store';

interface HeaderProps {
  activePage: PageView;
  onNavigate: (page: PageView, sectionId?: string) => void;
  bagCount: number;
  chatCount?: number;
  onOpenBag: () => void;
}

export function Header({
  activePage,
  onNavigate,
  bagCount,
  chatCount = 0,
  onOpenBag,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (page: PageView, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(page, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E4E7] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Shop profile logo + single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleLinkClick('shop')}
          className="inline-flex cursor-pointer items-center gap-2.5 transition-opacity hover:opacity-85 whitespace-nowrap shrink-0"
        >
          <img
            src={SHOP_LOGO_URL}
            alt="ShopNexa GH profile logo"
            className="h-9 w-9 rounded-lg border border-[#E4E4E7] bg-black object-contain shrink-0"
          />
          <span className="font-display text-xl font-bold tracking-tight text-[#111113]">
            ShopNexa <span className="text-[#E02E24]">GH</span>
          </span>
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52525B]"
        >
          <button
            type="button"
            onClick={() => handleLinkClick('shop', 'catalog')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'shop'
                ? 'font-semibold text-[#E02E24] underline decoration-[#E02E24] decoration-2 underline-offset-8'
                : 'hover:text-[#111113]'
            }`}
          >
            Group Deals
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('chat')}
            className={`inline-flex cursor-pointer items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'chat'
                ? 'font-semibold text-[#E02E24] underline decoration-[#E02E24] decoration-2 underline-offset-8'
                : 'hover:text-[#111113]'
            }`}
          >
            <span>Chat &amp; Reviews</span>
            {chatCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E02E24] px-1 text-[10px] font-bold text-white tabular-nums">
                {chatCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('account')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'account'
                ? 'font-semibold text-[#E02E24] underline decoration-[#E02E24] decoration-2 underline-offset-8'
                : 'hover:text-[#111113]'
            }`}
          >
            You
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('orders')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'orders'
                ? 'font-semibold text-[#E02E24] underline decoration-[#E02E24] decoration-2 underline-offset-8'
                : 'hover:text-[#111113]'
            }`}
          >
            Orders
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('admin')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'admin'
                ? 'font-semibold text-[#E02E24] underline decoration-[#E02E24] decoration-2 underline-offset-8'
                : 'hover:text-[#111113]'
            }`}
          >
            Admin
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#E4E4E7] text-[#111113] transition-colors hover:bg-[#F5F5F7] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={onOpenBag}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#E02E24] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C42219] whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">Bag ({bagCount})</span>
          </button>
        </div>
      </div>

      {/* Mobile slide-down menu */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-[#E4E4E7] bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {[
              { label: 'Group Deals', page: 'shop' as PageView, section: 'catalog' },
              { label: 'You (Account)', page: 'account' as PageView },
              { label: 'Chat & Reviews', page: 'chat' as PageView },
              { label: 'Track Orders', page: 'orders' as PageView },
              { label: 'Delivery & Pay', page: 'policies' as PageView },
              { label: 'About Us', page: 'about' as PageView },
              { label: 'Admin Dashboard', page: 'admin' as PageView },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleLinkClick(item.page, item.section)}
                className={`flex h-11 cursor-pointer items-center justify-between rounded-md px-3 text-left text-sm font-medium transition-colors ${
                  activePage === item.page
                    ? 'bg-[#FFF1F0] font-semibold text-[#E02E24]'
                    : 'text-[#111113] hover:bg-[#F5F5F7]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
