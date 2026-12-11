import { FormEvent, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileJson,
  Globe,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  sendAdminSignInEmailLink,
} from '../firebase';
import { Order, Product, StaffAdmin, StoreSettings, Withdrawal } from '../types/store';
import {
  exportFullBackupJson,
  exportOrdersCsv,
  exportWithdrawalsCsv,
} from '../utils/exportData';

interface AdminInvitePackage {
  email: string;
  roleLabel: string;
  inviteUrl: string;
  gmailUrl: string;
  mailtoUrl: string;
  whatsappUrl: string;
  autoEmailSent: boolean;
}

function buildAdminInvitePackage(
  email: string,
  roleLabel: string,
  autoEmailSent: boolean,
): AdminInvitePackage {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://shopnexagh.com';
  const inviteUrl = `${origin}/?page=admin&invite=${encodeURIComponent(email)}&role=${encodeURIComponent(roleLabel)}`;
  const subject = `ShopNexa GH Admin Access — Login or Register (${roleLabel})`;
  const body = [
    `Hello,`,
    ``,
    `You have been added as a ${roleLabel} on ShopNexa GH (${email}).`,
    ``,
    `Open this link to sign in with Google or register/login with your email (${email}):`,
    inviteUrl,
    ``,
    `Tip: Make sure you sign in or register using ${email} so your admin permissions unlock automatically.`,
  ].join('\n');

  return {
    email,
    roleLabel,
    inviteUrl,
    gmailUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    mailtoUrl: `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(body)}`,
    autoEmailSent,
  };
}

interface SettingsTabProps {
  user: User;
  isPrimaryOwner: boolean;
  storeSettings: StoreSettings;
  staffAdmins: StaffAdmin[];
  onUpdateSettings: (next: StoreSettings) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AdminSettingsTab({
  user,
  isPrimaryOwner,
  storeSettings,
  staffAdmins,
  onUpdateSettings,
  onNotify,
}: SettingsTabProps) {
  const [supportEmail, setSupportEmail] = useState(storeSettings.supportEmail);
  const [whatsappNumber, setWhatsappNumber] = useState(storeSettings.whatsappNumber);
  const [storeAddress, setStoreAddress] = useState(storeSettings.storeAddress);
  const [storeHours, setStoreHours] = useState(storeSettings.storeHours);
  const [freeThreshold, setFreeThreshold] = useState(
    String(storeSettings.freeDeliveryThresholdGhs),
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  // Staff admin invite state (primary owner only)
  const [staffEmail, setStaffEmail] = useState('');
  const [staffLabel, setStaffLabel] = useState('Store Manager');
  const [addingStaff, setAddingStaff] = useState(false);
  const [sendingInviteFor, setSendingInviteFor] = useState<string | null>(null);
  const [lastInvite, setLastInvite] = useState<AdminInvitePackage | null>(null);
  const [copiedInviteUrl, setCopiedInviteUrl] = useState(false);
  const [staffError, setStaffError] = useState('');
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);

  useEffect(() => {
    setSupportEmail(storeSettings.supportEmail);
    setWhatsappNumber(storeSettings.whatsappNumber);
    setStoreAddress(storeSettings.storeAddress);
    setStoreHours(storeSettings.storeHours);
    setFreeThreshold(String(storeSettings.freeDeliveryThresholdGhs));
  }, [storeSettings]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsError('');

    const cleanEmail = supportEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 160) {
      setSettingsError('Enter a valid Help Gmail address.');
      return;
    }

    const cleanWa = whatsappNumber.trim();
    if (cleanWa.length > 30) {
      setSettingsError('WhatsApp number must be 30 characters or fewer.');
      return;
    }

    const cleanAddress = storeAddress.trim();
    if (cleanAddress.length < 2 || cleanAddress.length > 160) {
      setSettingsError('Store address must be between 2 and 160 characters.');
      return;
    }

    const cleanHours = storeHours.trim();
    if (cleanHours.length < 2 || cleanHours.length > 100) {
      setSettingsError('Opening hours must be between 2 and 100 characters.');
      return;
    }

    const parsedThreshold = Number(freeThreshold);
    if (!Number.isFinite(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 1000000) {
      setSettingsError('Enter a valid free-delivery amount in GH₵ (0 to disable).');
      return;
    }

    setSavingSettings(true);
    try {
      await onUpdateSettings({
        ...storeSettings,
        supportEmail: cleanEmail,
        whatsappNumber: cleanWa,
        storeAddress: cleanAddress,
        storeHours: cleanHours,
        freeDeliveryThresholdGhs: Math.round(parsedThreshold),
      });
      onNotify('Store contact details updated live');
    } catch {
      setSettingsError('Could not save store settings. Please try again.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPrimaryOwner) return;
    setStaffError('');

    const key = staffEmail.trim().toLowerCase();
    if (
      key.length < 5 ||
      key.length > 160 ||
      !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(key)
    ) {
      setStaffError('Enter a valid Gmail or Google account email address.');
      return;
    }
    if (key === BOOTSTRAPPED_ADMIN_EMAIL) {
      setStaffError('This email is already the primary store owner.');
      return;
    }

    const cleanLabel = (staffLabel.trim() || 'Staff Admin').slice(0, 80);

    setAddingStaff(true);
    try {
      await setDoc(doc(db, 'staff_admins', key), {
        email: key,
        label: cleanLabel,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
      });

      const basePkg = buildAdminInvitePackage(key, cleanLabel, false);
      const emailLinkResult = await sendAdminSignInEmailLink(key, basePkg.inviteUrl);
      const finalPkg: AdminInvitePackage = {
        ...basePkg,
        autoEmailSent: emailLinkResult.sent,
      };
      setLastInvite(finalPkg);
      setStaffEmail('');
      setStaffLabel('Store Manager');

      if (emailLinkResult.sent) {
        onNotify(`Added ${key} and emailed a login & register link to their inbox`);
      } else {
        onNotify(`Added ${key} — click "Send via Gmail" below to email their link`);
      }
    } catch (err) {
      setStaffError('Could not add staff admin.');
      handleFirestoreError(err, OperationType.CREATE, `staff_admins/${key}`);
    } finally {
      setAddingStaff(false);
    }
  };

  const handleResendStaffLink = async (emailKey: string, roleLabel: string) => {
    setSendingInviteFor(emailKey);
    try {
      const basePkg = buildAdminInvitePackage(emailKey, roleLabel, false);
      const result = await sendAdminSignInEmailLink(emailKey, basePkg.inviteUrl);
      setLastInvite({ ...basePkg, autoEmailSent: result.sent });
      if (result.sent) {
        onNotify(`Sent login & register link to ${emailKey}`);
      } else {
        onNotify(`Invite link ready for ${emailKey} — open Gmail or Mail app to send`);
      }
    } finally {
      setSendingInviteFor(null);
    }
  };

  const handleCopyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInviteUrl(true);
      onNotify('Copied admin login & register link');
      window.setTimeout(() => setCopiedInviteUrl(false), 2000);
    } catch {
      onNotify('Could not copy link automatically — copy it from the box.');
    }
  };

  const handleRemoveStaff = async (emailKey: string) => {
    if (!isPrimaryOwner) return;
    try {
      await deleteDoc(doc(db, 'staff_admins', emailKey));
      setConfirmRemoveEmail(null);
      if (lastInvite?.email === emailKey) {
        setLastInvite(null);
      }
      onNotify(`Removed admin access for ${emailKey}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `staff_admins/${emailKey}`);
    }
  };

  return (
    <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
      {/* Editable Help Gmail & WhatsApp */}
      <form
        onSubmit={handleSaveSettings}
        className="space-y-4 rounded-2xl border border-[#E4E4E7] bg-white p-6 lg:col-span-6"
      >
        <div>
          <p className="text-xs font-medium text-[#0C4A32]">Live Storefront Details</p>
          <h2 className="font-display mt-1 text-xl font-semibold text-[#111113]">
            Help Gmail, WhatsApp &amp; Delivery
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
            Changes saved here update the announcement bar, footer, Help Desk
            page, and customer order receipts right away.
          </p>
        </div>

        {settingsError && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {settingsError}
          </p>
        )}

        <div>
          <label htmlFor="set-email" className="block text-xs font-medium text-[#3F3F46]">
            Help Gmail address *
          </label>
          <input
            id="set-email"
            type="email"
            required
            maxLength={160}
            value={supportEmail}
            onChange={(e) => setSupportEmail(e.target.value)}
            placeholder="nexsshop10@gmail.com"
            className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
          />
        </div>

        <div>
          <label htmlFor="set-wa" className="block text-xs font-medium text-[#3F3F46]">
            WhatsApp number (optional — shows clickable WhatsApp button)
          </label>
          <input
            id="set-wa"
            type="tel"
            maxLength={30}
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            placeholder="e.g. 0503862598"
            className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
          />
        </div>

        <div>
          <label htmlFor="set-addr" className="block text-xs font-medium text-[#3F3F46]">
            Store address *
          </label>
          <input
            id="set-addr"
            type="text"
            required
            maxLength={160}
            value={storeAddress}
            onChange={(e) => setStoreAddress(e.target.value)}
            placeholder="Osu, Oxford Street · Accra, Ghana"
            className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="set-hours" className="block text-xs font-medium text-[#3F3F46]">
              Opening hours *
            </label>
            <input
              id="set-hours"
              type="text"
              required
              maxLength={100}
              value={storeHours}
              onChange={(e) => setStoreHours(e.target.value)}
              placeholder="Mon – Sat · 8:00 AM – 7:00 PM GMT"
              className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="set-free" className="block text-xs font-medium text-[#3F3F46]">
              Free delivery over (GH₵) *
            </label>
            <input
              id="set-free"
              type="number"
              min={0}
              max={1000000}
              required
              value={freeThreshold}
              onChange={(e) => setFreeThreshold(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingSettings}
          className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white transition-colors hover:bg-[#083523] disabled:opacity-60"
        >
          {savingSettings ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <span>Save store details</span>
          )}
        </button>
      </form>

      {/* Extra Staff Admin Emails */}
      <div className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-6 lg:col-span-6">
        <div>
          <p className="text-xs font-medium text-[#0C4A32]">Team Access</p>
          <h2 className="font-display mt-1 text-xl font-semibold text-[#111113]">
            Staff Admin Emails
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
            Add a trusted assistant’s Gmail so they can sign in with Google to
            upload products, adjust stock, and update order statuses. Only the
            primary owner can add/remove staff, manage Paystack payout records,
            or download the website package.
          </p>
        </div>

        <div className="border-y border-[#E4E4E7] py-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold text-[#111113]">
                {BOOTSTRAPPED_ADMIN_EMAIL}
              </p>
              <p className="text-xs text-[#0C4A32]">Primary Store Owner</p>
            </div>
            <span className="text-xs text-[#71717A] whitespace-nowrap">Always active</span>
          </div>
        </div>

        {isPrimaryOwner ? (
          <>
            <form onSubmit={handleAddStaff} className="space-y-3">
              {staffError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                >
                  {staffError}
                </p>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <div className="sm:col-span-3">
                  <label htmlFor="staff-email" className="block text-xs font-medium text-[#3F3F46]">
                    Staff Gmail address *
                  </label>
                  <input
                    id="staff-email"
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="assistant@gmail.com"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="staff-label" className="block text-xs font-medium text-[#3F3F46]">
                    Role label
                  </label>
                  <input
                    id="staff-label"
                    type="text"
                    maxLength={80}
                    value={staffLabel}
                    onChange={(e) => setStaffLabel(e.target.value)}
                    placeholder="Store Manager"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={addingStaff}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#111113] px-4 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-60 whitespace-nowrap"
              >
                {addingStaff ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                <span>{addingStaff ? 'Adding & sending link...' : 'Add admin & send link'}</span>
              </button>
            </form>

            {lastInvite && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#0C4A32]">
                      {lastInvite.autoEmailSent
                        ? `Login & register link emailed to ${lastInvite.email}`
                        : `Admin added — send login & register link to ${lastInvite.email}`}
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[#3F3F46]">
                      {lastInvite.autoEmailSent
                        ? 'A Firebase sign-in link was sent to their inbox. You can also send this direct invite link via Gmail, Mail, or WhatsApp:'
                        : 'Send this direct link to their mail so they can sign in with Google or register/login with their email:'}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5">
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#3F3F46]">
                    {lastInvite.inviteUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite(lastInvite.inviteUrl)}
                    className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#F4F4F5] px-2 text-[11px] font-medium text-[#111113] hover:bg-[#E4E4E7]"
                  >
                    {copiedInviteUrl ? (
                      <>
                        <Check className="h-3 w-3 text-[#0C4A32]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={lastInvite.gmailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#E02E24] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[#C42219]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Send via Gmail</span>
                  </a>
                  <a
                    href={lastInvite.mailtoUrl}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 text-[11px] font-semibold text-[#111113] transition-colors hover:bg-[#F4F4F5]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Open Mail App</span>
                  </a>
                  <a
                    href={lastInvite.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0C4A32] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[#083523]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Send on WhatsApp</span>
                  </a>
                </div>
              </div>
            )}

            {staffAdmins.length === 0 ? (
              <p className="text-xs text-[#71717A]">
                No extra staff admins added yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#E4E4E7] border-t border-[#E4E4E7]">
                {staffAdmins.map((member) => {
                  const rowPkg = buildAdminInvitePackage(member.email, member.label, false);
                  return (
                    <li
                      key={member.id}
                      className="flex items-center justify-between gap-2 py-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[#111113]">
                          {member.email}
                        </p>
                        <p className="text-xs text-[#52525B]">{member.label}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <a
                          href={rowPkg.gmailUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Send login & register link via Gmail to ${member.email}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 text-xs font-medium text-[#111113] hover:border-[#E02E24] hover:text-[#E02E24]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Mail link</span>
                        </a>
                        <button
                          type="button"
                          disabled={sendingInviteFor === member.id}
                          onClick={() => void handleResendStaffLink(member.id, member.label)}
                          title={`Send / copy login & register link for ${member.email}`}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] disabled:opacity-50"
                        >
                          {sendingInviteFor === member.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span className="hidden sm:inline">Invite</span>
                        </button>
                        {confirmRemoveEmail === member.id ? (
                          <button
                            type="button"
                            onClick={() => void handleRemoveStaff(member.id)}
                            className="h-8 cursor-pointer rounded-md bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap"
                          >
                            Confirm remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveEmail(member.id)}
                            aria-label={`Remove ${member.email}`}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#E4E4E7] text-[#71717A] hover:border-red-300 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : (
          <p className="text-xs text-[#52525B]">
            Signed in as a staff admin. Contact the primary owner (
            {BOOTSTRAPPED_ADMIN_EMAIL}) to manage team access.
          </p>
        )}
      </div>
    </div>
  );
}

interface LaunchTabProps {
  user: User;
  isPrimaryOwner: boolean;
  paystackConfigured: boolean;
  paystackMode: 'live' | 'test' | 'unconfigured';
  storeSettings: StoreSettings;
  liveProducts: Product[];
  liveOrders: Order[];
  withdrawals: Withdrawal[];
  onNotify: (msg: string) => void;
}

export function AdminLaunchTab({
  user,
  isPrimaryOwner,
  paystackConfigured,
  paystackMode,
  storeSettings,
  liveProducts,
  liveOrders,
  withdrawals,
  onNotify,
}: LaunchTabProps) {
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState('');
  const [copiedUrlKey, setCopiedUrlKey] = useState<string | null>(null);

  const siteOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const seoLinks = [
    { key: 'store', label: 'Store URL', url: `${siteOrigin}/` },
    { key: 'sitemap', label: 'Sitemap XML', url: `${siteOrigin}/sitemap.xml` },
    { key: 'robots', label: 'Robots TXT', url: `${siteOrigin}/robots.txt` },
  ];

  const handleCopySeoUrl = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrlKey(key);
      window.setTimeout(() => setCopiedUrlKey(null), 1800);
    } catch {
      onNotify('Copy failed — select and copy the link manually.');
    }
  };

  const handleDownloadZip = async () => {
    if (!isPrimaryOwner) return;
    setDownloadingZip(true);
    setZipError('');
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/admin/download-source', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        let message = 'Could not generate website ZIP package.';
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // Non-JSON error body
        }
        setZipError(message);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shopnexa-gh-website.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify('Downloaded shopnexa-gh-website.zip');
    } catch {
      setZipError('Network error while downloading. Please try again.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const checklist = [
    {
      done: true,
      label: 'Firebase database connected',
      detail: 'Products, orders, withdrawals, profiles, and store settings save live.',
    },
    {
      done: paystackConfigured,
      label: paystackConfigured
        ? `Paystack Ghana connected (${paystackMode})`
        : 'Add PAYSTACK_SECRET_KEY in Secrets',
      detail: 'Keeps your Paystack secret key strictly on the server — never inside the ZIP.',
    },
    {
      done: Boolean(storeSettings.supportEmail && storeSettings.whatsappNumber.trim()),
      label: 'Help Gmail & WhatsApp configured',
      detail: storeSettings.whatsappNumber.trim()
        ? `${storeSettings.supportEmail} · ${storeSettings.whatsappNumber}`
        : `${storeSettings.supportEmail} (add WhatsApp in Settings & Team)`,
    },
    {
      done: liveProducts.length > 0,
      label: `Custom product published (${liveProducts.length} posted)`,
      detail: 'Upload your own photos under Products & Pictures and hide starter items anytime.',
    },
  ];

  return (
    <div className="mt-8 space-y-8">
      {/* Primary Download Card */}
      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#0C4A32]">
              Ready-to-Upload Website Package
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#111113]">
              Download ShopNexa GH (.zip)
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
              Packages your complete storefront, Express Paystack server, studio
              product images, Firebase config, security rules, and{' '}
              <span className="font-medium text-[#111113]">README.md</span>{' '}
              hosting guide. Secret files (<span className="font-mono text-xs">.env</span>)
              and build caches are automatically excluded so your keys stay safe.
            </p>
            {zipError && (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                {zipError}
              </p>
            )}
          </div>

          <div className="shrink-0">
            {isPrimaryOwner ? (
              <button
                type="button"
                disabled={downloadingZip}
                onClick={() => void handleDownloadZip()}
                className="inline-flex h-12 cursor-pointer items-center gap-2.5 rounded-lg bg-[#0C4A32] px-6 text-sm font-medium text-white transition-colors hover:bg-[#083523] disabled:opacity-60 whitespace-nowrap"
              >
                {downloadingZip ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>
                  {downloadingZip ? 'Building ZIP...' : 'Download Website (.zip)'}
                </span>
              </button>
            ) : (
              <p className="text-xs text-[#52525B]">
                Only primary owner ({BOOTSTRAPPED_ADMIN_EMAIL}) can download source.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Data Backups + Launch Checklist */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Data Exports */}
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 lg:col-span-5">
          <h3 className="font-display text-lg font-semibold text-[#111113]">
            Export &amp; Backup Store Data
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
            Download your live orders, withdrawal ledger, or a full JSON backup
            for accounting and Excel.
          </p>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                exportFullBackupJson({
                  settings: storeSettings,
                  products: liveProducts,
                  orders: liveOrders,
                  withdrawals,
                });
                onNotify('Downloaded full JSON backup');
              }}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-between rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-4 text-xs font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5]"
            >
              <span className="inline-flex items-center gap-2">
                <FileJson className="h-4 w-4 text-[#0C4A32]" />
                <span>Full Store Backup (.json)</span>
              </span>
              <span className="text-[#71717A] tabular-nums">
                {liveProducts.length} items
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportOrdersCsv(liveOrders);
                onNotify('Exported orders CSV');
              }}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-between rounded-lg border border-[#E4E4E7] bg-white px-4 text-xs font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5]"
            >
              <span className="inline-flex items-center gap-2">
                <FileDown className="h-4 w-4 text-[#0C4A32]" />
                <span>Export Orders (.csv)</span>
              </span>
              <span className="text-[#71717A] tabular-nums">
                {liveOrders.length} rows
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportWithdrawalsCsv(withdrawals);
                onNotify('Exported withdrawals CSV');
              }}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-between rounded-lg border border-[#E4E4E7] bg-white px-4 text-xs font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5]"
            >
              <span className="inline-flex items-center gap-2">
                <FileDown className="h-4 w-4 text-[#0C4A32]" />
                <span>Export Withdrawals (.csv)</span>
              </span>
              <span className="text-[#71717A] tabular-nums">
                {withdrawals.length} rows
              </span>
            </button>
          </div>
        </div>

        {/* Checklist */}
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-lg font-semibold text-[#111113]">
              Launch Checklist
            </h3>
            <a
              href="https://console.firebase.google.com/project/mercurial-bee-6g33w/authentication/providers"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0C4A32] hover:underline whitespace-nowrap"
            >
              <span>Firebase Auth Console</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <ul className="mt-4 divide-y divide-[#E4E4E7]">
            {checklist.map((item) => (
              <li key={item.label} className="flex items-start gap-3 py-3 text-sm">
                {item.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0C4A32]" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" />
                )}
                <div>
                  <p className="font-medium text-[#111113]">{item.label}</p>
                  <p className="text-xs text-[#52525B]">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Quick Upload Guide (Render / Railway) */}
      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6">
        <h3 className="font-display text-lg font-semibold text-[#111113]">
          How to Upload Your Downloaded Website (Render or Railway)
        </h3>
        <ol className="mt-4 grid grid-cols-1 gap-6 text-sm text-[#52525B] md:grid-cols-3">
          <li>
            <p className="font-semibold text-[#111113]">1. Unzip &amp; push to GitHub</p>
            <p className="mt-1 text-xs leading-relaxed">
              Unzip <span className="font-mono">shopnexa-gh-website.zip</span>{' '}
              and upload the folder to a private GitHub repository.
            </p>
          </li>
          <li>
            <p className="font-semibold text-[#111113]">2. Deploy as a Node Web Service</p>
            <p className="mt-1 text-xs leading-relaxed">
              On Render or Railway, set Build Command to{' '}
              <span className="font-mono">npm install &amp;&amp; npm run build</span>{' '}
              and Start Command to <span className="font-mono">npx tsx server.ts</span>.
              Add <span className="font-mono">NODE_ENV=production</span> and{' '}
              <span className="font-mono">PAYSTACK_SECRET_KEY</span> in Environment Variables.
            </p>
          </li>
          <li>
            <p className="font-semibold text-[#111113]">3. Authorize your domain</p>
            <p className="mt-1 text-xs leading-relaxed">
              In Firebase Console → Authentication → Settings → Authorized
              domains, add your live website URL so Google, email, and SMS
              sign-in work smoothly.
            </p>
          </li>
        </ol>
      </div>

      {/* Search Engines & Social Sharing (SEO) */}
      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[#0C4A32]" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#111113]">
              Get Listed on Google, Bing, Yahoo &amp; Social Media
            </h3>
          </div>
          <span className="text-xs font-medium text-[#0C4A32]">
            SEO, Sitemap &amp; Share Cards ready
          </span>
        </div>
        <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-[#52525B]">
          Your store already includes search-engine metadata, Schema.org
          OnlineStore &amp; Product data, WhatsApp/Facebook/X share cards,{' '}
          <span className="font-mono">robots.txt</span>, and a live{' '}
          <span className="font-mono">sitemap.xml</span>. Once your site is
          hosted on your public domain, submit your sitemap once to the free
          portals below so shoppers everywhere can find you.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {seoLinks.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#111113]">
                  {item.label}
                </p>
                <p className="truncate font-mono text-[11px] text-[#52525B]">
                  {item.url}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopySeoUrl(item.key, item.url)}
                aria-label={`Copy ${item.label}`}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] whitespace-nowrap"
              >
                {copiedUrlKey === item.key ? (
                  <>
                    <Check className="h-3 w-3 text-[#0C4A32]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          {[
            {
              label: 'Google Search Console',
              href: 'https://search.google.com/search-console/welcome',
            },
            {
              label: 'Bing / Yahoo / DuckDuckGo',
              href: 'https://www.bing.com/webmasters/about',
            },
            {
              label: 'Google Business Profile (Maps)',
              href: 'https://www.google.com/business/',
            },
            {
              label: 'Yandex Webmaster',
              href: 'https://webmaster.yandex.com/',
            },
          ].map((portal) => (
            <a
              key={portal.label}
              href={portal.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3.5 text-xs font-medium text-[#111113] transition-colors hover:border-[#0C4A32] hover:text-[#0C4A32] whitespace-nowrap"
            >
              <span>{portal.label}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
