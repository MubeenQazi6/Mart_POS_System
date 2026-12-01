import { create } from 'zustand';
import { showToast } from '@renderer/components/ui/Toast';

export interface CounterOption {
  id: string;
  name: string;
}

export const DEFAULT_COUNTERS: CounterOption[] = [
  { id: 'counter-1', name: 'Counter 1 (Main)' },
  { id: 'counter-2', name: 'Counter 2 (Express)' },
  { id: 'counter-3', name: 'Counter 3 (Wholesale)' },
  { id: 'counter-4', name: 'Counter 4 (Back Office)' },
];

type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline';

interface CounterState {
  activeCounterId: string;
  activeCounterName: string;
  counters: CounterOption[];
  maxCounters: number;
  wsConnected: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  orgId: string;

  setCounter: (counterId: string) => void;
  setMaxCounters: (max: number) => void;
  setOrgId: (orgId: string) => void;
  connectMesh: () => void;
  disconnectMesh: () => void;
  syncNow: () => Promise<void>;
}

const STORAGE_COUNTER_KEY = 'martpos_desktop_counter_id';
const STORAGE_ORG_KEY = 'martpos_desktop_org_id';

let activeSocket: WebSocket | null = null;

function getSavedCounterId(): string {
  try {
    return localStorage.getItem(STORAGE_COUNTER_KEY) || 'counter-1';
  } catch {
    return 'counter-1';
  }
}

function getSavedOrgId(): string {
  try {
    return localStorage.getItem(STORAGE_ORG_KEY) || 'org_al_madina';
  } catch {
    return 'org_al_madina';
  }
}

export const useCounterStore = create<CounterState>((set, get) => {
  const initialId = getSavedCounterId();
  const fallbackCounter: CounterOption = { id: 'counter-1', name: 'Counter 1 (Main)' };
  const initialOption = DEFAULT_COUNTERS.find((c) => c.id === initialId) ?? DEFAULT_COUNTERS[0] ?? fallbackCounter;

  return {
    activeCounterId: initialOption.id,
    activeCounterName: initialOption.name,
    counters: DEFAULT_COUNTERS.slice(0, 1),
    maxCounters: 1,
    wsConnected: false,
    syncStatus: 'idle',
    lastSyncedAt: null,
    orgId: getSavedOrgId(),

    setMaxCounters: (max) => {
      const safeMax = Math.max(1, max);
      const list = Array.from({ length: safeMax }, (_, i) => ({
        id: `counter-${i + 1}`,
        name: DEFAULT_COUNTERS[i]?.name ?? `Counter ${i + 1}`,
      }));
      set({ maxCounters: safeMax, counters: list });
    },

    setCounter: (counterId) => {
      const found = get().counters.find((c) => c.id === counterId) ?? {
        id: counterId,
        name: counterId,
      };
      try {
        localStorage.setItem(STORAGE_COUNTER_KEY, found.id);
      } catch {
        // ignore storage errors
      }
      set({ activeCounterId: found.id, activeCounterName: found.name });
      showToast('info', `Switched active terminal to ${found.name}`);
      get().disconnectMesh();
      get().connectMesh();
    },

    setOrgId: (orgId) => {
      try {
        localStorage.setItem(STORAGE_ORG_KEY, orgId);
      } catch {
        // ignore
      }
      set({ orgId });
    },

    connectMesh: () => {
      const { orgId, activeCounterId } = get();
      if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
        return;
      }
      try {
        const wsUrl = `ws://localhost:3001/ws/counters?org_id=${encodeURIComponent(orgId)}&counter_id=${encodeURIComponent(activeCounterId)}`;
        const ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          set({ wsConnected: true });
        };

        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data)) as {
              type?: string;
              counterId?: string;
              payload?: { invoiceNumber?: string };
            };
            if (msg.type === 'SALE_COMPLETED' && msg.counterId !== activeCounterId) {
              showToast(
                'info',
                `Realtime Sync: ${msg.counterId} completed ${msg.payload?.invoiceNumber ?? 'a sale'}`,
              );
            }
          } catch {
            // ignore malformed ws message
          }
        };

        ws.onclose = () => {
          set({ wsConnected: false });
          activeSocket = null;
        };

        ws.onerror = () => {
          set({ wsConnected: false });
        };

        activeSocket = ws;
      } catch {
        set({ wsConnected: false });
      }
    },

    disconnectMesh: () => {
      if (activeSocket) {
        activeSocket.close();
        activeSocket = null;
      }
      set({ wsConnected: false });
    },

    syncNow: async () => {
      const { orgId, activeCounterId, activeCounterName } = get();
      set({ syncStatus: 'syncing' });

      try {
        let productsPayload: Array<{
          localId: number;
          name: string;
          sku?: string;
          barcode: string;
          costPriceMinor: number;
          sellingPriceMinor: number;
          stockQuantity: number;
          isActive: boolean;
        }> = [];

        if (window.martpos?.products?.list) {
          const prodRes = await window.martpos.products.list({ is_active: true });
          if (prodRes.success && Array.isArray(prodRes.data)) {
            productsPayload = prodRes.data.map((p) => {
              const firstVariant = p.variants?.[0];
              const primaryBarcode =
                firstVariant?.barcodes?.find((b) => b.is_primary)?.barcode ??
                firstVariant?.barcodes?.[0]?.barcode;
              return {
                localId: p.id,
                name: p.name,
                sku: firstVariant?.sku ?? undefined,
                barcode: primaryBarcode || `BAR-${p.id}`,
                costPriceMinor: firstVariant?.purchase_price_minor ?? 0,
                sellingPriceMinor: firstVariant?.selling_price_minor ?? 100,
                stockQuantity: firstVariant?.available_stock ?? 0,
                isActive: Boolean(p.is_active),
              };
            });
          }
        }

        const res = await fetch('http://localhost:3001/api/v1/sync/push', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-org-id': orgId,
            'x-counter-id': activeCounterId,
          },
          body: JSON.stringify({
            counterCode: activeCounterId,
            counterName: activeCounterName,
            counterType: 'desktop',
            products: productsPayload,
          }),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        set({ syncStatus: 'synced', lastSyncedAt: new Date().toISOString() });
        showToast('success', `Cloud Sync complete (${productsPayload.length} products synced)`);
      } catch {
        set({ syncStatus: 'offline' });
        showToast('info', 'Offline mode active — data safely stored in local SQLite.');
      }
    },
  };
});
