// Shared types for the seller dashboard (TypeScript is optional in this project:
// plain .js/.jsx files keep working, and `npm run typecheck` checks the .ts/.tsx files).

export type OrderStatus = 'Pending' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';
export type SellerStatus = 'Active' | 'Pending' | 'Suspended';
export type SyncState = 'pending' | 'synced' | 'simulated' | 'local';

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface SellerOrder {
  id: string;
  sellerId: string;
  customerName: string;
  customerEmail: string;
  /** Local day, YYYY-MM-DD */
  date: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  payment: string;
  sample?: boolean;
}

export interface ProductSync {
  status: SyncState;
  apiId?: number | string;
  at?: string;
}

export interface SellerProduct {
  id: string;
  sellerId: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  brand?: string;
  description?: string;
  /** Main photo (always the first of `images`). */
  image?: string;
  images?: string[];
  createdAt?: string;
  sample?: boolean;
  sync?: ProductSync;
}

export interface Seller {
  userId: string;
  business: string;
  contact: string;
  email: string;
  phone: string;
  category: string;
  status: SellerStatus;
  createdAt: string;
  sample?: boolean;
}

export interface SellerData {
  version: number;
  products: SellerProduct[];
  orders: SellerOrder[];
  sellers: Seller[];
}
