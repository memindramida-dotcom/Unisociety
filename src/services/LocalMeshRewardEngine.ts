// ============================================================================
// UNISOCIETY - LOCAL MESH & CAPACITY REWARD ENGINE (ZERO-COST OFF-GRID)
// Copyright © 2026 Ms. Ramida Moonchai. All Rights Reserved.
// ============================================================================

export type NodeRoleTier = 'LITE_CLIENT' | 'STREET_RELAY' | 'VILLAGE_HUB';

export interface NodeHardwareProfile {
  role: NodeRoleTier;
  roleLabel: string;
  recommendedKit: string;
  estimatedCostBaht: string;
  allocatedStorageMB: number;
  maxRelayHops: number;
  rewardMultiplier: number;
}

export interface NodeMetrics {
  nodeId: string;
  role: NodeRoleTier;
  allocatedStorageMB: number;
  verifiedUptimeSeconds: number;
  relayedPacketsCount: number;
  doubleSpendChecksPassed: number;
  lastUpdatedAt: number;
}

export interface RewardBreakdown {
  storageScore: number;
  uptimeScore: number;
  relayScore: number;
  totalScore: number;
  roleMultiplier: number;
}

const METRICS_STORAGE_KEY = 'unisociety_mesh_node_metrics_v2';

export const NODE_TIER_SPECS: Record<NodeRoleTier, NodeHardwareProfile> = {
  LITE_CLIENT: {
    role: 'LITE_CLIENT',
    roleLabel: 'ลูกข่ายในบ้าน (Edge User)',
    recommendedKit: 'มือถือเครื่องหลัก + พาวเวอร์แบงค์ 10,000 mAh',
    estimatedCostBaht: '~300 – 600 บาท',
    allocatedStorageMB: 50,
    maxRelayHops: 0,
    rewardMultiplier: 1.0,
  },
  STREET_RELAY: {
    role: 'STREET_RELAY',
    roleLabel: 'โหนดอาสาสมัคร (Street Relay + ชุดไม่เกิน 1,000 บ.)',
    recommendedKit: 'พาวเวอร์แบงค์ 20,000 mAh / โซลาร์เซลล์เล็ก + MicroSD/OTG 64–128 GB',
    estimatedCostBaht: '~650 – 1,000 บาท',
    allocatedStorageMB: 512,
    maxRelayHops: 3,
    rewardMultiplier: 1.8,
  },
  VILLAGE_HUB: {
    role: 'VILLAGE_HUB',
    roleLabel: 'ศูนย์บัญชาการหมู่บ้าน (Village Hub)',
    recommendedKit: 'โน้ตบุ๊ก/คอมเดิม + แผงโซลาร์เซลล์ 50–100W + Power Station',
    estimatedCostBaht: 'ตามขนาดชุมชน (หารเฉลี่ยได้)',
    allocatedStorageMB: 4096,
    maxRelayHops: 10,
    rewardMultiplier: 3.5,
  },
};

export function detectNodeRoleByStorage(estimatedFreeMB: number): NodeHardwareProfile {
  if (estimatedFreeMB >= 20480) {
    return {
      ...NODE_TIER_SPECS.VILLAGE_HUB,
      allocatedStorageMB: Math.min(10240, Math.round(estimatedFreeMB * 0.1)),
    };
  }
  if (estimatedFreeMB >= 2048) {
    return {
      ...NODE_TIER_SPECS.STREET_RELAY,
      allocatedStorageMB: Math.min(1024, Math.round(estimatedFreeMB * 0.05)),
    };
  }
  return NODE_TIER_SPECS.LITE_CLIENT;
}

export function calculateNodeReward(metrics: NodeMetrics): RewardBreakdown {
  const spec = NODE_TIER_SPECS[metrics.role] || NODE_TIER_SPECS.LITE_CLIENT;
  const storageGB = metrics.allocatedStorageMB / 1024;
  const uptimeHours = metrics.verifiedUptimeSeconds / 3600;

  const storageScore = Number((storageGB * 0.5).toFixed(4));
  const uptimeScore = Number((uptimeHours * 1.0).toFixed(4));
  const relayScore = Number(
    (metrics.relayedPacketsCount * 0.05 + metrics.doubleSpendChecksPassed * 0.1).toFixed(4)
  );

  const baseSum = storageScore + uptimeScore + relayScore;
  const totalScore = Number((baseSum * spec.rewardMultiplier).toFixed(4));

  return {
    storageScore,
    uptimeScore,
    relayScore,
    totalScore,
    roleMultiplier: spec.rewardMultiplier,
  };
}

export function loadNodeMetrics(defaultNodeId: string): NodeMetrics {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(METRICS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<NodeMetrics>;
        if (parsed && typeof parsed === 'object' && typeof parsed.nodeId === 'string') {
          return {
            nodeId: parsed.nodeId,
            role:
              parsed.role && parsed.role in NODE_TIER_SPECS
                ? parsed.role
                : 'LITE_CLIENT',
            allocatedStorageMB:
              typeof parsed.allocatedStorageMB === 'number' ? parsed.allocatedStorageMB : 50,
            verifiedUptimeSeconds:
              typeof parsed.verifiedUptimeSeconds === 'number' ? parsed.verifiedUptimeSeconds : 0,
            relayedPacketsCount:
              typeof parsed.relayedPacketsCount === 'number' ? parsed.relayedPacketsCount : 0,
            doubleSpendChecksPassed:
              typeof parsed.doubleSpendChecksPassed === 'number'
                ? parsed.doubleSpendChecksPassed
                : 0,
            lastUpdatedAt:
              typeof parsed.lastUpdatedAt === 'number' ? parsed.lastUpdatedAt : Date.now(),
          };
        }
      }
    }
  } catch {
    // ignore storage errors on older devices or private browsing
  }
  return {
    nodeId: defaultNodeId,
    role: 'LITE_CLIENT',
    allocatedStorageMB: 50,
    verifiedUptimeSeconds: 0,
    relayedPacketsCount: 0,
    doubleSpendChecksPassed: 0,
    lastUpdatedAt: Date.now(),
  };
}

export function saveNodeMetrics(metrics: NodeMetrics): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        METRICS_STORAGE_KEY,
        JSON.stringify({ ...metrics, lastUpdatedAt: Date.now() })
      );
    }
  } catch {
    // ignore quota overflow or private browsing restrictions
  }
}

export function buildCompactRelayHeartbeat(metrics: NodeMetrics): string {
  const reward = calculateNodeReward(metrics);
  return JSON.stringify({
    t: 'HB',
    id: metrics.nodeId,
    r: metrics.role,
    mb: metrics.allocatedStorageMB,
    up: metrics.verifiedUptimeSeconds,
    pkt: metrics.relayedPacketsCount,
    sc: reward.totalScore,
    ts: Date.now(),
  });
}
