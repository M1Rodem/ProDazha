import { serverGet } from '@/shared/lib/server';

export interface Lot {
  itemId: string;
  amount: number;
  startPrice: number;
  buyoutPrice: number;
  startTime: string;
  endTime: string;
}

export interface LotsResp {
  total: number;
  lots: Lot[];
}

export interface HistoryPoint {
  amount: number;
  price: number;
  time: string;
}

export interface HistoryResp {
  total: number;
  prices: HistoryPoint[];
}

export const fetchLots = (region: string, itemId: string, limit = 20): Promise<LotsResp> =>
  serverGet<LotsResp>(`${region}/auction/${itemId}/lots?limit=${limit}`);

export const fetchHistory = (region: string, itemId: string): Promise<HistoryResp> =>
  serverGet<HistoryResp>(`${region}/auction/${itemId}/history`);
