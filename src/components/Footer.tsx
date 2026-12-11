import { useState } from 'react';
import { Check, Copy, Mail, MessageCircle } from 'lucide-react';
import { CATEGORIES, SHOP_LOGO_URL } from '../data/catalog';
import { Category, PageView, StoreSettings } from '../types/store';
import { buildWhatsAppUrl } from '../utils/exportData';

interface FooterProps {
  settings: StoreSettings;
  onNavigate: (page: PageView, sectionId?: string) => void;
  onSelectCategory: (category: Category) => void;
}

export function Footer({ settings, onNavigate, onSelectCategory }: FooterProps) {
  const [copied, setCopied] = useState(false);
  const whatsappUrl = buildWhatsAppUrl(settings.whatsappNumber);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(settings.supportEmail);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <footer className="border-t border-[#E4E4E7] bg-white">
      <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand summary */}
          <div className="md:col-span-4">
            <div className="flex items-center gap-3">
              <img
                src={SHOP_LOGO_URL}
                alt="ShopNexa GH profile logo"
                className="h-10 w-10 rounded-lg border border-[#E4E4E7] bg-black object-contain shrink-0"
              />
              <p className="font-display text-lg font-bold tracking-tight text-[#111113]">
                ShopNexa GH
              </p>
            </div>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#52525B]">
              Shop Smart. Pay Easy. Receive Fast. Ghana’s all-in-one online
              store for sneakers, ladies &amp; men’s fashion, phones,
              electronics, wigs, accessories, foodstuff, and daily essentials.
            </p>
            <p className="mt-4 text-xs text-[#71717A]">
              Secured by Paystack · MTN MoMo · Telecel Cash · AirtelTigo Money ·
              Visa / Mastercard · Bank Transfer
            </p>
          </div>

          {/* Categories (2 crisp columns) */}
          <div className="md:col-span-3">
            <p className="text-xs font-semibold text-[#111113]">Categories</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-[#52525B]">
              {CATEGORIES.map((category) => (
                <li key={category}>
                  <button
                    type="button"
                    onClick={() => onSelectCategory(category)}
                    className="cursor-pointer transition-colors hover:text-[#111113]"
                  >
                    {category}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Store Links */}
          <div className="md:col-span-2">
            <p className="text-xs font-semibold text-[#111113]">Company</p>
            <ul className="mt-3 space-y-2 text-sm text-[#52525B]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="cursor-pointer transition-colors hover:text-[#111113]"
                >
                  About Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('policies')}
                  className="cursor-pointer transition-colors hover:text-[#111113]"
                >
                  Delivery &amp; Pay Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="cursor-pointer transition-colors hover:text-[#111113]"
                >
                  Track Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="cursor-pointer transition-colors hover:text-[#111113]"
                >
                  Admin Dashboard
                </button>
              </li>
            </ul>
          </div>

          {/* Support & Help Gmail */}
          <div className="md:col-span-3">
            <p className="text-xs font-semibold text-[#111113]">
              Help &amp; Support
            </p>
            <ul className="mt-3 space-y-2.5 text-sm text-[#52525B]">
              <li>{settings.storeAddress}</li>
              <li className="tabular-nums">{settings.storeHours}</li>
              <li>
                <a
                  href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(settings.supportEmail)}&su=${encodeURIComponent('ShopNexa GH Help Request')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[#E02E24] hover:underline break-all"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{settings.supportEmail}</span>
                </a>
              </li>
              {whatsappUrl && (
                <li>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-[#E02E24] hover:underline tabular-nums"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>WhatsApp: {settings.whatsappNumber}</span>
                  </a>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#E4E4E7] px-2.5 text-xs font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5] whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#E02E24]" />
                      <span>Copied help Gmail</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy help Gmail</span>
                    </>
                  )}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#E4E4E7] pt-6 text-xs text-[#71717A] sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} ShopNexa GH (Nex’sshop) · Founded &amp;
            owned by K.ohene. All rights reserved.
          </p>
          <p>Accra · Kumasi · Takoradi · Cape Coast · Ho · Sunyani · Tamale</p>
        </div>
      </div>
    </footer>
  );
}
