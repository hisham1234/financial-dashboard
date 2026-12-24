// ============================================================
// data/calculations.js — Pure calculation functions
// All functions take (data, month, customAccounts) as needed.
// No DOM access. No side-effects.
// ============================================================

export function calculateMizuhoBalance(data, month) {
    const m = data[month]?.mizuho;
    if (!m) return 0;

    let income = (m.salary || 0) + (m.prevBal || 0);
    m.additionalIncome?.forEach(inc => income += inc.amount);

    let expenses = 0;
    for (const cat in m.fixedExp) {
        m.fixedExp[cat].actual?.forEach(e => expenses += e.amount);
    }
    m.extras?.forEach(e => expenses += e.amount);

    let transfersOut = 0, transfersIn = 0;
    m.transfers?.forEach(t => {
        if (t.type === 'out') transfersOut += t.amount;
        else transfersIn += t.amount;
    });

    return income - expenses - transfersOut + transfersIn;
}

export function calculateYuchoBalance(data, month) {
    const y = data[month]?.yucho;
    if (!y) return 0;

    let total = 0;
    y.funds.forEach((fund, i) => {
        let bal = fund.balance;
        y.additions?.forEach(a => { if (a.fundIdx === i) bal += a.amount; });
        y.expenses?.forEach(e => { if (e.fundIdx === i) bal -= e.amount; });
        y.transfers?.forEach(t => {
            if (t.fundIdx === i) {
                if (t.type === 'in') bal += t.amount;
                else bal -= t.amount;
            }
        });
        total += bal;
    });

    return total;
}

export function calculateStandardBalance(data, month, account) {
    const acc = data[month]?.[account];
    if (!acc) return 0;

    let balance = acc.balance || 0;
    acc.income?.forEach(i => balance += i.amount);
    acc.expenses?.forEach(e => balance -= e.amount);
    acc.transfers?.forEach(t => {
        if (t.type === 'in') balance += t.amount;
        else balance -= t.amount;
    });
    if (account === 'rakuten') {
        acc.stockTrades?.forEach(trade => {
            balance += trade.type === 'sell' ? trade.amountJpy : -trade.amountJpy;
        });
    }

    return balance;
}

// ── Used for carry-forward / updateDependentMonths ───────────
export function calculateMizuhoBalanceForMonth(data, monthKey) {
    return calculateMizuhoBalance(data, monthKey);
}

export function calculateStandardBalanceForMonth(data, monthKey, account) {
    return calculateStandardBalance(data, monthKey, account);
}

// ── Monthly savings (income minus mizuho expenses) ───────────
export function calculateMonthlySavings(data, month, customAccounts = []) {
    const d = data[month];
    if (!d) return 0;

    let totalIncome = 0;

    // Mizuho income
    if (d.mizuho) {
        totalIncome += d.mizuho.salary || 0;
        d.mizuho.additionalIncome?.forEach(inc => totalIncome += inc.amount);
    }

    // Yucho direct deposits (external)
    d.yucho?.additions?.forEach(a => totalIncome += a.amount);

    // Other account income
    ['slsenfin', 'rakuten', 'medfun'].forEach(acc => {
        d[acc]?.income?.forEach(inc => totalIncome += inc.amount);
    });

    customAccounts.forEach(ca => {
        d[ca.id]?.income?.forEach(inc => totalIncome += inc.amount);
    });

    // Mizuho expenses only
    let mizuhoExpenses = 0;
    if (d.mizuho) {
        for (const cat in d.mizuho.fixedExp) {
            d.mizuho.fixedExp[cat].actual?.forEach(e => mizuhoExpenses += e.amount);
        }
        d.mizuho.extras?.forEach(e => mizuhoExpenses += e.amount);
    }

    return totalIncome - mizuhoExpenses;
}

// ── Annual savings across months of the same year ────────────
export function calculateAnnualSavings(data, currentMonth, customAccounts = []) {
    const year = currentMonth.split('-')[0];
    let total = 0;

    for (const monthKey in data) {
        if (!monthKey.startsWith(year)) continue;
        total += calculateMonthlySavings(data, monthKey, customAccounts);
    }

    return total;
}

// ── Annual expenses (all accounts) ───────────────────────────
export function calculateAnnualExpensesAll(data, currentMonth, customAccounts = []) {
    const year = currentMonth.split('-')[0];
    let total = 0;

    for (const monthKey in data) {
        if (!monthKey.startsWith(year)) continue;
        const d = data[monthKey];
        if (!d) continue;

        if (d.mizuho) {
            for (const cat in d.mizuho.fixedExp) {
                d.mizuho.fixedExp[cat].actual?.forEach(e => total += e.amount);
            }
            d.mizuho.extras?.forEach(e => total += e.amount);
        }

        d.yucho?.expenses?.forEach(e => total += e.amount);

        ['slsenfin', 'rakuten', 'medfun'].forEach(acc => {
            d[acc]?.expenses?.forEach(e => total += e.amount);
        });

        customAccounts.forEach(ca => {
            d[ca.id]?.expenses?.forEach(e => total += e.amount);
        });
    }

    return total;
}

export function calculateFinancialAnalysis(data, startMonth, endMonth, customAccounts = []) {
    const accountNames = {
        mizuho: 'Mizuho',
        yucho: 'Yucho',
        slsenfin: 'SLSenfin',
        rakuten: 'Rakuten',
        medfun: '7-11 Account',
    };
    customAccounts.forEach(account => { accountNames[account.id] = account.name; });

    const accountTotals = Object.fromEntries(
        Object.entries(accountNames).map(([id, name]) => [id, { name, income: 0, expenses: 0 }])
    );
    const categoryTotals = {};
    const monthlyData = [];
    const expenseItems = [];
    let totalIncome = 0;
    let totalExpenses = 0;
    let monthsTracked = 0;

    const addIncome = (accountId, amount) => {
        const value = Number(amount) || 0;
        totalIncome += value;
        accountTotals[accountId].income += value;
    };
    const addExpense = (accountId, category, expense, monthKey, extra = {}) => {
        const value = Number(expense?.amount) || 0;
        totalExpenses += value;
        accountTotals[accountId].expenses += value;
        categoryTotals[category] = (categoryTotals[category] || 0) + value;
        expenseItems.push({
            month: monthKey,
            date: expense.date || monthKey,
            accountId,
            accountName: accountNames[accountId],
            category,
            amount: value,
            subcategory: expense.subcategory || '',
            fundName: expense.fundName || extra.fundName || '',
            desc: expense.desc || '',
            details: expense.details || '',
        });
    };

    let [year, month] = startMonth.split('-').map(Number);
    const end = endMonth.split('-').map(Number);

    while (year < end[0] || (year === end[0] && month <= end[1])) {
        const monthKey = `${year}-${String(month).padStart(2, '0')}`;
        const monthStartIncome = totalIncome;
        const monthStartExpenses = totalExpenses;
        const monthData = data[monthKey];

        if (monthData) {
            monthsTracked++;

            const mizuho = monthData.mizuho;
            if (mizuho) {
                addIncome('mizuho', mizuho.salary);
                mizuho.additionalIncome?.forEach(income => addIncome('mizuho', income.amount));

                for (const [category, details] of Object.entries(mizuho.fixedExp || {})) {
                    details?.actual?.forEach(expense => addExpense('mizuho', category, expense, monthKey));
                }
                mizuho.extras?.forEach(expense => addExpense('mizuho', 'Variable/Extra', expense, monthKey));
            }

            monthData.yucho?.additions?.forEach(income => addIncome('yucho', income.amount));
            monthData.yucho?.expenses?.forEach(expense => {
                const fundName = expense.fundName || monthData.yucho.funds?.[expense.fundIdx]?.name || '';
                addExpense('yucho', 'Uncategorized · Yucho', expense, monthKey, { fundName });
            });

            ['slsenfin', 'rakuten', 'medfun', ...customAccounts.map(account => account.id)].forEach(accountId => {
                const account = monthData[accountId];
                if (!account) return;
                account.income?.forEach(income => addIncome(accountId, income.amount));
                account.expenses?.forEach(expense =>
                    addExpense(accountId, `Uncategorized · ${accountNames[accountId]}`, expense, monthKey));
            });
        }

        const income = totalIncome - monthStartIncome;
        const expenses = totalExpenses - monthStartExpenses;
        monthlyData.push({ month: monthKey, income, expenses, savings: income - expenses, hasData: !!monthData });

        month++;
        if (month > 12) {
            month = 1;
            year++;
        }
    }

    return {
        totalIncome,
        totalExpenses,
        netSavings: totalIncome - totalExpenses,
        savingsRate: totalIncome > 0 ? (totalIncome - totalExpenses) / totalIncome * 100 : 0,
        monthsTracked,
        monthsInRange: monthlyData.length,
        accountTotals,
        categoryTotals,
        monthlyData,
        expenseItems,
    };
}

export function analyzeFinancialCategory(analysis, category) {
    const items = analysis.expenseItems.filter(expense => expense.category === category);
    const total = items.reduce((sum, expense) => sum + expense.amount, 0);

    const groupItems = (getKey, getLabel = getKey) => {
        const groups = new Map();
        items.forEach(item => {
            const key = getKey(item);
            if (!key) return;
            const group = groups.get(key) || { name: getLabel(item), total: 0, count: 0 };
            group.total += item.amount;
            group.count++;
            groups.set(key, group);
        });
        return Array.from(groups.values()).sort((a, b) => b.total - a.total);
    };

    const monthlyTotals = new Map(analysis.monthlyData.map(month => [month.month, 0]));
    items.forEach(item => monthlyTotals.set(item.month, (monthlyTotals.get(item.month) || 0) + item.amount));

    const midpoint = Math.ceil(analysis.monthlyData.length / 2);
    const firstHalf = analysis.monthlyData.slice(0, midpoint);
    const secondHalf = analysis.monthlyData.slice(midpoint);
    const periodTotal = months => months.reduce((sum, month) => sum + (monthlyTotals.get(month.month) || 0), 0);
    const firstHalfTotal = periodTotal(firstHalf);
    const secondHalfTotal = periodTotal(secondHalf);
    const firstHalfMonthsTracked = firstHalf.filter(month => month.hasData).length;
    const secondHalfMonthsTracked = secondHalf.filter(month => month.hasData).length;
    const firstHalfAverage = firstHalfMonthsTracked ? firstHalfTotal / firstHalfMonthsTracked : 0;
    const secondHalfAverage = secondHalfMonthsTracked ? secondHalfTotal / secondHalfMonthsTracked : 0;
    const activeMonths = new Set(items.map(item => item.month)).size;
    const descriptions = groupItems(
        item => item.desc.trim() && item.desc.trim() !== '-' ? item.desc.trim().toLowerCase() : '',
        item => item.desc.trim()
    ).sort((a, b) => b.count - a.count || b.total - a.total);
    const peakMonth = Array.from(monthlyTotals.entries())
        .map(([month, amount]) => ({ month, amount }))
        .sort((a, b) => b.amount - a.amount)[0];

    return {
        category,
        total,
        count: items.length,
        activeMonths,
        averagePerTransaction: items.length ? total / items.length : 0,
        averagePerActiveMonth: activeMonths ? total / activeMonths : 0,
        accountBreakdown: groupItems(item => item.accountId, item => item.accountName),
        locationBreakdown: groupItems(
            item => item.fundName ? `${item.accountId}:${item.fundName}` : item.accountId,
            item => item.fundName ? `${item.accountName} · ${item.fundName}` : item.accountName
        ),
        subcategoryBreakdown: groupItems(item => item.subcategory),
        descriptionBreakdown: descriptions,
        repeatedDescriptions: descriptions.filter(description => description.count >= 2),
        topTransactions: [...items].sort((a, b) => b.amount - a.amount).slice(0, 5),
        peakMonth: peakMonth?.amount > 0 ? peakMonth : null,
        firstHalf: {
            startMonth: firstHalf[0]?.month || '',
            endMonth: firstHalf[firstHalf.length - 1]?.month || '',
            total: firstHalfTotal,
            averagePerMonth: firstHalfAverage,
            monthsTracked: firstHalfMonthsTracked,
        },
        secondHalf: {
            startMonth: secondHalf[0]?.month || '',
            endMonth: secondHalf[secondHalf.length - 1]?.month || '',
            total: secondHalfTotal,
            averagePerMonth: secondHalfAverage,
            monthsTracked: secondHalfMonthsTracked,
        },
        halfPeriodChange: firstHalfMonthsTracked && secondHalfMonthsTracked && firstHalfAverage > 0
            ? (secondHalfAverage - firstHalfAverage) / firstHalfAverage * 100
            : null,
        secondHalfStarted: firstHalfMonthsTracked > 0 && secondHalfMonthsTracked > 0 &&
            firstHalfAverage === 0 && secondHalfAverage > 0,
    };
}

// ── Total expenses for a single month (all accounts) ─────────
export function calculateTotalExpensesAllAccounts(data, month, customAccounts = []) {
    const d = data[month];
    if (!d) return 0;

    let total = 0;

    if (d.mizuho) {
        for (const cat in d.mizuho.fixedExp) {
            d.mizuho.fixedExp[cat].actual?.forEach(e => total += e.amount);
        }
        d.mizuho.extras?.forEach(e => total += e.amount);
    }

    d.yucho?.expenses?.forEach(e => total += e.amount);

    ['slsenfin', 'rakuten', 'medfun'].forEach(acc => {
        d[acc]?.expenses?.forEach(e => total += e.amount);
    });

    customAccounts.forEach(ca => {
        d[ca.id]?.expenses?.forEach(e => total += e.amount);
    });

    return total;
}

// ── Mizuho-only expenses for a month ─────────────────────────
export function calculateMizuhoExpenses(data, month) {
    const m = data[month]?.mizuho;
    if (!m) return 0;

    let total = 0;
    for (const cat in m.fixedExp) {
        m.fixedExp[cat].actual?.forEach(e => total += e.amount);
    }
    m.extras?.forEach(e => total += e.amount);
    return total;
}
