// 第2・第4火曜日か
function isSaleDay(d) {
  const nth = Math.ceil(d.getDate() / 7);
  return d.getDay() === 2 && (nth === 2 || nth === 4);
}
// 端数はすべて支払いが多くなる側に丸める(チャージ不足を避けるため)
// items: {p:値札, q:個数, tax:0(税込)|8|10(税抜), ex:割引対象外}
function estimate(items, { coupons, cr, sr, balance }) {
  const rows = items.map(x => ({ unit: Math.ceil(x.p * (100 + x.tax) / 100), c: 0, s: 0 }));
  const units = items.flatMap((x, i) => x.ex ? [] : Array(x.q).fill(i))
    .sort((a, b) => rows[b].unit - rows[a].unit);
  let off = 0;
  units.forEach((i, n) => {
    const useCoupon = n < coupons && cr > sr;
    const rate = useCoupon ? cr : sr;
    if (!rate) return;
    rows[i][useCoupon ? 'c' : 's']++;
    off += Math.floor(rows[i].unit * rate / 100);
  });
  const gross = items.reduce((t, x, i) => t + rows[i].unit * x.q, 0);
  const total = gross - off;
  const charge = Math.max(0, Math.ceil((total - balance) / 1000) * 1000);
  return { rows, gross, off, total, charge, left: balance + charge - total };
}
if (typeof module !== 'undefined') module.exports = { isSaleDay, estimate };
