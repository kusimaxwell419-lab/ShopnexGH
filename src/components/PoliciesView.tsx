import { useState } from 'react';
import { ChevronDown, MessageCircle } from 'lucide-react';
import {
  DELIVERY_REGIONS,
  PAYMENT_METHODS,
} from '../data/catalog';
import { StoreSettings } from '../types/store';
import { buildWhatsAppUrl } from '../utils/exportData';
import { formatGHS } from '../utils/format';

interface PoliciesViewProps {
  settings: StoreSettings;
}

export function PoliciesView({ settings }: PoliciesViewProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    'Hello ShopNexa GH, I need help with an order or payment.',
  );

  const faqs = [
    {
      q: 'How do I pay with MTN MoMo, Telecel Cash, or AirtelTigo Money?',
      a: 'Select your mobile network at checkout and enter your registered number. Once you place the order, approve the push prompt on your phone (for MTN MoMo, you can also dial *170# and open My Approvals).',
    },
    {
      q: 'How fast is delivery outside Accra?',
      a: 'Orders to Kumasi arrive next business day (24 hrs). Takoradi, Cape Coast, Koforidua, Ho, and Sunyani take 1–2 business days. Tamale, Bolgatanga, and Wa take 2–3 business days via express northbound courier.',
    },
    {
      q: 'When do I qualify for free delivery?',
      a: `All orders of ${formatGHS(settings.freeDeliveryThresholdGhs)} or more qualify automatically for free standard delivery anywhere in Ghana.`,
    },
    {
      q: 'Can I exchange sneakers, clothes, or a wig if I pick the wrong size?',
      a: 'Yes. Unworn sneakers and clothes with original packaging can be exchanged within 7 days of delivery. Human hair wigs can be exchanged within 7 days only if the HD lace is completely uncut, unwashed, and unworn.',
    },
    {
      q: 'Are your phones factory unlocked for Ghana networks?',
      a: 'Every smartphone sold on ShopNexa GH is factory unlocked and tested to work with MTN, Telecel, and AirtelTigo SIM cards and eSIMs, backed by a 12-month warranty card.',
    },
  ];

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-[#E02E24]">
          Delivery &amp; Payment Policy
        </p>
        <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight text-[#111113] text-balance sm:text-5xl">
          Clear rates, secure payments, fast nationwide delivery.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#52525B]">
          Everything you need to know about shipping fees, estimated arrival
          times from Accra to Tamale, accepted payment options, and our 7-day
          exchange policy.
        </p>
      </div>

      {/* Regional Delivery Table */}
      <section className="mt-14">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111113]">
              01. Nationwide Delivery Rates
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Free standard delivery applies automatically on orders over{' '}
              <span className="font-semibold tabular-nums text-[#111113]">
                {formatGHS(settings.freeDeliveryThresholdGhs)}
              </span>
              .
            </p>
          </div>
          <p className="text-xs text-[#52525B]">
            Same-day cutoff: Monday – Saturday, 3:00 PM GMT
          </p>
        </div>

        <div className="mt-6 overflow-x-auto rounded-xl border border-[#E4E4E7] bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-xs font-semibold text-[#52525B]">
                <th className="px-5 py-3.5">Region / Zone</th>
                <th className="px-5 py-3.5">Major Cities &amp; Hubs</th>
                <th className="px-5 py-3.5">Courier</th>
                <th className="px-5 py-3.5">Estimated Time</th>
                <th className="px-5 py-3.5 text-right">Fee (GH₵)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {DELIVERY_REGIONS.map((region) => (
                <tr key={region.id} className="hover:bg-[#FAFAFA]">
                  <td className="px-5 py-4 font-medium text-[#111113]">
                    {region.name}
                  </td>
                  <td className="px-5 py-4 text-[#52525B]">{region.hubs}</td>
                  <td className="px-5 py-4 text-[#52525B]">
                    {region.dispatchWindow}
                  </td>
                  <td className="px-5 py-4 text-[#111113]">{region.eta}</td>
                  <td className="px-5 py-4 text-right font-semibold tabular-nums text-[#111113]">
                    {formatGHS(region.feeGhs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Accepted Payments */}
      <section className="mt-16 border-t border-[#E4E4E7] pt-14">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111113]">
          02. Accepted Payment Methods
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-[#52525B]">
          All transactions are verified immediately before dispatch. You receive
          an order number and payment reference as soon as your checkout is
          completed.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
          {PAYMENT_METHODS.map((method) => (
            <div key={method.id} className="border-t border-[#E4E4E7] pt-4">
              <h3 className="text-base font-semibold text-[#111113]">
                {method.name}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#52525B]">
                {method.instruction}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Returns & Exchanges */}
      <section className="mt-16 border-t border-[#E4E4E7] pt-14">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111113]">
          03. Returns &amp; Exchanges (7-Day Policy)
        </h2>
        <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-3 text-sm leading-relaxed text-[#52525B]">
          <div>
            <p className="font-semibold text-[#111113]">Sneakers &amp; Clothes</p>
            <p className="mt-2">
              Eligible for size exchange or store credit within 7 days of
              delivery provided items are unworn, unwashed, and returned inside
              their original box with tags attached.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#111113]">Phones &amp; Electronics</p>
            <p className="mt-2">
              Covered by our 6- to 12-month hardware warranty depending on the
              device. Inspect your sealed box upon arrival; factory defects are
              replaced directly through our Accra service desk.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#111113]">Wigs &amp; Accessories</p>
            <p className="mt-2">
              For hygiene reasons, HD lace wigs qualify for exchange only when
              the lace is completely uncut, untouched, and in original factory
              wrapping within 7 days.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="mt-16 border-t border-[#E4E4E7] pt-14">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111113]">
          Frequently Asked Questions
        </h2>
        <div className="mt-6 divide-y divide-[#E4E4E7] border-y border-[#E4E4E7]">
          {faqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-left text-sm font-semibold text-[#111113] transition-colors hover:text-[#E02E24] sm:text-base"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#52525B] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#E02E24]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <p className="max-w-3xl pb-5 text-sm leading-relaxed text-[#52525B]">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Help Gmail Support Block */}
      <section className="mt-16 rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-medium text-[#E02E24]">
              Customer Care · Gmail Help Desk
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#111113]">
              Need help with an order or payment?
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-[#52525B]">
              Message our team directly on Gmail at{' '}
              <span className="font-medium text-[#111113] break-all">
                {settings.supportEmail}
              </span>{' '}
              for bulk foodstuff orders, delivery updates, Paystack payment
              confirmation, or size exchanges.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <a
              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(settings.supportEmail)}&su=${encodeURIComponent('ShopNexa GH Customer Support')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center rounded-lg bg-[#E02E24] px-5 text-sm font-medium text-white transition-colors hover:bg-[#C42219] whitespace-nowrap"
            >
              Open in Gmail
            </a>
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-4 text-sm font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5] whitespace-nowrap"
              >
                <MessageCircle className="h-4 w-4 text-[#E02E24]" aria-hidden="true" />
                <span>Chat on WhatsApp</span>
              </a>
            )}
            <a
              href={`mailto:${settings.supportEmail}?subject=${encodeURIComponent('ShopNexa GH Customer Support')}`}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white px-4 text-sm font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5] whitespace-nowrap"
            >
              Default Mail App
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
