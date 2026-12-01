# Loan & Debt Tools

Free loan and debt calculators for US users. Static HTML/CSS/JS only — no backend, no database, no paid APIs, no tracking. Everything runs in the visitor's browser; nothing typed into a calculator is sent anywhere.

Live at: https://aatir125.github.io/loan-debt-tools/

## Tools

| Page | What it does |
|---|---|
| `auto-loan-calculator.html` | Vehicle price, down payment, trade-in, sales tax and fees — monthly payment, total interest and total cost |
| `personal-loan-calculator.html` | Monthly payment plus a full amortisation schedule (month, payment, principal, interest, balance) |
| `credit-card-payoff-calculator.html` | Minimum payment vs fixed monthly payment — months to pay off and total interest for each; warns when a payment never clears the balance |
| `debt-snowball-avalanche.html` | Enter multiple debts (balance, APR, minimum) and compare snowball vs avalanche: payoff order, total interest, debt-free date |
| `student-loan-calculator.html` | 2026–27 federal rates (6.52% undergraduate, 8.07% graduate, 9.07% PLUS) — Tiered Standard vs RAP income-driven plan |
| `rent-vs-buy-calculator.html` | Monthly rent vs mortgage, taxes, insurance and maintenance — break-even year and cumulative-cost comparison |

Every tool page includes a how-it-works/formula section, a worked example with real numbers, and a short FAQ. Every page carries the disclaimer **"Educational only, not financial advice."** Rates are reference values or user-entered — never presented as live rates.

## How the maths works

All loan payments use the standard amortising-loan formula:

```
M = P * r(1+r)^n / ((1+r)^n - 1)
```

Shared logic lives in `tools.js` (UMD export, so Node can `require()` it for tests). Key functions: `monthlyPayment`, `amortizationSchedule`, `autoLoan`, `cardPayoff`, `payoffPlan`, `studentLoanStandard`, `studentLoanRap`, `rentVsBuy`.

## Figures and sources

- 2026–27 federal student loan rates: 6.52% undergraduate, 8.07% graduate, 9.07% PLUS — Federal Student Aid / US Department of Education, for loans first disbursed 1 July 2026 – 30 June 2027. The RAP figures on the student loan page are a clearly labelled simplified estimate, not an official servicer quote.
- Tiered Standard is shown as a standard 10-year amortisation baseline; the real plan steps payments up every two years, and the page says so.
- The rent-vs-buy page uses the unrecovered-cost method (interest + tax + insurance + maintenance as costs; principal and appreciation as equity) and states what it leaves out (closing costs, investment return on the down payment, tax deductions).

## Tests

`test.js` is a Node test file (not shipped in the published ZIP). Run it with:

```
node test.js
```

It checks 37 cases, including $10,000 at 5% for 12 months → $856.07/month and $25,000 at 6% for 60 months → $483.32/month.

## Deploy to GitHub Pages

1. Create a GitHub repo named `loan-debt-tools`.
2. Push the contents of this folder to the repo's `main` branch.
3. In the repo: Settings → Pages → Source: Deploy from a branch → Branch: `main`, Folder: `/ (root)`.
4. The site will be live at `https://aatir125.github.io/loan-debt-tools/` within a few minutes.
