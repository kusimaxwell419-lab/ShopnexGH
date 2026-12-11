import { FormEvent, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  Loader2,
  Lock,
  MessageCircle,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { SHOP_LOGO_URL } from '../data/catalog';
import {
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
} from '../firebase';
import {
  BuyerMessage,
  CommunityMessage,
  Product,
  StoreSettings,
} from '../types/store';
import { buildWhatsAppUrl } from '../utils/exportData';

interface BuyerChatViewProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  products: Product[];
  communityMessages: CommunityMessage[];
  privateMessages: BuyerMessage[];
  settings: StoreSettings;
  initialProduct?: Product | null;
  onOpenProduct: (product: Product) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

type ChatRoom = 'community' | 'admin';

function makeMessageId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function BuyerChatView({
  user,
  authReady,
  isAdmin,
  products,
  communityMessages,
  privateMessages,
  settings,
  initialProduct,
  onOpenProduct,
  onBack,
  onNotify,
}: BuyerChatViewProps) {
  const [room, setRoom] = useState<ChatRoom>('community');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialProduct?.id ?? '',
  );
  const [rating, setRating] = useState<number>(initialProduct ? 5 : 0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialProduct) {
      setSelectedProductId(initialProduct.id);
      setRating(5);
    }
  }, [initialProduct]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room, communityMessages.length, privateMessages.length]);

  const selectedProduct = products.find((p) => p.id === selectedProductId) ?? null;

  const handleSignIn = async () => {
    setSigningIn(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch {
      setError('Could not sign in right now. Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setError('Write a message or product review first.');
      return;
    }

    const displayName = (
      user.displayName?.split(' ')[0] ||
      user.email?.split('@')[0] ||
      'Buyer'
    )
      .trim()
      .slice(0, 60);

    setSending(true);
    setError('');

    if (room === 'community') {
      const msgId = makeMessageId('cmsg');
      const payload: Record<string, unknown> = {
        userId: user.uid,
        senderName: isAdmin ? 'K.ohene' : displayName,
        senderRole: isAdmin ? 'admin' : 'buyer',
        message: trimmed.slice(0, 800),
        createdAt: serverTimestamp(),
      };
      if (selectedProduct) {
        payload.productId = selectedProduct.id.slice(0, 64);
        payload.productName = selectedProduct.name.slice(0, 120);
      }
      if (rating >= 1 && rating <= 5) {
        payload.rating = Math.round(rating);
      }

      try {
        await setDoc(doc(db, 'community_messages', msgId), payload);
        setText('');
        setRating(0);
        onNotify(
          rating > 0
            ? 'Review posted in Buyers Chat!'
            : 'Message posted in Buyers Chat.',
        );
      } catch (err) {
        setError('Could not post message. Please try again.');
        handleFirestoreError(err, OperationType.CREATE, `community_messages/${msgId}`);
      } finally {
        setSending(false);
      }
      return;
    }

    // Private 1-on-1 message to Admin
    const msgId = makeMessageId('msg');
    const fullName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'ShopNexa Buyer'
    )
      .trim()
      .slice(0, 80);
    const customerEmail = (user.email || 'buyer@shopnexagh.com')
      .trim()
      .slice(0, 160);

    const payload: Record<string, unknown> = {
      userId: user.uid,
      customerName: fullName,
      customerEmail,
      senderRole: 'buyer',
      senderName: fullName,
      message: trimmed.slice(0, 1000),
      createdAt: serverTimestamp(),
    };
    if (selectedProduct) {
      payload.productId = selectedProduct.id.slice(0, 64);
      payload.productName = selectedProduct.name.slice(0, 120);
    }
    if (rating >= 1 && rating <= 5) {
      payload.rating = Math.round(rating);
    }

    try {
      await setDoc(doc(db, 'buyer_messages', msgId), payload);
      setText('');
      setRating(0);
      onNotify(
        rating > 0
          ? 'Private product review sent to admin!'
          : 'Private message sent to admin.',
      );
    } catch (err) {
      setError('Could not send message. Please check your connection and try again.');
      handleFirestoreError(err, OperationType.CREATE, `buyer_messages/${msgId}`);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteCommunityMsg = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'community_messages', id));
      onNotify('Message deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `community_messages/${id}`);
    }
  };

  const waUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    selectedProduct
      ? `Hello Nex'sshop Admin, about ${selectedProduct.name}: `
      : `Hello Nex'sshop Admin, I need help: `,
  );

  return (
    <div className="mx-auto max-w-[900px] px-4 py-6 pb-24 sm:px-6 md:pb-12">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4E4E7] bg-white px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E4E4E7] text-[#111113] hover:bg-[#F5F5F7]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <img
            src={SHOP_LOGO_URL}
            alt="ShopNexa GH Chat"
            className="h-10 w-10 rounded-full border border-[#E4E4E7] bg-black object-contain"
          />
          <div>
            <h1 className="font-display text-base font-bold text-[#111113]">
              {room === 'community' ? 'Buyers Chat & Reviews' : 'Private Admin Chat'}
            </h1>
            <p className="text-xs text-[#52525B]">
              {room === 'community'
                ? 'Chat with fellow shoppers, team up for 12% Group Buys & share reviews'
                : 'Direct 1-on-1 support & private order help with K.ohene'}
            </p>
          </div>
        </div>

        {waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 text-xs font-medium text-[#111113] transition-colors hover:bg-[#FFF1F0] hover:text-[#E02E24]"
          >
            <MessageCircle className="h-3.5 w-3.5 text-[#E02E24]" />
            <span>WhatsApp {settings.whatsappNumber}</span>
          </a>
        )}
      </div>

      {/* Room Switcher Tabs */}
      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-[#E4E4E7] bg-white p-1.5">
        <button
          type="button"
          onClick={() => {
            setRoom('community');
            setError('');
          }}
          className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
            room === 'community'
              ? 'bg-[#E02E24] text-white'
              : 'text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#111113]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Buyers Chat ({communityMessages.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setRoom('admin');
            setError('');
          }}
          className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
            room === 'admin'
              ? 'bg-[#111113] text-white'
              : 'text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#111113]'
          }`}
        >
          <Lock className="h-3.5 w-3.5" />
          <span>Private Admin ({privateMessages.length})</span>
        </button>
      </div>

      {/* Main Chat Container */}
      <div className="mt-3 overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white">
        {room === 'admin' && !authReady ? (
          <div className="flex h-72 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#E02E24]" />
          </div>
        ) : room === 'admin' && !user ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF1F0] text-[#E02E24]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-[#111113]">
              Sign in for private admin support
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52525B]">
              Keep your personal order questions private with K.ohene &amp; the ShopNexa GH team.
            </p>
            {error && (
              <p className="mt-3 text-xs font-medium text-red-600">{error}</p>
            )}
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleSignIn()}
              className="mt-5 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#E02E24] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#C42219] disabled:opacity-60"
            >
              {signingIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>Continue with Google</span>
              )}
            </button>
          </div>
        ) : (
          <>
            {/* Message Thread */}
            <div className="h-[400px] space-y-3 overflow-y-auto bg-[#F5F5F7] p-4 sm:p-5">
              {room === 'community' ? (
                communityMessages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <Users className="h-8 w-8 text-[#A1A1AA]" />
                    <p className="mt-2.5 text-sm font-semibold text-[#111113]">
                      Welcome to ShopNexa Buyers Chat
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-[#52525B]">
                      Be the first to say hi, share a 12% Group Buy deal, ask other buyers about sizing, or drop a product review below.
                    </p>
                  </div>
                ) : (
                  communityMessages.map((m) => {
                    const isMine = Boolean(user && m.userId === user.uid);
                    const isMsgAdmin = m.senderRole === 'admin';
                    const canDelete = isAdmin || isMine;
                    const linkedProduct = m.productId
                      ? products.find((p) => p.id === m.productId)
                      : undefined;

                    return (
                      <div
                        key={m.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[84%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                            isMine
                              ? 'rounded-br-sm bg-[#E02E24] text-white'
                              : isMsgAdmin
                                ? 'rounded-bl-sm border border-[#E02E24]/30 bg-[#FFF1F0] text-[#111113]'
                                : 'rounded-bl-sm border border-[#E4E4E7] bg-white text-[#111113]'
                          }`}
                        >
                          <div
                            className={`mb-1 flex items-center justify-between gap-3 text-[11px] font-medium ${
                              isMine ? 'text-white/85' : 'text-[#52525B]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <span>{isMine ? 'You' : m.senderName}</span>
                              {isMsgAdmin && (
                                <span
                                  className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-bold uppercase ${
                                    isMine
                                      ? 'bg-white/20 text-white'
                                      : 'bg-[#E02E24] text-white'
                                  }`}
                                >
                                  <ShieldCheck className="h-2.5 w-2.5" />
                                  Admin
                                </span>
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                              <span>
                                {new Date(m.createdAt).toLocaleString('en-GH', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCommunityMsg(m.id)}
                                  title="Delete message"
                                  className={`cursor-pointer transition-opacity ${
                                    isMine
                                      ? 'text-white/75 hover:text-white'
                                      : 'text-[#71717A] hover:text-red-600'
                                  }`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </span>
                          </div>

                          {(m.productName || m.rating) && (
                            <div
                              className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs ${
                                isMine
                                  ? 'bg-black/15 text-white'
                                  : 'bg-[#F5F5F7] text-[#111113]'
                              }`}
                            >
                              {m.productName && (
                                linkedProduct ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenProduct(linkedProduct)}
                                    className="cursor-pointer text-left font-semibold underline decoration-current/40 underline-offset-2 hover:decoration-current"
                                  >
                                    {m.productName} →
                                  </button>
                                ) : (
                                  <p className="font-semibold">{m.productName}</p>
                                )
                              )}
                              {m.rating ? (
                                <div className="mt-0.5 flex items-center gap-0.5">
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <Star
                                      key={s}
                                      className={`h-3 w-3 ${
                                        s <= (m.rating ?? 0)
                                          ? isMine
                                            ? 'fill-amber-300 text-amber-300'
                                            : 'fill-amber-400 text-amber-400'
                                          : isMine
                                            ? 'text-white/35'
                                            : 'text-[#D4D4D8]'
                                      }`}
                                    />
                                  ))}
                                  <span className="ml-1 text-[11px]">
                                    {m.rating}/5 review
                                  </span>
                                </div>
                              ) : null}
                            </div>
                          )}

                          <p className="whitespace-pre-wrap leading-relaxed">
                            {m.message}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )
              ) : privateMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <Lock className="h-7 w-7 text-[#A1A1AA]" />
                  <p className="mt-2.5 text-sm font-semibold text-[#111113]">
                    Private chat with Admin
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-[#52525B]">
                    Only you and the ShopNexa GH admin can see messages sent here.
                  </p>
                </div>
              ) : (
                privateMessages.map((m) => {
                  const isBuyer = m.senderRole === 'buyer';
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isBuyer ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                          isBuyer
                            ? 'rounded-br-sm bg-[#111113] text-white'
                            : 'rounded-bl-sm border border-[#E4E4E7] bg-white text-[#111113]'
                        }`}
                      >
                        <div
                          className={`mb-1 flex items-center gap-2 text-[11px] font-medium ${
                            isBuyer ? 'text-white/80' : 'text-[#52525B]'
                          }`}
                        >
                          <span>{isBuyer ? 'You' : `${m.senderName} (Admin)`}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {new Date(m.createdAt).toLocaleString('en-GH', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        {(m.productName || m.rating) && (
                          <div
                            className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs ${
                              isBuyer
                                ? 'bg-white/10 text-white'
                                : 'bg-[#FFF1F0] text-[#111113]'
                            }`}
                          >
                            {m.productName && (
                              <p className="font-semibold">
                                Product: {m.productName}
                              </p>
                            )}
                            {m.rating ? (
                              <div className="mt-0.5 flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-3 w-3 ${
                                      s <= (m.rating ?? 0)
                                        ? 'fill-amber-400 text-amber-400'
                                        : 'text-[#D4D4D8]'
                                    }`}
                                  />
                                ))}
                                <span className="ml-1 text-[11px]">
                                  {m.rating}/5 review
                                </span>
                              </div>
                            ) : null}
                          </div>
                        )}

                        <p className="whitespace-pre-wrap leading-relaxed">
                          {m.message}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={listEndRef} />
            </div>

            {/* Composer */}
            {!user ? (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-[#E4E4E7] bg-white px-4 py-3.5 sm:flex-row">
                <p className="text-xs text-[#52525B]">
                  Sign in with Google to join the Buyers Chat or post a product review.
                </p>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void handleSignIn()}
                  className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#E02E24] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#C42219] disabled:opacity-60"
                >
                  {signingIn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span>Sign in to chat</span>
                  )}
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="space-y-3 border-t border-[#E4E4E7] bg-white p-4"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <select
                    aria-label="Attach product for review or chat"
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="h-9 flex-1 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 text-xs text-[#111113] focus:border-[#E02E24] focus:outline-none"
                  >
                    <option value="">General chat (no product attached)</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.category}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[#52525B]">
                      Star rating:
                    </span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setRating((prev) => (prev === s ? 0 : s))}
                          aria-label={`Rate ${s} star${s > 1 ? 's' : ''}`}
                          className="cursor-pointer p-0.5"
                        >
                          <Star
                            className={`h-4 w-4 transition-colors ${
                              s <= rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-[#D4D4D8] hover:text-amber-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}

                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    maxLength={room === 'community' ? 800 : 1000}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend(e);
                      }
                    }}
                    placeholder={
                      room === 'community'
                        ? selectedProduct
                          ? `Share your review or chat about ${selectedProduct.name} with other buyers...`
                          : 'Message other buyers, find a Group Buy partner, or share a review...'
                        : selectedProduct
                          ? `Send a private message to admin about ${selectedProduct.name}...`
                          : 'Send a private message to ShopNexa GH admin...'
                    }
                    className="flex-1 resize-none rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm text-[#111113] placeholder:text-[#71717A] focus:border-[#E02E24] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !text.trim()}
                    className={`inline-flex h-auto min-w-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-4 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                      room === 'community'
                        ? 'bg-[#E02E24] hover:bg-[#C42219]'
                        : 'bg-[#111113] hover:bg-[#27272A]'
                    }`}
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>Send</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
