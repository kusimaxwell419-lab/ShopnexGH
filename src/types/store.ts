export type Category =
  | 'Sneakers'
  | 'Ladies'
  | 'Pomade & Beauty'
  | 'Men'
  | 'Classic Men'
  | 'Kids & Boys'
  | 'Clothes'
  | 'Phones'
  | 'Electronics'
  | 'Wigs'
  | 'Accessories'
  | 'Foodstuff'
  | 'Daily Use';

export type PageView = 'shop' | 'about' | 'policies' | 'orders' | 'admin' | 'account' | 'chat';

export type PaymentMethodId =
  | 'mtn_momo'
  | 'telecel_cash'
  | 'airteltigo_money'
  | 'bank_card'
  | 'bank_transfer';

export type WithdrawalMethodId =
  | 'mtn_momo'
  | 'telecel_cash'
  | 'airteltigo_money'
  | 'bank_transfer';

export type WithdrawalStatus =
  | 'Pending'
  | 'Processing'
  | 'Completed'
  | 'Cancelled';

export interface Product {
  id: string;
  name: string;
  category: Category;
  priceGhs: number;
  compareAtGhs?: number;
  expressFeeGhs?: number;
  shortSpec: string;
  description: string;
  highlights: string[];
  variants: string[];
  variantLabel: string;
  inStockCount: number;
  statusNote?: string;
  rating: number;
  reviewCount: number;
  image: string;
  images?: string[];
  imageAlt: string;
  imageClassName?: string;
  featured: boolean;
  sku: string;
  warrantyNote: string;
  isActive?: boolean;
  source?: 'starter' | 'firestore';
}

export interface CartItem {
  productId: string;
  name: string;
  category: Category;
  variant: string;
  priceGhs: number;
  expressFeeGhs?: number;
  quantity: number;
  image: string;
  imageAlt: string;
  imageClassName?: string;
}

export interface DeliveryRegion {
  id: string;
  name: string;
  hubs: string;
  feeGhs: number;
  eta: string;
  dispatchWindow: string;
}

export interface PaymentMethod {
  id: PaymentMethodId;
  name: string;
  shortName: string;
  description: string;
  instruction: string;
  inputLabel?: string;
  inputPlaceholder?: string;
}

export type NationalIdType =
  | 'Ghana Card (NIA)'
  | "Voter's ID"
  | "Driver's License"
  | 'Passport';

export interface KycVerification {
  userId: string;
  idType: NationalIdType;
  verifiedFullName: string;
  maskedIdNumber: string;
  faceMatchScore: number;
  verified: boolean;
  verifiedAt: string;
}

export type PaymentPlanMode = 'full' | 'installment';

export type OrderStatus =
  | 'Confirmed'
  | 'Preparing Shipment'
  | 'In Transit'
  | 'Delivered';

export interface Order {
  id: string;
  createdAt: string;
  userId?: string;
  customerName: string;
  phone: string;
  regionName: string;
  city: string;
  address: string;
  gpsCode?: string;
  note?: string;
  paymentMethod: PaymentMethodId;
  paymentLabel: string;
  paymentReference: string;
  subtotalGhs: number;
  deliveryFeeGhs: number;
  totalGhs: number;
  paymentPlan?: PaymentPlanMode;
  depositPaidGhs?: number;
  balanceDueGhs?: number;
  installmentPlanLabel?: string;
  installmentCount?: number;
  installmentAmountGhs?: number;
  nextDueDate?: string;
  kycVerified?: boolean;
  kycSummary?: string;
  status: OrderStatus;
  eta: string;
  items: CartItem[];
  source?: 'local' | 'firestore';
}

export interface Withdrawal {
  id: string;
  reference: string;
  amountGhs: number;
  method: WithdrawalMethodId;
  methodLabel: string;
  accountName: string;
  accountNumber: string;
  bankName?: string;
  note?: string;
  status: WithdrawalStatus;
  requestedBy: string;
  createdAt: string;
}

export interface StoreSettings {
  supportEmail: string;
  whatsappNumber: string;
  storeAddress: string;
  storeHours: string;
  freeDeliveryThresholdGhs: number;
  hideAllStarterProducts: boolean;
  hiddenStarterIds: string[];
}

export interface StaffAdmin {
  id: string;
  email: string;
  label: string;
  addedBy: string;
  createdAt: string;
}

export interface BuyerMessage {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  senderRole: 'buyer' | 'admin';
  senderName: string;
  message: string;
  productId?: string;
  productName?: string;
  rating?: number;
  createdAt: string;
}

export interface CommunityMessage {
  id: string;
  userId: string;
  senderName: string;
  senderRole: 'buyer' | 'admin';
  message: string;
  productId?: string;
  productName?: string;
  rating?: number;
  createdAt: string;
}

