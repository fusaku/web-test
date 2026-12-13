/**
 * ==============================================================================
 * 日本正社員税金計算・住宅ローン減税・ふるさと納税 核心算法引擎 (tax-engine.js)
 * 【神奈川県标准专版 · 協会けんぽ神奈川支部 & 水源環境保全税 对应】
 * ==============================================================================
 * 
 * 依据日本与神奈川県最新税法及社保标准（令和8年度/2026年最新适用）：
 * 1. 給与所得控除 & 基礎控除 (令和8年分 国税厅最新改正：最低保障74万、基础控除最高104万/99万等)
 * 2. 協会けんぽ 神奈川支部 令和8年度：健康保険 9.92% (个人 4.96%) + 子ども・子育て支援金 0.23% (个人 0.115%) + 介護保険 1.62% (个人 0.81%) + 雇用保険 0.50%
 * 3. 商業保険料控除 (新制生命保険料控除：一般・介護医療・個人年金 各自階梯 + 地震保険料控除)
 * 4. 神奈川県特有の超過課税「水源環境保全税」：
 *    - 住民税所得割：通常10.0% -> 神奈川県 10.025% (+0.025%)
 *    - 住民税均等割：通常5,000円 -> 神奈川県 5,300円 (県民税超过课税+300円，横滨市加征横滨绿税900円为6,200円)
 * 5. 所得税 (累進税率 5%~45% + 復興特別所得税 2.1%)
 * 6. 住宅借入金等特別控除 (住宅ローン減税：所得税优先抵扣 + 翌年住民税转嫁上限 97,500円)
 * 7. ふるさと納税限度額 (自负2,000円上限额，精准适配神奈川 10.025% 税率)
 * 8. ワンストップ特例 vs 確定申告 联动推演 & 商业保险控除对到手收入(手取り)的精确贡献
 */

(function(window) {
  'use strict';

  const TaxEngine = {
    // --------------------------------------------------------------------------
    // 1. 給与所得控除 计算 (令和8年分/2026年 国税厅最新标准：最低保障额74万円)
    // --------------------------------------------------------------------------
    calcEmploymentIncomeDeduction(grossIncome) {
      if (grossIncome <= 0) return 0;
      if (grossIncome <= 740000) return grossIncome;
      if (grossIncome <= 2200000) return 740000;
      if (grossIncome <= 3600000) return Math.floor(grossIncome * 0.30 + 80000);
      if (grossIncome <= 6600000) return Math.floor(grossIncome * 0.20 + 440000);
      if (grossIncome <= 8500000) return Math.floor(grossIncome * 0.10 + 1100000);
      return 1950000; // 上限 195 万円
    },

    // --------------------------------------------------------------------------
    // 2. 社会保険料 估算 (全国健康保険協会 協会けんぽ 神奈川支部 令和8年度/2026年最新标准)
    // --------------------------------------------------------------------------
    estimateSocialInsurance(grossIncome, isOver40) {
      if (grossIncome <= 0) {
        return { total: 0, health: 0, childSupport: 0, pension: 0, employment: 0, nursing: 0 };
      }

      // 神奈川支部 令和8年度(2026年3月〜) 健康保険料率: 9.92% -> 员工个人承担 4.96%
      // 标准报酬月额上限 139万 (年额约 1668万)
      const healthIncomeBase = Math.min(grossIncome, 16680000);
      const health = Math.round(healthIncomeBase * 0.0496);

      // 子ども・子育て支援金率 (令和8年4月〜全国一律新设): 0.23% -> 员工个人承担 0.115%
      const childSupport = Math.round(healthIncomeBase * 0.00115);

      // 厚生年金：全国统一 18.30% -> 员工个人承担 9.15%
      // 标准报酬月额上限 65万 (年薪+奖金上限约 980万)
      const pensionIncomeBase = Math.min(grossIncome, 9800000);
      const pension = Math.round(pensionIncomeBase * 0.0915);

      // 雇佣保险 (令和8年度 2026年4月〜)：一般事业员工个人承担 0.50%
      const employment = Math.round(grossIncome * 0.0050);

      // 介护保险 (令和8年3月〜 40岁~64岁)：全国统一 1.62% -> 员工个人承担 0.81%
      const nursing = isOver40 ? Math.round(healthIncomeBase * 0.0081) : 0;

      const total = health + childSupport + pension + employment + nursing;

      return {
        total,
        health,
        childSupport,
        pension,
        employment,
        nursing,
        rates: {
          healthRateStr: '4.96% + 子育て支援金0.115% (神奈川支部)',
          pensionRateStr: '9.15%',
          employmentRateStr: '0.50%',
          nursingRateStr: isOver40 ? '0.81%' : '0%'
        }
      };
    },

    // --------------------------------------------------------------------------
    // 3. 基礎控除 计算 (令和8年分/2026年 国税厅最新改正标准)
    //    ※ 住民税基礎控除仍维持 43万円；調整控除用人的控除差额依法锁定为 5万円
    // --------------------------------------------------------------------------
    calcBasicDeduction(totalIncome) {
      let it = 0;
      if (totalIncome <= 1320000) {
        it = 1040000;
      } else if (totalIncome <= 3360000) {
        it = 990000;
      } else if (totalIncome <= 4890000) {
        it = 680000;
      } else if (totalIncome <= 6550000) {
        it = 670000;
      } else if (totalIncome <= 23500000) {
        it = 620000;
      } else if (totalIncome <= 24000000) {
        it = 480000;
      } else if (totalIncome <= 24500000) {
        it = 320000;
      } else if (totalIncome <= 25000000) {
        it = 160000;
      } else {
        it = 0;
      }

      let rt = 0;
      let humanDiff = 0;
      if (totalIncome <= 24000000) {
        rt = 430000;
        humanDiff = 50000; // 地方税法规定調整控除用基础控除人的差额仍为 5 万円
      } else if (totalIncome <= 24500000) {
        rt = 290000;
        humanDiff = 30000;
      } else if (totalIncome <= 25000000) {
        rt = 150000;
        humanDiff = 10000;
      }

      return { incomeTax: it, residentTax: rt, humanDiff };
    },

    // --------------------------------------------------------------------------
    // 4. 配偶者控除 / 配偶者特別控除
    // --------------------------------------------------------------------------
    calcSpouseDeduction(taxpayerIncome, spouseStatus) {
      if (taxpayerIncome > 10000000 || spouseStatus === 'none' || spouseStatus === 'independent') {
        return { incomeTax: 0, residentTax: 0, humanDiff: 0 };
      }

      if (taxpayerIncome <= 9000000) {
        if (spouseStatus === 'dependent') {
          return { incomeTax: 380000, residentTax: 330000, humanDiff: 50000 };
        } else if (spouseStatus === 'part_time') {
          return { incomeTax: 210000, residentTax: 210000, humanDiff: 0 };
        }
      } else if (taxpayerIncome <= 9500000) {
        if (spouseStatus === 'dependent') {
          return { incomeTax: 260000, residentTax: 220000, humanDiff: 40000 };
        }
      } else if (taxpayerIncome <= 10000000) {
        if (spouseStatus === 'dependent') {
          return { incomeTax: 130000, residentTax: 110000, humanDiff: 20000 };
        }
      }

      return { incomeTax: 0, residentTax: 0, humanDiff: 0 };
    },

    // --------------------------------------------------------------------------
    // 5. 扶養控除 计算 (16岁以上亲属)
    // --------------------------------------------------------------------------
    calcDependentDeduction(dependents16to18, dependents19to22, dependentsElderly) {
      const genCount = Math.max(0, parseInt(dependents16to18 || 0, 10));
      const specCount = Math.max(0, parseInt(dependents19to22 || 0, 10));
      const elderCount = Math.max(0, parseInt(dependentsElderly || 0, 10));

      const incomeTax = genCount * 380000 + specCount * 630000 + elderCount * 580000;
      const residentTax = genCount * 330000 + specCount * 450000 + elderCount * 450000;
      const humanDiff = genCount * 50000 + specCount * 180000 + elderCount * 130000;

      return { incomeTax, residentTax, humanDiff };
    },

    // --------------------------------------------------------------------------
    // 6. 新制生命保険料控除 (三项独立阶梯测算)
    //    ① 一般生命保険料 / ② 介護医療保険料 / ③ 個人年金保険料
    // --------------------------------------------------------------------------
    calcSingleLifeInsuranceCategory(premium) {
      if (premium <= 0) return { it: 0, rt: 0 };

      // 所得税控除额 (最高 40,000 円)
      let it = 0;
      if (premium <= 20000) {
        it = premium;
      } else if (premium <= 40000) {
        it = Math.floor(premium * 0.5 + 10000);
      } else if (premium <= 80000) {
        it = Math.floor(premium * 0.25 + 20000);
      } else {
        it = 40000;
      }

      // 住民税控除额 (最高 28,000 円)
      let rt = 0;
      if (premium <= 12000) {
        rt = premium;
      } else if (premium <= 32000) {
        rt = Math.floor(premium * 0.5 + 6000);
      } else if (premium <= 56000) {
        rt = Math.floor(premium * 0.25 + 14000);
      } else {
        rt = 28000;
      }

      return { it, rt };
    },

    calcFullLifeInsuranceDeduction(generalPrem, medicalPrem, annuityPrem) {
      const g = this.calcSingleLifeInsuranceCategory(generalPrem);
      const m = this.calcSingleLifeInsuranceCategory(medicalPrem);
      const a = this.calcSingleLifeInsuranceCategory(annuityPrem);

      // 所得税合计上限：120,000 円 (4万 × 3)
      const rawIT = g.it + m.it + a.it;
      const itTotal = Math.min(120000, rawIT);

      // 住民税合计上限：法定封顶 70,000 円 (即使 2.8万 × 3 = 8.4万，税法上限仍为 70,000 円)
      const rawRT = g.rt + m.rt + a.rt;
      const rtTotal = Math.min(70000, rawRT);

      return {
        general: { premium: generalPrem, incomeTax: g.it, residentTax: g.rt },
        medical: { premium: medicalPrem, incomeTax: m.it, residentTax: m.rt },
        annuity: { premium: annuityPrem, incomeTax: a.it, residentTax: a.rt },
        incomeTaxTotal: itTotal,
        residentTaxTotal: rtTotal,
        totalPremiumsPaid: generalPrem + medicalPrem + annuityPrem
      };
    },

    // --------------------------------------------------------------------------
    // 7. 地震保険料控除
    // --------------------------------------------------------------------------
    calcEarthquakeInsuranceDeduction(premium) {
      if (premium <= 0) return { incomeTax: 0, residentTax: 0, premium: 0 };
      // 所得税：全额，最高 50,000 円
      const it = Math.min(50000, premium);
      // 住民税：50%，最高 25,000 円
      const rt = Math.min(25000, Math.floor(premium * 0.5));
      return { incomeTax: it, residentTax: rt, premium };
    },

    // --------------------------------------------------------------------------
    // 8. 所得税税率表 (累进税率及速算控除)
    // --------------------------------------------------------------------------
    getIncomeTaxRateAndDeduction(taxableIncome) {
      if (taxableIncome <= 0) return { rate: 0, deduction: 0, label: '0%' };
      if (taxableIncome <= 1950000) return { rate: 0.05, deduction: 0, label: '5%' };
      if (taxableIncome <= 3300000) return { rate: 0.10, deduction: 97500, label: '10%' };
      if (taxableIncome <= 6950000) return { rate: 0.20, deduction: 427500, label: '20%' };
      if (taxableIncome <= 9000000) return { rate: 0.23, deduction: 636000, label: '23%' };
      if (taxableIncome <= 18000000) return { rate: 0.33, deduction: 1536000, label: '33%' };
      if (taxableIncome <= 40000000) return { rate: 0.40, deduction: 2796000, label: '40%' };
      return { rate: 0.45, deduction: 4796000, label: '45%' };
    },

    calcRawIncomeTax(taxableIncome) {
      if (taxableIncome <= 0) return 0;
      const bracket = this.getIncomeTaxRateAndDeduction(taxableIncome);
      const raw = Math.floor(taxableIncome * bracket.rate - bracket.deduction);
      return Math.max(0, raw);
    },

    // --------------------------------------------------------------------------
    // 9. 住民税调整控除 (調整控除)
    // --------------------------------------------------------------------------
    calcAdjustmentDeduction(residentTaxableIncome, totalHumanDiff) {
      if (residentTaxableIncome <= 0 || totalHumanDiff <= 0) return 0;
      if (residentTaxableIncome <= 2000000) {
        return Math.floor(Math.min(totalHumanDiff, residentTaxableIncome) * 0.05);
      } else {
        const excess = residentTaxableIncome - 2000000;
        const diffAfterExcess = totalHumanDiff - excess;
        return Math.floor(Math.max(2500, diffAfterExcess * 0.05));
      }
    },

    // --------------------------------------------------------------------------
    // 10. 住宅借入金等特別控除 限额与推演 (适配 2026年/令和8年度税制改正 最新标准)
    // --------------------------------------------------------------------------
    getMortgagePolicyInfo(houseType, options = {}) {
      const {
        houseCategory = 'new',            // 'new' (新築・買取再販) | 'used' (中古・既存)
        isChildRearingHousehold = false,  // 子育て世帯・若者夫婦世帯 (19歳未満の子 or 夫婦いずれか40歳未満)
        customLimit = 3500,               // 自定义上限 (万円)
        moveInYear = 2026                 // 2026 (令和8~12年最新) | 2024 (令和6~7年旧过渡) | 2020 (2021年前旧制)
      } = options;

      if (houseType === 'custom') {
        const limitYen = Math.max(0, Math.round((customLimit || 0) * 10000));
        return {
          limitYen,
          periodYears: houseCategory === 'used' ? 10 : 13,
          isEligibleType: limitYen > 0,
          policyEra: moveInYear >= 2026 ? '2026' : (moveInYear >= 2022 ? '2024' : 'pre2022'),
          houseCategory,
          isChildRearingHousehold
        };
      }

      // 2021年之前旧税制标准 (住民税上限13.65万)
      if (moveInYear <= 2021) {
        const limitYen = houseType === 'certified' ? 50000000 : 40000000;
        return {
          limitYen,
          periodYears: 10,
          isEligibleType: true,
          policyEra: 'pre2022',
          houseCategory,
          isChildRearingHousehold
        };
      }

      // 2024~2025年（令和6~7年）过渡标准对照
      if (moveInYear < 2026) {
        if (houseCategory === 'used') {
          const isEco = houseType === 'certified' || houseType === 'zeh' || houseType === 'energy_saving';
          return {
            limitYen: isEco ? 30000000 : 20000000,
            periodYears: 10,
            isEligibleType: true,
            policyEra: '2024',
            houseCategory,
            isChildRearingHousehold
          };
        }
        // 新築・買取再販 (2024~2025)
        switch (houseType) {
          case 'certified':
            return { limitYen: isChildRearingHousehold ? 50000000 : 45000000, periodYears: 13, isEligibleType: true, policyEra: '2024', houseCategory, isChildRearingHousehold };
          case 'zeh':
            return { limitYen: isChildRearingHousehold ? 45000000 : 35000000, periodYears: 13, isEligibleType: true, policyEra: '2024', houseCategory, isChildRearingHousehold };
          case 'energy_saving':
            return { limitYen: isChildRearingHousehold ? 40000000 : 30000000, periodYears: 13, isEligibleType: true, policyEra: '2024', houseCategory, isChildRearingHousehold };
          case 'general':
            return { limitYen: 0, periodYears: 0, isEligibleType: false, policyEra: '2024', houseCategory, isChildRearingHousehold };
          default:
            return { limitYen: 30000000, periodYears: 13, isEligibleType: true, policyEra: '2024', houseCategory, isChildRearingHousehold };
        }
      }

      // 2026年〜2030年（令和8年度税制改正 最新标准）
      if (houseCategory === 'used') {
        // 中古・既存住宅：省能性能住宅大幅扩充至13年，上限上浮
        switch (houseType) {
          case 'certified':
          case 'zeh':
            return {
              limitYen: isChildRearingHousehold ? 45000000 : 35000000,
              periodYears: 13,
              isEligibleType: true,
              policyEra: '2026',
              houseCategory,
              isChildRearingHousehold
            };
          case 'energy_saving':
            return {
              limitYen: isChildRearingHousehold ? 30000000 : 20000000,
              periodYears: 13,
              isEligibleType: true,
              policyEra: '2026',
              houseCategory,
              isChildRearingHousehold
            };
          case 'general':
          default:
            return {
              limitYen: 20000000,
              periodYears: 10,
              isEligibleType: true,
              policyEra: '2026',
              houseCategory,
              isChildRearingHousehold
            };
        }
      }

      // 新築・買取再販住宅 (2026年〜2030年 令和8年最新标准)
      switch (houseType) {
        case 'certified':
          return {
            limitYen: isChildRearingHousehold ? 50000000 : 45000000,
            periodYears: 13,
            isEligibleType: true,
            policyEra: '2026',
            houseCategory,
            isChildRearingHousehold
          };
        case 'zeh':
          return {
            limitYen: isChildRearingHousehold ? 45000000 : 35000000,
            periodYears: 13,
            isEligibleType: true,
            policyEra: '2026',
            houseCategory,
            isChildRearingHousehold
          };
        case 'energy_saving':
          return {
            limitYen: isChildRearingHousehold ? 30000000 : 20000000,
            periodYears: 13,
            isEligibleType: true,
            policyEra: '2026',
            houseCategory,
            isChildRearingHousehold
          };
        case 'general':
          // 2026年起新築不达省能标准原则上属于对象外 (0円)
          return {
            limitYen: 0,
            periodYears: 0,
            isEligibleType: false,
            policyEra: '2026',
            houseCategory,
            isChildRearingHousehold
          };
        default:
          return {
            limitYen: isChildRearingHousehold ? 30000000 : 20000000,
            periodYears: 13,
            isEligibleType: true,
            policyEra: '2026',
            houseCategory,
            isChildRearingHousehold
          };
      }
    },

    getMortgageBorrowingLimit(houseType, customLimit, extraOptions = {}) {
      return this.getMortgagePolicyInfo(houseType, {
        ...extraOptions,
        customLimit
      }).limitYen;
    },

    simulateMortgageDeduction(options) {
      const {
        mortgageBalanceYen,
        borrowingLimitYen,
        deductionRate = 0.007,
        totalIncomeYen,
        incomeTaxBeforeDeduction,
        incomeTaxableIncome,
        residentTaxIncomeLevyBeforeDeduction,
        moveInYear = 2026
      } = options;

      if (totalIncomeYen > 20000000 || mortgageBalanceYen <= 0 || borrowingLimitYen <= 0) {
        let ineligibleReason = 'zero_balance';
        if (totalIncomeYen > 20000000) ineligibleReason = 'high_income';
        else if (borrowingLimitYen <= 0) ineligibleReason = 'house_type';

        return {
          applicableBalance: 0,
          borrowingLimitYen,
          maxDeduction: 0,
          incomeTaxDeducted: 0,
          residentTaxDeducted: 0,
          totalDeducted: 0,
          wastedDeduction: 0,
          residentTaxCap: 0,
          isEligible: false,
          ineligibleReason
        };
      }

      const applicableBalance = Math.min(mortgageBalanceYen, borrowingLimitYen);
      // 消除 JS 浮点精度误差 (如 3000万 * 0.007 = 209999.99999999997 -> 210000) 并按国税厅规则 100円未満切捨て
      const rawMaxDeduction = Math.floor(applicableBalance * deductionRate + 1e-6);
      const maxDeduction = Math.floor(rawMaxDeduction / 100) * 100;

      // 第一步：当年所得税抵扣
      const incomeTaxDeducted = Math.min(incomeTaxBeforeDeduction, maxDeduction);
      const remainingAfterIncomeTax = maxDeduction - incomeTaxDeducted;

      // 第二步：转入翌年住民税抵扣 (现行2022年起入居为课税所得5%或最高97,500円)
      let residentTaxCapRate = moveInYear >= 2022 ? 0.05 : 0.07;
      let residentTaxCapMax = moveInYear >= 2022 ? 97500 : 136500;
      const residentTaxCap = Math.min(Math.floor(incomeTaxableIncome * residentTaxCapRate), residentTaxCapMax);

      const residentTaxDeducted = Math.min(
        remainingAfterIncomeTax,
        residentTaxIncomeLevyBeforeDeduction,
        residentTaxCap
      );

      const totalDeducted = incomeTaxDeducted + residentTaxDeducted;
      const wastedDeduction = maxDeduction - totalDeducted;

      return {
        applicableBalance,
        borrowingLimitYen,
        maxDeduction,
        incomeTaxDeducted,
        residentTaxDeducted,
        totalDeducted,
        wastedDeduction,
        residentTaxCap,
        isEligible: true,
        ineligibleReason: null
      };
    },

    // --------------------------------------------------------------------------
    // 11. ふるさと納税 上限额精准公式 (地方税法特例控除分 90% - 所得税率×1.021)
    // --------------------------------------------------------------------------
    calcFurusatoLimit(residentTaxIncomeLevyAdjusted, incomeTaxRate) {
      if (residentTaxIncomeLevyAdjusted <= 0) return 2000;
      // 住民税特例分上限 = 住民税所得割額(調整控除後・住宅ローン控除前) × 20%
      // 地方税法规定：基本分固定 10%，特例分比例固定为 (90% - 所得税率 × 1.021)
      const denominator = 0.90 - (incomeTaxRate * 1.021);
      if (denominator <= 0) return 2000;

      const limit = Math.floor((residentTaxIncomeLevyAdjusted * 0.20) / denominator) + 2000;
      return Math.max(2000, Math.floor(limit / 100) * 100);
    },

    // --------------------------------------------------------------------------
    // 12. 综合主计算引擎 (Main Calculation Flow)
    // --------------------------------------------------------------------------
    calculateAll(input) {
      const grossIncome = Math.max(0, Math.round((parseFloat(input.grossAnnualIncomeMan) || 0) * 10000));
      const isOver40 = !!input.ageOver40;

      // 神奈川県税率与均等割设定
      const isYokohama = input.regionPrefecture === 'yokohama';
      // 神奈川县所得割率：10.025% (県民税4.025% 含水源环境税0.025% + 市町村民税6.0%)
      const residentTaxRate = 0.10025;
      // 均等割：神奈川一般市町村 5,300円 (県1300+市3000+森林1000)；横浜市 6,200円 (含横滨绿税900)
      const residentPerCapitaLevy = isYokohama ? 6200 : 5300;

      // 1. 給与所得控除与给与所得
      const employmentDeduction = this.calcEmploymentIncomeDeduction(grossIncome);
      const employmentIncome = Math.max(0, grossIncome - employmentDeduction);

      // 2. 社会保险料 (神奈川支部 10.02% 费率)
      let socialInsurance = { total: 0, health: 0, pension: 0, employment: 0, nursing: 0 };
      if (input.socialInsuranceMode === 'manual') {
        const manualVal = Math.round((parseFloat(input.manualSocialInsuranceMan) || 0) * 10000);
        socialInsurance.total = manualVal;
      } else {
        socialInsurance = this.estimateSocialInsurance(grossIncome, isOver40);
      }

      // 3. 基础、配偶、抚养控除
      const basicDed = this.calcBasicDeduction(employmentIncome);
      const spouseDed = this.calcSpouseDeduction(employmentIncome, input.spouseStatus);
      const dependentDed = this.calcDependentDeduction(
        input.dependents16to18,
        input.dependents19to22,
        input.dependentsElderly
      );

      // 4. iDeCo 控除
      const idecoYen = Math.round((parseFloat(input.idecoAnnualMan) || 0) * 10000);

      // 5. 商业保险料控除 (新制生命保险三细分 + 地震保险)
      const generalPrem = Math.round((parseFloat(input.lifeInsuranceGeneralMan) || 0) * 10000);
      const medicalPrem = Math.round((parseFloat(input.lifeInsuranceMedicalMan) || 0) * 10000);
      const annuityPrem = Math.round((parseFloat(input.lifeInsuranceAnnuityMan) || 0) * 10000);
      const eqPrem = Math.round((parseFloat(input.earthquakeInsuranceMan) || 0) * 10000);

      const lifeDed = this.calcFullLifeInsuranceDeduction(generalPrem, medicalPrem, annuityPrem);
      const eqDed = this.calcEarthquakeInsuranceDeduction(eqPrem);

      // 商业保险保费实付合计 (Out-of-pocket premium expense)
      const totalCommercialPremiumsPaid = lifeDed.totalPremiumsPaid + eqDed.premium;

      // 所得税所得控除合计
      const incomeTaxDeductionsTotal =
        socialInsurance.total +
        basicDed.incomeTax +
        spouseDed.incomeTax +
        dependentDed.incomeTax +
        idecoYen +
        lifeDed.incomeTaxTotal +
        eqDed.incomeTax;

      // 住民税所得控除合计
      const residentTaxDeductionsTotal =
        socialInsurance.total +
        basicDed.residentTax +
        spouseDed.residentTax +
        dependentDed.residentTax +
        idecoYen +
        lifeDed.residentTaxTotal +
        eqDed.residentTax;

      // 人的控除差额
      const totalHumanDiff = basicDed.humanDiff + spouseDed.humanDiff + dependentDed.humanDiff;

      // 6. 课税所得金额 (千円未满舍去)
      const incomeTaxableIncome = Math.max(0, Math.floor((employmentIncome - incomeTaxDeductionsTotal) / 1000) * 1000);
      const residentTaxableIncome = Math.max(0, Math.floor((employmentIncome - residentTaxDeductionsTotal) / 1000) * 1000);

      // 7. 初始所得税 (税额控除前)
      const incomeTaxBracket = this.getIncomeTaxRateAndDeduction(incomeTaxableIncome);
      const rawIncomeTax = this.calcRawIncomeTax(incomeTaxableIncome);

      // 8. 初始住民税 (按神奈川 10.025% 超过课税计算)
      const rawResidentIncomeLevy = Math.floor(residentTaxableIncome * residentTaxRate);
      const adjustmentDeduction = this.calcAdjustmentDeduction(residentTaxableIncome, totalHumanDiff);
      const adjustedResidentIncomeLevy = Math.max(0, rawResidentIncomeLevy - adjustmentDeduction);

      // 9. ふるさと納税 基准上限额 (神奈川所得割精准公式)
      const baseFurusatoLimit = this.calcFurusatoLimit(adjustedResidentIncomeLevy, incomeTaxBracket.rate, residentTaxRate);

      // 10. 住宅ローン減税 基准模拟 (2026年/令和8年最新税制改正)
      const enableMortgage = !!input.enableMortgage;
      const mortgageBalanceYen = enableMortgage ? Math.round((parseFloat(input.mortgageBalanceMan) || 0) * 10000) : 0;
      const houseCategory = input.houseCategory || 'new';
      const isChildRearingHousehold = !!input.isChildRearingHousehold;
      const moveInYear = parseInt(input.moveInYear || 2026, 10);
      const mortgagePolicy = this.getMortgagePolicyInfo(input.houseType, {
        houseCategory,
        isChildRearingHousehold,
        customLimit: parseFloat(input.customLimitMan),
        moveInYear
      });
      const borrowingLimitYen = mortgagePolicy.limitYen;
      const deductionRate = (parseFloat(input.deductionRate) || 0.7) / 100;

      const baseMortgageSim = this.simulateMortgageDeduction({
        mortgageBalanceYen,
        borrowingLimitYen,
        deductionRate,
        totalIncomeYen: employmentIncome,
        incomeTaxBeforeDeduction: rawIncomeTax,
        incomeTaxableIncome,
        residentTaxIncomeLevyBeforeDeduction: adjustedResidentIncomeLevy,
        moveInYear
      });

      // 11. 故乡税联动分析 (One-Stop vs 確定申告)
      const plannedFurusatoDonation = Math.round((parseFloat(input.plannedFurusatoMan) || 0) * 10000);
      const actualDonation = plannedFurusatoDonation > 0 ? plannedFurusatoDonation : baseFurusatoLimit;

      // 11.A: One-Stop
      const onestopIncomeTaxDeducted = baseMortgageSim.incomeTaxDeducted;
      const onestopRemainingMortgage = baseMortgageSim.maxDeduction - onestopIncomeTaxDeducted;
      const onestopResidentTaxMortgageDeducted = Math.min(
        onestopRemainingMortgage,
        adjustedResidentIncomeLevy,
        baseMortgageSim.residentTaxCap
      );
      const onestopTotalMortgageDeducted = onestopIncomeTaxDeducted + onestopResidentTaxMortgageDeducted;
      const onestopWastedMortgage = baseMortgageSim.maxDeduction - onestopTotalMortgageDeducted;

      // 11.B: 確定申告
      const furusatoDeductionFromIncome = Math.max(0, actualDonation - 2000);
      const shinkokuNewIncomeTaxable = Math.max(0, Math.floor((incomeTaxableIncome - furusatoDeductionFromIncome) / 1000) * 1000);
      const shinkokuNewRawIncomeTax = this.calcRawIncomeTax(shinkokuNewIncomeTaxable);

      const shinkokuMortgageSim = this.simulateMortgageDeduction({
        mortgageBalanceYen,
        borrowingLimitYen,
        deductionRate,
        totalIncomeYen: employmentIncome,
        incomeTaxBeforeDeduction: shinkokuNewRawIncomeTax,
        incomeTaxableIncome: shinkokuNewIncomeTaxable,
        residentTaxIncomeLevyBeforeDeduction: adjustedResidentIncomeLevy,
        moveInYear
      });

      const mortgageLossFromShinkoku = Math.max(0, baseMortgageSim.totalDeducted - shinkokuMortgageSim.totalDeducted);

      // 精确二分查找：在確定申告模式下，不造成任何房贷减税损失的最大安全故乡税额度
      // （精确计入“所得税下降 + 住民税5%转嫁上限同步缩水”的双重挤压效应以及跨税率档变化）
      let safeFurusatoLimitShinkoku = baseFurusatoLimit;
      if (enableMortgage && baseMortgageSim.maxDeduction > 0 && baseFurusatoLimit > 2000) {
        const checkNoMortgageLoss = (donationYen) => {
          const ded = Math.max(0, donationYen - 2000);
          const newTaxable = Math.max(0, Math.floor((incomeTaxableIncome - ded) / 1000) * 1000);
          const newRawIT = this.calcRawIncomeTax(newTaxable);
          const sim = this.simulateMortgageDeduction({
            mortgageBalanceYen,
            borrowingLimitYen,
            deductionRate,
            totalIncomeYen: employmentIncome,
            incomeTaxBeforeDeduction: newRawIT,
            incomeTaxableIncome: newTaxable,
            residentTaxIncomeLevyBeforeDeduction: adjustedResidentIncomeLevy,
            moveInYear
          });
          return sim.totalDeducted >= baseMortgageSim.totalDeducted;
        };

        if (!checkNoMortgageLoss(baseFurusatoLimit)) {
          let lo = 2000;
          let hi = baseFurusatoLimit;
          while (hi - lo >= 100) {
            const mid = Math.floor((lo + hi) / 200) * 100;
            if (mid <= lo) break;
            if (checkNoMortgageLoss(mid)) {
              lo = mid;
            } else {
              hi = mid;
            }
          }
          safeFurusatoLimitShinkoku = lo;
        }
      }

      // 12. 最终实缴税金 (同步计算 One-Stop 与 確定申告 两种方式的真实故乡税减免额，防止超额虚高)
      const isOneStop = input.preferredMethod === 'onestop';
      const activeMortgage = isOneStop ? {
        incomeTaxDeducted: onestopIncomeTaxDeducted,
        residentTaxDeducted: onestopResidentTaxMortgageDeducted,
        totalDeducted: onestopTotalMortgageDeducted,
        wastedDeduction: onestopWastedMortgage,
        residentTaxCap: baseMortgageSim.residentTaxCap
      } : {
        incomeTaxDeducted: shinkokuMortgageSim.incomeTaxDeducted,
        residentTaxDeducted: shinkokuMortgageSim.residentTaxDeducted,
        totalDeducted: shinkokuMortgageSim.totalDeducted,
        wastedDeduction: shinkokuMortgageSim.wastedDeduction,
        residentTaxCap: shinkokuMortgageSim.residentTaxCap
      };

      const furusatoSpecialCap = Math.floor(adjustedResidentIncomeLevy * 0.20);
      const furusatoBase = Math.max(0, Math.min(actualDonation, Math.floor(employmentIncome * 0.30)) - 2000);

      // One-Stop 真实减税计算
      const onestopBasicPart = Math.floor(furusatoBase * 0.10);
      const onestopSpecialRate = Math.max(0, 0.90 - incomeTaxBracket.rate * 1.021);
      const onestopSpecialPart = Math.min(Math.floor(furusatoBase * onestopSpecialRate), furusatoSpecialCap);
      const onestopExtraPart = Math.floor(onestopSpecialPart * (incomeTaxBracket.rate * 1.021) / (onestopSpecialRate > 0 ? onestopSpecialRate : 1));
      const onestopFurusatoResidentDed = Math.min(furusatoBase, onestopBasicPart + onestopSpecialPart + onestopExtraPart);
      const onestopFurusatoDeducted = Math.min(onestopFurusatoResidentDed, Math.max(0, adjustedResidentIncomeLevy - onestopResidentTaxMortgageDeducted));

      // 確定申告 真实减税计算 (基本分10% + 特例分受20%上限 + 所得税减免部分)
      const shinkokuRate = this.getIncomeTaxRateAndDeduction(shinkokuNewIncomeTaxable).rate;
      const shinkokuBasicPart = Math.floor(furusatoBase * 0.10);
      const shinkokuSpecialRate = Math.max(0, 0.90 - shinkokuRate * 1.021);
      const shinkokuSpecialPart = Math.min(Math.floor(furusatoBase * shinkokuSpecialRate), furusatoSpecialCap);
      const shinkokuFurusatoResidentPortion = shinkokuBasicPart + shinkokuSpecialPart;
      const shinkokuBaseITBefore = Math.max(0, rawIncomeTax - baseMortgageSim.incomeTaxDeducted);
      const shinkokuBaseITAfter = Math.max(0, shinkokuNewRawIncomeTax - shinkokuMortgageSim.incomeTaxDeducted);
      const shinkokuFurusatoITReduced = Math.max(0, (shinkokuBaseITBefore + Math.floor(shinkokuBaseITBefore * 0.021)) - (shinkokuBaseITAfter + Math.floor(shinkokuBaseITAfter * 0.021)));
      const shinkokuFurusatoRTReduced = Math.min(shinkokuFurusatoResidentPortion, Math.max(0, adjustedResidentIncomeLevy - shinkokuMortgageSim.residentTaxDeducted));
      const shinkokuFurusatoDeducted = shinkokuFurusatoITReduced + shinkokuFurusatoRTReduced;

      let finalNetIncomeTax = 0;
      let finalReconstructionTax = 0;
      let finalResidentTax = 0;

      if (isOneStop) {
        const baseIT = Math.max(0, rawIncomeTax - activeMortgage.incomeTaxDeducted);
        finalReconstructionTax = Math.floor(baseIT * 0.021);
        finalNetIncomeTax = baseIT + finalReconstructionTax;

        const netResidentIncomeLevy = Math.max(
          0,
          adjustedResidentIncomeLevy - activeMortgage.residentTaxDeducted - onestopFurusatoResidentDed
        );
        finalResidentTax = netResidentIncomeLevy + residentPerCapitaLevy;
      } else {
        const baseIT = Math.max(0, shinkokuNewRawIncomeTax - activeMortgage.incomeTaxDeducted);
        finalReconstructionTax = Math.floor(baseIT * 0.021);
        finalNetIncomeTax = baseIT + finalReconstructionTax;

        const netResidentIncomeLevy = Math.max(
          0,
          adjustedResidentIncomeLevy - activeMortgage.residentTaxDeducted - shinkokuFurusatoResidentPortion
        );
        finalResidentTax = netResidentIncomeLevy + residentPerCapitaLevy;
      }

      // 13. 保险控除的精确节税额 (Tax Savings from Life & Earthquake Insurance)
      // 若不申报商业保险控除，税金会增加多少：
      const totalInsuranceITDed = lifeDed.incomeTaxTotal + eqDed.incomeTax;
      const totalInsuranceRTDed = lifeDed.residentTaxTotal + eqDed.residentTax;
      const insuranceIncomeTaxSaved = Math.floor(totalInsuranceITDed * incomeTaxBracket.rate * 1.021);
      const insuranceResidentTaxSaved = Math.floor(totalInsuranceRTDed * residentTaxRate);
      const totalInsuranceTaxSavings = insuranceIncomeTaxSaved + insuranceResidentTaxSaved;

      // 14. 到手收入 (手取り / Take-Home Pay) 的双层计算
      // 层级 A: 法定标准税后到手 (年收 - 社保 - 所得税 - 住民税，包含已享受保险控除减免的税负)
      const baseNetIncomeTax = Math.floor(Math.max(0, rawIncomeTax - baseMortgageSim.incomeTaxDeducted) * 1.021);
      const baseNetResidentTax = Math.max(0, adjustedResidentIncomeLevy - baseMortgageSim.residentTaxDeducted) + residentPerCapitaLevy;
      const standardTakeHomePay = Math.max(0, grossIncome - socialInsurance.total - baseNetIncomeTax - baseNetResidentTax);

      // 层级 B: 扣除商业保险实付保费后的实际净自由现金 (Net Cash after Insurance Premiums)
      const netCashTakeHomePay = Math.max(0, standardTakeHomePay - totalCommercialPremiumsPaid);

      // 若执行故乡税捐款后的手头现金流与真实损益（计入確定申告导致的房贷减税挤压损失及超额部分）
      const actualTakeHomePay = Math.max(0, grossIncome - socialInsurance.total - finalNetIncomeTax - finalResidentTax - actualDonation - totalCommercialPremiumsPaid);
      const estimatedGiftValue = Math.floor(actualDonation * 0.30);
      const totalEconomicBenefit = actualTakeHomePay + estimatedGiftValue;

      const baseTaxWithoutFurusato = baseNetIncomeTax + baseNetResidentTax;
      const actualTaxWithFurusato = finalNetIncomeTax + finalResidentTax;
      const realTaxSavedByFurusato = Math.max(0, baseTaxWithoutFurusato - actualTaxWithFurusato);
      const realSelfBurden = Math.max(0, actualDonation - realTaxSavedByFurusato);
      const realNetProfit = estimatedGiftValue - realSelfBurden;
      // 精确计算確定申告下「零挤压上限 (zeroLossLimit)」与「综合净收益最大化 (optimalDonation)」
      const evalShinkokuDonation = (donationYen) => {
        if (donationYen <= 0) {
          return { donation: 0, realTaxSaved: 0, realSelfBurden: 0, giftVal: 0, netProfit: 0, mortgageLoss: 0 };
        }
        const ded = Math.max(0, donationYen - 2000);
        const newTaxable = Math.max(0, Math.floor((incomeTaxableIncome - ded) / 1000) * 1000);
        const newRawIT = this.calcRawIncomeTax(newTaxable);
        const sim = this.simulateMortgageDeduction({
          mortgageBalanceYen,
          borrowingLimitYen,
          deductionRate,
          totalIncomeYen: employmentIncome,
          incomeTaxBeforeDeduction: newRawIT,
          incomeTaxableIncome: newTaxable,
          residentTaxIncomeLevyBeforeDeduction: adjustedResidentIncomeLevy,
          moveInYear
        });
        const baseIT = Math.max(0, newRawIT - sim.incomeTaxDeducted);
        const netIT = baseIT + Math.floor(baseIT * 0.021);
        const sRate = this.getIncomeTaxRateAndDeduction(newTaxable).rate;
        const fBase = Math.max(0, Math.min(donationYen, Math.floor(employmentIncome * 0.30)) - 2000);
        const basicP = Math.floor(fBase * 0.10);
        const specRate = Math.max(0, 0.90 - sRate * 1.021);
        const specP = Math.min(Math.floor(fBase * specRate), furusatoSpecialCap);
        const netRT = Math.max(0, adjustedResidentIncomeLevy - sim.residentTaxDeducted - (basicP + specP)) + residentPerCapitaLevy;

        const saved = Math.max(0, baseTaxWithoutFurusato - (netIT + netRT));
        const burden = Math.max(0, donationYen - saved);
        const giftVal = Math.floor(donationYen * 0.30);
        return {
          donation: donationYen,
          realTaxSaved: saved,
          realSelfBurden: burden,
          giftVal,
          netProfit: giftVal - burden,
          mortgageLoss: Math.max(0, baseMortgageSim.totalDeducted - sim.totalDeducted)
        };
      };

      const zeroLossLimitShinkoku = safeFurusatoLimitShinkoku > 2000 ? safeFurusatoLimitShinkoku : 0;
      let bestShinkoku = evalShinkokuDonation(0);
      const candidates = [0, zeroLossLimitShinkoku, baseFurusatoLimit];
      const step = baseFurusatoLimit > 100000 ? 2000 : 1000;
      for (let d = 3000; d < baseFurusatoLimit; d += step) {
        candidates.push(d);
      }
      candidates.forEach((d) => {
        if (d < 0 || d > baseFurusatoLimit) return;
        const ev = evalShinkokuDonation(d);
        if (ev.netProfit > bestShinkoku.netProfit) {
          bestShinkoku = ev;
        }
      });

      const furusatoRealImpact = {
        isOneStop,
        donation: actualDonation,
        realTaxSaved: realTaxSavedByFurusato,
        realSelfBurden,
        estimatedGiftValue,
        realNetProfit,
        mortgageLoss: isOneStop ? 0 : mortgageLossFromShinkoku,
        zeroLossLimitShinkoku,
        optimalShinkoku: bestShinkoku
      };

      return {
        region: {
          name: isYokohama ? '神奈川県 横浜市 (含横浜みどり税)' : '神奈川県 (含水源環境保全税超過課税)',
          prefecture: input.regionPrefecture,
          residentTaxRate: '10.025%',
          perCapitaLevy: residentPerCapitaLevy,
          healthRate: '4.96% (+支援金0.115%)'
        },
        grossIncome,
        employmentDeduction,
        employmentIncome,
        socialInsurance,
        basicDed,
        spouseDed,
        dependentDed,
        idecoYen,
        lifeDed,
        eqDed,
        totalCommercialPremiumsPaid,
        totalInsuranceITDed,
        totalInsuranceRTDed,
        insuranceIncomeTaxSaved,
        insuranceResidentTaxSaved,
        totalInsuranceTaxSavings,
        incomeTaxDeductionsTotal,
        residentTaxDeductionsTotal,
        totalHumanDiff,
        incomeTaxableIncome,
        residentTaxableIncome,
        incomeTaxBracket,
        rawIncomeTax,
        rawResidentIncomeLevy,
        adjustmentDeduction,
        adjustedResidentIncomeLevy,
        residentPerCapitaLevy,
        baseFurusatoLimit,
        mortgagePolicy,
        baseMortgageSim,
        plannedFurusatoDonation,
        actualDonation,
        furusatoRealImpact,
        onestop: {
          mortgageDeducted: onestopTotalMortgageDeducted,
          incomeTaxDeducted: onestopIncomeTaxDeducted,
          residentTaxDeducted: onestopResidentTaxMortgageDeducted,
          wastedMortgage: onestopWastedMortgage,
          furusatoDeducted: onestopFurusatoDeducted
        },
        shinkoku: {
          mortgageSim: shinkokuMortgageSim,
          mortgageLossFromShinkoku,
          safeFurusatoLimitShinkoku,
          furusatoDeducted: shinkokuFurusatoDeducted,
          furusatoDeductionFromIncome,
          newIncomeTaxable: shinkokuNewIncomeTaxable,
          newRawIncomeTax: shinkokuNewRawIncomeTax
        },
        activeMortgage,
        finalNetIncomeTax,
        finalReconstructionTax,
        finalResidentTax,
        totalTaxes: finalNetIncomeTax + finalResidentTax,
        standardTakeHomePay,
        netCashTakeHomePay,
        actualTakeHomePay,
        estimatedGiftValue,
        totalEconomicBenefit,
        monthlyTakeHome: Math.floor(standardTakeHomePay / 12),
        monthlyNetCash: Math.floor(netCashTakeHomePay / 12),
        monthlyTakeHome16: Math.floor(standardTakeHomePay / 16)
      };
    }
  };

  window.TaxEngine = TaxEngine;
})(window);
