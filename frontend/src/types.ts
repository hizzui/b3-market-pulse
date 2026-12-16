export type PageId =
  | 'python_lab'
  | 'b3_pulse'
  | 'data_stack'
  | 'home'
  | 'funnels'
  | 'retention'
  | 'metrics'
  | 'reports'
  | 'sources'
  | 'experiments'
  | 'journeys'
  | 'anomalies'
  | 'attribution'
  | 'goals';

export type DateRange = '7D' | '30D' | '90D' | 'YTD';
export type Granularity = 'Day' | 'Week' | 'Month';

export type ChannelFilter = 'All' | 'Organic' | 'Paid Search' | 'Product-Led' | 'Partner';
export type DeviceFilter = 'All' | 'Desktop' | 'Mobile' | 'Tablet';
export type PlanFilter = 'All' | 'Enterprise' | 'Growth' | 'Starter';
export type RegionFilter = 'All' | 'North America' | 'EMEA' | 'APAC';

export interface SegmentFilter {
  channel: ChannelFilter;
  device: DeviceFilter;
  plan: PlanFilter;
  region: RegionFilter;
}

export interface GlobalQueryState {
  dateRange: DateRange;
  granularity: Granularity;
  comparePrevious: boolean;
  filters: SegmentFilter;
}

export interface KpiStat {
  id: string;
  label: string;
  value: string;
  rawValue: number;
  previousValue: string;
  deltaPct: number;
  isPositiveGood: boolean;
  unit: string;
  sparkline: number[];
  metricCode: string;
}

export interface ChartAnnotation {
  id: string;
  pointIndex: number;
  dateLabel: string;
  title: string;
  category: 'release' | 'pricing' | 'campaign' | 'incident';
  impact: string;
  description: string;
}

export interface TimeSeriesPoint {
  label: string;
  isoDate: string;
  revenue: number;
  prevRevenue: number;
  activeUsers: number;
  prevActiveUsers: number;
  conversionRate: number;
  prevConversionRate: number;
}

export interface ChannelBreakdownItem {
  channel: Exclude<ChannelFilter, 'All'>;
  users: number;
  revenue: number;
  conversionRate: number;
  week4Retention: number;
  deltaPct: number;
  color: string;
}

export type TileKind =
  | 'kpi_strip'
  | 'main_timeseries'
  | 'funnel_summary'
  | 'channel_mix'
  | 'retention_snapshot'
  | 'ai_insight';

export interface AiInsightPayload {
  id: string;
  question: string;
  headline: string;
  bullets: string[];
  chartTitle: string;
  chartType: 'bar' | 'line';
  series: { label: string; value: number; secondary?: number; highlight?: boolean }[];
  unit: string;
  pinnedAt?: string;
}

export interface DashboardTile {
  id: string;
  title: string;
  subtitle: string;
  kind: TileKind;
  colSpan: 1 | 2;
  visible: boolean;
  order: number;
  aiPayload?: AiInsightPayload;
  customFunnelSteps?: string[];
}

export interface FunnelEventOption {
  id: string;
  eventName: string;
  label: string;
  category: 'Acquisition' | 'Activation' | 'Engagement' | 'Monetization';
  baseRetentionFactor: number;
  desktopMultiplier: number;
  mobileMultiplier: number;
  medianMinutesToNext: number;
}

export interface FunnelAccountSample {
  id: string;
  accountName: string;
  userEmail: string;
  plan: Exclude<PlanFilter, 'All'>;
  device: 'Desktop' | 'Mobile';
  channel: Exclude<ChannelFilter, 'All'>;
  region: Exclude<RegionFilter, 'All'>;
  status: 'Converted' | 'Dropped';
  timeInStep: string;
  mrr: number;
}

export interface FunnelStepResult {
  stepIndex: number;
  eventId: string;
  eventName: string;
  label: string;
  count: number;
  conversionFromStart: number;
  conversionFromPrev: number;
  dropOffPct: number;
  desktopCount: number;
  mobileCount: number;
  desktopRate: number;
  mobileRate: number;
  channelBreakdown: { channel: Exclude<ChannelFilter, 'All'>; rate: number; count: number }[];
  medianMinutes: number;
  samples: FunnelAccountSample[];
}

export interface TimeToConvertBucket {
  bucket: string;
  count: number;
  pct: number;
}

export interface CohortAccountSample {
  id: string;
  accountName: string;
  contact: string;
  plan: Exclude<PlanFilter, 'All'>;
  channel: Exclude<ChannelFilter, 'All'>;
  status: 'Retained' | 'Churned';
  sessionsThisPeriod: number;
  arr: number;
  lastActive: string;
}

export interface CohortCell {
  periodIndex: number;
  retentionPct: number;
  retainedUsers: number;
  churnedUsers: number;
}

export interface CohortRow {
  id: string;
  cohortLabel: string;
  cohortSize: number;
  cells: CohortCell[];
}

export interface GovernedMetric {
  id: string;
  name: string;
  code: string;
  category: 'Revenue' | 'Growth' | 'Retention' | 'Product' | 'Efficiency';
  status: 'Verified' | 'Review' | 'Draft';
  owner: string;
  ownerRole: string;
  currentValue: string;
  deltaPct: number;
  description: string;
  sqlFormula: string;
  linkedBoards: string[];
  updatedAt: string;
  unit: string;
}

export interface DeliverySchedule {
  enabled: boolean;
  cadence: 'Daily' | 'Weekly' | 'Monthly';
  channel: 'Chat' | 'Email' | 'Both';
  destination: string;
  nextRun: string;
}

export interface SavedReport {
  id: string;
  title: string;
  summary: string;
  author: string;
  createdAt: string;
  dateRange: DateRange;
  includedTiles: string[];
  tags: string[];
  views: number;
  schedule: DeliverySchedule;
  kpiSnapshot: { label: string; value: string; delta: string }[];
}

export interface DataSource {
  id: string;
  name: string;
  type: 'Web SDK' | 'Mobile SDK' | 'Warehouse Sync' | 'Billing Webhook' | 'Server API';
  status: 'Healthy' | 'Degraded' | 'Syncing';
  eventsPerMin: number;
  uptimePct: number;
  latencyMs: number;
  lastEventAgo: string;
  sparkline: number[];
  environment: 'Production' | 'Staging';
}

export interface TrackingSchemaEvent {
  id: string;
  eventName: string;
  source: string;
  volume24h: number;
  schemaStatus: 'Valid' | 'Warning' | 'Error';
  errorCount: number;
  propertiesCount: number;
  lastSeen: string;
  owner: string;
}

export interface SavedSegment {
  id: string;
  name: string;
  description: string;
  definition: string;
  matchedUsers: number;
  filters: Partial<SegmentFilter>;
  updatedAt: string;
  usedInBoards: number;
}
