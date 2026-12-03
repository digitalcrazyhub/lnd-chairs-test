/**
 * Formats INR values using Indian numbering grouping (e.g. ₹1,24,500).
 */
export function formatInr(amount, withDecimals = false) {
    const num = Number(amount) || 0;
    const negative = num < 0;
    const abs = Math.abs(num).toFixed(withDecimals ? 2 : 0);
    const [whole, fraction] = abs.split('.');

    let grouped = whole;
    if (whole.length > 3) {
        const lastThree = whole.slice(-3);
        const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
        grouped = `${rest},${lastThree}`;
    }

    const formatted = withDecimals && fraction !== undefined
        ? `₹${grouped}.${fraction}`
        : `₹${grouped}`;

    return negative ? `-${formatted}` : formatted;
}
