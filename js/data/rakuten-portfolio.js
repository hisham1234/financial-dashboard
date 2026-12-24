export const RAKUTEN_SYMBOLS = [
    { symbol: 'IAU', name: 'iShares Gold Trust' },
    { symbol: 'SMH', name: 'VanEck Semiconductor ETF' },
    { symbol: 'XLE', name: 'Energy Select Sector SPDR ETF' },
    { symbol: 'ROBO', name: 'ROBO Global Robotics ETF' },
];

export function calculateRakutenHoldings(openingHoldings, data, throughDate = null, fromDate = null) {
    const holdings = new Map();

    openingHoldings.forEach(position => {
        if (position.shares > 0 && position.averageCostUsd > 0 && position.averageCostJpy > 0) {
            holdings.set(position.symbol, {
                symbol: position.symbol,
                shares: position.shares,
                averageCostUsd: position.averageCostUsd,
                averageCostJpy: position.averageCostJpy,
            });
        }
    });

    const trades = Object.keys(data).sort().flatMap(month =>
        (data[month].rakuten?.stockTrades || [])
            .filter(trade => !throughDate || trade.date <= throughDate)
            .filter(trade => !fromDate || trade.date >= fromDate)
            .map(trade => ({ ...trade, month }))
    ).sort((a, b) => a.date.localeCompare(b.date) || Number(a.id || 0) - Number(b.id || 0));

    trades.forEach(trade => {
        const position = holdings.get(trade.symbol) || {
            symbol: trade.symbol,
            shares: 0,
            averageCostUsd: 0,
            averageCostJpy: 0,
        };

        if (trade.type === 'buy') {
            const totalCostUsd = position.shares * position.averageCostUsd +
                trade.shares * trade.priceUsd;
            const totalCostJpy = position.shares * position.averageCostJpy +
                trade.amountJpy;
            position.shares += trade.shares;
            position.averageCostUsd = totalCostUsd / position.shares;
            position.averageCostJpy = totalCostJpy / position.shares;
            holdings.set(trade.symbol, position);
        } else if (trade.type === 'sell') {
            position.shares -= trade.shares;
            if (position.shares <= 0) holdings.delete(trade.symbol);
            else holdings.set(trade.symbol, position);
        }
    });

    return Array.from(holdings.values()).sort((a, b) => a.symbol.localeCompare(b.symbol));
}

export function calculateRakutenPortfolioValue(holdings, snapshot) {
    const fxRate = Number(snapshot?.fx?.rate);
    const hasFxRate = Number.isFinite(fxRate) && fxRate > 0;
    let marketValueUsd = 0;
    let costBasisUsd = 0;
    let costBasisJpy = 0;
    let allQuotesAvailable = holdings.length === 0 || hasFxRate;

    const positions = holdings.map(position => {
        const priceUsd = Number(snapshot?.quotes?.[position.symbol]?.priceUsd);
        const hasQuote = Number.isFinite(priceUsd) && priceUsd > 0;
        if (!hasQuote) allQuotesAvailable = false;

        const valueUsd = hasQuote ? priceUsd * position.shares : null;
        const positionCostUsd = position.averageCostUsd * position.shares;
        const positionCostJpy = position.averageCostJpy * position.shares;
        if (valueUsd !== null) marketValueUsd += valueUsd;
        costBasisUsd += positionCostUsd;
        costBasisJpy += positionCostJpy;

        return {
            ...position,
            priceUsd: hasQuote ? priceUsd : null,
            valueUsd,
            valueJpy: valueUsd !== null && hasFxRate ? valueUsd * fxRate : null,
            profitLossUsd: valueUsd !== null ? valueUsd - positionCostUsd : null,
            profitLossJpy: valueUsd !== null && hasFxRate
                ? valueUsd * fxRate - positionCostJpy
                : null,
        };
    });

    return {
        positions,
        fxRate: hasFxRate ? fxRate : null,
        marketValueUsd: holdings.length === 0 || allQuotesAvailable ? marketValueUsd : null,
        marketValueJpy: holdings.length === 0 ? 0 : allQuotesAvailable ? marketValueUsd * fxRate : null,
        costBasisUsd,
        costBasisJpy,
        profitLossUsd: holdings.length === 0 || allQuotesAvailable ? marketValueUsd - costBasisUsd : null,
        profitLossJpy: holdings.length === 0 ? 0
            : allQuotesAvailable ? marketValueUsd * fxRate - costBasisJpy : null,
        allQuotesAvailable,
    };
}
