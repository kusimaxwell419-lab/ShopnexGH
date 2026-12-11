import { FormEvent, useEffect, useState } from 'react';
import { CalendarClock, Check, Search, ShieldCheck } from 'lucide-react';
import { Order, OrderStatus } from '../types/store';
import { formatGHS, formatShortDate } from '../utils/format';

interface OrdersViewProps {
  orders: Order[];
  initialQuery?: string;
}

const STAGES: OrderStatus[] = [
  'Confirmed',
  'Preparing Shipment',
  'In Transit',
  'Delivered',
];

export function OrdersView({ orders, initialQuery = '' }: OrdersViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedOrderId, setSelectedOrderId] = useState(
    initialQuery || orders[0]?.id || '',
  );
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setSelectedOrderId(initialQuery);
      setLookupError('');
    }
  }, [initialQuery]);

  const activeOrder = orders.find(
    (o) => o.id.toLowerCase() === selectedOrderId.trim().toLowerCase(),
  );

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim().toUpperCase().replace(/^#/, '');
    if (!cleaned) return;

    const match = orders.find((o) => o.id.toUpperCase() === cleaned);
    if (match) {
      setSelectedOrderId(match.id);
      setLookupError('');
    } else {
      setLookupError(
        `No order found matching "${cleaned}". Try SNX-1042 or place a test order from your bag.`,
      );
    }
  };

  const stageIndex = activeOrder ? STAGES.indexOf(activeOrder.status) : -1;

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 sm:py-20">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-[#0C4A32]">Order Tracking</p>
        <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight text-[#111113] text-balance sm:text-5xl">
          Track your ShopNexa GH delivery.
        </h1>
        <p className="mt-3 text-base text-[#52525B]">
          Enter your order number (for example{' '}
          <button
            type="button"
            onClick={() => {
              setQuery('SNX-1042');
              setSelectedOrderId('SNX-1042');
              setLookupError('');
            }}
            className="cursor-pointer font-medium text-[#111113] underline decoration-[#D4D4D8] underline-offset-4 hover:decoration-[#0C4A32]"
          >
            SNX-1042
          </button>
          ) to inspect live dispatch progress and receipt details.
        </p>

        <form onSubmit={handleLookup} className="mt-6 flex gap-2.5">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter order ID (e.g. SNX-1042)"
              aria-label="Order ID"
              className="h-11 w-full rounded-lg border border-[#E4E4E7] bg-white pr-4 pl-10 text-sm text-[#111113] placeholder:text-[#A1A1AA]"
            />
          </div>
          <button
            type="submit"
            className="h-11 cursor-pointer rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white transition-colors hover:bg-[#083523] whitespace-nowrap shrink-0"
          >
            Track order
          </button>
        </form>

        {lookupError && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-700">
            {lookupError}
          </p>
        )}
      </div>

      {/* Active Order Receipt */}
      {activeOrder && (
        <section className="mt-12 rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs text-[#52525B]">
                Placed {formatShortDate(activeOrder.createdAt)} ·{' '}
                {activeOrder.paymentLabel} ({activeOrder.paymentReference})
              </p>
              <h2 className="font-display mt-1 text-2xl font-semibold text-[#111113] tabular-nums">
                Order #{activeOrder.id} — {activeOrder.status}
              </h2>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-[#52525B]">Estimated Arrival</p>
              <p className="mt-0.5 text-sm font-semibold text-[#0C4A32]">
                {activeOrder.eta}
              </p>
            </div>
          </div>

          {/* 4-stage timeline */}
          <div className="my-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {STAGES.map((stage, idx) => {
              const reached = idx <= stageIndex;
              return (
                <div key={stage} className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        reached
                          ? 'bg-[#0C4A32] text-white'
                          : 'border border-[#D4D4D8] bg-white text-[#71717A]'
                      }`}
                    >
                      {reached ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <div
                      className={`h-0.5 flex-1 ${
                        idx < stageIndex ? 'bg-[#0C4A32]' : 'bg-[#E4E4E7]'
                      } ${idx === STAGES.length - 1 ? 'hidden' : ''}`}
                    />
                  </div>
                  <p
                    className={`text-xs font-medium ${
                      reached ? 'text-[#111113]' : 'text-[#71717A]'
                    }`}
                  >
                    {stage}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Details + Items */}
          <div className="grid grid-cols-1 gap-8 border-t border-[#E4E4E7] pt-6 lg:grid-cols-12">
            <div className="space-y-2 text-sm lg:col-span-5">
              <p className="text-xs font-semibold text-[#52525B]">
                Delivery Destination
              </p>
              <p className="font-medium text-[#111113]">
                {activeOrder.customerName}
              </p>
              <p className="text-[#52525B]">{activeOrder.phone}</p>
              <p className="text-[#52525B]">
                {activeOrder.address}, {activeOrder.city}
              </p>
              <p className="text-[#52525B]">
                {activeOrder.regionName}
                {activeOrder.gpsCode ? ` · GPS: ${activeOrder.gpsCode}` : ''}
              </p>
            </div>

            <div className="lg:col-span-7">
              <p className="text-xs font-semibold text-[#52525B]">
                Itemized Summary
              </p>
              <ul className="mt-3 divide-y divide-[#E4E4E7] text-sm">
                {activeOrder.items.map((item) => (
                  <li
                    key={`${item.productId}-${item.variant}`}
                    className="flex items-center justify-between gap-4 py-2.5"
                  >
                    <span className="text-[#111113]">
                      {item.quantity}× {item.name}{' '}
                      <span className="text-[#52525B]">({item.variant})</span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums text-[#111113]">
                      {formatGHS(item.priceGhs * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 space-y-1 border-t border-[#E4E4E7] pt-3 text-sm tabular-nums">
                <div className="flex justify-between text-[#52525B]">
                  <span>Subtotal</span>
                  <span>{formatGHS(activeOrder.subtotalGhs)}</span>
                </div>
                <div className="flex justify-between text-[#52525B]">
                  <span>Delivery</span>
                  <span>
                    {activeOrder.deliveryFeeGhs === 0
                      ? 'Free'
                      : formatGHS(activeOrder.deliveryFeeGhs)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 font-semibold text-[#111113]">
                  <span>
                    {activeOrder.paymentPlan === 'installment' ? 'Order total' : 'Total paid'}
                  </span>
                  <span>{formatGHS(activeOrder.totalGhs)}</span>
                </div>
              </div>

              {activeOrder.paymentPlan === 'installment' && (
                <div className="mt-4 rounded-xl border border-[#FDE2E1] bg-[#FFF8F7] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#E02E24]">
                      <CalendarClock className="h-4 w-4" />
                      Pay Small Small — {activeOrder.installmentPlanLabel || 'Weekly Plan'}
                    </span>
                    {activeOrder.kycVerified && (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {activeOrder.kycSummary || 'National ID + Face Verified'}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 tabular-nums">
                    <div>
                      <p className="text-[11px] text-[#71717A]">Paid So Far</p>
                      <p className="font-semibold text-emerald-700">
                        {formatGHS(activeOrder.depositPaidGhs ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#71717A]">Remaining</p>
                      <p className="font-semibold text-[#111113]">
                        {formatGHS(activeOrder.balanceDueGhs ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#71717A]">Next Due</p>
                      <p className="font-semibold text-[#111113]">
                        {(activeOrder.balanceDueGhs ?? 0) <= 0
                          ? 'Paid in full'
                          : activeOrder.nextDueDate || 'Weekly'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Recent orders selector */}
      {orders.length > 0 && (
        <section className="mt-12">
          <h2 className="text-sm font-semibold text-[#111113]">
            Recent Orders on This Device ({orders.length})
          </h2>
          <div className="mt-4 divide-y divide-[#E4E4E7] border-y border-[#E4E4E7]">
            {orders.map((order) => (
              <button
                key={order.id}
                type="button"
                onClick={() => {
                  setSelectedOrderId(order.id);
                  setQuery(order.id);
                  setLookupError('');
                }}
                className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-4 py-4 text-left text-sm transition-colors hover:bg-[#F4F4F5]/60 px-2"
              >
                <div className="flex items-center gap-3">
                  <span className="font-semibold tabular-nums text-[#111113]">
                    #{order.id}
                  </span>
                  <span className="text-[#52525B]">
                    {order.customerName} · {order.city}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs sm:text-sm">
                  {order.paymentPlan === 'installment' && (
                    <span className="font-medium text-[#E02E24] tabular-nums">
                      Pay Small Small · Bal {formatGHS(order.balanceDueGhs ?? 0)}
                    </span>
                  )}
                  <span className="font-medium text-[#0C4A32]">
                    {order.status}
                  </span>
                  <span className="font-semibold tabular-nums text-[#111113]">
                    {formatGHS(order.totalGhs)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
