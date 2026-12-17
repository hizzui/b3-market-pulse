import liveSeed from '../../public/data/b3_live.json';

export interface B3DailyRow {
  date: string;
  'PETR4.SA': number;
  'VALE3.SA': number;
  'ITUB4.SA': number;
  'WEGE3.SA': number;
  'MXRF11.SA': number;
  '^BVSP': number;
}

export const B3_HISTORICAL_ROWS: B3DailyRow[] = liveSeed.historical_rows as B3DailyRow[];
