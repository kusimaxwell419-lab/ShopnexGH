import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  ImagePlus,
  Loader2,
  LogOut,
  Mail,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  resendVerificationEmailForCurrentUser,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import {
  CATEGORIES,
  DEFAULT_SNEAKER_SIZES,
  getProductExpressFeeGhs,
  SHOP_LOGO_URL,
  STUDIO_PRESET_IMAGES,
} from '../data/catalog';
import {
  BuyerMessage,
  Category,
  Order,
  OrderStatus,
  Product,
  StaffAdmin,
  StoreSettings,
  Withdrawal,
  WithdrawalMethodId,
  WithdrawalStatus,
} from '../types/store';
import { exportOrdersCsv, exportWithdrawalsCsv } from '../utils/exportData';
import { formatGHS, formatShortDate } from '../utils/format';
import { processAndUploadProductImage } from '../utils/imageUpload';
import { AdminChatInbox } from './AdminChatInbox';
import { AdminLaunchTab, AdminSettingsTab } from './AdminSettingsLaunchTabs';
import { ResilientImage } from './ResilientImage';

interface EmailLinkGateStatus {
  needsEmailConfirm: boolean;
  error: string;
  busy: boolean;
  onConfirmEmail: (email: string) => Promise<void>;
}

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isPrimaryOwner: boolean;
  storeSettings: StoreSettings;
  staffAdmins: StaffAdmin[];
  liveProducts: Product[];
  starterProducts: Product[];
  orders: Order[];
  withdrawals: Withdrawal[];
  buyerMessages: BuyerMessage[];
  onUpdateSettings: (next: StoreSettings) => Promise<void>;
  onNotify: (msg: string) => void;
  invitedEmail?: string;
  invitedRole?: string;
  onOpenEmailAccount?: () => void;
  onRefreshAdminStatus?: () => Promise<void>;
  emailLinkStatus?: EmailLinkGateStatus;
}

type AdminTab = 'products' | 'chat' | 'withdrawals' | 'orders' | 'settings' | 'launch';

interface PaystackStatus {
  configured: boolean;
  mode: 'live' | 'test' | 'unconfigured';
  missingFields?: string[];
  keyIssue?: 'public_key_used' | 'invalid_format' | null;
}

interface BankOption {
  name: string;
  code: string;
  type: string;
}

const WITHDRAWAL_METHODS: { id: WithdrawalMethodId; label: string; hint: string }[] = [
  { id: 'mtn_momo', label: 'MTN MoMo', hint: '024 / 054 / 055 / 059 / 053' },
  { id: 'telecel_cash', label: 'Telecel Cash', hint: '020 / 050' },
  { id: 'airteltigo_money', label: 'AirtelTigo Money', hint: '027 / 057 / 026 / 056' },
  { id: 'bank_transfer', label: 'Ghana Bank Account', hint: 'GCB, Ecobank, Fidelity, Stanbic, etc.' },
];

const ORDER_STATUSES: OrderStatus[] = [
  'Confirmed',
  'Preparing Shipment',
  'In Transit',
  'Delivered',
];

const WITHDRAWAL_STATUSES: WithdrawalStatus[] = [
  'Pending',
  'Processing',
  'Completed',
  'Cancelled',
];

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function AdminDashboard({
  user,
  authReady,
  isAdmin,
  isPrimaryOwner,
  storeSettings,
  staffAdmins,
  liveProducts,
  starterProducts,
  orders,
  withdrawals,
  buyerMessages,
  onUpdateSettings,
  onNotify,
  invitedEmail,
  invitedRole,
  onOpenEmailAccount,
  onRefreshAdminStatus,
  emailLinkStatus,
}: AdminDashboardProps) {
  const [inviteConfirmEmail, setInviteConfirmEmail] = useState(invitedEmail ?? '');
  const [resendingVerification, setResendingVerification] = useState(false);
  const [refreshingAccess, setRefreshingAccess] = useState(false);

  const [tab, setTab] = useState<AdminTab>(() => {
    if (typeof window === 'undefined') return 'products';
    const t = new URLSearchParams(window.location.search).get('tab');
    if (
      t === 'chat' ||
      t === 'withdrawals' ||
      t === 'orders' ||
      t === 'settings' ||
      t === 'launch'
    ) {
      return t;
    }
    return 'products';
  });
  const [showStarterPanel, setShowStarterPanel] = useState(true);
  const [starterFilter, setStarterFilter] = useState('');
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);
  const [updatingStarter, setUpdatingStarter] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Product form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('Ladies');
  const [priceGhs, setPriceGhs] = useState('');
  const [compareAtGhs, setCompareAtGhs] = useState('');
  const [expressFeeGhs, setExpressFeeGhs] = useState('');
  const [inStockCount, setInStockCount] = useState('10');
  const [shortSpec, setShortSpec] = useState('');
  const [description, setDescription] = useState('');
  const [variantLabel, setVariantLabel] = useState('Size');
  const [variantsText, setVariantsText] = useState('S, M, L, XL');
  const [highlightsText, setHighlightsText] = useState('');
  const [statusNote, setStatusNote] = useState('New Arrival');
  const [warrantyNote, setWarrantyNote] = useState('7-day exchange across Ghana');
  const [sku, setSku] = useState('');
  const [productImages, setProductImages] = useState<string[]>([
    STUDIO_PRESET_IMAGES[1].url,
  ]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [featured, setFeatured] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadNote, setUploadNote] = useState('');
  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [aiCopyNote, setAiCopyNote] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [productError, setProductError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showPresets, setShowPresets] = useState(false);

  const MAX_PRODUCT_IMAGES = 6;
  const isDefaultOnlyPreset =
    productImages.length === 1 &&
    !editingId &&
    productImages[0] === STUDIO_PRESET_IMAGES[1].url &&
    !uploadNote;

  // Paystack & Withdrawals state
  const [paystackStatus, setPaystackStatus] = useState<PaystackStatus>({
    configured: false,
    mode: 'unconfigured',
    missingFields: [],
    keyIssue: null,
  });
  const [checkingPaystack, setCheckingPaystack] = useState(false);
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [wdMethod, setWdMethod] = useState<WithdrawalMethodId>('mtn_momo');
  const [wdBankCode, setWdBankCode] = useState('GH040100');
  const [wdAccountName, setWdAccountName] = useState('');
  const [wdAccountNumber, setWdAccountNumber] = useState('');
  const [wdAmount, setWdAmount] = useState('');
  const [wdNote, setWdNote] = useState('');
  const [submittingWd, setSubmittingWd] = useState(false);
  const [wdError, setWdError] = useState('');

  const fetchPaystackInfo = async () => {
    if (!user || !isAdmin) return;
    setCheckingPaystack(true);
    try {
      const [statusRes, bankRes] = await Promise.all([
        fetch('/api/paystack/status'),
        fetch('/api/paystack/banks'),
      ]);
      if (statusRes.ok) {
        const s = (await statusRes.json()) as PaystackStatus;
        setPaystackStatus(s);
      }
      if (bankRes.ok) {
        const b = (await bankRes.json()) as { banks?: BankOption[] };
        if (Array.isArray(b.banks)) setBanks(b.banks);
      }
    } catch {
      // Non-fatal in case dev server is restarting
    } finally {
      setCheckingPaystack(false);
    }
  };

  useEffect(() => {
    if (authReady && user && isAdmin) {
      void fetchPaystackInfo();
    }
  }, [authReady, user?.uid, isAdmin]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Could not complete Google sign-in. Please allow popups and try again.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const resetProductForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Ladies');
    setPriceGhs('');
    setCompareAtGhs('');
    setExpressFeeGhs('');
    setInStockCount('10');
    setShortSpec('');
    setDescription('');
    setVariantLabel('Size');
    setVariantsText('S, M, L, XL');
    setHighlightsText('');
    setStatusNote('New Arrival');
    setWarrantyNote('7-day exchange across Ghana');
    setSku('');
    setProductImages([STUDIO_PRESET_IMAGES[1].url]);
    setImageUrlInput('');
    setImageAlt('');
    setFeatured(true);
    setIsActive(true);
    setUploadNote('');
    setAiCopyNote('');
    setProductError('');
  };

  const buildInitialGallery = (p: Product): string[] => {
    const list: string[] = [];
    if (p.image) list.push(p.image);
    if (Array.isArray(p.images)) {
      for (const src of p.images) {
        if (src && !list.includes(src) && list.length < MAX_PRODUCT_IMAGES) {
          list.push(src);
        }
      }
    }
    return list.length > 0 ? list : [STUDIO_PRESET_IMAGES[1].url];
  };

  const startEditing = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setCategory(p.category);
    setPriceGhs(String(p.priceGhs));
    setCompareAtGhs(p.compareAtGhs ? String(p.compareAtGhs) : '');
    setExpressFeeGhs(
      typeof p.expressFeeGhs === 'number' && Number.isFinite(p.expressFeeGhs)
        ? String(p.expressFeeGhs)
        : '',
    );
    setInStockCount(String(p.inStockCount));
    setShortSpec(p.shortSpec);
    setDescription(p.description);
    setVariantLabel(p.variantLabel);
    setVariantsText(p.variants.join(', '));
    setHighlightsText(p.highlights.join('\n'));
    setStatusNote(p.statusNote ?? '');
    setWarrantyNote(p.warrantyNote);
    setSku(p.sku);
    setProductImages(buildInitialGallery(p));
    setImageUrlInput('');
    setImageAlt(p.imageAlt);
    setFeatured(p.featured);
    setIsActive(p.isActive !== false);
    setProductError('');
    setUploadNote('');
    setAiCopyNote('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const copyStarterToForm = (p: Product) => {
    setEditingId(null);
    setName(p.name);
    setCategory(p.category);
    setPriceGhs(String(p.priceGhs));
    setCompareAtGhs(p.compareAtGhs ? String(p.compareAtGhs) : '');
    setExpressFeeGhs(
      typeof p.expressFeeGhs === 'number' && Number.isFinite(p.expressFeeGhs)
        ? String(p.expressFeeGhs)
        : '',
    );
    setInStockCount(String(p.inStockCount));
    setShortSpec(p.shortSpec);
    setDescription(p.description);
    setVariantLabel(p.variantLabel);
    setVariantsText(p.variants.join(', '));
    setHighlightsText(p.highlights.join('\n'));
    setStatusNote(p.statusNote ?? '');
    setWarrantyNote(p.warrantyNote);
    setSku(`${p.sku}-LIVE`.slice(0, 40));
    setProductImages(buildInitialGallery(p));
    setImageUrlInput('');
    setImageAlt(p.imageAlt);
    setFeatured(p.featured);
    setIsActive(true);
    setProductError('');
    setAiCopyNote('');
    setUploadNote('Starter item loaded — swap or add more photos and click Publish.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleAllStarters = async () => {
    setUpdatingStarter(true);
    try {
      const nextHide = !storeSettings.hideAllStarterProducts;
      await onUpdateSettings({
        ...storeSettings,
        hideAllStarterProducts: nextHide,
      });
      onNotify(
        nextHide
          ? 'All built-in starter items hidden from storefront'
          : 'Built-in starter items restored to storefront',
      );
    } finally {
      setUpdatingStarter(false);
    }
  };

  const handleToggleSingleStarter = async (starterId: string, label: string) => {
    setUpdatingStarter(true);
    try {
      const current = new Set(storeSettings.hiddenStarterIds);
      const willHide = !current.has(starterId);
      if (willHide) current.add(starterId);
      else current.delete(starterId);
      await onUpdateSettings({
        ...storeSettings,
        hiddenStarterIds: Array.from(current),
      });
      onNotify(
        willHide
          ? `Hid starter item "${label}"`
          : `Showing starter item "${label}"`,
      );
    } finally {
      setUpdatingStarter(false);
    }
  };

  const isValidSingleImage = (src: string) =>
    src.length > 0 &&
    src.length <= 280000 &&
    (src.startsWith('https://') ||
      src.startsWith('/src/assets/images/') ||
      /^data:image\/(jpeg|jpg|png|webp);base64,/.test(src));

  const handleAutoDescribeImages = async (
    imagesOverride?: string[],
    opts?: { overwrite?: boolean },
  ) => {
    if (!user) return;
    const sourceImages = (imagesOverride ?? productImages).filter(Boolean).slice(0, 3);
    if (sourceImages.length === 0) {
      setProductError('Add at least one product photo first.');
      return;
    }
    const overwrite = Boolean(opts?.overwrite);

    setGeneratingCopy(true);
    setAiCopyNote('Reading photo to write 1-line quality & description...');
    if (overwrite) setProductError('');

    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/describe-product', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          images: sourceImages,
          name: name.trim(),
          category,
        }),
      });
      const data = (await res.json()) as {
        shortSpec?: string;
        description?: string;
        highlights?: string[];
        suggestedName?: string;
        error?: string;
      };
      if (!res.ok || !data.shortSpec || !data.description) {
        setAiCopyNote('');
        setProductError(
          data.error || 'Could not auto-write details from this photo. Try again or type manually.',
        );
        return;
      }

      if (overwrite || !shortSpec.trim()) {
        setShortSpec(data.shortSpec);
      }
      if (overwrite || !description.trim()) {
        setDescription(data.description);
      }
      if (
        (overwrite || !highlightsText.trim()) &&
        Array.isArray(data.highlights) &&
        data.highlights.length > 0
      ) {
        setHighlightsText(data.highlights.join('\n'));
      }
      if (!name.trim() && data.suggestedName) {
        setName(data.suggestedName);
      }
      if (!imageAlt.trim() && (name.trim() || data.suggestedName)) {
        setImageAlt(name.trim() || data.suggestedName || '');
      }
      setProductError('');
      setAiCopyNote('Auto-filled 1-line quality & description from photo — feel free to edit.');
    } catch {
      setAiCopyNote('');
      setProductError('Could not reach the server to analyze this photo. Please try again.');
    } finally {
      setGeneratingCopy(false);
    }
  };

  const handleImageFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    if (fileList.length === 0) return;

    const baseList = isDefaultOnlyPreset ? [] : productImages;
    const slotsLeft = MAX_PRODUCT_IMAGES - baseList.length;
    if (slotsLeft <= 0) {
      setProductError(`Maximum ${MAX_PRODUCT_IMAGES} photos per product. Remove one to add another.`);
      e.target.value = '';
      return;
    }

    const toProcess = fileList.slice(0, slotsLeft);
    setUploadingImage(true);
    setProductError('');
    setUploadNote('');
    try {
      const uploaded: string[] = [];
      let storageCount = 0;
      for (const file of toProcess) {
        const result = await processAndUploadProductImage(
          file,
          sku || name || 'product',
        );
        uploaded.push(result.url);
        if (result.mode === 'storage') storageCount += 1;
      }
      const next = [...baseList, ...uploaded].slice(0, MAX_PRODUCT_IMAGES);
      setProductImages(next);
      if (!imageAlt && name) setImageAlt(name);
      const skipped = fileList.length - toProcess.length;
      setUploadNote(
        storageCount === uploaded.length
          ? `Added ${uploaded.length} photo${uploaded.length > 1 ? 's' : ''} (${next.length}/${MAX_PRODUCT_IMAGES}) via Firebase Storage.${skipped > 0 ? ` ${skipped} skipped (max ${MAX_PRODUCT_IMAGES}).` : ''}`
          : `Added ${uploaded.length} optimized photo${uploaded.length > 1 ? 's' : ''} (${next.length}/${MAX_PRODUCT_IMAGES}).${skipped > 0 ? ` ${skipped} skipped (max ${MAX_PRODUCT_IMAGES}).` : ''}`,
      );
      if (!shortSpec.trim() || !description.trim()) {
        void handleAutoDescribeImages(next, { overwrite: false });
      }
    } catch (err) {
      setProductError(
        err instanceof Error ? err.message : 'Failed to process selected image(s).',
      );
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('https://') || trimmed.length > 280000) {
      setProductError('Please paste a valid https:// image link.');
      return;
    }
    const baseList = isDefaultOnlyPreset ? [] : productImages;
    if (baseList.length >= MAX_PRODUCT_IMAGES) {
      setProductError(`Maximum ${MAX_PRODUCT_IMAGES} photos per product. Remove one first.`);
      return;
    }
    if (baseList.includes(trimmed)) {
      setImageUrlInput('');
      return;
    }
    const next = [...baseList, trimmed];
    setProductImages(next);
    setImageUrlInput('');
    setProductError('');
    setUploadNote(`Added photo link (${next.length}/${MAX_PRODUCT_IMAGES}).`);
  };

  const handleSetCoverImage = (idx: number) => {
    if (idx <= 0 || idx >= productImages.length) return;
    setProductImages((prev) => {
      const chosen = prev[idx];
      return [chosen, ...prev.filter((_, i) => i !== idx)];
    });
    setUploadNote('Updated main cover photo.');
  };

  const handleRemoveImage = (idx: number) => {
    setProductImages((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProductError('');

    const parsedPrice = Number(priceGhs);
    const parsedCompare = compareAtGhs.trim() ? Number(compareAtGhs) : undefined;
    const parsedExpress = expressFeeGhs.trim() !== '' ? Number(expressFeeGhs) : undefined;
    const parsedStock = Math.max(0, Math.floor(Number(inStockCount) || 0));

    if (name.trim().length < 2 || name.trim().length > 120) {
      setProductError('Product name must be 2 to 120 characters.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 1000000) {
      setProductError('Enter a valid price in GH₵.');
      return;
    }
    if (
      parsedCompare !== undefined &&
      (!Number.isFinite(parsedCompare) || parsedCompare <= 0 || parsedCompare > 1000000)
    ) {
      setProductError('Compare-at price must be a valid positive number.');
      return;
    }
    if (
      parsedExpress !== undefined &&
      (!Number.isFinite(parsedExpress) || parsedExpress < 0 || parsedExpress > 10000)
    ) {
      setProductError('Express delivery fee per item must be between 0 and 10,000 GH₵.');
      return;
    }
    if (shortSpec.trim().length < 2) {
      setProductError('Enter a short summary line (at least 2 characters).');
      return;
    }
    if (description.trim().length < 5) {
      setProductError('Enter a product description (at least 5 characters).');
      return;
    }

    const cleanedImages = productImages
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_PRODUCT_IMAGES);

    if (
      cleanedImages.length === 0 ||
      !cleanedImages.every((src) => isValidSingleImage(src))
    ) {
      setProductError(
        'Please upload at least 1 photo, choose a studio preset, or add valid https:// image links.',
      );
      return;
    }

    const totalInlineBytes =
      cleanedImages[0].length +
      cleanedImages.reduce((sum, s) => sum + s.length, 0);
    if (totalInlineBytes > 920000) {
      setProductError(
        'Combined photo size is too large for a single product. Remove 1 photo or use smaller files / https:// links.',
      );
      return;
    }

    const primaryImage = cleanedImages[0];

    const variants = variantsText
      .split(',')
      .map((v) => v.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 15);
    if (variants.length === 0) {
      if (category === 'Sneakers') {
        variants.push(...DEFAULT_SNEAKER_SIZES);
      } else {
        variants.push('Standard');
      }
    }

    const highlights = highlightsText
      .split('\n')
      .map((h) => h.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 8);

    const safeSku =
      (sku.trim() || `SNX-${category.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 40) || 'SNX-ITEM';

    const docId = editingId ?? makeSafeId('prd');
    const path = `products/${docId}`;

    setSavingProduct(true);
    try {
      if (editingId) {
        const updatePayload: Record<string, unknown> = {
          name: name.trim().slice(0, 120),
          category,
          priceGhs: parsedPrice,
          shortSpec: shortSpec.trim().slice(0, 160),
          description: description.trim().slice(0, 2000),
          highlights,
          variantLabel: (variantLabel.trim() || 'Option').slice(0, 40),
          variants,
          inStockCount: parsedStock,
          image: primaryImage,
          images: cleanedImages,
          imageAlt: (imageAlt.trim() || name.trim()).slice(0, 200),
          featured,
          sku: safeSku,
          warrantyNote: (warrantyNote.trim() || '7-day exchange guarantee').slice(0, 140),
          isActive,
          updatedAt: serverTimestamp(),
        };
        if (parsedCompare !== undefined) {
          updatePayload.compareAtGhs = parsedCompare;
        }
        if (parsedExpress !== undefined) {
          updatePayload.expressFeeGhs = parsedExpress;
        }
        if (statusNote.trim()) {
          updatePayload.statusNote = statusNote.trim().slice(0, 40);
        }
        await updateDoc(doc(db, 'products', editingId), updatePayload);
        onNotify(`Updated "${name.trim()}" (${cleanedImages.length} photo${cleanedImages.length > 1 ? 's' : ''})`);
      } else {
        const createPayload: Record<string, unknown> = {
          name: name.trim().slice(0, 120),
          category,
          priceGhs: parsedPrice,
          shortSpec: shortSpec.trim().slice(0, 160),
          description: description.trim().slice(0, 2000),
          highlights,
          variantLabel: (variantLabel.trim() || 'Option').slice(0, 40),
          variants,
          inStockCount: parsedStock,
          rating: 5.0,
          reviewCount: 0,
          image: primaryImage,
          images: cleanedImages,
          imageAlt: (imageAlt.trim() || name.trim()).slice(0, 200),
          featured,
          sku: safeSku,
          warrantyNote: (warrantyNote.trim() || '7-day exchange guarantee').slice(0, 140),
          isActive,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (parsedCompare !== undefined) {
          createPayload.compareAtGhs = parsedCompare;
        }
        if (parsedExpress !== undefined) {
          createPayload.expressFeeGhs = parsedExpress;
        }
        if (statusNote.trim()) {
          createPayload.statusNote = statusNote.trim().slice(0, 40);
        }
        await setDoc(doc(db, 'products', docId), createPayload);
        onNotify(
          `Published "${name.trim()}" with ${cleanedImages.length} photo${cleanedImages.length > 1 ? 's' : ''}`,
        );
      }
      resetProductForm();
    } catch (err) {
      setProductError(
        'Could not save product. Check that you are signed in with the verified admin account.',
      );
      handleFirestoreError(
        err,
        editingId ? OperationType.UPDATE : OperationType.CREATE,
        path,
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleAdjustStock = async (p: Product, delta: number) => {
    const nextStock = Math.max(0, p.inStockCount + delta);
    try {
      await updateDoc(doc(db, 'products', p.id), {
        inStockCount: nextStock,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${p.id}`);
    }
  };

  const handleQuickSaveLivePrice = async (p: Product) => {
    const raw = (priceDrafts[p.id] ?? String(p.priceGhs)).trim();
    const nextPrice = Number(raw);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0 || nextPrice > 1000000) {
      onNotify('Enter a valid price in GH₵ (greater than 0).');
      return;
    }
    if (nextPrice === p.priceGhs) return;
    setSavingPriceId(p.id);
    try {
      await updateDoc(doc(db, 'products', p.id), {
        priceGhs: nextPrice,
        updatedAt: serverTimestamp(),
      });
      setPriceDrafts((prev) => {
        const copy = { ...prev };
        delete copy[p.id];
        return copy;
      });
      onNotify(`Updated "${p.name}" price to ${formatGHS(nextPrice)}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${p.id}`);
    } finally {
      setSavingPriceId(null);
    }
  };

  const handleQuickSaveStarterPrice = async (st: Product) => {
    if (!user) return;
    const raw = (priceDrafts[st.id] ?? String(st.priceGhs)).trim();
    const nextPrice = Number(raw);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0 || nextPrice > 1000000) {
      onNotify('Enter a valid price in GH₵ (greater than 0).');
      return;
    }
    setSavingPriceId(st.id);
    const docId = makeSafeId('prd');
    const safeSku = `${st.sku}-P`
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 40) || 'SNX-ITEM';
    const gallery = buildInitialGallery(st).slice(0, MAX_PRODUCT_IMAGES);
    const payload: Record<string, unknown> = {
      name: st.name.trim().slice(0, 120),
      category: st.category,
      priceGhs: nextPrice,
      shortSpec: st.shortSpec.trim().slice(0, 160),
      description: st.description.trim().slice(0, 2000),
      highlights: st.highlights.map((h) => h.trim().slice(0, 200)).filter(Boolean).slice(0, 8),
      variantLabel: (st.variantLabel.trim() || 'Option').slice(0, 40),
      variants: st.variants.map((v) => v.trim().slice(0, 40)).filter(Boolean).slice(0, 15),
      inStockCount: Math.max(0, Math.floor(st.inStockCount)),
      rating: Math.min(5, Math.max(0, st.rating)),
      reviewCount: Math.max(0, Math.floor(st.reviewCount)),
      image: gallery[0],
      images: gallery,
      imageAlt: (st.imageAlt.trim() || st.name.trim()).slice(0, 200),
      featured: Boolean(st.featured),
      sku: safeSku,
      warrantyNote: (st.warrantyNote.trim() || '7-day exchange guarantee').slice(0, 140),
      isActive: true,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (st.compareAtGhs && st.compareAtGhs > nextPrice && st.compareAtGhs <= 1000000) {
      payload.compareAtGhs = st.compareAtGhs;
    }
    if (st.statusNote && st.statusNote.trim()) {
      payload.statusNote = st.statusNote.trim().slice(0, 40);
    }

    try {
      await setDoc(doc(db, 'products', docId), payload);
      const nextHidden = Array.from(new Set([...storeSettings.hiddenStarterIds, st.id]));
      await onUpdateSettings({
        ...storeSettings,
        hiddenStarterIds: nextHidden,
      });
      setPriceDrafts((prev) => {
        const copy = { ...prev };
        delete copy[st.id];
        return copy;
      });
      onNotify(`Saved "${st.name}" at ${formatGHS(nextPrice)} in your live store`);
    } catch (err) {
      onNotify('Could not save price. Check that you are signed in as admin.');
      handleFirestoreError(err, OperationType.CREATE, `products/${docId}`);
    } finally {
      setSavingPriceId(null);
    }
  };

  const handleToggleActive = async (p: Product) => {
    try {
      await updateDoc(doc(db, 'products', p.id), {
        isActive: p.isActive === false,
        updatedAt: serverTimestamp(),
      });
      onNotify(
        p.isActive === false
          ? `"${p.name}" is now visible in store`
          : `"${p.name}" hidden from store`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${p.id}`);
    }
  };

  const handleDeleteProduct = async (productId: string, productName: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
      setConfirmDeleteId(null);
      if (editingId === productId) resetProductForm();
      onNotify(`Deleted "${productName}"`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status,
        updatedAt: serverTimestamp(),
      });
      onNotify(`Order #${orderId} updated to ${status}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleRecordInstallmentPayment = async (order: Order) => {
    const currentPaid = Number(order.depositPaidGhs ?? 0);
    const currentBal = Number(order.balanceDueGhs ?? 0);
    if (currentBal <= 0) return;
    const stepAmt = Number(order.installmentAmountGhs ?? currentBal);
    const paymentAmt = Math.min(currentBal, Math.max(1, stepAmt));
    const nextPaid = Math.min(
      order.totalGhs,
      Math.round((currentPaid + paymentAmt) * 100) / 100,
    );
    const nextBal = Math.max(0, Math.round((order.totalGhs - nextPaid) * 100) / 100);
    const nextDue =
      nextBal <= 0
        ? 'Settled in full'
        : new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);

    try {
      await updateDoc(doc(db, 'orders', order.id), {
        depositPaidGhs: nextPaid,
        balanceDueGhs: nextBal,
        nextDueDate: nextDue,
        updatedAt: serverTimestamp(),
      });
      onNotify(
        nextBal <= 0
          ? `Order #${order.id} Pay Small Small balance settled in full!`
          : `Recorded ${formatGHS(paymentAmt)} for #${order.id} (${formatGHS(nextBal)} left)`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleCreateWithdrawal = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setWdError('');

    const amountNum = Number(wdAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 5000000) {
      setWdError('Enter a valid withdrawal amount in GH₵.');
      return;
    }
    if (wdAccountName.trim().length < 2) {
      setWdError('Enter the recipient account holder name.');
      return;
    }
    const cleanNum = wdAccountNumber.replace(/\s+/g, '');
    if (cleanNum.length < 6 || cleanNum.length > 40) {
      setWdError('Enter a valid MoMo number or bank account number.');
      return;
    }

    const methodInfo =
      WITHDRAWAL_METHODS.find((m) => m.id === wdMethod) ?? WITHDRAWAL_METHODS[0];
    const selectedBank = banks.find((b) => b.code === wdBankCode);
    const refCode = `WD-${Math.floor(100000 + Math.random() * 900000)}`;
    const wdDocId = makeSafeId('wd');

    setSubmittingWd(true);
    try {
      const noteToSave = wdNote.trim();

      const payload: Record<string, unknown> = {
        reference: refCode,
        amountGhs: amountNum,
        method: wdMethod,
        methodLabel: methodInfo.label,
        accountName: wdAccountName.trim().slice(0, 100),
        accountNumber: cleanNum.slice(0, 40),
        status: 'Pending',
        requestedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (wdMethod === 'bank_transfer' && selectedBank?.name) {
        payload.bankName = selectedBank.name.slice(0, 80);
      }
      if (noteToSave) {
        payload.note = noteToSave.slice(0, 240);
      }

      await setDoc(doc(db, 'withdrawals', wdDocId), payload);
      setWdAmount('');
      setWdNote('');
      onNotify(
        `Withdrawal ${refCode} (${formatGHS(amountNum)}) recorded — settle payouts from your Paystack Dashboard`,
      );
    } catch (err) {
      setWdError('Could not save withdrawal request.');
      handleFirestoreError(err, OperationType.CREATE, `withdrawals/${wdDocId}`);
    } finally {
      setSubmittingWd(false);
    }
  };

  const handleUpdateWithdrawalStatus = async (
    id: string,
    status: WithdrawalStatus,
  ) => {
    try {
      await updateDoc(doc(db, 'withdrawals', id), {
        status,
        updatedAt: serverTimestamp(),
      });
      onNotify(`Withdrawal updated to ${status}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${id}`);
    }
  };

  // Calculations
  const liveOrders = orders.filter((o) => o.source === 'firestore');
  const totalRevenueGhs = liveOrders.reduce((s, o) => s + o.totalGhs, 0);
  const totalWithdrawnGhs = withdrawals
    .filter((w) => w.status !== 'Cancelled')
    .reduce((s, w) => s + w.amountGhs, 0);
  const ledgerBalanceGhs = Math.max(0, totalRevenueGhs - totalWithdrawnGhs);
  const displayBalanceGhs = ledgerBalanceGhs;

  const ghipssBanks = banks.filter((b) => b.type === 'ghipss');
  const hiddenStarterSet = new Set(storeSettings.hiddenStarterIds);
  const visibleStarterCount = storeSettings.hideAllStarterProducts
    ? 0
    : starterProducts.filter((p) => !hiddenStarterSet.has(p.id)).length;

  // Auth loading
  if (!authReady) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-[1280px] items-center justify-center px-5">
        <Loader2 className="h-6 w-6 animate-spin text-[#0C4A32]" />
      </div>
    );
  }

  // Signed out gate
  if (!user) {
    return (
      <div className="mx-auto max-w-[1280px] px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-md rounded-2xl border border-[#E4E4E7] bg-white p-8">
          <div className="flex items-center gap-3">
            <img
              src={SHOP_LOGO_URL}
              alt="ShopNexa GH profile logo"
              className="h-12 w-12 rounded-xl border border-[#E4E4E7] bg-black object-contain shrink-0"
            />
            <ShieldCheck className="h-5 w-5 text-[#0C4A32]" aria-hidden="true" />
          </div>
          <h1 className="font-display mt-4 text-2xl font-semibold tracking-tight text-[#111113]">
            {invitedEmail ? 'Admin Invitation' : 'ShopNexa GH Admin'}
          </h1>

          {invitedEmail ? (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs leading-relaxed text-emerald-950">
              <p className="font-semibold text-[#0C4A32]">
                Invited as {invitedRole || 'Staff Admin'}: {invitedEmail}
              </p>
              <p className="mt-1">
                Sign in with Google or register/login with{' '}
                <span className="font-semibold">{invitedEmail}</span> to open
                the Admin Dashboard.
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
              Sign in with your verified store owner or invited staff admin email
              to upload product pictures, update stock, and manage orders.
            </p>
          )}

          {emailLinkStatus?.needsEmailConfirm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void emailLinkStatus.onConfirmEmail(inviteConfirmEmail);
              }}
              className="mt-4 space-y-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3.5"
            >
              <p className="text-xs font-semibold text-[#111113]">
                Confirm your invited email to finish signing in
              </p>
              <input
                type="email"
                required
                value={inviteConfirmEmail}
                onChange={(e) => setInviteConfirmEmail(e.target.value)}
                placeholder="Enter your invited email"
                className="h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-sm"
              />
              <button
                type="submit"
                disabled={emailLinkStatus.busy}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-[#E02E24] px-4 text-xs font-semibold text-white hover:bg-[#C42219] disabled:opacity-60"
              >
                {emailLinkStatus.busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Complete sign-in from email link'
                )}
              </button>
            </form>
          )}

          {(authError || emailLinkStatus?.error) && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              {authError || emailLinkStatus?.error}
            </p>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={handleSignIn}
            className="mt-6 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white transition-colors hover:bg-[#083523] disabled:opacity-60"
          >
            {authLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span>Sign in / Register with Google</span>
            )}
          </button>

          {onOpenEmailAccount && (
            <button
              type="button"
              onClick={onOpenEmailAccount}
              className="mt-2.5 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-5 text-sm font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5]"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>Login or Register with Email</span>
            </button>
          )}

          <p className="mt-4 text-xs text-[#71717A]">
            Access is enabled for {BOOTSTRAPPED_ADMIN_EMAIL} and invited staff
            admin emails.
          </p>
        </div>
      </div>
    );
  }

  // Signed in but NOT admin
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-[1280px] px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-md rounded-2xl border border-[#E4E4E7] bg-white p-8">
          <h1 className="font-display text-2xl font-semibold text-[#111113]">
            {user.email && !user.emailVerified
              ? 'Verify your email to unlock Admin'
              : 'Admin access required'}
          </h1>
          {user.email && !user.emailVerified ? (
            <div className="mt-3 space-y-3 text-sm text-[#52525B]">
              <p>
                You are signed in as{' '}
                <span className="font-medium text-[#111113]">{user.email}</span>,
                but your email is not verified yet. Open the verification email
                in your inbox, then tap refresh below.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                {onRefreshAdminStatus && (
                  <button
                    type="button"
                    disabled={refreshingAccess}
                    onClick={async () => {
                      setRefreshingAccess(true);
                      try {
                        await onRefreshAdminStatus();
                      } finally {
                        setRefreshingAccess(false);
                      }
                    }}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#0C4A32] px-4 text-xs font-semibold text-white hover:bg-[#083523] disabled:opacity-60"
                  >
                    {refreshingAccess ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    <span>I verified — Check access</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={resendingVerification}
                  onClick={async () => {
                    setResendingVerification(true);
                    try {
                      await resendVerificationEmailForCurrentUser();
                      onNotify(`Verification email sent to ${user.email}`);
                    } catch {
                      onNotify('Verification email already sent recently — check Spam/Inbox.');
                    } finally {
                      setResendingVerification(false);
                    }
                  }}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-4 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] disabled:opacity-60"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Resend verification link</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#52525B]">
              You are signed in as{' '}
              <span className="font-medium text-[#111113]">
                {user.email || user.phoneNumber}
              </span>
              , which does not have store admin privileges.
              {invitedEmail ? (
                <>
                  {' '}
                  Please sign out and log in with{' '}
                  <span className="font-semibold text-[#0C4A32]">{invitedEmail}</span>.
                </>
              ) : null}
            </p>
          )}
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="mt-6 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E4E7] px-4 text-sm font-medium text-[#111113] hover:bg-[#F4F4F5]"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out &amp; switch account</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8 sm:py-16">
      {/* Header row */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 sm:flex-row sm:items-end">
        <div className="flex items-center gap-4">
          <img
            src={SHOP_LOGO_URL}
            alt="ShopNexa GH profile logo"
            className="h-14 w-14 rounded-xl border border-[#E4E4E7] bg-black object-contain shrink-0"
          />
          <div>
            <p className="text-xs font-medium text-[#0C4A32]">
              Store Owner Console · {user.email}
            </p>
            <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight text-[#111113] sm:text-4xl">
              Admin Dashboard
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('launch')}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#0C4A32] px-4 text-xs font-medium text-white transition-colors hover:bg-[#083523] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Launch &amp; Export (.zip)</span>
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-4 text-xs font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5] whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 gap-6 border-b border-[#E4E4E7] py-8 lg:grid-cols-4">
        <div>
          <p className="text-xs text-[#52525B]">
            Available Ledger Balance
          </p>
          <p className="font-display mt-1 text-2xl font-semibold tabular-nums text-[#0C4A32] sm:text-3xl">
            {formatGHS(displayBalanceGhs)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#52525B]">Live Order Revenue</p>
          <p className="font-display mt-1 text-2xl font-semibold tabular-nums text-[#111113] sm:text-3xl">
            {formatGHS(totalRevenueGhs)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#52525B]">Total Withdrawn</p>
          <p className="font-display mt-1 text-2xl font-semibold tabular-nums text-[#111113] sm:text-3xl">
            {formatGHS(totalWithdrawnGhs)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#52525B]">Published Products</p>
          <p className="font-display mt-1 text-2xl font-semibold tabular-nums text-[#111113] sm:text-3xl">
            {liveProducts.length}{' '}
            <span className="text-sm font-normal text-[#71717A]">
              (+{visibleStarterCount} starter)
            </span>
          </p>
        </div>
      </div>

      {/* Dashboard Tabs (wrap cleanly so every tab is always visible on mobile) */}
      <div
        className="mt-8 flex flex-wrap items-center gap-2"
        role="tablist"
        aria-label="Admin sections"
      >
        {[
          { id: 'products' as AdminTab, label: `Products (${liveProducts.length})` },
          { id: 'chat' as AdminTab, label: `Chat & Reviews (${buyerMessages.length})` },
          { id: 'withdrawals' as AdminTab, label: `Withdrawals (${withdrawals.length})` },
          { id: 'orders' as AdminTab, label: `Orders (${liveOrders.length})` },
          { id: 'settings' as AdminTab, label: 'Settings & Team' },
          { id: 'launch' as AdminTab, label: 'Launch & Export' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`h-10 cursor-pointer rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              tab === t.id
                ? 'bg-[#111113] text-white'
                : 'bg-[#F4F4F5] text-[#3F3F46] hover:bg-[#E4E4E7] hover:text-[#111113]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PRODUCTS & PICTURES */}
      {tab === 'products' && (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Add / Edit Product Form */}
          <form
            onSubmit={handleSaveProduct}
            className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-6 lg:col-span-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#111113]">
                {editingId ? 'Edit Product' : 'Post New Item'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="cursor-pointer text-xs font-medium text-[#52525B] underline hover:text-[#111113]"
                >
                  Cancel edit
                </button>
              )}
            </div>

            {productError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                {productError}
              </p>
            )}

            {/* Multi-Picture Gallery Uploader (up to 6 photos) */}
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#111113]">
                  Product Pictures *{' '}
                  <span className="font-normal text-[#52525B] tabular-nums">
                    ({productImages.length}/{MAX_PRODUCT_IMAGES})
                  </span>
                </p>
                <span className="text-[11px] text-[#71717A]">
                  Select 1 to {MAX_PRODUCT_IMAGES} photos
                </span>
              </div>

              {/* Main Cover Preview */}
              <div className="mt-2 overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]">
                <div className="aspect-[4/3] w-full">
                  <ResilientImage
                    src={productImages[0] ?? STUDIO_PRESET_IMAGES[1].url}
                    alt={imageAlt || name || 'Product preview'}
                    label="Cover Preview"
                  />
                </div>
              </div>

              {/* Thumbnail Strip (reorder cover or remove) */}
              {productImages.length > 0 && (
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {productImages.map((src, idx) => (
                    <div
                      key={`${src.slice(0, 40)}-${idx}`}
                      className={`group relative aspect-[4/3] overflow-hidden rounded-lg border bg-[#F4F4F5] ${
                        idx === 0 ? 'border-[#0C4A32] ring-1 ring-[#0C4A32]' : 'border-[#E4E4E7]'
                      }`}
                    >
                      <img
                        src={src}
                        alt={`Product photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {idx === 0 ? (
                        <span className="absolute bottom-1 left-1 rounded bg-[#0C4A32] px-1.5 py-0.5 text-[10px] font-medium text-white">
                          Main
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetCoverImage(idx)}
                          title="Make main cover photo"
                          className="absolute bottom-1 left-1 inline-flex cursor-pointer items-center gap-0.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-[#0C4A32]"
                        >
                          <Star className="h-2.5 w-2.5" />
                          <span>Main</span>
                        </button>
                      )}
                      {productImages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          aria-label={`Remove photo ${idx + 1}`}
                          className="absolute top-1 right-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white hover:bg-red-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#0C4A32] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#083523] whitespace-nowrap">
                  {uploadingImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {uploadingImage
                      ? 'Uploading...'
                      : productImages.length >= MAX_PRODUCT_IMAGES
                        ? 'Gallery full (6/6)'
                        : 'Upload photos'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageFileChange}
                    disabled={
                      uploadingImage ||
                      (!isDefaultOnlyPreset &&
                        productImages.length >= MAX_PRODUCT_IMAGES)
                    }
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setShowPresets((s) => !s)}
                  className="h-10 cursor-pointer rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] whitespace-nowrap"
                >
                  {showPresets ? 'Hide studio photos' : 'Add studio photo'}
                </button>

                <button
                  type="button"
                  disabled={generatingCopy || uploadingImage || productImages.length === 0}
                  onClick={() => void handleAutoDescribeImages(undefined, { overwrite: true })}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E02E24]/30 bg-[#FFF1F0] px-3 text-xs font-medium text-[#E02E24] transition-colors hover:bg-[#FFE4E1] disabled:opacity-60 whitespace-nowrap"
                >
                  {generatingCopy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>{generatingCopy ? 'Writing details...' : 'Auto-write from photo'}</span>
                </button>
              </div>

              {uploadNote && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[#0C4A32]">
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span>{uploadNote}</span>
                </p>
              )}

              {aiCopyNote && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#E02E24]">
                  {generatingCopy ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{aiCopyNote}</span>
                </p>
              )}

              {showPresets && (
                <div className="mt-3 grid grid-cols-5 gap-2">
                  {STUDIO_PRESET_IMAGES.map((preset) => {
                    const alreadyAdded = productImages.includes(preset.url);
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => {
                          const baseList = isDefaultOnlyPreset ? [] : productImages;
                          if (baseList.includes(preset.url)) {
                            setUploadNote(`${preset.label} is already in this gallery.`);
                            return;
                          }
                          if (baseList.length >= MAX_PRODUCT_IMAGES) {
                            setProductError(`Maximum ${MAX_PRODUCT_IMAGES} photos per product.`);
                            return;
                          }
                          const next = [...baseList, preset.url];
                          setProductImages(next);
                          setProductError('');
                          setUploadNote(
                            `Added ${preset.label} (${next.length}/${MAX_PRODUCT_IMAGES}).`,
                          );
                          if (!shortSpec.trim() || !description.trim()) {
                            void handleAutoDescribeImages(next, { overwrite: false });
                          }
                        }}
                        title={`Add ${preset.label}`}
                        className={`aspect-[4/3] cursor-pointer overflow-hidden rounded-md border-2 ${
                          alreadyAdded
                            ? 'border-[#0C4A32]'
                            : 'border-transparent hover:border-[#A1A1AA]'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-2.5 flex gap-2">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImageUrl();
                    }
                  }}
                  placeholder="Or paste an https:// image link"
                  aria-label="Add image URL"
                  className="h-9 flex-1 rounded-lg border border-[#E4E4E7] px-3 text-xs text-[#111113] placeholder:text-[#A1A1AA]"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  disabled={!imageUrlInput.trim()}
                  className="h-9 cursor-pointer rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] disabled:opacity-50 whitespace-nowrap"
                >
                  Add
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="prd-name" className="block text-xs font-medium text-[#3F3F46]">
                Item name *
              </label>
              <input
                id="prd-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ladies Silk Wrap Dress"
                className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prd-cat" className="block text-xs font-medium text-[#3F3F46]">
                  Category *
                </label>
                <select
                  id="prd-cat"
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value as Category;
                    setCategory(nextCat);
                    if (
                      nextCat === 'Sneakers' &&
                      (variantsText.trim() === '' ||
                        variantsText.trim() === 'S, M, L, XL' ||
                        variantsText.trim() === 'Standard')
                    ) {
                      setVariantLabel('EU Size');
                      setVariantsText(DEFAULT_SNEAKER_SIZES.join(', '));
                    }
                  }}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prd-stock" className="block text-xs font-medium text-[#3F3F46]">
                  Stock count *
                </label>
                <input
                  id="prd-stock"
                  type="number"
                  min={0}
                  max={100000}
                  required
                  value={inStockCount}
                  onChange={(e) => setInStockCount(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="prd-price" className="block text-xs font-medium text-[#3F3F46]">
                  Price (GH₵) *
                </label>
                <input
                  id="prd-price"
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={priceGhs}
                  onChange={(e) => setPriceGhs(e.target.value)}
                  placeholder="e.g. 250"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prd-old" className="block text-xs font-medium text-[#3F3F46]">
                  Old price (optional)
                </label>
                <input
                  id="prd-old"
                  type="number"
                  min={1}
                  step="any"
                  value={compareAtGhs}
                  onChange={(e) => setCompareAtGhs(e.target.value)}
                  placeholder="e.g. 320"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prd-express" className="block text-xs font-medium text-[#3F3F46]">
                  Express fee / item (GH₵)
                </label>
                <input
                  id="prd-express"
                  type="number"
                  min={0}
                  max={10000}
                  step="any"
                  value={expressFeeGhs}
                  onChange={(e) => setExpressFeeGhs(e.target.value)}
                  placeholder={`Default ${getProductExpressFeeGhs({ category })}`}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="prd-spec" className="block text-xs font-medium text-[#3F3F46]">
                  1-line quality &amp; detail *
                </label>
                <button
                  type="button"
                  disabled={generatingCopy || productImages.length === 0}
                  onClick={() => void handleAutoDescribeImages(undefined, { overwrite: true })}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#E02E24] hover:underline disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{generatingCopy ? 'Writing…' : 'Fill from photo'}</span>
                </button>
              </div>
              <input
                id="prd-spec"
                type="text"
                required
                maxLength={160}
                value={shortSpec}
                onChange={(e) => setShortSpec(e.target.value)}
                placeholder="Auto-fills from photo (e.g. Heavyweight cotton · Soft lining)"
                className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <div className="sm:col-span-2">
                <label htmlFor="prd-vlabel" className="block text-xs font-medium text-[#3F3F46]">
                  Option label
                </label>
                <input
                  id="prd-vlabel"
                  type="text"
                  maxLength={40}
                  value={variantLabel}
                  onChange={(e) => setVariantLabel(e.target.value)}
                  placeholder="Size / Weight"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="prd-vars" className="block text-xs font-medium text-[#3F3F46]">
                    Options (comma separated)
                  </label>
                  {category === 'Sneakers' && (
                    <button
                      type="button"
                      onClick={() => {
                        setVariantLabel('EU Size');
                        setVariantsText(DEFAULT_SNEAKER_SIZES.join(', '));
                      }}
                      className="cursor-pointer text-[11px] font-medium text-[#0C4A32] hover:underline"
                    >
                      Fill EU 37–46
                    </button>
                  )}
                </div>
                <input
                  id="prd-vars"
                  type="text"
                  value={variantsText}
                  onChange={(e) => setVariantsText(e.target.value)}
                  placeholder={
                    category === 'Sneakers'
                      ? 'EU 37, EU 38, EU 39, EU 40, EU 41, EU 42, EU 43, EU 44, EU 45, EU 46'
                      : 'S, M, L, XL or 5 kg, 10 kg'
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prd-desc" className="block text-xs font-medium text-[#3F3F46]">
                Description *
              </label>
              <textarea
                id="prd-desc"
                rows={3}
                required
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe quality, material, sizing, or package contents..."
                className="mt-1 w-full rounded-lg border border-[#E4E4E7] p-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prd-hl" className="block text-xs font-medium text-[#3F3F46]">
                Key highlights (one per line, optional)
              </label>
              <textarea
                id="prd-hl"
                rows={2}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                placeholder="Same-day Accra delivery&#10;Sealed original pack"
                className="mt-1 w-full rounded-lg border border-[#E4E4E7] p-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prd-tag" className="block text-xs font-medium text-[#3F3F46]">
                  Label note (optional)
                </label>
                <input
                  id="prd-tag"
                  type="text"
                  maxLength={40}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="New Arrival"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prd-sku" className="block text-xs font-medium text-[#3F3F46]">
                  SKU (optional)
                </label>
                <input
                  id="prd-sku"
                  type="text"
                  maxLength={40}
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="Auto-generated"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1 text-xs font-medium text-[#111113]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="accent-[#0C4A32]"
                />
                <span>Feature on homepage</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#0C4A32]"
                />
                <span>Visible to shoppers</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingProduct || uploadingImage}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white transition-colors hover:bg-[#083523] disabled:opacity-60"
            >
              {savingProduct ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{editingId ? 'Save changes' : 'Publish item to store'}</span>
              )}
            </button>
          </form>

          {/* Live Inventory Table */}
          <div className="lg:col-span-7">
            <h2 className="font-display text-xl font-semibold text-[#111113]">
              Your Posted Items ({liveProducts.length})
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Items you publish here save to your Firebase database and appear
              immediately on the storefront for every customer.
            </p>

            {liveProducts.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-10 text-center">
                <p className="text-sm font-semibold text-[#111113]">
                  No custom items published yet
                </p>
                <p className="mt-1 text-xs text-[#52525B]">
                  Use the form on the left to upload a picture and post your
                  first available item. Your {starterProducts.length} built-in
                  starter items remain live in the meantime.
                </p>
              </div>
            ) : (
              <ul className="mt-6 divide-y divide-[#E4E4E7] rounded-2xl border border-[#E4E4E7] bg-white">
                {liveProducts.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-[#F4F4F5]">
                        <ResilientImage
                          src={item.image}
                          alt={item.imageAlt}
                          label={item.name}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#111113]">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#52525B]">
                          {item.category} ·{' '}
                          <span className="font-semibold tabular-nums text-[#111113]">
                            {formatGHS(item.priceGhs)}
                          </span>{' '}
                          · {item.isActive === false ? 'Hidden' : 'Live'}
                          {item.images && item.images.length > 1
                            ? ` · ${item.images.length} photos`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex h-8 items-center overflow-hidden rounded-md border border-[#E4E4E7] bg-[#FAFAFA]">
                        <span className="px-1.5 text-[11px] font-medium text-[#71717A]">
                          GH₵
                        </span>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          aria-label={`Price for ${item.name}`}
                          value={priceDrafts[item.id] ?? String(item.priceGhs)}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleQuickSaveLivePrice(item);
                            }
                          }}
                          className="h-full w-20 bg-white px-1.5 text-xs font-semibold tabular-nums text-[#111113] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={
                            savingPriceId === item.id ||
                            priceDrafts[item.id] === undefined ||
                            Number(priceDrafts[item.id]) === item.priceGhs
                          }
                          onClick={() => void handleQuickSaveLivePrice(item)}
                          className="h-full cursor-pointer border-l border-[#E4E4E7] bg-[#E02E24] px-2 text-[11px] font-medium text-white transition-colors hover:bg-[#C42219] disabled:cursor-default disabled:bg-[#F4F4F5] disabled:text-[#A1A1AA]"
                        >
                          {savingPriceId === item.id ? '…' : 'Save'}
                        </button>
                      </div>

                      <div className="inline-flex h-8 items-center rounded-md border border-[#E4E4E7]">
                        <button
                          type="button"
                          onClick={() => void handleAdjustStock(item, -1)}
                          aria-label="Decrease stock"
                          className="flex h-full w-7 cursor-pointer items-center justify-center hover:bg-[#F4F4F5]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2 text-xs font-medium tabular-nums">
                          {item.inStockCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleAdjustStock(item, 1)}
                          aria-label="Increase stock"
                          className="flex h-full w-7 cursor-pointer items-center justify-center hover:bg-[#F4F4F5]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleActive(item)}
                        className="h-8 cursor-pointer rounded-md border border-[#E4E4E7] px-2.5 text-xs font-medium text-[#3F3F46] hover:bg-[#F4F4F5]"
                      >
                        {item.isActive === false ? 'Publish' : 'Hide'}
                      </button>

                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        aria-label={`Edit ${item.name}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#E4E4E7] text-[#111113] hover:bg-[#F4F4F5]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      {confirmDeleteId === item.id ? (
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(item.id, item.name)}
                          className="h-8 cursor-pointer rounded-md bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Delete ${item.name}`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#E4E4E7] text-[#71717A] hover:border-red-300 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Collapsible Built-In Starter Catalog Visibility */}
            <div className="mt-8 rounded-2xl border border-[#E4E4E7] bg-white">
              <div className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#111113]">
                    Built-In Catalog Items ({visibleStarterCount}/{starterProducts.length} visible)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#52525B]">
                    Type any new GH₵ price and tap Save price to update it live
                    on your store (moves it into Your Posted Items with no duplicates).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={updatingStarter}
                    onClick={() => void handleToggleAllStarters()}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 text-xs font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5] disabled:opacity-60 whitespace-nowrap"
                  >
                    {storeSettings.hideAllStarterProducts ? (
                      <>
                        <Eye className="h-3.5 w-3.5 text-[#E02E24]" />
                        <span>Show all</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5 text-[#52525B]" />
                        <span>Hide all</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStarterPanel((s) => !s)}
                    className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] whitespace-nowrap"
                  >
                    <span>{showStarterPanel ? 'Collapse' : 'Edit prices'}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        showStarterPanel ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              {showStarterPanel && (
                <div className="border-t border-[#E4E4E7]">
                  <div className="border-b border-[#E4E4E7] bg-[#FAFAFA] px-5 py-2.5">
                    <input
                      type="search"
                      value={starterFilter}
                      onChange={(e) => setStarterFilter(e.target.value)}
                      placeholder="Filter catalog items by name or category to edit prices..."
                      className="h-9 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs text-[#111113] placeholder:text-[#71717A] focus:border-[#E02E24] focus:outline-none"
                    />
                  </div>
                  <ul className="max-h-[540px] divide-y divide-[#E4E4E7] overflow-y-auto">
                    {starterProducts
                      .filter((st) => {
                        const q = starterFilter.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          st.name.toLowerCase().includes(q) ||
                          st.category.toLowerCase().includes(q)
                        );
                      })
                      .map((st) => {
                        const isHidden =
                          storeSettings.hideAllStarterProducts ||
                          hiddenStarterSet.has(st.id);
                        const draftVal = priceDrafts[st.id] ?? String(st.priceGhs);
                        const isDirty =
                          priceDrafts[st.id] !== undefined &&
                          Number(priceDrafts[st.id]) > 0 &&
                          Number(priceDrafts[st.id]) !== st.priceGhs;
                        return (
                          <li
                            key={st.id}
                            className="flex flex-col justify-between gap-3 px-5 py-3 sm:flex-row sm:items-center"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="h-11 w-14 shrink-0 overflow-hidden rounded-md bg-[#F4F4F5]">
                                <ResilientImage
                                  src={st.image}
                                  alt={st.imageAlt}
                                  label={st.name}
                                  className={st.imageClassName}
                                />
                              </div>
                              <div className="min-w-0">
                                <p
                                  className={`truncate text-xs font-semibold ${
                                    isHidden ? 'text-[#71717A] line-through' : 'text-[#111113]'
                                  }`}
                                >
                                  {st.name}
                                </p>
                                <p className="text-[11px] text-[#52525B] tabular-nums">
                                  {st.category} · {formatGHS(st.priceGhs)} ·{' '}
                                  {isHidden ? 'Hidden' : 'Visible'}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <div className="inline-flex h-8 items-center overflow-hidden rounded-md border border-[#E4E4E7] bg-[#FAFAFA]">
                                <span className="px-1.5 text-[11px] font-medium text-[#71717A]">
                                  GH₵
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  step="any"
                                  aria-label={`New price for ${st.name}`}
                                  value={draftVal}
                                  onChange={(e) =>
                                    setPriceDrafts((prev) => ({
                                      ...prev,
                                      [st.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && isDirty) {
                                      e.preventDefault();
                                      void handleQuickSaveStarterPrice(st);
                                    }
                                  }}
                                  className="h-full w-20 bg-white px-1.5 text-xs font-semibold tabular-nums text-[#111113] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={savingPriceId === st.id || !isDirty}
                                  onClick={() => void handleQuickSaveStarterPrice(st)}
                                  className="h-full cursor-pointer border-l border-[#E4E4E7] bg-[#E02E24] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[#C42219] disabled:cursor-default disabled:bg-[#F4F4F5] disabled:text-[#A1A1AA] whitespace-nowrap"
                                >
                                  {savingPriceId === st.id ? 'Saving…' : 'Save price'}
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => copyStarterToForm(st)}
                                title="Open full item in form"
                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[#E4E4E7] px-2 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] whitespace-nowrap"
                              >
                                <Copy className="h-3 w-3" />
                                <span>Full edit</span>
                              </button>
                              <button
                                type="button"
                                disabled={
                                  updatingStarter || storeSettings.hideAllStarterProducts
                                }
                                onClick={() =>
                                  void handleToggleSingleStarter(st.id, st.name)
                                }
                                className="h-8 cursor-pointer rounded-md border border-[#E4E4E7] px-2.5 text-xs font-medium text-[#3F3F46] hover:bg-[#F4F4F5] disabled:opacity-50 whitespace-nowrap"
                              >
                                {hiddenStarterSet.has(st.id) ? 'Show' : 'Hide'}
                              </button>
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WITHDRAWALS & PAYSTACK */}
      {tab === 'withdrawals' && (
        <div className="mt-8 space-y-10">
          {/* Paystack Integration Card */}
          <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-medium text-[#0C4A32]">
                  Paystack Ghana Account
                </p>
                <h2 className="font-display mt-1 text-xl font-semibold text-[#111113]">
                  {paystackStatus.configured
                    ? `Connected (${paystackStatus.mode === 'live' ? 'Live' : 'Test'} Checkout)`
                    : 'Connect Your Paystack Account'}
                </h2>
                <p className="mt-1 max-w-2xl text-sm text-[#52525B]">
                  {paystackStatus.configured
                    ? 'Customer MTN MoMo, Telecel Cash, AirtelTigo Money, Visa/Mastercard, and bank transfer payments are connected securely to Paystack Ghana on the server. Settlements go directly into your Paystack balance.'
                    : 'For your security, your Paystack secret key is stored in AI Studio Secrets (never in browser code). Add PAYSTACK_SECRET_KEY (sk_live_... or sk_test_...) under Settings → Secrets to turn on live GHS checkout.'}
                </p>
                {!paystackStatus.configured && paystackStatus.keyIssue && (
                  <div className="mt-3 max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                    {paystackStatus.keyIssue === 'public_key_used' ? (
                      <>
                        You entered a public key (<code className="font-mono">pk_...</code>).
                        Replace <code className="font-mono">PAYSTACK_SECRET_KEY</code> with your
                        Paystack <strong>Secret Key</strong> (<code className="font-mono">sk_live_...</code> or{' '}
                        <code className="font-mono">sk_test_...</code>).
                      </>
                    ) : (
                      <>
                        Your <code className="font-mono">PAYSTACK_SECRET_KEY</code> should start with{' '}
                        <code className="font-mono">sk_live_</code> or{' '}
                        <code className="font-mono">sk_test_</code> with no spaces or extra quotes.
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void fetchPaystackInfo()}
                  disabled={checkingPaystack}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E4E7] px-3.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5]"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checkingPaystack ? 'animate-spin' : ''}`}
                  />
                  <span>Refresh status</span>
                </button>
                <a
                  href="https://dashboard.paystack.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 text-xs font-medium text-white hover:bg-[#27272A]"
                >
                  <span>Paystack Dashboard</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Withdraw Form */}
            <form
              onSubmit={handleCreateWithdrawal}
              className="space-y-4 rounded-2xl border border-[#E4E4E7] bg-white p-6 lg:col-span-5"
            >
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-[#0C4A32]" aria-hidden="true" />
                <h3 className="font-display text-xl font-semibold text-[#111113]">
                  Record Withdrawal
                </h3>
              </div>

              {wdError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                >
                  {wdError}
                </p>
              )}

              <div>
                <label htmlFor="wd-method" className="block text-xs font-medium text-[#3F3F46]">
                  Payout destination *
                </label>
                <select
                  id="wd-method"
                  value={wdMethod}
                  onChange={(e) => setWdMethod(e.target.value as WithdrawalMethodId)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-sm"
                >
                  {WITHDRAWAL_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.hint})
                    </option>
                  ))}
                </select>
              </div>

              {wdMethod === 'bank_transfer' && (
                <div>
                  <label htmlFor="wd-bank" className="block text-xs font-medium text-[#3F3F46]">
                    Ghana Bank *
                  </label>
                  <select
                    id="wd-bank"
                    value={wdBankCode}
                    onChange={(e) => setWdBankCode(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-sm"
                  >
                    {(ghipssBanks.length > 0
                      ? ghipssBanks
                      : [
                          { name: 'GCB Bank', code: 'GH040100', type: 'ghipss' },
                          { name: 'Ecobank Ghana', code: 'GH130100', type: 'ghipss' },
                          { name: 'Fidelity Bank Ghana', code: 'GH240100', type: 'ghipss' },
                          { name: 'Stanbic Bank Ghana', code: 'GH190100', type: 'ghipss' },
                        ]
                    ).map((bank) => (
                      <option key={bank.code} value={bank.code}>
                        {bank.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="wd-name" className="block text-xs font-medium text-[#3F3F46]">
                  Registered account name *
                </label>
                <input
                  id="wd-name"
                  type="text"
                  required
                  value={wdAccountName}
                  onChange={(e) => setWdAccountName(e.target.value)}
                  placeholder="e.g. Maxwell Kusi"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="wd-num" className="block text-xs font-medium text-[#3F3F46]">
                  {wdMethod === 'bank_transfer'
                    ? 'Bank account number *'
                    : 'Mobile Money number *'}
                </label>
                <input
                  id="wd-num"
                  type="text"
                  required
                  value={wdAccountNumber}
                  onChange={(e) => setWdAccountNumber(e.target.value)}
                  placeholder={
                    wdMethod === 'bank_transfer' ? 'e.g. 1011180001234' : 'e.g. 0240000000'
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="wd-amount" className="block text-xs font-medium text-[#3F3F46]">
                  Amount (GH₵) *
                </label>
                <input
                  id="wd-amount"
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  placeholder="e.g. 500"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm tabular-nums"
                />
                <p className="mt-1 text-xs text-[#71717A] tabular-nums">
                  Current balance: {formatGHS(displayBalanceGhs)}
                </p>
              </div>

              <div>
                <label htmlFor="wd-note" className="block text-xs font-medium text-[#3F3F46]">
                  Note / Reference (optional)
                </label>
                <input
                  id="wd-note"
                  type="text"
                  maxLength={140}
                  value={wdNote}
                  onChange={(e) => setWdNote(e.target.value)}
                  placeholder="e.g. Weekly stock restock payout"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] px-3 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submittingWd}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white transition-colors hover:bg-[#083523] disabled:opacity-60"
              >
                {submittingWd ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>
                    Save withdrawal to ledger
                  </span>
                )}
              </button>
            </form>

            {/* Withdrawal Ledger */}
            <div className="lg:col-span-7">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-xl font-semibold text-[#111113]">
                  Withdrawal History ({withdrawals.length})
                </h3>
                <button
                  type="button"
                  disabled={withdrawals.length === 0}
                  onClick={() => {
                    exportWithdrawalsCsv(withdrawals);
                    onNotify('Exported withdrawals CSV');
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5] disabled:opacity-50 whitespace-nowrap"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#0C4A32]" />
                  <span>Export CSV</span>
                </button>
              </div>
              {withdrawals.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-10 text-center text-sm text-[#52525B]">
                  No withdrawals recorded yet.
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E4E4E7] bg-white">
                  <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-xs font-semibold text-[#52525B]">
                        <th className="px-4 py-3">Ref &amp; Date</th>
                        <th className="px-4 py-3">Destination</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7]">
                      {withdrawals.map((w) => (
                        <tr key={w.id}>
                          <td className="px-4 py-3.5">
                            <p className="font-semibold tabular-nums text-[#111113]">
                              {w.reference}
                            </p>
                            <p className="text-xs text-[#71717A]">
                              {formatShortDate(w.createdAt)}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-medium text-[#111113]">
                              {w.accountName}
                            </p>
                            <p className="text-xs text-[#52525B] tabular-nums">
                              {w.bankName || w.methodLabel} · {w.accountNumber}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#111113]">
                            {formatGHS(w.amountGhs)}
                          </td>
                          <td className="px-4 py-3.5">
                            <select
                              aria-label={`Status for ${w.reference}`}
                              value={w.status}
                              onChange={(e) =>
                                void handleUpdateWithdrawalStatus(
                                  w.id,
                                  e.target.value as WithdrawalStatus,
                                )
                              }
                              className="h-8 rounded-md border border-[#E4E4E7] bg-white px-2 text-xs font-medium text-[#111113]"
                            >
                              {WITHDRAWAL_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CUSTOMER ORDERS */}
      {tab === 'orders' && (
        <div className="mt-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="font-display text-xl font-semibold text-[#111113]">
              Live Customer Orders ({liveOrders.length})
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`mailto:${storeSettings.supportEmail}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0C4A32] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Help Gmail: {storeSettings.supportEmail}</span>
              </a>
              <button
                type="button"
                disabled={liveOrders.length === 0}
                onClick={() => {
                  exportOrdersCsv(liveOrders);
                  onNotify('Exported orders CSV');
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-medium text-[#111113] transition-colors hover:bg-[#F4F4F5] disabled:opacity-50 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5 text-[#0C4A32]" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {liveOrders.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-10 text-center text-sm text-[#52525B]">
              No live Firestore orders yet. Signed-in customer orders will appear
              here automatically.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {liveOrders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-[#E4E4E7] bg-white p-5"
                >
                  <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-sm font-semibold tabular-nums text-[#111113]">
                        Order #{order.id} · {order.customerName} ({order.phone})
                      </p>
                      <p className="mt-0.5 text-xs text-[#52525B]">
                        {order.address}, {order.city}, {order.regionName} ·{' '}
                        {order.paymentLabel} ({order.paymentReference})
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold tabular-nums text-[#0C4A32]">
                        {formatGHS(order.totalGhs)}
                      </span>
                      <select
                        aria-label={`Order status for ${order.id}`}
                        value={order.status}
                        onChange={(e) =>
                          void handleUpdateOrderStatus(
                            order.id,
                            e.target.value as OrderStatus,
                          )
                        }
                        className="h-9 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 text-xs font-medium text-[#111113]"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1 text-xs text-[#3F3F46]">
                    {order.items.map((it) => (
                      <li
                        key={`${it.productId}-${it.variant}`}
                        className="flex justify-between"
                      >
                        <span>
                          {it.quantity}× {it.name} ({it.variant})
                        </span>
                        <span className="tabular-nums">
                          {formatGHS(it.priceGhs * it.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {order.paymentPlan === 'installment' && (
                    <div className="mt-3 flex flex-col justify-between gap-2 rounded-xl border border-[#FDE2E1] bg-[#FFF8F7] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-[#E02E24] tabular-nums">
                          Pay Small Small ({order.installmentPlanLabel}) · Paid{' '}
                          {formatGHS(order.depositPaidGhs ?? 0)} · Balance{' '}
                          {formatGHS(order.balanceDueGhs ?? 0)}
                        </p>
                        <p className="text-[11px] text-[#52525B]">
                          {order.kycSummary || 'National ID + Face Verified'} · Next due:{' '}
                          {order.nextDueDate || 'Weekly'}
                        </p>
                      </div>
                      {(order.balanceDueGhs ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleRecordInstallmentPayment(order)}
                          className="h-8 shrink-0 cursor-pointer rounded-lg bg-[#0C4A32] px-3 text-[11px] font-semibold text-white hover:bg-[#083523]"
                        >
                          Record Next Payment (+
                          {formatGHS(
                            Math.min(
                              order.balanceDueGhs ?? 0,
                              order.installmentAmountGhs ?? order.balanceDueGhs ?? 0,
                            ),
                          )}
                          )
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: BUYER CHAT & PRODUCT REVIEWS */}
      {tab === 'chat' && (
        <AdminChatInbox
          user={user}
          messages={buyerMessages}
          onNotify={onNotify}
        />
      )}

      {/* TAB 4: SETTINGS & TEAM */}
      {tab === 'settings' && (
        <AdminSettingsTab
          user={user}
          isPrimaryOwner={isPrimaryOwner}
          storeSettings={storeSettings}
          staffAdmins={staffAdmins}
          onUpdateSettings={onUpdateSettings}
          onNotify={onNotify}
        />
      )}

      {/* TAB 5: LAUNCH & EXPORT */}
      {tab === 'launch' && (
        <AdminLaunchTab
          user={user}
          isPrimaryOwner={isPrimaryOwner}
          paystackConfigured={paystackStatus.configured}
          paystackMode={paystackStatus.mode}
          storeSettings={storeSettings}
          liveProducts={liveProducts}
          liveOrders={liveOrders}
          withdrawals={withdrawals}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
