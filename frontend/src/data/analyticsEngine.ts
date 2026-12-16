import type {
  AiInsightPayload,
  ChannelBreakdownItem,
  ChannelFilter,
  ChartAnnotation,
  CohortAccountSample,
  CohortRow,
  DashboardTile,
  DataSource,
  DateRange,
  DeviceFilter,
  FunnelAccountSample,
  FunnelEventOption,
  FunnelStepResult,
  GlobalQueryState,
  GovernedMetric,
  Granularity,
  KpiStat,
  PlanFilter,
  RegionFilter,
  SavedReport,
  SavedSegment,
  SegmentFilter,
  TimeSeriesPoint,
  TimeToConvertBucket,
  TrackingSchemaEvent,
} from '../types';

// Deterministic PRNG (Mulberry32) so every filter combination produces stable, realistic analytics
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const CHANNEL_WEIGHTS: Record<ChannelFilter, { vol: number; conv: number; ret: number; arpu: number }> = {
  All: { vol: 1.0, conv: 1.0, ret: 1.0, arpu: 1.0 },
  Organic: { vol: 0.34, conv: 1.14, ret: 1.12, arpu: 1.05 },
  'Paid Search': { vol: 0.28, conv: 0.91, ret: 0.88, arpu: 0.96 },
  'Product-Led': { vol: 0.25, conv: 1.24, ret: 1.19, arpu: 1.09 },
  Partner: { vol: 0.13, conv: 1.06, ret: 1.08, arpu: 1.28 },
};

const DEVICE_WEIGHTS: Record<DeviceFilter, { vol: number; conv: number; ret: number; arpu: number }> = {
  All: { vol: 1.0, conv: 1.0, ret: 1.0, arpu: 1.0 },
  Desktop: { vol: 0.67, conv: 1.18, ret: 1.09, arpu: 1.12 },
  Mobile: { vol: 0.26, conv: 0.72, ret: 0.86, arpu: 0.79 },
  Tablet: { vol: 0.07, conv: 0.94, ret: 0.95, arpu: 0.92 },
};

const PLAN_WEIGHTS: Record<PlanFilter, { vol: number; conv: number; ret: number; arpu: number }> = {
  All: { vol: 1.0, conv: 1.0, ret: 1.0, arpu: 1.0 },
  Enterprise: { vol: 0.18, conv: 1.15, ret: 1.24, arpu: 2.85 },
  Growth: { vol: 0.44, conv: 1.06, ret: 1.05, arpu: 1.08 },
  Starter: { vol: 0.38, conv: 0.89, ret: 0.82, arpu: 0.42 },
};

const REGION_WEIGHTS: Record<RegionFilter, { vol: number; conv: number; ret: number; arpu: number }> = {
  All: { vol: 1.0, conv: 1.0, ret: 1.0, arpu: 1.0 },
  'North America': { vol: 0.51, conv: 1.08, ret: 1.05, arpu: 1.14 },
  EMEA: { vol: 0.31, conv: 0.98, ret: 1.02, arpu: 0.95 },
  APAC: { vol: 0.18, conv: 0.92, ret: 0.94, arpu: 0.86 },
};

const RANGE_CONFIG: Record<DateRange, { days: number; revScale: number; userScale: number }> = {
  '7D': { days: 7, revScale: 0.26, userScale: 0.42 },
  '30D': { days: 30, revScale: 1.0, userScale: 1.0 },
  '90D': { days: 90, revScale: 2.84, userScale: 2.15 },
  YTD: { days: 180, revScale: 5.42, userScale: 3.4 },
};

export function getFilterMultipliers(filters: SegmentFilter) {
  const c = CHANNEL_WEIGHTS[filters.channel];
  const d = DEVICE_WEIGHTS[filters.device];
  const p = PLAN_WEIGHTS[filters.plan];
  const r = REGION_WEIGHTS[filters.region];
  return {
    vol: c.vol * d.vol * p.vol * r.vol,
    conv: c.conv * d.conv * p.conv * r.conv,
    ret: c.ret * d.ret * p.ret * r.ret,
    arpu: c.arpu * d.arpu * p.arpu * r.arpu,
  };
}

export function formatCurrency(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${Math.round(val).toLocaleString()}`;
}

export function formatCompact(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return Math.round(val).toLocaleString();
}

export function computeKpis(query: GlobalQueryState): KpiStat[] {
  const m = getFilterMultipliers(query.filters);
  const rc = RANGE_CONFIG[query.dateRange];
  const seed = hashString(JSON.stringify(query));
  const rand = mulberry32(seed);

  const netArr = Math.round(4_820_000 * m.vol * m.arpu * (0.88 + rc.revScale * 0.08));
  const prevArr = Math.round(netArr / (1 + 0.142 * m.conv));
  const arrDelta = Number((((netArr - prevArr) / Math.max(prevArr, 1)) * 100).toFixed(1));

  const wau = Math.round(68_420 * m.vol * rc.userScale);
  const prevWau = Math.round(wau / (1 + 0.094 * m.ret));
  const wauDelta = Number((((wau - prevWau) / Math.max(prevWau, 1)) * 100).toFixed(1));

  const activationRate = Math.min(89.5, Math.max(14.2, Number((38.4 * m.conv).toFixed(1))));
  const prevActivation = Number((activationRate - (2.4 * m.conv - 0.8)).toFixed(1));
  const actDelta = Number((activationRate - prevActivation).toFixed(1));

  const nrr = Math.min(142.0, Math.max(91.0, Number((118.6 * Math.pow(m.ret, 0.45)).toFixed(1))));
  const prevNrr = Number((nrr - 2.1 * m.ret).toFixed(1));
  const nrrDelta = Number((nrr - prevNrr).toFixed(1));

  const makeSpark = (base: number, trend: number) =>
    Array.from({ length: 12 }, (_, idx) => {
      const progress = idx / 11;
      const noise = (rand() - 0.46) * base * 0.08;
      return Math.max(1, base * (0.88 + progress * trend) + noise);
    });

  return [
    {
      id: 'net-arr',
      label: 'Net New & Recurring ARR',
      value: formatCurrency(netArr),
      rawValue: netArr,
      previousValue: formatCurrency(prevArr),
      deltaPct: arrDelta,
      isPositiveGood: true,
      unit: 'USD',
      sparkline: makeSpark(netArr / 12, 0.22),
      metricCode: 'fin.net_arr_usd',
    },
    {
      id: 'active-users',
      label: 'Active Product Accounts',
      value: formatCompact(wau),
      rawValue: wau,
      previousValue: formatCompact(prevWau),
      deltaPct: wauDelta,
      isPositiveGood: true,
      unit: 'users',
      sparkline: makeSpark(wau / 10, 0.16),
      metricCode: 'prod.active_accounts',
    },
    {
      id: 'activation-conv',
      label: 'Signup → Activated Conv.',
      value: `${activationRate.toFixed(1)}%`,
      rawValue: activationRate,
      previousValue: `${prevActivation.toFixed(1)}%`,
      deltaPct: actDelta,
      isPositiveGood: true,
      unit: '%',
      sparkline: makeSpark(activationRate, actDelta >= 0 ? 0.1 : -0.08),
      metricCode: 'fun.activation_rate',
    },
    {
      id: 'net-dollar-retention',
      label: 'Net Dollar Retention (NDR)',
      value: `${nrr.toFixed(1)}%`,
      rawValue: nrr,
      previousValue: `${prevNrr.toFixed(1)}%`,
      deltaPct: nrrDelta,
      isPositiveGood: true,
      unit: '%',
      sparkline: makeSpark(nrr, 0.06),
      metricCode: 'ret.net_dollar_retention',
    },
  ];
}

function getBucketCount(dateRange: DateRange, granularity: Granularity): number {
  if (granularity === 'Day') {
    if (dateRange === '7D') return 7;
    if (dateRange === '30D') return 18;
    if (dateRange === '90D') return 24;
    return 28;
  }
  if (granularity === 'Week') {
    if (dateRange === '7D') return 6;
    if (dateRange === '30D') return 8;
    if (dateRange === '90D') return 13;
    return 18;
  }
  // Month
  if (dateRange === '7D') return 4;
  if (dateRange === '30D') return 6;
  if (dateRange === '90D') return 9;
  return 12;
}

export function computeTimeSeries(query: GlobalQueryState): {
  points: TimeSeriesPoint[];
  annotations: ChartAnnotation[];
} {
  const m = getFilterMultipliers(query.filters);
  const count = getBucketCount(query.dateRange, query.granularity);
  const seed = hashString(`ts:${query.dateRange}:${query.granularity}:${JSON.stringify(query.filters)}`);
  const rand = mulberry32(seed);

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const points: TimeSeriesPoint[] = [];

  const baseRevPerBucket =
    query.granularity === 'Month'
      ? 420_000
      : query.granularity === 'Week'
        ? 112_000
        : 18_400;
  const baseUsersPerBucket =
    query.granularity === 'Month'
      ? 42_000
      : query.granularity === 'Week'
        ? 15_600
        : 3_850;

  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 1;
    const seasonal = Math.sin(t * Math.PI * 2.4 + 0.5) * 0.07;
    const launchBoost = t > 0.58 ? 0.11 : 0;
    const growthCurve = 0.84 + t * 0.28 + seasonal + launchBoost;

    const revNoise = (rand() - 0.5) * 0.08;
    const userNoise = (rand() - 0.5) * 0.07;

    const revenue = Math.round(baseRevPerBucket * m.vol * m.arpu * (growthCurve + revNoise));
    const prevRevenue = Math.round(revenue * (0.85 + (rand() - 0.5) * 0.07));

    const activeUsers = Math.round(baseUsersPerBucket * m.vol * (growthCurve + userNoise));
    const prevActiveUsers = Math.round(activeUsers * (0.89 + (rand() - 0.5) * 0.06));

    const conversionRate = Number(
      Math.min(72, Math.max(12, 34.5 * m.conv * (0.94 + t * 0.14 + (rand() - 0.5) * 0.05))).toFixed(1),
    );
    const prevConversionRate = Number(Math.max(10, conversionRate - 2.1 + (rand() - 0.5) * 1.4).toFixed(1));

    let label = '';
    let isoDate = '';
    if (query.granularity === 'Month') {
      const mIdx = (12 - count + i + 12) % 12;
      label = `${months[mIdx]} 26`;
      isoDate = `2026-${String(mIdx + 1).padStart(2, '0')}-01`;
    } else if (query.granularity === 'Week') {
      label = `W${i + 1}`;
      isoDate = `2026-W${String(i + 1).padStart(2, '0')}`;
    } else {
      const dayNum = i + 1;
      const monthName = dayNum <= 15 ? 'Oct' : 'Nov';
      const dom = dayNum <= 15 ? dayNum + 14 : dayNum - 15;
      label = `${monthName} ${dom}`;
      isoDate = `2026-${dayNum <= 15 ? '10' : '11'}-${String(dom).padStart(2, '0')}`;
    }

    points.push({
      label,
      isoDate,
      revenue,
      prevRevenue,
      activeUsers,
      prevActiveUsers,
      conversionRate,
      prevConversionRate,
    });
  }

  const idx1 = Math.max(1, Math.floor(count * 0.32));
  const idx2 = Math.max(idx1 + 1, Math.floor(count * 0.62));
  const idx3 = Math.max(idx2 + 1, Math.min(count - 1, Math.floor(count * 0.85)));

  const annotations: ChartAnnotation[] = [
    {
      id: 'ann-pricing',
      pointIndex: idx1,
      dateLabel: points[idx1]?.label ?? 'Mid-Q',
      title: 'Tiered Usage Pricing Update',
      category: 'pricing',
      impact: '+6.4% Expansion ARR',
      description:
        'Introduced seat + event-volume hybrid packaging for Growth & Enterprise workspaces; zero increase in involuntary churn.',
    },
    {
      id: 'ann-v24',
      pointIndex: idx2,
      dateLabel: points[idx2]?.label ?? 'Late-Q',
      title: 'v2.4 Self-Serve Funnel Launch',
      category: 'release',
      impact: '+11.2% Activation Lift',
      description:
        'Shipped guided SDK onboarding and instant warehouse templates, cutting median time-to-first-query from 42m to 14m.',
    },
    {
      id: 'ann-mobile',
      pointIndex: idx3,
      dateLabel: points[idx3]?.label ?? 'Recent',
      title: 'Mobile Checkout Patch v2.4.3',
      category: 'incident',
      impact: '-3.1% Mobile Drop-off',
      description:
        'Resolved mobile-web 3DS redirect timeout during Growth plan upgrades; mobile completion rate recovering.',
    },
  ];

  return { points, annotations };
}

export function computeChannelBreakdown(query: GlobalQueryState): ChannelBreakdownItem[] {
  const channels: Exclude<ChannelFilter, 'All'>[] = [
    'Product-Led',
    'Organic',
    'Paid Search',
    'Partner',
  ];
  const colors: Record<Exclude<ChannelFilter, 'All'>, string> = {
    'Product-Led': '#7C58C9',
    Organic: '#52546A',
    'Paid Search': '#7A7D94',
    Partner: '#D5D8E4',
  };

  const rc = RANGE_CONFIG[query.dateRange];
  const baseFilters = { ...query.filters, channel: 'All' as ChannelFilter };
  const baseMult = getFilterMultipliers(baseFilters);

  return channels.map((channel) => {
    const cw = CHANNEL_WEIGHTS[channel];
    const isDimmed = query.filters.channel !== 'All' && query.filters.channel !== channel;
    const users = Math.round(68_420 * baseMult.vol * cw.vol * rc.userScale * (isDimmed ? 0.35 : 1));
    const revenue = Math.round(1_240_000 * baseMult.vol * baseMult.arpu * cw.vol * cw.arpu * rc.revScale);
    const conversionRate = Number(Math.min(75, 36.2 * baseMult.conv * cw.conv).toFixed(1));
    const week4Retention = Number(Math.min(82, 41.5 * baseMult.ret * cw.ret).toFixed(1));
    const deltaPct =
      channel === 'Product-Led'
        ? 16.4
        : channel === 'Organic'
          ? 11.2
          : channel === 'Partner'
            ? 8.7
            : -2.4;

    return {
      channel,
      users,
      revenue,
      conversionRate,
      week4Retention,
      deltaPct,
      color: colors[channel],
    };
  });
}

// Funnel Event Catalog
export const FUNNEL_EVENT_CATALOG: FunnelEventOption[] = [
  {
    id: 'evt_visit',
    eventName: 'landing_page_viewed',
    label: 'Landing Page Viewed',
    category: 'Acquisition',
    baseRetentionFactor: 1.0,
    desktopMultiplier: 1.0,
    mobileMultiplier: 1.0,
    medianMinutesToNext: 3,
  },
  {
    id: 'evt_signup',
    eventName: 'workspace_signup_completed',
    label: 'Workspace Created',
    category: 'Acquisition',
    baseRetentionFactor: 0.62,
    desktopMultiplier: 1.08,
    mobileMultiplier: 0.84,
    medianMinutesToNext: 9,
  },
  {
    id: 'evt_sdk',
    eventName: 'telemetry_sdk_connected',
    label: 'Telemetry SDK Connected',
    category: 'Activation',
    baseRetentionFactor: 0.68,
    desktopMultiplier: 1.14,
    mobileMultiplier: 0.72,
    medianMinutesToNext: 18,
  },
  {
    id: 'evt_query',
    eventName: 'first_board_query_run',
    label: 'First Board Query Run',
    category: 'Engagement',
    baseRetentionFactor: 0.79,
    desktopMultiplier: 1.06,
    mobileMultiplier: 0.88,
    medianMinutesToNext: 27,
  },
  {
    id: 'evt_share',
    eventName: 'executive_board_shared',
    label: 'Executive Board Shared',
    category: 'Engagement',
    baseRetentionFactor: 0.71,
    desktopMultiplier: 1.09,
    mobileMultiplier: 0.78,
    medianMinutesToNext: 64,
  },
  {
    id: 'evt_checkout',
    eventName: 'billing_checkout_started',
    label: 'Checkout Initiated',
    category: 'Monetization',
    baseRetentionFactor: 0.64,
    desktopMultiplier: 1.15,
    mobileMultiplier: 0.66,
    medianMinutesToNext: 12,
  },
  {
    id: 'evt_upgrade',
    eventName: 'subscription_plan_activated',
    label: 'Paid Plan Activated',
    category: 'Monetization',
    baseRetentionFactor: 0.76,
    desktopMultiplier: 1.12,
    mobileMultiplier: 0.69,
    medianMinutesToNext: 0,
  },
];

const SAMPLE_ACCOUNTS = [
  ['Northstar Freight', 'elena.vance@northstarfreight.io'],
  ['Kestrel Robotics', 'm.chen@kestrelrobotics.com'],
  ['Helios BioLabs', 'priya.nair@heliosbio.co'],
  ['Valence Ledger', 't.okafor@valenceledger.example'],
  ['Solstice Energy', 'claire.dubois@solstice-energy.com'],
  ['Cobalt Security', 'devon.brooks@cobaltsec.io'],
  ['Arbor Health', 's.martinez@arborhealth.org'],
  ['Stratos Cloud', 'kenji.sato@stratoscloud.dev'],
  ['Mercurial Retail', 'hannah.lind@mercurialretail.com'],
  ['Aether Logistics', 'r.patel@aetherlogistics.io'],
  ['Pinnacle FinOps', 'j.williams@pinnaclefinops.com'],
  ['Lattice Materials', 'n.kovacs@latticematerials.co'],
];

export function computeFunnel(
  stepIds: string[],
  query: GlobalQueryState,
): {
  steps: FunnelStepResult[];
  overallConversion: number;
  timeToConvert: TimeToConvertBucket[];
} {
  const m = getFilterMultipliers(query.filters);
  const rc = RANGE_CONFIG[query.dateRange];
  const seed = hashString(`funnel:${stepIds.join(',')}:${JSON.stringify(query)}`);
  const rand = mulberry32(seed);

  const initialUsers = Math.max(420, Math.round(48_500 * m.vol * rc.userScale));
  let runningCount = initialUsers;
  let runningDesktop = Math.round(initialUsers * 0.68);
  let runningMobile = initialUsers - runningDesktop;

  const steps: FunnelStepResult[] = [];
  const channelList: Exclude<ChannelFilter, 'All'>[] = ['Product-Led', 'Organic', 'Paid Search', 'Partner'];

  stepIds.forEach((eventId, idx) => {
    const meta = FUNNEL_EVENT_CATALOG.find((e) => e.id === eventId) ?? FUNNEL_EVENT_CATALOG[0];
    if (idx > 0) {
      const stepFactor = Math.min(
        0.95,
        Math.max(0.28, meta.baseRetentionFactor * Math.pow(m.conv, 0.45) * (0.95 + rand() * 0.1)),
      );
      const desktopFactor = Math.min(0.97, stepFactor * meta.desktopMultiplier);
      const mobileFactor = Math.min(0.92, stepFactor * meta.mobileMultiplier);

      runningDesktop = Math.max(12, Math.round(runningDesktop * desktopFactor));
      runningMobile = Math.max(6, Math.round(runningMobile * mobileFactor));
      runningCount = runningDesktop + runningMobile;
    }

    const prevCount = idx === 0 ? initialUsers : steps[idx - 1].count;
    const conversionFromStart = Number(((runningCount / initialUsers) * 100).toFixed(1));
    const conversionFromPrev = idx === 0 ? 100 : Number(((runningCount / Math.max(1, prevCount)) * 100).toFixed(1));
    const dropOffPct = idx === 0 ? 0 : Number((100 - conversionFromPrev).toFixed(1));

    const desktopBase = Math.round(initialUsers * 0.68);
    const mobileBase = Math.max(1, initialUsers - desktopBase);
    const desktopRate = Number(((runningDesktop / desktopBase) * 100).toFixed(1));
    const mobileRate = Number(((runningMobile / mobileBase) * 100).toFixed(1));

    const channelBreakdown = channelList.map((ch) => {
      const cw = CHANNEL_WEIGHTS[ch];
      const rate = Number(Math.min(100, conversionFromStart * cw.conv).toFixed(1));
      const count = Math.round(runningCount * cw.vol);
      return { channel: ch, rate, count };
    });

    const plans: Exclude<PlanFilter, 'All'>[] = ['Enterprise', 'Growth', 'Starter'];
    const regions: Exclude<RegionFilter, 'All'>[] = ['North America', 'EMEA', 'APAC'];

    const samples: FunnelAccountSample[] = Array.from({ length: 8 }, (_, sIdx) => {
      const [accountName, userEmail] = SAMPLE_ACCOUNTS[(idx * 3 + sIdx) % SAMPLE_ACCOUNTS.length];
      const isDropped = idx > 0 && sIdx % 3 === 2;
      const device: 'Desktop' | 'Mobile' =
        query.filters.device === 'Mobile'
          ? 'Mobile'
          : query.filters.device === 'Desktop'
            ? 'Desktop'
            : sIdx % 3 === 0
              ? 'Mobile'
              : 'Desktop';
      const plan = query.filters.plan !== 'All' ? query.filters.plan : plans[sIdx % plans.length];
      const channel = query.filters.channel !== 'All' ? query.filters.channel : channelList[sIdx % channelList.length];
      const region = query.filters.region !== 'All' ? query.filters.region : regions[sIdx % regions.length];
      return {
        id: `${eventId}-acc-${sIdx}`,
        accountName,
        userEmail,
        plan,
        device,
        channel,
        region,
        status: isDropped ? 'Dropped' : 'Converted',
        timeInStep: `${Math.max(1, Math.round(meta.medianMinutesToNext * (0.4 + rand() * 1.4)))}m`,
        mrr: plan === 'Enterprise' ? 4800 : plan === 'Growth' ? 1250 : 290,
      };
    });

    steps.push({
      stepIndex: idx,
      eventId: meta.id,
      eventName: meta.eventName,
      label: meta.label,
      count: runningCount,
      conversionFromStart,
      conversionFromPrev,
      dropOffPct,
      desktopCount: runningDesktop,
      mobileCount: runningMobile,
      desktopRate,
      mobileRate,
      channelBreakdown,
      medianMinutes: meta.medianMinutesToNext,
      samples,
    });
  });

  const overallConversion = steps.length > 0 ? steps[steps.length - 1].conversionFromStart : 0;

  const finalCount = steps.length > 0 ? steps[steps.length - 1].count : 0;
  const rawBuckets = [
    { bucket: '< 15m', weight: 0.24 },
    { bucket: '15m – 1h', weight: 0.31 },
    { bucket: '1h – 6h', weight: 0.21 },
    { bucket: '6h – 24h', weight: 0.14 },
    { bucket: '1d – 7d', weight: 0.1 },
  ];
  const timeToConvert: TimeToConvertBucket[] = rawBuckets.map((b) => ({
    bucket: b.bucket,
    count: Math.round(finalCount * b.weight),
    pct: Math.round(b.weight * 100),
  }));

  return { steps, overallConversion, timeToConvert };
}

export function computeRetentionCohorts(
  mode: 'Weekly' | 'Monthly',
  query: GlobalQueryState,
  channelOverride: ChannelFilter,
): {
  rows: CohortRow[];
  averageCurve: number[];
  periodLabels: string[];
} {
  const effectiveFilters: SegmentFilter = {
    ...query.filters,
    channel: channelOverride !== 'All' ? channelOverride : query.filters.channel,
  };
  const m = getFilterMultipliers(effectiveFilters);
  const seed = hashString(`ret:${mode}:${JSON.stringify(effectiveFilters)}:${query.dateRange}`);
  const rand = mulberry32(seed);

  const numCohorts = mode === 'Weekly' ? 8 : 6;
  const periodPrefix = mode === 'Weekly' ? 'W' : 'M';
  const periodLabels = Array.from({ length: numCohorts }, (_, i) => `${periodPrefix}${i}`);

  const weeklyLabels = [
    'Sep 07',
    'Sep 14',
    'Sep 21',
    'Sep 28',
    'Oct 05',
    'Oct 12',
    'Oct 19',
    'Oct 26',
  ];
  const monthlyLabels = ['May 2026', 'Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026'];

  const rows: CohortRow[] = [];

  for (let r = 0; r < numCohorts; r++) {
    const cohortSize = Math.max(
      110,
      Math.round((mode === 'Weekly' ? 1850 : 6400) * m.vol * (0.86 + r * 0.04 + rand() * 0.12)),
    );
    const maxPeriods = numCohorts - r;
    const cells = [];

    // Newer cohorts have slightly better product retention (reflecting v2.4 launch)
    const cohortImprovement = 1 + r * 0.018;

    for (let p = 0; p < maxPeriods; p++) {
      let pct = 100;
      if (p > 0) {
        const decayBase = mode === 'Weekly' ? 68 * Math.pow(p, -0.44) : 64 * Math.pow(p, -0.52);
        pct = Math.min(
          96,
          Math.max(12, Number((decayBase * Math.pow(m.ret, 0.7) * cohortImprovement + (rand() - 0.5) * 3.8).toFixed(1))),
        );
      }
      const retainedUsers = Math.round((cohortSize * pct) / 100);
      cells.push({
        periodIndex: p,
        retentionPct: pct,
        retainedUsers,
        churnedUsers: Math.max(0, cohortSize - retainedUsers),
      });
    }

    rows.push({
      id: `cohort-${mode}-${r}`,
      cohortLabel: mode === 'Weekly' ? weeklyLabels[r] : monthlyLabels[r],
      cohortSize,
      cells,
    });
  }

  const averageCurve: number[] = [];
  for (let p = 0; p < numCohorts; p++) {
    const vals = rows.map((row) => row.cells[p]?.retentionPct).filter((v): v is number => v !== undefined);
    const avg = vals.length > 0 ? vals.reduce((acc, v) => acc + v, 0) / vals.length : 0;
    averageCurve.push(Number(avg.toFixed(1)));
  }

  return { rows, averageCurve, periodLabels };
}

export function getCohortCellAccounts(
  cohortLabel: string,
  periodLabel: string,
  retentionPct: number,
): CohortAccountSample[] {
  const seed = hashString(`cell:${cohortLabel}:${periodLabel}`);
  const rand = mulberry32(seed);
  const plans: Exclude<PlanFilter, 'All'>[] = ['Enterprise', 'Growth', 'Starter'];
  const channels: Exclude<ChannelFilter, 'All'>[] = ['Product-Led', 'Organic', 'Paid Search', 'Partner'];

  return SAMPLE_ACCOUNTS.slice(0, 8).map(([accountName, contact], idx) => {
    const isRetained = idx < Math.max(1, Math.round((retentionPct / 100) * 8));
    const plan = plans[idx % plans.length];
    return {
      id: `ret-acc-${idx}`,
      accountName,
      contact,
      plan,
      channel: channels[idx % channels.length],
      status: isRetained ? 'Retained' : 'Churned',
      sessionsThisPeriod: isRetained ? Math.round(6 + rand() * 34) : 0,
      arr: plan === 'Enterprise' ? 54_000 : plan === 'Growth' ? 16_800 : 3_600,
      lastActive: isRetained ? `${Math.max(1, Math.round(rand() * 5))}d ago` : '19d ago',
    };
  });
}

// Client-side AI Assist ("Ask Your Metrics") generator
export function generateAiMetricInsight(prompt: string, query: GlobalQueryState): AiInsightPayload {
  const lower = prompt.toLowerCase();
  const channels = computeChannelBreakdown(query);

  if (lower.includes('channel') || lower.includes('retention') || lower.includes('week-4') || lower.includes('week 4')) {
    const sorted = [...channels].sort((a, b) => b.week4Retention - a.week4Retention);
    const best = sorted[0];
    const lowest = sorted[sorted.length - 1];
    return {
      id: `ai-${Date.now()}`,
      question: prompt,
      headline: `${best.channel} leads Week-4 retention at ${best.week4Retention}% (+${(best.week4Retention - lowest.week4Retention).toFixed(1)} pts vs ${lowest.channel})`,
      bullets: [
        `${best.channel} cohorts retain ${best.week4Retention}% of accounts at Week 4, driven by faster SDK connection within the first 24 hours.`,
        `Organic search ranks second at ${sorted[1].week4Retention}%, while ${lowest.channel} lags at ${lowest.week4Retention}% due to lower Day-3 activation.`,
        `Reallocating 15% of Paid Search spend toward Product-Led template landing pages projects +$142K incremental ARR over 90 days.`,
      ],
      chartTitle: 'Week-4 Retention by Acquisition Channel (%)',
      chartType: 'bar',
      unit: '%',
      series: sorted.map((c, idx) => ({
        label: c.channel,
        value: c.week4Retention,
        highlight: idx === 0,
      })),
    };
  }

  if (lower.includes('mobile') || lower.includes('checkout') || lower.includes('drop') || lower.includes('funnel')) {
    const funnel = computeFunnel(['evt_signup', 'evt_sdk', 'evt_checkout', 'evt_upgrade'], query);
    const checkoutStep = funnel.steps[2];
    const upgradeStep = funnel.steps[3];
    return {
      id: `ai-${Date.now()}`,
      question: prompt,
      headline: `Mobile checkout conversion trails Desktop by ${(checkoutStep.desktopRate - checkoutStep.mobileRate).toFixed(1)} pts`,
      bullets: [
        `At Checkout Initiated → Paid Plan Activated, Mobile completes at ${upgradeStep.mobileRate}% vs Desktop at ${upgradeStep.desktopRate}%.`,
        `Telemetry shows 38% of Mobile drop-offs occur during billing address & 3DS verification redirects in mobile browsers.`,
        `Patch v2.4.3 recovered +3.1 pts in the last 72 hours; enabling Express Wallet Checkout is estimated to close half the remaining gap.`,
      ],
      chartTitle: 'Funnel Completion Rate: Desktop vs Mobile (%)',
      chartType: 'bar',
      unit: '%',
      series: funnel.steps.map((s) => ({
        label: s.label.split(' ')[0],
        value: s.desktopRate,
        secondary: s.mobileRate,
        highlight: s.eventId === 'evt_checkout',
      })),
    };
  }

  if (lower.includes('enterprise') || lower.includes('arr') || lower.includes('revenue') || lower.includes('growth')) {
    const { points } = computeTimeSeries(query);
    const slice = points.slice(-6);
    const startRev = slice[0]?.revenue ?? 100_000;
    const endRev = slice[slice.length - 1]?.revenue ?? 120_000;
    const pct = (((endRev - startRev) / Math.max(1, startRev)) * 100).toFixed(1);
    return {
      id: `ai-${Date.now()}`,
      question: prompt,
      headline: `Recurring revenue accelerated ${Number(pct) >= 0 ? '+' : ''}${pct}% across the last ${slice.length} periods`,
      bullets: [
        `Enterprise & Growth expansion seats contributed 64% of net new ARR following the tiered usage pricing update.`,
        `Net Dollar Retention stands firmly above 118%, offsetting Starter plan seasonal churn.`,
        `Current pace puts quarterly ARR tracking 8.4% ahead of board plan for ${query.dateRange}.`,
      ],
      chartTitle: `Revenue Trajectory (${query.dateRange} · ${query.granularity})`,
      chartType: 'line',
      unit: '$K',
      series: slice.map((p) => ({
        label: p.label,
        value: Number((p.revenue / 1000).toFixed(1)),
      })),
    };
  }

  // Default executive diagnostic
  const kpis = computeKpis(query);
  return {
    id: `ai-${Date.now()}`,
    question: prompt,
    headline: `Executive Pulse: ${kpis[0].value} ARR (${kpis[0].deltaPct > 0 ? '+' : ''}${kpis[0].deltaPct}%) & ${kpis[3].value} NDR`,
    bullets: [
      `Active Product Accounts reached ${kpis[1].value} (${kpis[1].deltaPct > 0 ? '+' : ''}${kpis[1].deltaPct}% vs prior period) under current segment filters.`,
      `Signup-to-Activated conversion is ${kpis[2].value}, outperforming target benchmark by +2.4 pts after v2.4 onboarding.`,
      `Top optimization lever: Mobile checkout flow recovery and expanding Product-Led referral loops in EMEA.`,
    ],
    chartTitle: 'Channel Conversion Efficiency (%)',
    chartType: 'bar',
    unit: '%',
    series: channels.map((c, idx) => ({
      label: c.channel,
      value: c.conversionRate,
      highlight: idx === 0,
    })),
  };
}

export const INITIAL_DASHBOARD_TILES: DashboardTile[] = [
  {
    id: 'tile-kpi-strip',
    title: 'Executive North Star KPIs',
    subtitle: 'Live governed metrics recalculated by active segment filters',
    kind: 'kpi_strip',
    colSpan: 2,
    visible: true,
    order: 0,
  },
  {
    id: 'tile-main-timeseries',
    title: 'Revenue & Active Accounts Trajectory',
    subtitle: 'Annotated telemetry with previous-period dashed comparison',
    kind: 'main_timeseries',
    colSpan: 2,
    visible: true,
    order: 1,
  },
  {
    id: 'tile-funnel-summary',
    title: 'Core Activation Funnel',
    subtitle: 'Signup → SDK Connected → First Query → Paid Plan',
    kind: 'funnel_summary',
    colSpan: 1,
    visible: true,
    order: 2,
    customFunnelSteps: ['evt_signup', 'evt_sdk', 'evt_query', 'evt_upgrade'],
  },
  {
    id: 'tile-channel-mix',
    title: 'Acquisition Channel Performance',
    subtitle: 'Conversion efficiency & Week-4 retention by source',
    kind: 'channel_mix',
    colSpan: 1,
    visible: true,
    order: 3,
  },
  {
    id: 'tile-retention-snapshot',
    title: 'Weekly Cohort Retention Snapshot',
    subtitle: 'Compact retention heat-strip across recent signup cohorts',
    kind: 'retention_snapshot',
    colSpan: 2,
    visible: true,
    order: 4,
  },
];

export const INITIAL_GOVERNED_METRICS: GovernedMetric[] = [
  {
    id: 'gm-1',
    name: 'Net New & Recurring ARR',
    code: 'fin.net_arr_usd',
    category: 'Revenue',
    status: 'Verified',
    owner: 'Nadia Kowalski',
    ownerRole: 'VP Finance Analytics',
    currentValue: '$4.82M',
    deltaPct: 14.2,
    description: 'Annualized recurring subscription revenue net of contraction and churned workspaces, reconciled nightly with billing ledger.',
    sqlFormula: `SELECT\n  DATE_TRUNC('day', billing_date) AS period,\n  SUM(mrr_delta_usd * 12) AS net_arr_usd\nFROM warehouse.fct_subscription_ledger\nWHERE is_internal_test = FALSE\n  AND status IN ('active', 'expanded')\nGROUP BY 1;`,
    linkedBoards: ['Executive Home', 'Q4 Board Pack'],
    updatedAt: '2h ago',
    unit: 'USD',
  },
  {
    id: 'gm-2',
    name: 'Net Dollar Retention (NDR)',
    code: 'ret.net_dollar_retention',
    category: 'Retention',
    status: 'Verified',
    owner: 'Nadia Kowalski',
    ownerRole: 'VP Finance Analytics',
    currentValue: '118.6%',
    deltaPct: 2.1,
    description: 'Trailing 12-month cohort expansion plus renewals divided by starting cohort ARR, excluding new logos.',
    sqlFormula: `SELECT\n  ROUND(100.0 * SUM(current_arr) / NULLIF(SUM(starting_arr), 0), 2) AS ndr_pct\nFROM warehouse.mart_cohort_arr_12m\nWHERE cohort_age_months = 12;`,
    linkedBoards: ['Executive Home', 'Retention Cohorts'],
    updatedAt: '4h ago',
    unit: '%',
  },
  {
    id: 'gm-3',
    name: 'Signup → Activated Conversion',
    code: 'fun.activation_rate',
    category: 'Growth',
    status: 'Verified',
    owner: 'Marcus Vance',
    ownerRole: 'Staff Product Analyst',
    currentValue: '38.4%',
    deltaPct: 2.4,
    description: 'Percentage of newly created workspaces that connect a telemetry SDK and run at least one board query within 7 days.',
    sqlFormula: `SELECT\n  COUNT(DISTINCT CASE WHEN activated_7d THEN workspace_id END)::FLOAT\n  / NULLIF(COUNT(DISTINCT workspace_id), 0) * 100 AS activation_rate\nFROM telemetry.dim_workspace_lifecycle\nWHERE signup_at >= CURRENT_DATE - INTERVAL '30 days';`,
    linkedBoards: ['Executive Home', 'Funnel Explorer'],
    updatedAt: '1d ago',
    unit: '%',
  },
  {
    id: 'gm-4',
    name: 'Weekly Active Workspaces (WAW)',
    code: 'prod.active_accounts',
    category: 'Product',
    status: 'Verified',
    owner: 'Sora Takahashi',
    ownerRole: 'Head of Product Ops',
    currentValue: '68.4K',
    deltaPct: 9.4,
    description: 'Distinct paid and trial workspaces executing >= 3 analytical queries or dashboard views in a rolling 7-day window.',
    sqlFormula: `SELECT\n  COUNT(DISTINCT workspace_id) AS waw\nFROM telemetry.fct_product_events\nWHERE event_name IN ('first_board_query_run', 'executive_board_shared')\n  AND event_ts >= NOW() - INTERVAL '7 days';`,
    linkedBoards: ['Executive Home', 'Growth Weekly'],
    updatedAt: '3h ago',
    unit: 'accounts',
  },
  {
    id: 'gm-5',
    name: 'Week-4 Product Retention',
    code: 'ret.w4_logo_retention',
    category: 'Retention',
    status: 'Verified',
    owner: 'Marcus Vance',
    ownerRole: 'Staff Product Analyst',
    currentValue: '41.5%',
    deltaPct: 3.2,
    description: 'Share of activated signup cohorts returning to execute a core query event during Week 4 after workspace creation.',
    sqlFormula: `SELECT\n  cohort_week,\n  AVG(retained_w4::INT) * 100 AS w4_retention_pct\nFROM telemetry.mart_weekly_retention\nGROUP BY 1;`,
    linkedBoards: ['Retention Cohorts'],
    updatedAt: '6h ago',
    unit: '%',
  },
  {
    id: 'gm-6',
    name: 'Median Time-to-First-Query',
    code: 'prod.ttfq_minutes',
    category: 'Efficiency',
    status: 'Review',
    owner: 'Devon Brooks',
    ownerRole: 'Analytics Engineer',
    currentValue: '14.2m',
    deltaPct: -28.4,
    description: 'Median elapsed minutes between workspace_signup_completed and first_board_query_run across self-serve accounts.',
    sqlFormula: `SELECT\n  PERCENTILE_CONT(0.5) WITHIN GROUP (\n    ORDER BY EXTRACT(EPOCH FROM (first_query_at - signup_at)) / 60.0\n  ) AS median_ttfq_min\nFROM telemetry.dim_workspace_lifecycle;`,
    linkedBoards: ['Funnel Explorer'],
    updatedAt: '2d ago',
    unit: 'min',
  },
  {
    id: 'gm-7',
    name: 'Mobile Checkout Completion',
    code: 'mon.mobile_checkout_conv',
    category: 'Revenue',
    status: 'Review',
    owner: 'Elena Rostova',
    ownerRole: 'Growth PM',
    currentValue: '24.8%',
    deltaPct: -3.1,
    description: 'Completion rate from billing_checkout_started to subscription_plan_activated on mobile browsers.',
    sqlFormula: `SELECT\n  COUNT(DISTINCT upgraded_id)::FLOAT / NULLIF(COUNT(DISTINCT checkout_id), 0) * 100\nFROM telemetry.fct_billing_funnel\nWHERE device_type = 'Mobile';`,
    linkedBoards: ['Funnel Explorer', 'Q4 Board Pack'],
    updatedAt: '5h ago',
    unit: '%',
  },
  {
    id: 'gm-8',
    name: 'CAC Payback Period',
    code: 'fin.cac_payback_months',
    category: 'Efficiency',
    status: 'Draft',
    owner: 'Nadia Kowalski',
    ownerRole: 'VP Finance Analytics',
    currentValue: '9.4 mo',
    deltaPct: -6.2,
    description: 'Blended sales and marketing acquisition spend divided by net new MRR multiplied by gross margin.',
    sqlFormula: `SELECT\n  (SUM(sm_spend_usd) / NULLIF(SUM(new_mrr_usd * gross_margin_pct), 0)) AS payback_mo\nFROM warehouse.mart_unit_economics;`,
    linkedBoards: ['Q4 Board Pack'],
    updatedAt: '3d ago',
    unit: 'months',
  },
];

export const INITIAL_SAVED_REPORTS: SavedReport[] = [
  {
    id: 'rep-1',
    title: 'Weekly Executive KPI Pulse',
    summary: 'Board-ready rollup of Net ARR, Active Workspaces, Core Activation Funnel, and Week-4 Retention deltas across all segments.',
    author: 'Nadia Kowalski',
    createdAt: 'Nov 02, 2026',
    dateRange: '30D',
    includedTiles: ['Executive North Star KPIs', 'Revenue & Active Accounts Trajectory', 'Core Activation Funnel'],
    tags: ['Executive', 'Board', 'Automated'],
    views: 184,
    schedule: {
      enabled: true,
      cadence: 'Weekly',
      channel: 'Both',
      destination: '#exec-telemetry, board@example.com',
      nextRun: 'Mon 08:00 UTC',
    },
    kpiSnapshot: [
      { label: 'Net ARR', value: '$4.82M', delta: '+14.2%' },
      { label: 'Active Accounts', value: '68.4K', delta: '+9.4%' },
      { label: 'NDR', value: '118.6%', delta: '+2.1%' },
    ],
  },
  {
    id: 'rep-2',
    title: 'Mobile Checkout Conversion Audit',
    summary: 'Deep-dive conversion breakdown comparing Desktop vs Mobile checkout completion following v2.4.3 mobile-web patch.',
    author: 'Marcus Vance',
    createdAt: 'Oct 29, 2026',
    dateRange: '7D',
    includedTiles: ['Core Activation Funnel', 'Acquisition Channel Performance'],
    tags: ['Growth', 'Monetization'],
    views: 92,
    schedule: {
      enabled: true,
      cadence: 'Daily',
      channel: 'Chat',
      destination: '#growth-alerts',
      nextRun: 'Tomorrow 09:00 UTC',
    },
    kpiSnapshot: [
      { label: 'Activation Conv.', value: '38.4%', delta: '+2.4%' },
      { label: 'Mobile Checkout', value: '24.8%', delta: '-3.1%' },
      { label: 'Desktop Checkout', value: '41.2%', delta: '+1.8%' },
    ],
  },
  {
    id: 'rep-3',
    title: 'Q4 Retention & Cohort Durability Brief',
    summary: 'Triangular cohort retention evaluation across Product-Led, Organic, Paid Search, and Partner acquisition channels.',
    author: 'Sora Takahashi',
    createdAt: 'Oct 24, 2026',
    dateRange: '90D',
    includedTiles: ['Weekly Cohort Retention Snapshot', 'Acquisition Channel Performance'],
    tags: ['Retention', 'Quarterly'],
    views: 137,
    schedule: {
      enabled: false,
      cadence: 'Monthly',
      channel: 'Email',
      destination: 'product-leads@example.com',
      nextRun: 'Paused',
    },
    kpiSnapshot: [
      { label: 'Week-4 Retention', value: '41.5%', delta: '+3.2%' },
      { label: 'PLG Retention', value: '49.4%', delta: '+5.1%' },
      { label: 'NDR', value: '118.6%', delta: '+2.1%' },
    ],
  },
];

export const INITIAL_DATA_SOURCES: DataSource[] = [
  {
    id: 'src-web',
    name: 'Web Telemetry SDK',
    type: 'Web SDK',
    status: 'Healthy',
    eventsPerMin: 18_420,
    uptimePct: 99.98,
    latencyMs: 42,
    lastEventAgo: '2s ago',
    sparkline: [14200, 15100, 16800, 16400, 17200, 17900, 18100, 18420],
    environment: 'Production',
  },
  {
    id: 'src-ios',
    name: 'Mobile Native Analytics SDK v4.2',
    type: 'Mobile SDK',
    status: 'Healthy',
    eventsPerMin: 6_910,
    uptimePct: 99.94,
    latencyMs: 68,
    lastEventAgo: '4s ago',
    sparkline: [5800, 6100, 6250, 6400, 6720, 6650, 6840, 6910],
    environment: 'Production',
  },
  {
    id: 'src-warehouse',
    name: 'Cloud Warehouse Reverse Sync',
    type: 'Warehouse Sync',
    status: 'Syncing',
    eventsPerMin: 4_120,
    uptimePct: 99.89,
    latencyMs: 185,
    lastEventAgo: '1m ago',
    sparkline: [3900, 4050, 4100, 3850, 4200, 4180, 4090, 4120],
    environment: 'Production',
  },
  {
    id: 'src-billing',
    name: 'Billing Ledger Webhook Stream',
    type: 'Billing Webhook',
    status: 'Degraded',
    eventsPerMin: 890,
    uptimePct: 99.12,
    latencyMs: 312,
    lastEventAgo: '14s ago',
    sparkline: [1120, 1080, 1040, 990, 940, 880, 860, 890],
    environment: 'Production',
  },
];

export const INITIAL_SCHEMA_EVENTS: TrackingSchemaEvent[] = [
  {
    id: 'sch-1',
    eventName: 'workspace_signup_completed',
    source: 'Web Telemetry SDK',
    volume24h: 142_800,
    schemaStatus: 'Valid',
    errorCount: 0,
    propertiesCount: 18,
    lastSeen: '2s ago',
    owner: 'Growth Eng',
  },
  {
    id: 'sch-2',
    eventName: 'telemetry_sdk_connected',
    source: 'Server API',
    volume24h: 89_410,
    schemaStatus: 'Valid',
    errorCount: 0,
    propertiesCount: 14,
    lastSeen: '5s ago',
    owner: 'Core Platform',
  },
  {
    id: 'sch-3',
    eventName: 'first_board_query_run',
    source: 'Web Telemetry SDK',
    volume24h: 614_200,
    schemaStatus: 'Valid',
    errorCount: 0,
    propertiesCount: 22,
    lastSeen: '1s ago',
    owner: 'Query Engine',
  },
  {
    id: 'sch-4',
    eventName: 'billing_checkout_started',
    source: 'Billing Webhook',
    volume24h: 31_950,
    schemaStatus: 'Warning',
    errorCount: 47,
    propertiesCount: 16,
    lastSeen: '12s ago',
    owner: 'Monetization',
  },
  {
    id: 'sch-5',
    eventName: 'subscription_plan_activated',
    source: 'Billing Webhook',
    volume24h: 19_480,
    schemaStatus: 'Error',
    errorCount: 118,
    propertiesCount: 20,
    lastSeen: '19s ago',
    owner: 'Monetization',
  },
  {
    id: 'sch-6',
    eventName: 'executive_board_shared',
    source: 'Mobile Native SDK',
    volume24h: 74_320,
    schemaStatus: 'Valid',
    errorCount: 0,
    propertiesCount: 11,
    lastSeen: '8s ago',
    owner: 'Collaboration',
  },
];

export const INITIAL_SAVED_SEGMENTS: SavedSegment[] = [
  {
    id: 'seg-1',
    name: 'Enterprise Power Buyers',
    description: 'Enterprise tier accounts in North America & EMEA on Desktop with >= 10 weekly queries.',
    definition: 'plan = "Enterprise" AND device = "Desktop"',
    matchedUsers: 8_240,
    filters: { plan: 'Enterprise', device: 'Desktop' },
    updatedAt: '3h ago',
    usedInBoards: 6,
  },
  {
    id: 'seg-2',
    name: 'Product-Led Fast Activators',
    description: 'Self-serve workspaces acquired via Product-Led loops that connected SDK within 24h.',
    definition: 'channel = "Product-Led" AND plan = "Growth"',
    matchedUsers: 14_920,
    filters: { channel: 'Product-Led', plan: 'Growth' },
    updatedAt: '1d ago',
    usedInBoards: 4,
  },
  {
    id: 'seg-3',
    name: 'Mobile Checkout At-Risk',
    description: 'Mobile browser sessions reaching checkout without completing billing confirmation.',
    definition: 'device = "Mobile" AND channel = "Paid Search"',
    matchedUsers: 5_180,
    filters: { device: 'Mobile', channel: 'Paid Search' },
    updatedAt: '6h ago',
    usedInBoards: 3,
  },
];
