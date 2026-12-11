export interface OrderItem {
  id: string;
  orderNumber: string;
  title: string;
  clientName: string;
  amount: number;
  status: 'approved' | 'pending' | 'draft';
  createdAt: string;
}

const INITIAL_MANUAL_ORDERS: OrderItem[] = [
  {
    id: 'ord-001',
    orderNumber: 'ORD-2026-0101',
    title: '基幹システム刷新 設計フェーズ',
    clientName: '株式会社北陸テック',
    amount: 2400000,
    status: 'approved',
    createdAt: '2026-12-01',
  },
  {
    id: 'ord-002',
    orderNumber: 'ORD-2026-0102',
    title: '社内ポータル UI/UX 改善支援',
    clientName: '越前マニュファクチャリング株式会社',
    amount: 980000,
    status: 'pending',
    createdAt: '2026-12-05',
  },
  {
    id: 'ord-003',
    orderNumber: 'ORD-2026-0103',
    title: 'クラウド基盤セキュリティ診断',
    clientName: '九頭竜ロジスティクス株式会社',
    amount: 650000,
    status: 'draft',
    createdAt: '2026-12-08',
  },
];

// ページ読み込みごとに初期シードから複製して使用
let currentOrders: OrderItem[] = structuredClone(INITIAL_MANUAL_ORDERS);

export const manualSeedStore = {
  getOrders: () => currentOrders,
  addOrder: (input: Omit<OrderItem, 'id' | 'orderNumber' | 'createdAt'>): OrderItem => {
    const nextIndex = currentOrders.length + 101;
    const created: OrderItem = {
      id: `ord-00${currentOrders.length + 1}`,
      orderNumber: `ORD-2026-0${nextIndex}`,
      createdAt: '2026-12-10',
      ...input,
    };
    currentOrders = [created, ...currentOrders];
    return created;
  },
};
