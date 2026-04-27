export type OrderStatus = 'PENDING' | 'PREPARING' | 'READY' | 'DELIVERED' | 'CANCELLED'
export type WaiterCallType = 'GENERAL' | 'BILL' | 'HELP'
export type WaiterCallStatus = 'PENDING' | 'IN_PROGRESS' | 'RESOLVED' | 'CANCELLED'

export interface WaiterCall {
  id: string
  tableId: string
  tableNumber: number | null
  tableLabel: string | null
  type: WaiterCallType
  status: WaiterCallStatus
  createdAt: string
  updatedAt: string
}
export type OrderPaymentStatus = 'AWAITING_PAYMENT' | 'PARTIALLY_PAID' | 'PAID'
export type OrderType = 'TABLE' | 'DELIVERY'
export type StaffRole = 'OWNER' | 'MANAGER' | 'WAITER' | 'KITCHEN'
export type PaymentMethod = 'CREDIT_CARD' | 'DEBIT_CARD' | 'PIX' | 'CASH'
export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED'
export type TableStatus = 'FREE' | 'OCCUPIED' | 'BILL_REQUESTED'

export interface Restaurant {
  id: string
  name: string
  slug: string
  description: string | null
  logo: string | null
  coverImage: string | null
  address: string | null
  phone: string | null
  openingHours: string | null
  isOpen: boolean
  cashbackEnabled: boolean
  cashbackRate: number
  cashbackExpiryDays: number | null
  createdAt: Date
  updatedAt: Date
}

export interface Table {
  id: string
  number: number
  restaurantId: string
  qrCode: string
  label: string | null
  capacity: number
  isActive: boolean
  tableStatus: TableStatus
}

export interface BillItem {
  menuItemId: string
  name: string
  quantity: number
  unitPrice: number
  total: number
}

export interface CustomerBillGroup {
  customerId: string | null
  guestId: string | null
  customerName: string
  items: BillItem[]
  subtotal: number
}

export interface BillSummary {
  tableId: string
  tableNumber: number
  tableLabel: string | null
  restaurantId: string
  orders: Order[]
  inProgressOrders: Order[]
  items: BillItem[]
  customerGroups: CustomerBillGroup[]
  subtotal: number
  tip: number
  total: number
  billRequested: boolean
}

export interface Category {
  id: string
  name: string
  restaurantId: string
  position: number
  items?: MenuItem[]
}

export interface ProductOptionItem {
  id: string
  optionId: string
  name: string
  priceDelta: number
  position: number
}

export interface ProductOption {
  id: string
  menuItemId: string
  name: string
  required: boolean
  position: number
  items: ProductOptionItem[]
}

export interface MenuItem {
  id: string
  name: string
  description: string | null
  price: number
  image: string | null
  categoryId: string
  category?: Category
  available: boolean
  preparationTime: number | null
  tags: string[]
  options?: ProductOption[]
}

export interface Order {
  id: string
  number: number
  tableId: string | null
  table?: Table
  restaurantId: string
  items: OrderItem[]
  status: OrderStatus
  paymentStatus: OrderPaymentStatus
  total: number
  tip: number
  notes: string | null
  customerName: string | null
  cashbackUsed: number
  cashbackEarned: number
  deliveryStreet?: string | null
  deliveryNumber?: string | null
  deliveryComplement?: string | null
  deliveryZipCode?: string | null
  deliveryReference?: string | null
  payments?: Payment[]
  orderType?: OrderType
  createdAt: Date
  updatedAt: Date
}

export interface OrderItemOption {
  id: string
  orderItemId: string
  optionId: string
  itemId: string
  optionName: string
  itemName: string
  priceDelta: number
}

export interface OrderItem {
  id: string
  orderId: string
  menuItemId: string | null
  menuItem?: MenuItem | null
  quantity: number
  price: number
  nameSnapshot: string
  priceSnapshot: number
  notes: string | null
  selectedOptions?: OrderItemOption[]
}

export interface Payment {
  id: string
  orderId: string
  method: PaymentMethod
  status: PaymentStatus
  amount: number
  splits: PaymentSplit[]
  createdAt: Date
}

export interface PaymentSplit {
  id: string
  paymentId: string
  name: string
  amount: number
  paid: boolean
}

export interface Staff {
  id: string
  email: string
  name: string
  role: StaffRole
  restaurantId: string
}

export interface DashboardStats {
  todayRevenue: number
  totalOrders: number
  activeOrders: number
  averageTicket: number
  tablesOccupied: number
  totalTables: number
  revenueByHour: { hour: number; revenue: number }[]
  topItems: { name: string; quantity: number; revenue: number }[]
}

export interface SelectedOption {
  optionId: string
  itemId: string
  optionName: string
  itemName: string
  priceDelta: number
}

export interface CartItem {
  menuItem: MenuItem
  quantity: number
  notes: string
  effectivePrice?: number // discounted price, if a promotion applies
  selectedOptions?: SelectedOption[]
}

export interface Customer {
  id: string
  name: string
  email: string
  phone?: string | null
  cashback: number
  deliveryStreet?: string | null
  deliveryNumber?: string | null
  deliveryComplement?: string | null
  deliveryZipCode?: string | null
  deliveryReference?: string | null
  createdAt?: Date
}

export interface CustomerOrder extends Order {
  cashbackUsed: number
  cashbackEarned: number
}
