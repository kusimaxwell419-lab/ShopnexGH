import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Loader2, MessageCircle, Send, Star, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { BuyerMessage } from '../types/store';

interface AdminChatInboxProps {
  user: User;
  messages: BuyerMessage[];
  onNotify: (msg: string) => void;
}

interface ThreadSummary {
  userId: string;
  customerName: string;
  customerEmail: string;
  messages: BuyerMessage[];
  lastAt: string;
  reviewCount: number;
  lastMessage: string;
}

export function AdminChatInbox({
  user,
  messages,
  onNotify,
}: AdminChatInboxProps) {
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [onlyReviews, setOnlyReviews] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const threads = useMemo<ThreadSummary[]>(() => {
    const map = new Map<string, BuyerMessage[]>();
    for (const m of messages) {
      if (onlyReviews && !m.rating) continue;
      const list = map.get(m.userId) ?? [];
      list.push(m);
      map.set(m.userId, list);
    }
    const list: ThreadSummary[] = [];
    for (const [userId, msgs] of map.entries()) {
      const sorted = [...msgs].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
      );
      const last = sorted[sorted.length - 1];
      const buyerMsg = sorted.find((m) => m.senderRole === 'buyer') ?? last;
      list.push({
        userId,
        customerName: buyerMsg.customerName,
        customerEmail: buyerMsg.customerEmail,
        messages: sorted,
        lastAt: last.createdAt,
        reviewCount: sorted.filter((m) => Boolean(m.rating)).length,
        lastMessage: last.message,
      });
    }
    list.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
    return list;
  }, [messages, onlyReviews]);

  const activeThread =
    threads.find((t) => t.userId === selectedUserId) ?? threads[0] ?? null;

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const trimmed = replyText.trim();
    if (!trimmed) return;

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    setSending(true);
    try {
      await setDoc(doc(db, 'buyer_messages', msgId), {
        userId: activeThread.userId,
        customerName: activeThread.customerName.slice(0, 80),
        customerEmail: activeThread.customerEmail.slice(0, 160),
        senderRole: 'admin',
        senderName: (user.displayName || 'K.ohene').slice(0, 80),
        message: trimmed.slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      setReplyText('');
      onNotify(`Reply sent to ${activeThread.customerName}`);
    } catch (err) {
      onNotify('Could not send reply. Please check your connection.');
      handleFirestoreError(err, OperationType.CREATE, `buyer_messages/${msgId}`);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    try {
      await deleteDoc(doc(db, 'buyer_messages', msgId));
      onNotify('Message removed');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `buyer_messages/${msgId}`);
    }
  };

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#111113]">
            Buyer Chat &amp; Product Reviews ({messages.length})
          </h2>
          <p className="mt-1 text-sm text-[#52525B]">
            Read buyer product reviews and reply directly inside the app in real time.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs font-medium text-[#111113]">
          <input
            type="checkbox"
            checked={onlyReviews}
            onChange={(e) => setOnlyReviews(e.target.checked)}
            className="accent-[#E02E24]"
          />
          <span>Rated product reviews only</span>
        </label>
      </div>

      {threads.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-12 text-center">
          <MessageCircle className="mx-auto h-7 w-7 text-[#A1A1AA]" />
          <p className="mt-3 text-sm font-semibold text-[#111113]">
            {onlyReviews ? 'No rated product reviews yet' : 'No buyer messages yet'}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            When shoppers send a question or review from the Chat tab or a product page, it will appear right here.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white lg:grid-cols-12">
          {/* Buyer Threads List */}
          <ul className="max-h-[480px] divide-y divide-[#E4E4E7] overflow-y-auto border-b border-[#E4E4E7] lg:col-span-4 lg:border-r lg:border-b-0">
            {threads.map((t) => {
              const selected = activeThread?.userId === t.userId;
              return (
                <li key={t.userId}>
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(t.userId)}
                    className={`w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                      selected ? 'bg-[#FFF1F0]' : 'hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-[#111113]">
                        {t.customerName}
                      </p>
                      <span className="text-[10px] text-[#71717A] tabular-nums shrink-0">
                        {new Date(t.lastAt).toLocaleDateString('en-GH', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-[#71717A]">
                      {t.customerEmail}
                    </p>
                    <p className="mt-1 truncate text-xs text-[#52525B]">
                      {t.lastMessage}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-[10px] font-medium">
                      <span className="text-[#52525B] tabular-nums">
                        {t.messages.length} msg{t.messages.length === 1 ? '' : 's'}
                      </span>
                      {t.reviewCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-amber-600">
                          <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                          {t.reviewCount} review{t.reviewCount === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Active Conversation */}
          {activeThread && (
            <div className="flex flex-col lg:col-span-8">
              <div className="border-b border-[#E4E4E7] px-5 py-3.5">
                <p className="text-sm font-bold text-[#111113]">
                  {activeThread.customerName}
                </p>
                <p className="text-xs text-[#52525B]">
                  {activeThread.customerEmail}
                </p>
              </div>

              <div className="h-[340px] space-y-3 overflow-y-auto bg-[#F5F5F7] p-4">
                {activeThread.messages.map((m) => {
                  const isAdminMsg = m.senderRole === 'admin';
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isAdminMsg ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`group relative max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                          isAdminMsg
                            ? 'rounded-br-sm bg-[#111113] text-white'
                            : 'rounded-bl-sm border border-[#E4E4E7] bg-white text-[#111113]'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-3 text-[11px] opacity-80">
                          <span>
                            {isAdminMsg ? `${m.senderName} (You)` : m.customerName}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums">
                              {new Date(m.createdAt).toLocaleString('en-GH', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMessage(m.id)}
                              title="Delete message"
                              className="cursor-pointer opacity-60 hover:text-red-500 hover:opacity-100"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {(m.productName || m.rating) && (
                          <div
                            className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs ${
                              isAdminMsg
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
                                <span className="ml-1 text-[11px] font-medium">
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
                })}
              </div>

              <form
                onSubmit={handleSendReply}
                className="flex gap-2 border-t border-[#E4E4E7] bg-white p-3.5"
              >
                <input
                  type="text"
                  maxLength={1000}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${activeThread.customerName}...`}
                  className="h-10 flex-1 rounded-lg border border-[#E4E4E7] px-3 text-sm text-[#111113] focus:border-[#E02E24] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#E02E24] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#C42219] disabled:opacity-50"
                >
                  {sending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Reply</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
