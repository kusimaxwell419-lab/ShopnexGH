import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  Check,
  Home,
  Mail,
  MessageCircle,
  ShoppingBag,
  Smile,
  Tv,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  FREE_DELIVERY_THRESHOLD_GHS,
  getProductExpressFeeGhs,
  normalizeSneakerVariants,
  PRODUCTS as STARTER_PRODUCTS,
  SAMPLE_ORDERS,
  SUPPORT_EMAIL,
  SUPPORT_WHATSAPP,
} from './data/catalog';
import {
  getBestDiscountPct,
  getGroupPriceGhs,
  GROUP_BUY_DISCOUNT_PCT,
} from './utils/groupBuy';
import {
  ADMIN_EMAIL_LINK_STORAGE_KEY,
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  completeAdminEmailLinkSignIn,
  db,
  handleFirestoreError,
  isIncomingEmailSignInLink,
  OperationType,
} from './firebase';
import {
  BuyerMessage,
  CartItem,
  Category,
  CommunityMessage,
  KycVerification,
  NationalIdType,
  Order,
  PageView,
  PaymentPlanMode,
  Product,
  StaffAdmin,
  StoreSettings,
  Withdrawal,
} from './types/store';
import { buildWhatsAppUrl } from './utils/exportData';
import { formatGHS } from './utils/format';
import { Header } from './components/Header';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { AboutView } from './components/AboutView';
import { PoliciesView } from './components/PoliciesView';
import { OrdersView } from './components/OrdersView';
import { AdminDashboard } from './components/AdminDashboard';
import { AccountModal, CustomerProfile } from './components/AccountModal';
import { AccountView } from './components/AccountView';
import { BuyerChatView } from './components/BuyerChatView';
import {
  matchesPddTab,
  PDD_CATEGORY_TABS,
  PddHomeBar,
  PddModalType,
} from './components/PddHomeBar';
import { PddFeatureModals } from './components/PddFeatureModals';
import { Footer } from './components/Footer';

const CART_STORAGE_KEY = 'shopnexa_gh_cart_v1';
const LOCAL_ORDERS_STORAGE_KEY = 'shopnexa_gh_orders_v1';
const WISHLIST_STORAGE_KEY = 'shopnexa_gh_wishlist_v1';
const RECENT_STORAGE_KEY = 'shopnexa_gh_recent_v1';
const FOLLOWED_CATS_STORAGE_KEY = 'shopnexa_gh_followed_cats_v1';

const DEFAULT_STORE_SETTINGS: StoreSettings = {
  supportEmail: SUPPORT_EMAIL,
  whatsappNumber: SUPPORT_WHATSAPP,
  storeAddress: 'Osu, Oxford Street · Accra, Ghana',
  storeHours: 'Mon – Sat · 8:00 AM – 7:00 PM GMT',
  freeDeliveryThresholdGhs: FREE_DELIVERY_THRESHOLD_GHS,
  hideAllStarterProducts: false,
  hiddenStarterIds: [],
};

type SortOption = 'featured' | 'price_asc' | 'price_desc' | 'savings_desc';
type DealFilter = 'all' | 'under_300' | 'top_savings';

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalOrders(): Order[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_STORAGE_KEY);
    if (!raw) return SAMPLE_ORDERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SAMPLE_ORDERS;
  } catch {
    return SAMPLE_ORDERS;
  }
}

function toIsoDate(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export default function App() {
  const [activePage, setActivePage] = useState<PageView>('shop');
  const [selectedCategory, setSelectedCategory] = useState<'All' | Category>('All');
  const [selectedPddTab, setSelectedPddTab] = useState<string>('all');
  const [activePddModal, setActivePddModal] = useState<PddModalType>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [dealFilter, setDealFilter] = useState<DealFilter>('all');
  const [showAllCatalog, setShowAllCatalog] = useState(true);

  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [trackOrderId, setTrackOrderId] = useState('');

  // Auth & Profile state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPrimaryOwner, setIsPrimaryOwner] = useState(false);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [kycVerification, setKycVerification] = useState<KycVerification | null>(null);
  const [invitedEmail, setInvitedEmail] = useState('');
  const [invitedRole, setInvitedRole] = useState('');
  const [accountInitialEmailTab, setAccountInitialEmailTab] = useState(false);
  const [emailLinkNeedsConfirm, setEmailLinkNeedsConfirm] = useState(false);
  const [emailLinkError, setEmailLinkError] = useState('');
  const [emailLinkBusy, setEmailLinkBusy] = useState(false);

  // Live Firestore collections & store settings
  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const [firestoreOrders, setFirestoreOrders] = useState<Order[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [staffAdmins, setStaffAdmins] = useState<StaffAdmin[]>([]);
  const [buyerMessages, setBuyerMessages] = useState<BuyerMessage[]>([]);
  const [communityMessages, setCommunityMessages] = useState<CommunityMessage[]>([]);
  const [chatInitialProduct, setChatInitialProduct] = useState<Product | null>(null);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(
    DEFAULT_STORE_SETTINGS,
  );

  // Local fallback cart, preview orders, wishlist, recent history & followed categories
  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [localOrders, setLocalOrders] = useState<Order[]>(loadLocalOrders);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  });
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  });
  const [followedCategories, setFollowedCategories] = useState<Category[]>(() => {
    try {
      const raw = localStorage.getItem(FOLLOWED_CATS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((c): c is Category => (CATEGORIES as string[]).includes(String(c)))
        : ['Sneakers', 'Ladies'];
    } catch {
      return ['Sneakers', 'Ladies'];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_ORDERS_STORAGE_KEY, JSON.stringify(localOrders));
    } catch {
      // Ignore storage quota
    }
  }, [localOrders]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Support deep links from sitemap.xml, social shares, admin invites, and Firebase email links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pageParam = params.get('page');
    if (
      pageParam === 'about' ||
      pageParam === 'policies' ||
      pageParam === 'orders' ||
      pageParam === 'admin' ||
      pageParam === 'account' ||
      pageParam === 'chat'
    ) {
      setActivePage(pageParam);
    }
    const inviteParam = params.get('invite')?.trim().toLowerCase() ?? '';
    const roleParam = params.get('role')?.trim() ?? '';
    if (inviteParam) {
      setInvitedEmail(inviteParam);
      if (roleParam) setInvitedRole(roleParam);
      if (!pageParam) setActivePage('admin');
      try {
        window.localStorage.setItem(ADMIN_EMAIL_LINK_STORAGE_KEY, inviteParam);
      } catch {
        // ignore storage error
      }
    }

    if (isIncomingEmailSignInLink(window.location.href)) {
      setActivePage('admin');
      let storedEmail = '';
      try {
        storedEmail = window.localStorage.getItem(ADMIN_EMAIL_LINK_STORAGE_KEY) || '';
      } catch {
        storedEmail = '';
      }
      const targetEmail = inviteParam || storedEmail;
      if (targetEmail) {
        setEmailLinkBusy(true);
        void completeAdminEmailLinkSignIn(targetEmail, window.location.href)
          .then(() => {
            try {
              window.localStorage.removeItem(ADMIN_EMAIL_LINK_STORAGE_KEY);
            } catch {
              // ignore
            }
            window.history.replaceState({}, document.title, '/?page=admin');
            setToastMessage(`Signed in as ${targetEmail}`);
          })
          .catch((err) => {
            setEmailLinkError(
              err instanceof Error
                ? err.message
                : 'Email link expired or invalid. Sign in with Google or Email below.',
            );
          })
          .finally(() => {
            setEmailLinkBusy(false);
          });
      } else {
        setEmailLinkNeedsConfirm(true);
      }
    }

    const catParam = params.get('category');
    if (catParam && (CATEGORIES as string[]).includes(catParam)) {
      setSelectedCategory(catParam as Category);
      setActivePage('shop');
    }
    const qParam = params.get('q');
    if (qParam && qParam.trim()) {
      setSearchQuery(qParam.trim().slice(0, 100));
      setActivePage('shop');
    }
  }, []);

  const handleConfirmEmailLinkSignIn = async (email: string) => {
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    setEmailLinkBusy(true);
    setEmailLinkError('');
    try {
      await completeAdminEmailLinkSignIn(clean, window.location.href);
      try {
        window.localStorage.removeItem(ADMIN_EMAIL_LINK_STORAGE_KEY);
      } catch {
        // ignore
      }
      setEmailLinkNeedsConfirm(false);
      window.history.replaceState({}, document.title, '/?page=admin');
      setToastMessage(`Signed in as ${clean}`);
    } catch (err) {
      setEmailLinkError(
        err instanceof Error
          ? err.message
          : 'Could not verify email link. Try Google or Email sign-in below.',
      );
    } finally {
      setEmailLinkBusy(false);
    }
  };

  const handleRefreshAdminStatus = async () => {
    const current = auth.currentUser;
    if (!current) return;
    await current.reload();
    await current.getIdToken(true);
    const emailLower = current.email?.toLowerCase() ?? '';
    const bootstrapped =
      Boolean(current.emailVerified) && emailLower === BOOTSTRAPPED_ADMIN_EMAIL;
    setIsPrimaryOwner(bootstrapped);
    if (bootstrapped) {
      setIsAdmin(true);
      setToastMessage('Primary admin verified!');
      return;
    }
    if (current.emailVerified && emailLower) {
      const [adminSnap, staffSnap] = await Promise.all([
        getDoc(doc(db, 'admins', current.uid)).catch(() => null),
        getDoc(doc(db, 'staff_admins', emailLower)).catch(() => null),
      ]);
      const granted = Boolean(adminSnap?.exists() || staffSnap?.exists());
      setIsAdmin(granted);
      setToastMessage(
        granted
          ? 'Email verified — Admin access unlocked!'
          : 'Email verified, but this email is not on the staff admin list yet.',
      );
    } else {
      setToastMessage('Email is still unverified — click the link in your inbox first.');
    }
  };

  // Track wishlist, recently viewed history, and followed categories locally
  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // Ignore quota
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentIds));
    } catch {
      // Ignore quota
    }
  }, [recentIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        FOLLOWED_CATS_STORAGE_KEY,
        JSON.stringify(followedCategories),
      );
    } catch {
      // Ignore quota
    }
  }, [followedCategories]);

  useEffect(() => {
    if (!activeProduct) return;
    setRecentIds((prev) =>
      [activeProduct.id, ...prev.filter((id) => id !== activeProduct.id)].slice(0, 20),
    );
  }, [activeProduct]);

  // Keep canonical URL, og:url, absolute og:image, and title synced for search engines & sharing
  useEffect(() => {
    const origin = window.location.origin;
    const base = `${origin}${window.location.pathname}`;
    const canonicalUrl =
      activePage !== 'shop'
        ? `${base}?page=${encodeURIComponent(activePage)}`
        : selectedCategory !== 'All'
          ? `${base}?category=${encodeURIComponent(selectedCategory)}`
          : base;

    const titleMap: Record<PageView, string> = {
      shop:
        selectedCategory === 'All'
          ? "ShopNexa GH – Ghana's All-In-One Online Store"
          : `${selectedCategory} – ShopNexa GH Online Store`,
      about: 'About Us – ShopNexa GH',
      policies: 'Delivery & Payment Policy – ShopNexa GH',
      orders: 'Track Your Order – ShopNexa GH',
      account: 'My Account – ShopNexa GH',
      chat: 'Admin Chat & Product Reviews – ShopNexa GH',
      admin: 'Admin Dashboard – ShopNexa GH',
    };
    document.title = activeProduct
      ? `${activeProduct.name} – ShopNexa GH`
      : titleMap[activePage];

    let linkEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!linkEl) {
      linkEl = document.createElement('link');
      linkEl.rel = 'canonical';
      document.head.appendChild(linkEl);
    }
    linkEl.href = canonicalUrl;

    const setMeta = (selector: string, attr: 'property' | 'name', key: string, value: string) => {
      let el = document.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = value;
    };

    const absOgImage = `${origin}/assets/aistudio/IMG_1358_8250b622.jpeg`;
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMeta('meta[property="og:image"]', 'property', 'og:image', absOgImage);
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', absOgImage);

    // Dynamic Product JSON-LD snippet when viewing a product
    const ldId = 'shopnexa-product-ld';
    const existingLd = document.getElementById(ldId);
    if (activeProduct) {
      const script = existingLd ?? document.createElement('script');
      script.id = ldId;
      script.setAttribute('type', 'application/ld+json');
      const imgUrl = activeProduct.image.startsWith('http')
        ? activeProduct.image
        : activeProduct.image.startsWith('/')
          ? `${origin}${activeProduct.image}`
          : absOgImage;
      script.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: activeProduct.name,
        description: activeProduct.description,
        sku: activeProduct.sku,
        category: activeProduct.category,
        image: imgUrl,
        brand: { '@type': 'Brand', name: 'ShopNexa GH' },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'GHS',
          price: activeProduct.priceGhs,
          availability:
            activeProduct.inStockCount > 0
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          url: canonicalUrl,
        },
      });
      if (!existingLd) document.head.appendChild(script);
    } else if (existingLd) {
      existingLd.remove();
    }
  }, [activePage, selectedCategory, activeProduct]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setIsPrimaryOwner(false);
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const emailLower = nextUser.email?.toLowerCase() ?? '';
      const bootstrapped =
        Boolean(nextUser.emailVerified) &&
        emailLower === BOOTSTRAPPED_ADMIN_EMAIL;

      setIsPrimaryOwner(bootstrapped);

      if (bootstrapped) {
        setIsAdmin(true);
      } else if (nextUser.emailVerified && emailLower) {
        try {
          const [adminSnap, staffSnap] = await Promise.all([
            getDoc(doc(db, 'admins', nextUser.uid)).catch(() => null),
            getDoc(doc(db, 'staff_admins', emailLower)).catch(() => null),
          ]);
          setIsAdmin(Boolean(adminSnap?.exists() || staffSnap?.exists()));
        } catch {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }

      // Load saved customer profile (mobile number & address)
      try {
        const profSnap = await getDoc(doc(db, 'users', nextUser.uid));
        if (profSnap.exists()) {
          const d = profSnap.data();
          setProfile({
            fullName: String(d.fullName ?? ''),
            email: String(d.email ?? nextUser.email ?? ''),
            phone: String(d.phone ?? nextUser.phoneNumber ?? ''),
            defaultRegionId: String(d.defaultRegionId ?? 'accra'),
            defaultCity: String(d.defaultCity ?? ''),
            defaultAddress: String(d.defaultAddress ?? ''),
            defaultGpsCode: d.defaultGpsCode ? String(d.defaultGpsCode) : undefined,
          });
        } else {
          setProfile(null);
        }
      } catch {
        setProfile(null);
      }

      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Public live products listener (bounded with limit(50))
  useEffect(() => {
    const q = query(collection(db, 'products'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: Product[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const itemCategory = (d.category as Category) ?? 'Accessories';
          const normalized = normalizeSneakerVariants(
            itemCategory,
            String(d.variantLabel ?? 'Option'),
            Array.isArray(d.variants) ? d.variants.map(String) : [],
          );
          return {
            id: docSnap.id,
            name: String(d.name ?? ''),
            category: itemCategory,
            priceGhs: Number(d.priceGhs ?? 0),
            compareAtGhs: d.compareAtGhs ? Number(d.compareAtGhs) : undefined,
            expressFeeGhs:
              typeof d.expressFeeGhs === 'number' && Number.isFinite(d.expressFeeGhs)
                ? d.expressFeeGhs
                : undefined,
            shortSpec: String(d.shortSpec ?? ''),
            description: String(d.description ?? ''),
            highlights: Array.isArray(d.highlights) ? d.highlights.map(String) : [],
            variantLabel: normalized.variantLabel,
            variants: normalized.variants,
            inStockCount: Number(d.inStockCount ?? 0),
            statusNote: d.statusNote ? String(d.statusNote) : undefined,
            rating: Number(d.rating ?? 5),
            reviewCount: Number(d.reviewCount ?? 0),
            image: String(d.image ?? ''),
            images:
              Array.isArray(d.images) && d.images.length > 0
                ? d.images.map(String).filter(Boolean)
                : undefined,
            imageAlt: String(d.imageAlt ?? d.name ?? ''),
            featured: Boolean(d.featured),
            sku: String(d.sku ?? docSnap.id),
            warrantyNote: String(d.warrantyNote ?? '7-day exchange guarantee'),
            isActive: d.isActive !== false,
            source: 'firestore',
          };
        });
        setLiveProducts(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'products');
      },
    );
    return unsub;
  }, []);

  // Auth-gated live orders listener (admin sees all; customer sees own userId only)
  const uid = user?.uid;
  const isVerifiedOrPhone = Boolean(user && (user.emailVerified || user.phoneNumber));
  useEffect(() => {
    if (!authReady || !uid || !isVerifiedOrPhone) {
      setFirestoreOrders([]);
      return;
    }

    const q = isAdmin
      ? query(collection(db, 'orders'), limit(50))
      : query(collection(db, 'orders'), where('userId', '==', uid), limit(50));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Order[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.orderCode ?? docSnap.id),
            createdAt: toIsoDate(d.createdAt),
            userId: String(d.userId ?? ''),
            customerName: String(d.customerName ?? ''),
            phone: String(d.phone ?? ''),
            regionName: String(d.regionName ?? ''),
            city: String(d.city ?? ''),
            address: String(d.address ?? ''),
            gpsCode: d.gpsCode ? String(d.gpsCode) : undefined,
            note: d.note ? String(d.note) : undefined,
            paymentMethod: d.paymentMethod ?? 'mtn_momo',
            paymentLabel: String(d.paymentLabel ?? ''),
            paymentReference: String(d.paymentReference ?? ''),
            subtotalGhs: Number(d.subtotalGhs ?? 0),
            deliveryFeeGhs: Number(d.deliveryFeeGhs ?? 0),
            totalGhs: Number(d.totalGhs ?? 0),
            paymentPlan:
              d.paymentPlan === 'installment' || d.paymentPlan === 'full'
                ? (d.paymentPlan as PaymentPlanMode)
                : undefined,
            depositPaidGhs:
              typeof d.depositPaidGhs === 'number' ? d.depositPaidGhs : undefined,
            balanceDueGhs:
              typeof d.balanceDueGhs === 'number' ? d.balanceDueGhs : undefined,
            installmentPlanLabel: d.installmentPlanLabel
              ? String(d.installmentPlanLabel)
              : undefined,
            installmentCount:
              typeof d.installmentCount === 'number' ? d.installmentCount : undefined,
            installmentAmountGhs:
              typeof d.installmentAmountGhs === 'number'
                ? d.installmentAmountGhs
                : undefined,
            nextDueDate: d.nextDueDate ? String(d.nextDueDate) : undefined,
            kycVerified: typeof d.kycVerified === 'boolean' ? d.kycVerified : undefined,
            kycSummary: d.kycSummary ? String(d.kycSummary) : undefined,
            status: d.status ?? 'Preparing Shipment',
            eta: String(d.eta ?? ''),
            items: Array.isArray(d.items) ? (d.items as CartItem[]) : [],
            source: 'firestore',
          };
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setFirestoreOrders(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      },
    );
    return unsub;
  }, [authReady, uid, isAdmin, isVerifiedOrPhone]);

  // Pay Small Small KYC status listener (owner-only)
  useEffect(() => {
    if (!authReady || !uid || !isVerifiedOrPhone) {
      setKycVerification(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'kyc_verifications', uid),
      (snap) => {
        if (!snap.exists()) {
          setKycVerification(null);
          return;
        }
        const d = snap.data();
        if (d.verified !== true) {
          setKycVerification(null);
          return;
        }
        setKycVerification({
          userId: String(d.userId ?? uid),
          idType: (d.idType as NationalIdType) ?? 'Ghana Card (NIA)',
          verifiedFullName: String(d.verifiedFullName ?? ''),
          maskedIdNumber: String(d.maskedIdNumber ?? ''),
          faceMatchScore: Number(d.faceMatchScore ?? 0),
          verified: true,
          verifiedAt: toIsoDate(d.verifiedAt),
        });
      },
      () => {
        setKycVerification(null);
      },
    );
    return unsub;
  }, [authReady, uid, isVerifiedOrPhone]);

  // Admin-only live withdrawals listener
  useEffect(() => {
    if (!authReady || !uid || !isAdmin) {
      setWithdrawals([]);
      return;
    }
    const q = query(collection(db, 'withdrawals'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Withdrawal[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            reference: String(d.reference ?? docSnap.id),
            amountGhs: Number(d.amountGhs ?? 0),
            method: d.method ?? 'mtn_momo',
            methodLabel: String(d.methodLabel ?? ''),
            accountName: String(d.accountName ?? ''),
            accountNumber: String(d.accountNumber ?? ''),
            bankName: d.bankName ? String(d.bankName) : undefined,
            note: d.note ? String(d.note) : undefined,
            status: d.status ?? 'Pending',
            requestedBy: String(d.requestedBy ?? ''),
            createdAt: toIsoDate(d.createdAt),
          };
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setWithdrawals(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'withdrawals');
      },
    );
    return unsub;
  }, [authReady, uid, isAdmin]);

  // Public live store settings listener (single lightweight document)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'store'),
      (snap) => {
        if (!snap.exists()) {
          setStoreSettings(DEFAULT_STORE_SETTINGS);
          return;
        }
        const d = snap.data();
        setStoreSettings({
          supportEmail:
            typeof d.supportEmail === 'string' && d.supportEmail.trim()
              ? d.supportEmail.trim()
              : DEFAULT_STORE_SETTINGS.supportEmail,
          whatsappNumber:
            typeof d.whatsappNumber === 'string' && d.whatsappNumber.trim()
              ? d.whatsappNumber.trim()
              : DEFAULT_STORE_SETTINGS.whatsappNumber,
          storeAddress:
            typeof d.storeAddress === 'string' && d.storeAddress.trim()
              ? d.storeAddress.trim()
              : DEFAULT_STORE_SETTINGS.storeAddress,
          storeHours:
            typeof d.storeHours === 'string' && d.storeHours.trim()
              ? d.storeHours.trim()
              : DEFAULT_STORE_SETTINGS.storeHours,
          freeDeliveryThresholdGhs:
            typeof d.freeDeliveryThresholdGhs === 'number' &&
            Number.isFinite(d.freeDeliveryThresholdGhs)
              ? d.freeDeliveryThresholdGhs
              : DEFAULT_STORE_SETTINGS.freeDeliveryThresholdGhs,
          hideAllStarterProducts: Boolean(d.hideAllStarterProducts),
          hiddenStarterIds: Array.isArray(d.hiddenStarterIds)
            ? d.hiddenStarterIds.map(String)
            : [],
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/store');
      },
    );
    return unsub;
  }, []);

  // Primary-owner-only staff_admins listener
  useEffect(() => {
    if (!authReady || !uid || !isPrimaryOwner) {
      setStaffAdmins([]);
      return;
    }
    const q = query(collection(db, 'staff_admins'), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: StaffAdmin[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            email: String(d.email ?? docSnap.id),
            label: String(d.label ?? 'Staff Admin'),
            addedBy: String(d.addedBy ?? ''),
            createdAt: toIsoDate(d.createdAt),
          };
        });
        list.sort((a, b) => a.email.localeCompare(b.email));
        setStaffAdmins(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'staff_admins');
      },
    );
    return unsub;
  }, [authReady, uid, isPrimaryOwner]);

  // Real-time Buyer <-> Admin chat & product reviews listener
  useEffect(() => {
    if (!authReady || !uid) {
      setBuyerMessages([]);
      return;
    }
    const q = isAdmin
      ? query(collection(db, 'buyer_messages'), limit(200))
      : query(
          collection(db, 'buyer_messages'),
          where('userId', '==', uid),
          limit(100),
        );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: BuyerMessage[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            userId: String(d.userId ?? ''),
            customerName: String(d.customerName ?? 'Buyer'),
            customerEmail: String(d.customerEmail ?? ''),
            senderRole: d.senderRole === 'admin' ? 'admin' : 'buyer',
            senderName: String(d.senderName ?? 'User'),
            message: String(d.message ?? ''),
            productId: typeof d.productId === 'string' ? d.productId : undefined,
            productName: typeof d.productName === 'string' ? d.productName : undefined,
            rating: typeof d.rating === 'number' ? d.rating : undefined,
            createdAt: toIsoDate(d.createdAt),
          };
        });
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setBuyerMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'buyer_messages');
      },
    );
    return unsub;
  }, [authReady, uid, isAdmin]);

  // Real-time public Buyer-to-Buyer chat & product reviews listener (no PII)
  useEffect(() => {
    const q = query(collection(db, 'community_messages'), limit(120));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: CommunityMessage[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            userId: String(d.userId ?? ''),
            senderName: String(d.senderName ?? 'Buyer'),
            senderRole: d.senderRole === 'admin' ? 'admin' : 'buyer',
            message: String(d.message ?? ''),
            productId: typeof d.productId === 'string' ? d.productId : undefined,
            productName: typeof d.productName === 'string' ? d.productName : undefined,
            rating: typeof d.rating === 'number' ? d.rating : undefined,
            createdAt: toIsoDate(d.createdAt),
          };
        });
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setCommunityMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'community_messages');
      },
    );
    return unsub;
  }, []);

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      setToastMessage(exists ? 'Removed from Wishlist' : 'Saved to Wishlist');
      return exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
    });
  };

  const handleToggleFollowCategory = (cat: Category) => {
    setFollowedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handleOpenChatWithProduct = (product: Product) => {
    setChatInitialProduct(product);
    handleNavigate('chat');
  };

  const handleUpdateSettings = async (next: StoreSettings) => {
    try {
      await setDoc(doc(db, 'settings', 'store'), {
        supportEmail: next.supportEmail.trim().slice(0, 160),
        whatsappNumber: next.whatsappNumber.trim().slice(0, 30),
        storeAddress: next.storeAddress.trim().slice(0, 160),
        storeHours: next.storeHours.trim().slice(0, 100),
        freeDeliveryThresholdGhs: Math.max(
          0,
          Math.min(1000000, Number(next.freeDeliveryThresholdGhs) || 0),
        ),
        hideAllStarterProducts: Boolean(next.hideAllStarterProducts),
        hiddenStarterIds: next.hiddenStarterIds.slice(0, 60),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/store');
      throw err;
    }
  };

  // Combined storefront catalog: active live Firestore products first, then visible starter catalog
  const allProducts = useMemo(() => {
    const activeLive = liveProducts.filter((p) => p.isActive !== false);
    if (storeSettings.hideAllStarterProducts) return activeLive;
    const hiddenSet = new Set(storeSettings.hiddenStarterIds);
    const visibleStarters = STARTER_PRODUCTS.filter((p) => !hiddenSet.has(p.id));
    return [...activeLive, ...visibleStarters];
  }, [
    liveProducts,
    storeSettings.hideAllStarterProducts,
    storeSettings.hiddenStarterIds,
  ]);

  // Combined orders for Orders Tracking view
  const allOrders = useMemo(() => {
    const seen = new Set(firestoreOrders.map((o) => o.id));
    return [...firestoreOrders, ...localOrders.filter((o) => !seen.has(o.id))];
  }, [firestoreOrders, localOrders]);

  const bagCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const activePddTabObj = useMemo(
    () => PDD_CATEGORY_TABS.find((t) => t.id === selectedPddTab) ?? PDD_CATEGORY_TABS[0],
    [selectedPddTab],
  );

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isDefaultFeaturedView =
      selectedCategory === 'All' &&
      selectedPddTab === 'all' &&
      !q &&
      !showAllCatalog &&
      sortBy === 'featured' &&
      dealFilter === 'all';

    let list = allProducts.filter((product) => {
      if (isDefaultFeaturedView) return product.featured;
      if (selectedCategory !== 'All' && product.category !== selectedCategory) {
        return false;
      }
      if (selectedPddTab !== 'all' && !matchesPddTab(product, activePddTabObj)) {
        return false;
      }
      if (dealFilter === 'under_300' && getGroupPriceGhs(product.priceGhs) > 300) {
        return false;
      }
      if (dealFilter === 'top_savings' && getBestDiscountPct(product) < 18) {
        return false;
      }
      if (q) {
        const hay = `${product.name} ${product.category} ${product.shortSpec}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      list = [...list].sort(
        (a, b) => getGroupPriceGhs(a.priceGhs) - getGroupPriceGhs(b.priceGhs),
      );
    } else if (sortBy === 'price_desc') {
      list = [...list].sort(
        (a, b) => getGroupPriceGhs(b.priceGhs) - getGroupPriceGhs(a.priceGhs),
      );
    } else if (sortBy === 'savings_desc') {
      list = [...list].sort(
        (a, b) => getBestDiscountPct(b) - getBestDiscountPct(a),
      );
    }

    return list;
  }, [
    allProducts,
    selectedCategory,
    selectedPddTab,
    activePddTabObj,
    searchQuery,
    sortBy,
    dealFilter,
    showAllCatalog,
  ]);

  const megaSaveProducts = useMemo(() => {
    return [...allProducts]
      .sort((a, b) => getBestDiscountPct(b) - getBestDiscountPct(a))
      .slice(0, 6);
  }, [allProducts]);

  const handleNavigate = (page: PageView, sectionId?: string) => {
    setActivePage(page);
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectFooterCategory = (category: Category) => {
    setSelectedCategory(category);
    setSelectedPddTab('all');
    setSearchQuery('');
    handleNavigate('shop', 'catalog');
  };

  const addToBag = (
    product: Product,
    variant: string,
    quantity = 1,
    mode: 'solo' | 'group' = 'group',
  ) => {
    const isGroup = mode === 'group';
    const unitPrice = isGroup ? getGroupPriceGhs(product.priceGhs) : product.priceGhs;
    const lineVariant = isGroup ? `${variant} · Group Buy` : variant;

    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.productId === product.id && item.variant === lineVariant,
      );
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: updated[idx].quantity + quantity,
        };
        return updated;
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          category: product.category,
          variant: lineVariant,
          priceGhs: unitPrice,
          expressFeeGhs: getProductExpressFeeGhs(product),
          quantity,
          image: product.image,
          imageAlt: product.imageAlt,
          imageClassName: product.imageClassName,
        },
      ];
    });
    setToastMessage(
      isGroup
        ? `Added ${product.name} (${variant}) at ${GROUP_BUY_DISCOUNT_PCT}% off Group Buy`
        : `Added ${product.name} (${variant}) to your bag`,
    );
  };

  const handleQuickAdd = (product: Product, mode: 'solo' | 'group' = 'group') => {
    if (product.category === 'Sneakers' && product.variants.length > 1) {
      setActiveProduct(product);
      return;
    }
    addToBag(product, product.variants[0] ?? 'Standard', 1, mode);
  };

  const handleUpdateQty = (productId: string, variant: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.variant === variant
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveItem = (productId: string, variant: string) => {
    setCart((prev) =>
      prev.filter(
        (item) => !(item.productId === productId && item.variant === variant),
      ),
    );
  };

  const handleOrderPlaced = (newOrder: Order) => {
    if (newOrder.source !== 'firestore') {
      setLocalOrders((prev) => [newOrder, ...prev]);
    }
    setCart([]);
  };

  const handleTrackOrder = (orderId: string) => {
    setTrackOrderId(orderId);
    handleNavigate('orders');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F7] pb-16 text-[#111113] md:pb-0">
      {/* Slim dismissible announcement bar (scrolls away cleanly) */}
      {!bannerDismissed && (
        <div className="bg-[#E02E24] text-white">
          <div className="mx-auto flex h-9 max-w-[1320px] items-center justify-between gap-4 px-4 text-xs sm:px-6 lg:px-8">
            <p className="truncate text-white/95">
              {storeSettings.freeDeliveryThresholdGhs > 0 ? (
                <>
                  Free nationwide delivery over{' '}
                  <span className="font-semibold text-white tabular-nums">
                    {formatGHS(storeSettings.freeDeliveryThresholdGhs)}
                  </span>{' '}
                  ·{' '}
                </>
              ) : null}
              Help Gmail:{' '}
              <a
                href={`mailto:${storeSettings.supportEmail}`}
                className="underline hover:text-white"
              >
                {storeSettings.supportEmail}
              </a>
              {(() => {
                const waTop = buildWhatsAppUrl(storeSettings.whatsappNumber);
                return storeSettings.whatsappNumber.trim() && waTop ? (
                  <>
                    {' '}
                    · WhatsApp:{' '}
                    <a
                      href={waTop}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tabular-nums text-white underline hover:text-emerald-200"
                    >
                      {storeSettings.whatsappNumber}
                    </a>
                  </>
                ) : null;
              })()}
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-white hover:underline whitespace-nowrap"
              >
                <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {user
                    ? user.displayName?.split(' ')[0] || 'Account'
                    : 'Sign in / Register'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss announcement"
                className="flex h-7 w-7 cursor-pointer items-center justify-center text-[#A1A1AA] transition-colors hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean 3-zone Top Bar */}
      <Header
        activePage={activePage}
        onNavigate={handleNavigate}
        bagCount={bagCount}
        chatCount={
          isAdmin
            ? buyerMessages.filter((m) => m.senderRole === 'buyer').length
            : buyerMessages.filter((m) => m.senderRole === 'admin').length
        }
        onOpenBag={() => setBagOpen(true)}
      />

      {/* Main Content */}
      <main className="flex-1">
        {activePage === 'shop' && (
          <>
            {/* SECTION 1: Pinduoduo-Style Search, Category Tabs, 5-Feature Bar & Mega Save Strip */}
            <PddHomeBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSearchSubmit={() => handleNavigate('shop', 'catalog')}
              activeTabId={selectedPddTab}
              onSelectTab={(tabId) => {
                setSelectedPddTab(tabId);
                setSelectedCategory('All');
                setShowAllCatalog(true);
              }}
              onOpenModal={(modal) => setActivePddModal(modal)}
              onActivateBudgetDeals={() => {
                setSelectedPddTab('all');
                setSelectedCategory('All');
                setDealFilter((prev) => (prev === 'under_300' ? 'all' : 'under_300'));
                setSortBy('price_asc');
                handleNavigate('shop', 'catalog');
              }}
              budgetDealsActive={dealFilter === 'under_300'}
              megaSaveProducts={megaSaveProducts}
              onSelectProduct={setActiveProduct}
              onViewAllMegaSave={() => {
                setSelectedPddTab('all');
                setSelectedCategory('All');
                setDealFilter('top_savings');
                setSortBy('savings_desc');
                handleNavigate('shop', 'catalog');
              }}
            />

            {/* SECTION 2: High-Density 2-Column Pinduoduo Product Feed */}
            <section id="catalog" className="pt-2.5 pb-12 sm:pt-4 sm:pb-16">
              <div className="mx-auto max-w-[1320px] px-2.5 sm:px-6 lg:px-8">
                {/* Compact Filter + Sort Bar */}
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-0.5 sm:mb-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedCategory !== 'All' && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategory('All')}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#E02E24] px-2.5 text-[11px] font-semibold text-white"
                      >
                        <span>{selectedCategory}</span>
                        <X className="h-3 w-3" />
                      </button>
                    )}
                    {(
                      [
                        { id: 'all', label: 'All Deals' },
                        { id: 'under_300', label: 'Under GH₵ 300' },
                        { id: 'top_savings', label: 'Mega Save' },
                      ] as const
                    ).map((chip) => {
                      const active = dealFilter === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setDealFilter(chip.id)}
                          className={`h-7 cursor-pointer rounded-full px-3 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 sm:h-8 sm:text-xs ${
                            active
                              ? 'bg-[#FFF1F0] font-semibold text-[#E02E24] ring-1 ring-[#E02E24]/40'
                              : 'bg-white text-[#52525B] ring-1 ring-[#E4E4E7] hover:text-[#111113]'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="hidden text-xs text-[#71717A] tabular-nums sm:inline">
                      {visibleProducts.length} items
                    </span>
                    <select
                      aria-label="Sort deals"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      className="h-7 rounded-full border border-[#E4E4E7] bg-white px-2.5 text-[11px] font-medium text-[#111113] sm:h-8 sm:px-3 sm:text-xs"
                    >
                      <option value="featured">Recommended</option>
                      <option value="savings_desc">Biggest Savings</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                    </select>
                  </div>
                </div>

                {/* High-Density 2-col Mobile / 3-col Tablet / 4-col Desktop Feed */}
                {visibleProducts.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-[#E4E4E7] bg-white px-6 py-14 text-center">
                    <p className="font-display text-lg font-semibold text-[#111113]">
                      No items in {selectedCategory !== 'All' ? selectedCategory : activePddTabObj.label}
                      {searchQuery.trim() ? ` for “${searchQuery}”` : ''} yet
                    </p>
                    <p className="mt-1 text-sm text-[#52525B]">
                      Try clearing your search or browse all live deals across Ghana.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('All');
                        setSelectedPddTab('all');
                        setDealFilter('all');
                        setShowAllCatalog(true);
                      }}
                      className="mt-5 h-10 cursor-pointer rounded-lg bg-[#E02E24] px-5 text-sm font-semibold text-white hover:bg-[#C42219]"
                    >
                      Show all deals
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {visibleProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onSelect={setActiveProduct}
                        onQuickAdd={handleQuickAdd}
                      />
                    ))}
                  </div>
                )}

                {selectedCategory === 'All' &&
                  selectedPddTab === 'all' &&
                  !searchQuery.trim() &&
                  dealFilter === 'all' &&
                  sortBy === 'featured' &&
                  allProducts.length > 8 && (
                    <div className="mt-8 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setShowAllCatalog((prev) => !prev)}
                        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-6 text-xs font-semibold text-[#111113] transition-colors hover:border-[#E02E24] hover:text-[#E02E24]"
                      >
                        {showAllCatalog
                          ? 'Show top featured deals only'
                          : `View all ${allProducts.length} deals`}
                      </button>
                    </div>
                  )}
              </div>
            </section>

            {/* SECTION 3: How Group Buying Works & Support */}
            <section
              id="how-it-works"
              className="border-t border-[#E4E4E7] bg-white py-14 sm:py-16"
            >
              <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E02E24]">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>How Group Buying Works</span>
                    </p>
                    <h2 className="font-display mt-1.5 text-2xl font-bold tracking-tight text-[#111113] text-balance sm:text-3xl">
                      Save {GROUP_BUY_DISCOUNT_PCT}% on every order with 2-person teams.
                    </h2>
                  </div>
                  <p className="text-xs text-[#52525B] sm:text-sm">
                    Buyer protection · Verified quality · Paystack secured
                  </p>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-8 border-t border-[#F4F4F5] pt-8 md:grid-cols-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#111113]">
                      01. Pick Solo or Group Buy
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
                      Tap any deal to choose your size or option. Join an open
                      2-person team or share on WhatsApp to unlock{' '}
                      {GROUP_BUY_DISCOUNT_PCT}% off immediately.
                    </p>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#111113]">
                      02. Pay Safely via Paystack
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
                      Checkout securely in GH₵ using MTN MoMo, Telecel Cash,
                      AirtelTigo Money, Visa / Mastercard, or bank transfer.
                    </p>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#111113]">
                      03. Fast Nationwide Delivery
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
                      Same-day dispatch in Accra &amp; Tema, next-day to Kumasi,
                      and tracked courier delivery across all 16 regions.
                    </p>
                  </div>
                </div>

                <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[#F4F4F5] pt-6 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-5">
                    <a
                      href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(storeSettings.supportEmail)}&su=${encodeURIComponent('ShopNexa GH Help')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-sm font-medium text-[#E02E24] hover:underline"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>Help Gmail: {storeSettings.supportEmail}</span>
                    </a>
                    {(() => {
                      const waUrl = buildWhatsAppUrl(storeSettings.whatsappNumber);
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-sm font-medium text-[#E02E24] hover:underline"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          <span>WhatsApp {storeSettings.whatsappNumber}</span>
                        </a>
                      ) : null;
                    })()}
                  </div>
                  <div className="flex flex-wrap items-center gap-5 text-sm font-medium">
                    <button
                      type="button"
                      onClick={() => handleNavigate('policies')}
                      className="cursor-pointer text-[#111113] underline decoration-[#D4D4D8] underline-offset-4 hover:decoration-[#E02E24]"
                    >
                      Delivery &amp; Payment Policy
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigate('about')}
                      className="cursor-pointer text-[#111113] underline decoration-[#D4D4D8] underline-offset-4 hover:decoration-[#E02E24]"
                    >
                      About ShopNexa GH
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activePage === 'about' && <AboutView onNavigate={handleNavigate} />}
        {activePage === 'policies' && <PoliciesView settings={storeSettings} />}
        {activePage === 'orders' && (
          <OrdersView orders={allOrders} initialQuery={trackOrderId} />
        )}
        {activePage === 'account' && (
          <AccountView
            user={user}
            isAdmin={isAdmin}
            profile={profile}
            orders={allOrders}
            products={allProducts}
            bagCount={bagCount}
            wishlistIds={wishlistIds}
            recentIds={recentIds}
            followedCategories={followedCategories}
            settings={storeSettings}
            onToggleWishlist={handleToggleWishlist}
            onToggleFollowCategory={handleToggleFollowCategory}
            onNavigate={handleNavigate}
            onOpenBag={() => setBagOpen(true)}
            onOpenAccountModal={() => setAccountOpen(true)}
            onOpenProduct={setActiveProduct}
            onQuickAdd={handleQuickAdd}
            onSelectDealShortcut={(mode) => {
              setDealFilter(mode);
              setSelectedCategory('All');
              handleNavigate('shop', 'catalog');
            }}
            onNotify={setToastMessage}
          />
        )}
        {activePage === 'chat' && (
          <BuyerChatView
            user={user}
            authReady={authReady}
            isAdmin={isAdmin}
            products={allProducts}
            communityMessages={communityMessages}
            privateMessages={
              user
                ? buyerMessages.filter((m) => m.userId === user.uid)
                : []
            }
            settings={storeSettings}
            initialProduct={chatInitialProduct}
            onOpenProduct={setActiveProduct}
            onBack={() => handleNavigate('account')}
            onNotify={setToastMessage}
          />
        )}
        {activePage === 'admin' && (
          <AdminDashboard
            user={user}
            authReady={authReady}
            isAdmin={isAdmin}
            isPrimaryOwner={isPrimaryOwner}
            storeSettings={storeSettings}
            staffAdmins={staffAdmins}
            liveProducts={liveProducts}
            starterProducts={STARTER_PRODUCTS}
            orders={allOrders}
            withdrawals={withdrawals}
            buyerMessages={buyerMessages}
            onUpdateSettings={handleUpdateSettings}
            onNotify={setToastMessage}
            invitedEmail={invitedEmail}
            invitedRole={invitedRole}
            onOpenEmailAccount={() => {
              setAccountInitialEmailTab(true);
              setAccountOpen(true);
            }}
            onRefreshAdminStatus={handleRefreshAdminStatus}
            emailLinkStatus={{
              needsEmailConfirm: emailLinkNeedsConfirm,
              error: emailLinkError,
              busy: emailLinkBusy,
              onConfirmEmail: handleConfirmEmailLinkSignIn,
            }}
          />
        )}
      </main>

      <Footer
        settings={storeSettings}
        onNavigate={handleNavigate}
        onSelectCategory={handleSelectFooterCategory}
      />

      {/* Pinduoduo-style Fixed Mobile Bottom Navigation Bar: Home | Streams | Sale | Chat | You */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed right-0 bottom-0 left-0 z-40 grid h-16 grid-cols-5 border-t border-[#E4E4E7] bg-white/98 backdrop-blur-sm md:hidden"
      >
        {[
          {
            id: 'home',
            label: 'Home',
            icon: Home,
            active: activePage === 'shop' && activePddModal !== 'streams' && dealFilter === 'all',
            badge: 0,
            onClick: () => {
              setActivePddModal(null);
              setDealFilter('all');
              setSelectedCategory('All');
              setSelectedPddTab('all');
              handleNavigate('shop');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            },
          },
          {
            id: 'streams',
            label: 'Streams',
            icon: Tv,
            active: activePddModal === 'streams',
            badge: 0,
            onClick: () => {
              setActivePddModal('streams');
            },
          },
          {
            id: 'sale',
            label: 'Sale',
            icon: ShoppingBag,
            active: activePage === 'shop' && activePddModal !== 'streams' && dealFilter === 'top_savings',
            badge: bagCount,
            onClick: () => {
              setActivePddModal(null);
              setDealFilter('top_savings');
              setSelectedCategory('All');
              setSelectedPddTab('all');
              handleNavigate('shop', 'catalog');
            },
          },
          {
            id: 'chat',
            label: 'Chat',
            icon: MessageCircle,
            active: activePage === 'chat' && !activePddModal,
            badge: isAdmin
              ? buyerMessages.filter((m) => m.senderRole === 'buyer').length
              : buyerMessages.filter((m) => m.senderRole === 'admin').length,
            onClick: () => {
              setActivePddModal(null);
              handleNavigate('chat');
            },
          },
          {
            id: 'you',
            label: 'You',
            icon: Smile,
            active: activePage === 'account' && !activePddModal,
            badge: 0,
            onClick: () => {
              setActivePddModal(null);
              handleNavigate('account');
            },
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`relative flex cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                item.active ? 'font-semibold text-[#E02E24]' : 'text-[#52525B]'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E02E24] px-1 text-[9px] font-bold text-white tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={activeProduct}
        onClose={() => setActiveProduct(null)}
        onAddToBag={addToBag}
        isWishlisted={activeProduct ? wishlistIds.includes(activeProduct.id) : false}
        onToggleWishlist={handleToggleWishlist}
        onChatReview={handleOpenChatWithProduct}
      />

      {/* Slide-Over Bag & Checkout Drawer */}
      <CartDrawer
        isOpen={bagOpen}
        onClose={() => setBagOpen(false)}
        items={cart}
        settings={storeSettings}
        user={user}
        profile={profile}
        kycVerification={kycVerification}
        onKycVerified={setKycVerification}
        onOpenAccount={() => setAccountOpen(true)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onOrderPlaced={handleOrderPlaced}
        onTrackOrder={handleTrackOrder}
      />

      {/* Customer Account (Gmail / Email / Mobile) Modal */}
      <AccountModal
        isOpen={accountOpen}
        onClose={() => {
          setAccountOpen(false);
          setAccountInitialEmailTab(false);
        }}
        user={user}
        profile={profile}
        onProfileSaved={setProfile}
        onNotify={setToastMessage}
        initialEmail={invitedEmail || undefined}
        initialAuthTab={accountInitialEmailTab ? 'email' : undefined}
      />

      {/* Pinduoduo Feature Modals (Flash Sale, Top up, Grow Fruit, More, Camera Search, Live Streams) */}
      <PddFeatureModals
        activeModal={activePddModal}
        onClose={() => setActivePddModal(null)}
        products={allProducts}
        settings={storeSettings}
        onSelectProduct={setActiveProduct}
        onQuickAdd={handleQuickAdd}
        onSelectTab={(tabId) => {
          setSelectedPddTab(tabId);
          setSelectedCategory('All');
          handleNavigate('shop', 'catalog');
        }}
        onSearchWithQuery={(q) => {
          setSearchQuery(q);
          setSelectedPddTab('all');
          setSelectedCategory('All');
          handleNavigate('shop', 'catalog');
        }}
        onSelectDealFilter={(mode) => {
          setDealFilter(mode);
          setSelectedPddTab('all');
          setSelectedCategory('All');
          handleNavigate('shop', 'catalog');
        }}
        onNavigate={handleNavigate}
        onOpenBag={() => setBagOpen(true)}
        onNotify={setToastMessage}
      />

      {/* Non-blocking toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-3 rounded-xl bg-[#111113] px-4 py-3 text-xs font-medium text-white shadow-lg"
        >
          <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{toastMessage}</span>
          {toastMessage.startsWith('Added ') && (
            <button
              type="button"
              onClick={() => {
                setToastMessage(null);
                setBagOpen(true);
              }}
              className="ml-1 cursor-pointer underline underline-offset-2 hover:text-emerald-300 whitespace-nowrap"
            >
              View bag
            </button>
          )}
        </div>
      )}
    </div>
  );
}
