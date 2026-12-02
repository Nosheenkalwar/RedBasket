export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type ProductCard = {
  id: number; name: string; brand: string; unit: string; price: number; imageUrl: string | null;
  oldPrice: number | null; discountPercent: number; sizes: string[]; rating: { average: number; count: number };
  stock: number; stockStatus: StockStatus;
  subcategory: { id: number; name: string }; category: { id: number; name: string } | null;
};

export type ProductDetail = ProductCard & { description: string; sku: string; related: ProductCard[] };

export type CategoryNode = { id: number; name: string; productCount: number; subcategories: { id: number; name: string; productCount: number }[] };

export type Customer = { id: number; firstName: string; lastName: string; phoneNumber: string; email: string | null };

export type Address = { id: number; label: string; addressLine: string; area: string; city: string; isDefault: boolean };

export type CartLine = { product: ProductCard; size: string; quantity: number; lineTotal: number; note: string | null };
export type Cart = { items: CartLine[]; count: number; subtotal: number };

export type OrderStatus = 'placed' | 'confirmed' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';
export type Order = {
  id: number; orderNumber: string; status: OrderStatus; statusLabel: string; next: OrderStatus[]; placedAt: string;
  deliverySlot: string; courier: string; weightKg: number; shippingRules: string[]; notes: string;
  address: { label: string; addressLine: string; area: string; city: string; zone: string };
  subtotal: number; discount: number; promoCode: string | null; deliveryFee: number; total: number; itemCount: number;
  deliveredAt: string | null; canReturn: boolean;
  customer?: { id: number; name: string; phoneNumber: string };
  payment: { method: 'cod' | 'card_test' | 'exchange'; status: 'pending' | 'paid' | 'refunded'; transactionRef: string | null };
  items?: { id: number; productId: number; name: string; unit: string; size: string; unitPrice: number; quantity: number; lineTotal: number; imageUrl: string | null }[];
  history?: { status: OrderStatus; label: string; remarks: string; at: string; by: string | null }[];
};

export type Area = { name: string; zone: string; zoneName: string; fee: number };

export type Role = 'SUPER_ADMIN' | 'SUB_ADMIN' | 'INVENTORY_STAFF' | 'SALES_STAFF';
export type StaffUser = { id: number; fullName: string; email: string; phone: string | null; role: Role; mustChangePassword: boolean };

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'completed';
export type ReturnRequest = {
  id: number; type: 'return' | 'exchange'; reason: string; comment: string; photoUrl: string | null; status: ReturnStatus; statusLabel: string;
  staffNote: string; itemsReceived: boolean; refundAmount: number; refundStatus: 'refunded' | null; replacementOrder: string | null; createdAt: string;
  history: { status: string; note: string; at: string; by: string }[];
  order: { id: number; orderNumber: string }; customer?: { name: string; phoneNumber: string };
  items: { id: number; name: string; unit: string; size: string; quantity: number; unitPrice: number; condition: 'good' | 'damaged' | null; imageUrl: string | null }[];
};

export type Promotion = {
  id: number; name: string; type: 'product' | 'category' | 'code'; discountPercent: number; code: string | null; minOrder: number;
  startsAt: string; endsAt: string; showPopup: boolean; popupTitle: string; popupText: string;
  product: { id: number; name: string; imageUrl: string | null } | null; category: { id: number; name: string } | null;
  status: 'scheduled' | 'active' | 'expired' | 'ended'; link: string;
};

export type Reviews = { average: number; count: number; stars: { stars: number; count: number }[]; items: { id: number; rating: number; comment: string; author: string; date: string }[] };
