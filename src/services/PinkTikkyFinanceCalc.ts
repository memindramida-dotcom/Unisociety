/**
 * PinkTikkyFinanceCalc.ts
 * Deterministic Precision Accounting & Financial Calculation Engine for Pink Tikky
 * Zero floating-point cent drift and zero LLM guesswork on business figures.
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

export type ProfitSplitMode = '60_40' | '80_20';

export interface ProfitSplitResult {
  mode: ProfitSplitMode;
  revenue: number;
  cost: number;
  netProfit: number;
  isProfitable: boolean;
  primaryPercent: number;
  secondaryPercent: number;
  primaryShare: number;
  secondaryShare: number;
  formattedSummary: string;
}

export interface BreakEvenResult {
  fixedCost: number;
  pricePerUnit: number;
  variableCostPerUnit: number;
  contributionMarginPerUnit: number;
  units: number;
  isAchievable: boolean;
  formattedSummary: string;
}

export type VatCalculationMode = 'exclude' | 'include';

export interface SimpleVatResult {
  mode: VatCalculationMode;
  rate: number;
  ratePercent: number;
  base: number;
  vat: number;
  total: number;
  formattedSummary: string;
}

export function round2(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

export function safeNonNegative(val: number): number {
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function formatThaiCurrency(amount: number): string {
  return round2(amount).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function calculateProfitSplit(
  revenue: number,
  cost: number,
  mode: ProfitSplitMode
): ProfitSplitResult {
  const cleanRevenue = round2(safeNonNegative(revenue));
  const cleanCost = round2(safeNonNegative(cost));
  const netProfit = round2(cleanRevenue - cleanCost);
  const primaryPercent = mode === '60_40' ? 60 : 80;
  const secondaryPercent = mode === '60_40' ? 40 : 20;

  if (netProfit <= 0) {
    const statusText =
      netProfit === 0
        ? 'ผลประกอบการเท่าทุนพอดี (0.00 บาท) ยังไม่มีกำไรสุทธิสำหรับจัดสรรค่ะ'
        : `ผลประกอบการขาดทุนสุทธิ ${formatThaiCurrency(Math.abs(netProfit))} บาท ยังไม่มีกำไรสุทธิสำหรับแบ่งสัดส่วน ${primaryPercent}/${secondaryPercent} ค่ะ`;

    return {
      mode,
      revenue: cleanRevenue,
      cost: cleanCost,
      netProfit,
      isProfitable: false,
      primaryPercent,
      secondaryPercent,
      primaryShare: 0,
      secondaryShare: 0,
      formattedSummary: [
        `📊 สรุปการคำนวณสัดส่วนกำไรแบบ ${primaryPercent}/${secondaryPercent} (คำนวณแม่นยำโดย Tikky)`,
        `• รายรับรวม: ${formatThaiCurrency(cleanRevenue)} บาท`,
        `• ต้นทุนรวม: ${formatThaiCurrency(cleanCost)} บาท`,
        `• กำไรสุทธิ: ${formatThaiCurrency(netProfit)} บาท`,
        `• ผลการประเมิน: ${statusText}`,
      ].join('\n'),
    };
  }

  const primaryRatio = primaryPercent / 100;
  const primaryShare = round2(netProfit * primaryRatio);
  // Subtract primaryShare from netProfit to prevent floating-point cent drift
  const secondaryShare = round2(netProfit - primaryShare);

  const modeNote =
    mode === '60_40'
      ? `ส่วนหลัก (${primaryPercent}%): ${formatThaiCurrency(primaryShare)} บาท | ส่วนรอง/สำรอง (${secondaryPercent}%): ${formatThaiCurrency(secondaryShare)} บาท`
      : `ส่วนหลัก (${primaryPercent}%): ${formatThaiCurrency(primaryShare)} บาท | ส่วนสำรอง/พัฒนา (${secondaryPercent}%): ${formatThaiCurrency(secondaryShare)} บาท`;

  return {
    mode,
    revenue: cleanRevenue,
    cost: cleanCost,
    netProfit,
    isProfitable: true,
    primaryPercent,
    secondaryPercent,
    primaryShare,
    secondaryShare,
    formattedSummary: [
      `📊 สรุปการจัดสรรกำไรสุทธิแบบ ${primaryPercent}/${secondaryPercent} (คำนวณแม่นยำโดย Tikky)`,
      `• รายรับรวม: ${formatThaiCurrency(cleanRevenue)} บาท`,
      `• ต้นทุนรวม: ${formatThaiCurrency(cleanCost)} บาท`,
      `• กำไรสุทธิ: ${formatThaiCurrency(netProfit)} บาท`,
      `• แบ่งสัดส่วน ${primaryPercent}/${secondaryPercent}: ${modeNote}`,
      `• ตรวจสอบยอดรวมคืน: ${formatThaiCurrency(round2(primaryShare + secondaryShare))} บาท (ตรงเป๊ะไม่คลาดเคลื่อนสตางค์ค่ะ)`,
    ].join('\n'),
  };
}

export function calculateBreakEvenUnits(
  fixedCost: number,
  pricePerUnit: number,
  variableCostPerUnit: number
): BreakEvenResult {
  const cleanFixedCost = round2(safeNonNegative(fixedCost));
  const cleanPrice = round2(safeNonNegative(pricePerUnit));
  const cleanVariableCost = round2(safeNonNegative(variableCostPerUnit));
  const contributionMarginPerUnit = round2(cleanPrice - cleanVariableCost);

  if (cleanPrice <= cleanVariableCost) {
    return {
      fixedCost: cleanFixedCost,
      pricePerUnit: cleanPrice,
      variableCostPerUnit: cleanVariableCost,
      contributionMarginPerUnit,
      units: -1,
      isAchievable: false,
      formattedSummary: [
        '📐 สรุปการคำนวณจุดคุ้มทุน (Break-Even Analysis)',
        `• ต้นทุนคงที่: ${formatThaiCurrency(cleanFixedCost)} บาท`,
        `• ราคาขายต่อหน่วย: ${formatThaiCurrency(cleanPrice)} บาท | ต้นทุนผันแปรต่อหน่วย: ${formatThaiCurrency(cleanVariableCost)} บาท`,
        '• ผลการประเมิน: ไม่สามารถถึงจุดคุ้มทุนได้ เนื่องจากราคาขายต่อหน่วยน้อยกว่าหรือเท่ากับต้นทุนผันแปรต่อหน่วย กรุณาปรับราคาขายหรือลดต้นทุนผันแปรก่อนค่ะ',
      ].join('\n'),
    };
  }

  const units = cleanFixedCost === 0 ? 0 : Math.ceil(cleanFixedCost / contributionMarginPerUnit);

  return {
    fixedCost: cleanFixedCost,
    pricePerUnit: cleanPrice,
    variableCostPerUnit: cleanVariableCost,
    contributionMarginPerUnit,
    units,
    isAchievable: true,
    formattedSummary: [
      '📐 สรุปการคำนวณจุดคุ้มทุน (Break-Even Analysis)',
      `• ต้นทุนคงที่: ${formatThaiCurrency(cleanFixedCost)} บาท`,
      `• ราคาขายต่อหน่วย: ${formatThaiCurrency(cleanPrice)} บาท | ต้นทุนผันแปรต่อหน่วย: ${formatThaiCurrency(cleanVariableCost)} บาท`,
      `• กำไรส่วนเกินต่อหน่วย: ${formatThaiCurrency(contributionMarginPerUnit)} บาท`,
      `• จุดคุ้มทุนที่ต้องขายให้ได้: ${units.toLocaleString('th-TH')} หน่วยค่ะ`,
    ].join('\n'),
  };
}

export function calculateSimpleVat(
  amount: number,
  rate: number = 0.07,
  mode: VatCalculationMode = 'exclude'
): SimpleVatResult {
  const cleanAmount = round2(safeNonNegative(amount));
  const effectiveRate = Number.isFinite(rate) && rate > 0 ? rate : 0.07;
  const ratePercent = round2(effectiveRate * 100);

  let base: number;
  let vat: number;
  let total: number;

  if (mode === 'include') {
    total = cleanAmount;
    base = round2(total / (1 + effectiveRate));
    vat = round2(total - base);
  } else {
    base = cleanAmount;
    vat = round2(base * effectiveRate);
    total = round2(base + vat);
  }

  const modeLabel =
    mode === 'include'
      ? `ถอด VAT ${ratePercent}% จากราคารวมภาษี`
      : `บวกเพิ่ม VAT ${ratePercent}% จากราคาก่อนภาษี`;

  return {
    mode,
    rate: effectiveRate,
    ratePercent,
    base,
    vat,
    total,
    formattedSummary: [
      `🧾 สรุปการคำนวณภาษีมูลค่าเพิ่ม (${modeLabel})`,
      `• มูลค่าสินค้า/บริการก่อน VAT: ${formatThaiCurrency(base)} บาท`,
      `• ภาษีมูลค่าเพิ่ม (VAT ${ratePercent}%): ${formatThaiCurrency(vat)} บาท`,
      `• ยอดรวมสุทธิทั้งสิ้น: ${formatThaiCurrency(total)} บาทค่ะ`,
    ].join('\n'),
  };
}
