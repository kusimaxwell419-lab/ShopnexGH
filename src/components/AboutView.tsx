import { useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { PROMO_COPY, SHOP_LOGO_URL } from '../data/catalog';
import { PageView } from '../types/store';
import { ResilientImage } from './ResilientImage';

interface AboutViewProps {
  onNavigate: (page: PageView, sectionId?: string) => void;
}

export function AboutView({ onNavigate }: AboutViewProps) {
  const [copiedKey, setCopiedKey] = useState<'bio' | 'launch' | null>(null);

  const handleCopy = async (key: 'bio' | 'launch', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 sm:py-20">
      {/* Intro split */}
      <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="flex flex-col justify-center lg:col-span-6">
          <div className="flex items-center gap-3">
            <img
              src={SHOP_LOGO_URL}
              alt="ShopNexa GH shop profile"
              className="h-14 w-14 rounded-xl border border-[#E4E4E7] bg-black object-contain shrink-0"
            />
            <div>
              <p className="text-xs font-medium text-[#E02E24]">
                About ShopNexa GH
              </p>
              <p className="text-xs text-[#71717A]">Nex’sshop · NextGen Supershop · Ghana</p>
            </div>
          </div>
          <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight text-[#111113] text-balance sm:text-5xl">
            Built to make online shopping in Ghana simple and dependable.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#3F3F46]">
            ShopNexa GH (also known as <strong>Nex’sshop</strong>) is founded and
            owned by <strong>K.ohene</strong>. We bring sneakers,
            everyday clothes, unlocked phones, electronics, virgin human hair
            wigs, fresh foodstuff, and curated accessories under one trusted
            roof—inspected before dispatch, priced transparently in Ghana Cedis,
            and delivered straight to your doorstep from Accra to Tamale.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('shop', 'catalog')}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#E02E24] px-5 text-sm font-medium text-white transition-colors hover:bg-[#C42219]"
            >
              <span>Browse the store</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('policies')}
              className="inline-flex h-11 cursor-pointer items-center text-sm font-medium text-[#111113] underline decoration-[#D4D4D8] underline-offset-4 transition-colors hover:decoration-[#E02E24]"
            >
              Read delivery &amp; payment policy
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl bg-[#F4F4F5] lg:col-span-6">
          <div className="aspect-[4/3] w-full lg:aspect-auto lg:h-full">
            <ResilientImage
              src="/src/assets/images/shopnexa_accessories_1796530247218.jpg"
              alt="ShopNexa GH curated everyday accessories on grey stone"
              label="ShopNexa GH Collection"
            />
          </div>
        </div>
      </div>

      {/* Key numbers bar (below hero split) */}
      <div className="mt-16 grid grid-cols-2 gap-8 border-y border-[#E4E4E7] py-10 sm:grid-cols-4">
        <div>
          <p className="font-display text-3xl font-semibold tabular-nums text-[#111113]">
            16
          </p>
          <p className="mt-1 text-sm text-[#52525B]">Regions served nationwide</p>
        </div>
        <div>
          <p className="font-display text-3xl font-semibold tabular-nums text-[#111113]">
            2–5 hrs
          </p>
          <p className="mt-1 text-sm text-[#52525B]">Same-day Accra dispatch</p>
        </div>
        <div>
          <p className="font-display text-3xl font-semibold tabular-nums text-[#111113]">
            5 ways
          </p>
          <p className="mt-1 text-sm text-[#52525B]">To pay securely in GH₵</p>
        </div>
        <div>
          <p className="font-display text-3xl font-semibold tabular-nums text-[#111113]">
            7 days
          </p>
          <p className="mt-1 text-sm text-[#52525B]">Clear exchange window</p>
        </div>
      </div>

      {/* Three Pillars */}
      <section className="mt-16 grid grid-cols-1 gap-10 md:grid-cols-3">
        <div>
          <p className="text-sm font-semibold text-[#111113]">
            01. Verified Quality
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-[#52525B]">
            No guesswork and no bait-and-switch photos. Phones are checked for
            network unlock status, wigs are verified for density and lace grade,
            and footwear is inspected before boxing.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#111113]">
            02. Fair Local Pricing
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-[#52525B]">
            Every price is displayed clearly in GH₵ with zero hidden checkout
            markups. Orders above GH₵ 1,500 qualify automatically for free
            nationwide delivery.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#111113]">
            03. Trusted Nationwide Delivery
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-[#52525B]">
            Same-day rider dispatch inside Accra and Tema, next-day delivery to
            Kumasi, and tracked courier drop-off to Takoradi, Cape Coast, Ho,
            Sunyani, Tamale, Bolgatanga, and Wa.
          </p>
        </div>
      </section>

      {/* Founder & Ownership */}
      <section className="mt-16 rounded-2xl border border-[#E4E4E7] bg-white p-7 sm:p-9">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12 md:items-center">
          <div className="md:col-span-7">
            <p className="text-xs font-medium text-[#E02E24]">
              Founder &amp; Ownership
            </p>
            <h2 className="font-display mt-1.5 text-2xl font-semibold tracking-tight text-[#111113]">
              K.ohene
            </h2>
            <p className="mt-1 text-xs font-medium text-[#71717A]">
              Founder &amp; Owner · Nex’sshop (ShopNexa GH / NextGen Supershop)
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#52525B]">
              Nex’sshop—operating as ShopNexa GH and NextGen Supershop—was
              founded and is owned by Ghanaian entrepreneur{' '}
              <strong className="font-semibold text-[#111113]">
                K.ohene
              </strong>{' '}
              with the goal of giving everyday shoppers across all 16 regions a
              fast, honest, and secure place to shop online with Mobile Money
              and card payments.
            </p>
          </div>
          <div className="space-y-3 border-t border-[#E4E4E7] pt-5 md:col-span-5 md:border-t-0 md:border-l md:pt-0 md:pl-8">
            <div>
              <h3 className="text-sm font-semibold text-[#111113]">
                Who is the owner of Nex’sshop?
              </h3>
              <p className="mt-1 text-sm text-[#52525B]">
                The owner and founder of Nex’sshop (ShopNexa GH) is{' '}
                <strong className="font-medium text-[#111113]">
                  K.ohene
                </strong>
                .
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#111113]">
                Where is Nex’sshop based?
              </h3>
              <p className="mt-1 text-sm text-[#52525B]">
                Based in Accra, Ghana, with nationwide delivery to Kumasi,
                Takoradi, Cape Coast, Ho, Sunyani, Tamale, and beyond.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Ready-to-share Social & Press Copy */}
      <section className="mt-20 border-t border-[#E4E4E7] pt-14">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#E02E24]">Social Media Kit</p>
          <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-[#111113]">
            Share ShopNexa GH
          </h2>
          <p className="mt-2 text-sm text-[#52525B]">
            Ready-to-use bio and launch announcement copy for Instagram, TikTok,
            and WhatsApp Status.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-6">
            <div>
              <p className="text-xs font-medium text-[#52525B]">
                Instagram / TikTok Bio
              </p>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#111113]">
                {PROMO_COPY.bio}
              </pre>
            </div>
            <div className="mt-5 pt-4 border-t border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => handleCopy('bio', PROMO_COPY.bio)}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E4E7] px-3.5 text-xs font-medium text-[#111113] transition-colors hover:border-[#E02E24] hover:text-[#E02E24]"
              >
                {copiedKey === 'bio' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#E02E24]" />
                    <span>Copied bio</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy bio</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-6">
            <div>
              <p className="text-xs font-medium text-[#52525B]">
                Launch Announcement Post
              </p>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#111113]">
                {PROMO_COPY.launchPost}
              </pre>
            </div>
            <div className="mt-5 pt-4 border-t border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => handleCopy('launch', PROMO_COPY.launchPost)}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E4E7] px-3.5 text-xs font-medium text-[#111113] transition-colors hover:border-[#E02E24] hover:text-[#E02E24]"
              >
                {copiedKey === 'launch' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#E02E24]" />
                    <span>Copied post</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy launch post</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
