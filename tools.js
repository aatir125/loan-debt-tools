/* Loan & Debt Tools — shared math.
 * Pure functions, no DOM access. UMD export so Node can require() it
 * for tests and the browser can use the global `LoanDebtTools`.
 * Educational only, not financial advice. Rates are user-entered
 * reference values, never live rates.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LoanDebtTools = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function round2(n) { return Math.round(n * 100) / 100; }

  function fmt(n) {
    return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /* Standard amortising-loan payment:
   *   M = P * r(1+r)^n / ((1+r)^n - 1),  r = annual rate / 12.
   * Zero rate => P / n. */
  function monthlyPayment(principal, annualRatePct, months) {
    principal = Number(principal); annualRatePct = Number(annualRatePct); months = Number(months);
    if (!(principal > 0) || !(months > 0)) return 0;
    var r = annualRatePct / 100 / 12;
    if (r === 0) return round2(principal / months);
    var factor = Math.pow(1 + r, months);
    return round2(principal * r * factor / (factor - 1));
  }

  function totalInterest(principal, annualRatePct, months) {
    var m = monthlyPayment(principal, annualRatePct, months);
    return round2(m * months - principal);
  }

  /* Full amortisation schedule: [{month, payment, principal, interest, balance}] */
  function amortizationSchedule(principal, annualRatePct, months) {
    principal = Number(principal); annualRatePct = Number(annualRatePct); months = Number(months);
    var out = [];
    if (!(principal > 0) || !(months > 0)) return out;
    var r = annualRatePct / 100 / 12;
    var payment = monthlyPayment(principal, annualRatePct, months);
    var balance = principal;
    for (var i = 1; i <= months; i++) {
      var interest = round2(balance * r);
      var principalPaid = round2(payment - interest);
      if (i === months) { // final payment clears any rounding remainder
        principalPaid = round2(balance);
        payment = round2(principalPaid + interest);
      }
      balance = round2(balance - principalPaid);
      if (balance < 0) balance = 0;
      out.push({ month: i, payment: payment, principal: principalPaid, interest: interest, balance: balance });
    }
    return out;
  }

  /* Auto loan: sales tax is charged on price minus trade-in (the rule in
   * most US states), then financed amount = price - down - trade-in + tax + fees. */
  function autoLoan(opts) {
    var price = Number(opts.price) || 0;
    var down = Number(opts.down) || 0;
    var tradeIn = Number(opts.tradeIn) || 0;
    var taxPct = Number(opts.taxPct) || 0;
    var fees = Number(opts.fees) || 0;
    var ratePct = Number(opts.ratePct) || 0;
    var months = Number(opts.months) || 0;
    var taxable = Math.max(0, price - tradeIn);
    var tax = round2(taxable * taxPct / 100);
    var financed = round2(Math.max(0, price - down - tradeIn + tax + fees));
    var monthly = monthlyPayment(financed, ratePct, months);
    var interest = round2(monthly * months - financed);
    var totalPaid = round2(monthly * months);
    return {
      taxable: taxable, tax: tax, financed: financed,
      monthly: monthly, totalInterest: interest, totalPaid: totalPaid,
      totalCost: round2(down + tradeIn + totalPaid)
    };
  }

  /* Credit-card payoff simulation. Interest accrues monthly on the balance,
   * the payment covers interest first, the rest reduces principal.
   * If the payment never exceeds one month's interest, the card is never
   * paid off (returns never: true). */
  function cardPayoff(balance, aprPct, payment) {
    balance = Number(balance); aprPct = Number(aprPct); payment = Number(payment);
    if (!(balance > 0) || !(payment > 0)) return { months: 0, totalInterest: 0, totalPaid: 0, never: true };
    var r = aprPct / 100 / 12;
    if (payment <= balance * r) return { months: 0, totalInterest: 0, totalPaid: 0, never: true };
    var bal = balance, months = 0, totalInterest = 0, totalPaid = 0;
    while (bal > 0 && months < 1200) {
      var interest = bal * r;
      var pay = Math.min(payment, bal + interest);
      totalInterest += interest;
      totalPaid += pay;
      bal = bal + interest - pay;
      months++;
      if (bal < 0.005) bal = 0;
    }
    return { months: months, totalInterest: round2(totalInterest), totalPaid: round2(totalPaid), never: bal > 0 };
  }

  /* Debt payoff simulation (snowball or avalanche).
   * debts: [{name, balance, apr, min}] — minimums are paid on every debt
   * each month; the extra amount goes to the first unpaid debt in the
   * priority order (smallest balance = snowball, highest APR = avalanche).
   * Returns payoff order, months to debt-free, total interest, and the
   * month each debt is cleared. */
  function payoffPlan(debts, extraMonthly, strategy) {
    var list = debts.map(function (d, i) {
      return { name: d.name || ('Debt ' + (i + 1)), balance: Number(d.balance) || 0, apr: Number(d.apr) || 0, min: Number(d.min) || 0 };
    }).filter(function (d) { return d.balance > 0; });
    var extra = Math.max(0, Number(extraMonthly) || 0);
    if (!list.length) return { order: [], months: 0, totalInterest: 0, totalPaid: 0 };
    var order;
    if (strategy === 'avalanche') {
      order = list.slice().sort(function (a, b) { return b.apr - a.apr || a.balance - b.balance; });
    } else { // snowball
      order = list.slice().sort(function (a, b) { return a.balance - b.balance || b.apr - a.apr; });
    }
    var state = order.map(function (d) { return { name: d.name, balance: d.balance, apr: d.apr, min: d.min, paidOffMonth: null }; });
    var budget = state.reduce(function (s, d) { return s + d.min; }, 0) + extra;
    var months = 0, totalInterest = 0, totalPaid = 0;
    while (state.some(function (d) { return d.balance > 0; }) && months < 1200) {
      months++;
      var remaining = budget;
      // 1. Interest accrues on every open debt.
      state.forEach(function (d) {
        if (d.balance > 0) {
          var interest = d.balance * d.apr / 100 / 12;
          d.balance += interest;
          totalInterest += interest;
        }
      });
      // 2. Minimum payments on every open debt.
      state.forEach(function (d) {
        if (d.balance > 0 && remaining > 0) {
          var pay = Math.min(d.min, d.balance, remaining);
          d.balance -= pay; totalPaid += pay; remaining -= pay;
          if (d.balance < 0.005) { d.balance = 0; if (d.paidOffMonth === null) d.paidOffMonth = months; }
        }
      });
      // 3. Any leftover (extra + freed-up minimums) goes to the priority debt.
      for (var i = 0; i < state.length && remaining > 0.005; i++) {
        var d = state[i];
        if (d.balance > 0) {
          var pay = Math.min(d.balance, remaining);
          d.balance -= pay; totalPaid += pay; remaining -= pay;
          if (d.balance < 0.005) { d.balance = 0; if (d.paidOffMonth === null) d.paidOffMonth = months; }
        }
      }
    }
    return {
      order: state.map(function (d) { return { name: d.name, paidOffMonth: d.paidOffMonth }; }),
      months: months,
      totalInterest: round2(totalInterest),
      totalPaid: round2(totalPaid)
    };
  }

  /* Student loans.
   * Tiered Standard: treated here as standard amortisation over 10 years
   * (120 months). The real Tiered Standard plan has payments that step up
   * every two years; this page says so and uses the standard schedule as
   * the comparison baseline.
   * RAP (Repayment Assistance Plan): SIMPLIFIED estimate only. Monthly
   * payment = 10% of (annual income - $15,000) / 12, minimum $50/month.
   * Unpaid interest is assumed covered by the RAP interest subsidy, so
   * the balance never grows. Forgiveness is assumed after 30 years.
   * This is NOT an official servicer quote. */
  function studentLoanStandard(balance, ratePct, months) {
    months = months || 120;
    var monthly = monthlyPayment(balance, ratePct, months);
    return { monthly: monthly, totalInterest: totalInterest(balance, ratePct, months), totalPaid: round2(monthly * months), months: months };
  }

  function studentLoanRap(balance, ratePct, annualIncome) {
    balance = Number(balance); ratePct = Number(ratePct); annualIncome = Number(annualIncome) || 0;
    var monthly = Math.max(50, round2(0.10 * Math.max(0, annualIncome - 15000) / 12));
    var r = ratePct / 100 / 12;
    var bal = balance, totalPaid = 0, months = 0;
    while (bal > 0 && months < 360) {
      months++;
      var interest = bal * r;
      var applied = Math.min(monthly, bal + interest);
      totalPaid += applied;
      // RAP covers unpaid interest: balance only falls by the amount paid
      // above that month's interest, and never grows.
      bal = Math.max(0, bal - Math.max(0, applied - interest));
      if (bal < 0.005) bal = 0;
    }
    return {
      monthly: monthly,
      months: months,
      totalPaid: round2(totalPaid),
      remainingBalance: round2(bal),
      forgiven: bal > 0,
      forgivenessYears: 30
    };
  }

  /* Rent vs buy, unrecovered-cost method.
   * Renting cost = rent paid (with annual rent growth).
   * Buying unrecovered cost = mortgage interest + property tax + insurance
   * + maintenance. Principal payments and home appreciation build equity
   * and are recovered when the home is sold, so they are not costs.
   * Returns a yearly series and the first year buying costs less than
   * renting (break-even), or null if it never does within the horizon. */
  function rentVsBuy(opts) {
    var rent = Number(opts.rent) || 0;
    var homePrice = Number(opts.homePrice) || 0;
    var down = Number(opts.down) || 0;
    var ratePct = Number(opts.ratePct) || 0;
    var termYears = Number(opts.termYears) || 30;
    var taxAnnual = Number(opts.taxAnnual) || 0;
    var insAnnual = Number(opts.insAnnual) || 0;
    var maintAnnual = Number(opts.maintAnnual) || 0;
    var years = Number(opts.years) || 10;
    var rentGrowthPct = Number(opts.rentGrowthPct) || 0;
    var appreciationPct = Number(opts.appreciationPct) || 0;
    var loan = Math.max(0, homePrice - down);
    var monthly = monthlyPayment(loan, ratePct, termYears * 12);
    var schedule = amortizationSchedule(loan, ratePct, termYears * 12);
    var rows = [];
    var cumRent = 0, cumBuyUnrecovered = 0, breakEven = null;
    for (var y = 1; y <= years; y++) {
      var yearRent = 0;
      for (var m = 0; m < 12; m++) {
        yearRent += rent * Math.pow(1 + rentGrowthPct / 100, y - 1);
      }
      cumRent += yearRent;
      var yearInterest = 0;
      for (var k = (y - 1) * 12; k < Math.min(y * 12, schedule.length); k++) {
        yearInterest += schedule[k].interest;
      }
      var yearTax = taxAnnual * Math.pow(1 + appreciationPct / 100, y - 1);
      var yearIns = insAnnual * Math.pow(1 + appreciationPct / 100, y - 1);
      var yearMaint = maintAnnual * Math.pow(1 + appreciationPct / 100, y - 1);
      cumBuyUnrecovered += yearInterest + yearTax + yearIns + yearMaint;
      var homeValue = homePrice * Math.pow(1 + appreciationPct / 100, y);
      var remainingBalance = schedule.length ? schedule[Math.min(y * 12, schedule.length) - 1].balance : 0;
      var equity = round2(homeValue - remainingBalance);
      rows.push({
        year: y,
        rentPaid: round2(yearRent),
        cumRent: round2(cumRent),
        buyUnrecovered: round2(yearInterest + yearTax + yearIns + yearMaint),
        cumBuyUnrecovered: round2(cumBuyUnrecovered),
        equity: equity,
        homeValue: round2(homeValue)
      });
      if (breakEven === null && cumBuyUnrecovered < cumRent) breakEven = y;
    }
    return { monthlyMortgage: monthly, loanAmount: loan, downPayment: down, rows: rows, breakEvenYear: breakEven };
  }

  return {
    round2: round2,
    fmt: fmt,
    monthlyPayment: monthlyPayment,
    totalInterest: totalInterest,
    amortizationSchedule: amortizationSchedule,
    autoLoan: autoLoan,
    cardPayoff: cardPayoff,
    payoffPlan: payoffPlan,
    studentLoanStandard: studentLoanStandard,
    studentLoanRap: studentLoanRap,
    rentVsBuy: rentVsBuy
  };
}));
