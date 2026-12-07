import React, { useEffect, useState } from "react";
import { AlertTriangle, Minus, Plus, Search, ShoppingBasket, Trash2 } from "lucide-react";
import {
  ErrorBanner,
  formatCurrency,
  InfoCallout,
  KpiCard,
  LoadingSpinner,
  PageHeader,
} from "../components/CommonUI";
import {
  calculateOutletMrpBasket,
  extractApiError,
  fetchMrpProducts,
} from "../services/api";

export default function ProductMrpBasket() {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [catalog, setCatalog] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedSkuDetail, setSelectedSkuDetail] = useState(null);
  const [basket, setBasket] = useState([]);
  const [basketResult, setBasketResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState("");

  async function loadProducts(s, c) {
    setLoading(true);
    setError("");
    try {
      const res = await fetchMrpProducts({ search: s, category: c, limit: 60, offset: 0 });
      setCatalog(res.items || []);
      if (res.categories?.length) setCategories(res.categories);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      loadProducts(search, categoryFilter);
    }, 200);
    return () => clearTimeout(t);
  }, [search, categoryFilter]);

  function addToBasket(item) {
    setBasketResult(null);
    setBasket((prev) => {
      const idx = prev.findIndex((b) => b.sku_code === item.sku_code);
      if (idx >= 0) {
        return prev.map((b, i) => (i === idx ? { ...b, quantity: b.quantity + 1 } : b));
      }
      return [
        ...prev,
        {
          sku_code: item.sku_code,
          category: item.category,
          avg_mrp: item.avg_mrp,
          outlets_stocked_count: item.outlets_stocked_count,
          quantity: 1,
        },
      ];
    });
  }

  function updateQty(idx, qty) {
    setBasketResult(null);
    if (qty <= 0) {
      setBasket((prev) => prev.filter((_, i) => i !== idx));
      return;
    }
    setBasket((prev) => prev.map((b, i) => (i === idx ? { ...b, quantity: qty } : b)));
  }

  async function handleCalculateBasket() {
    if (basket.length === 0) return;
    setCalculating(true);
    setError("");
    try {
      const res = await calculateOutletMrpBasket(
        basket.map((b) => ({ sku_code: b.sku_code, quantity: b.quantity }))
      );
      setBasketResult(res);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setCalculating(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product MRP and Basket Analysis"
        subtitle="Search Big Mart Item_Identifiers, inspect recorded Item_MRP across outlets, and estimate MRP basket costs"
      />

      <InfoCallout>
        <strong>MRP-Based Estimates Only:</strong> All values shown are based on recorded{" "}
        <code>Item_MRP</code> (Maximum Retail Price), NOT verified selling prices. This page never describes MRP differences as verified customer savings, discounts, live inventory availability, or cheaper real-world prices. Outlets without recorded entries for any selected SKU are marked incomplete and excluded from complete-basket comparisons.
      </InfoCallout>

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: SKU Search & Cross-Outlet MRP Inspector */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold">Search Big Mart Products (Item_Identifier)</h3>
            {(search || categoryFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("");
                }}
                className="text-xs font-semibold text-navy-700 hover:underline dark:text-blue-400"
              >
                Clear Search
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Item_Identifier (e.g. FDA15)..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <LoadingSpinner label="Searching Item_Identifiers..." />
          ) : catalog.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No Item_Identifiers matched your search or category filter.
            </div>
          ) : (
            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {catalog.map((item) => (
                <div key={item.sku_code} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedSkuDetail(item)}
                      className="text-left text-sm font-bold text-navy-700 hover:underline dark:text-blue-300"
                    >
                      {item.sku_code}
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.category} · Avg MRP: {formatCurrency(item.avg_mrp)} ({item.min_mrp === item.max_mrp ? "Consistent MRP" : `${formatCurrency(item.min_mrp)}–${formatCurrency(item.max_mrp)}`}) · Recorded SKU coverage: {item.outlets_stocked_count}/10 outlets
                    </p>
                  </div>
                  <button
                    onClick={() => addToBasket(item)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-navy-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Selected SKU Outlet-by-Outlet MRP Table */}
          {selectedSkuDetail && (
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-xs font-bold">
                  Recorded MRP Across Outlets for {selectedSkuDetail.sku_code}
                </h4>
                <button
                  onClick={() => setSelectedSkuDetail(null)}
                  className="text-[11px] text-slate-500 hover:underline"
                >
                  Close
                </button>
              </div>
              <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
                <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-700">
                  <thead className="bg-slate-50 dark:bg-slate-800">
                    <tr>
                      <th className="px-3 py-1.5 text-left">Outlet</th>
                      <th className="px-3 py-1.5 text-left">Type / Tier</th>
                      <th className="px-3 py-1.5 text-right">Recorded MRP</th>
                      <th className="px-3 py-1.5 text-right">Recorded Sales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {selectedSkuDetail.outlet_records.map((r) => (
                      <tr key={r.outlet_code}>
                        <td className="px-3 py-1.5 font-semibold">{r.outlet_code}</td>
                        <td className="px-3 py-1.5">{r.outlet_type} ({r.location_type})</td>
                        <td className="px-3 py-1.5 text-right">{formatCurrency(r.mrp)}</td>
                        <td className="px-3 py-1.5 text-right">{formatCurrency(r.total_sales)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right: MRP Basket Builder & Outlet Completeness Evaluator */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <ShoppingBasket className="h-5 w-5 text-navy-700 dark:text-blue-400" />
              MRP Basket ({basket.length} SKUs)
            </h3>
            <div className="flex items-center gap-2">
              {basket.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBasket([]);
                    setBasketResult(null);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Clear Basket
                </button>
              )}
              <button
                onClick={handleCalculateBasket}
                disabled={basket.length === 0 || calculating}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {calculating ? "Calculating..." : "Estimate Outlet Basket MRP"}
              </button>
            </div>
          </div>

          {basket.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
              Select Item_Identifiers from the list to estimate MRP basket totals across Big Mart outlets.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {basket.map((item, idx) => (
                <div key={item.sku_code} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-sm font-bold">{item.sku_code}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.category} · Avg MRP {formatCurrency(item.avg_mrp)} · Recorded in {item.outlets_stocked_count}/10 outlets
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateQty(idx, item.quantity - 1)}
                      className="rounded border border-slate-300 p-1 dark:border-slate-700"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => updateQty(idx, Math.max(1, Number(e.target.value) || 1))}
                      className="w-12 rounded border border-slate-300 px-1.5 py-1 text-center text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      onClick={() => updateQty(idx, item.quantity + 1)}
                      className="rounded border border-slate-300 p-1 dark:border-slate-700"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => updateQty(idx, 0)}
                      className="rounded p-1 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {basketResult && (
            <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <KpiCard
                  title="Complete-Basket Outlets"
                  value={`${basketResult.complete_outlets_count} / 10`}
                  subtitle={`${basketResult.incomplete_outlets_count} incomplete outlet(s)`}
                  tone={basketResult.complete_outlets_count > 0 ? "green" : "amber"}
                />
                <KpiCard
                  title="Lowest Complete MRP Estimate"
                  value={
                    basketResult.lowest_complete_mrp_outlet
                      ? formatCurrency(basketResult.lowest_complete_mrp_outlet.estimated_mrp_total)
                      : "Incomplete"
                  }
                  subtitle={
                    basketResult.lowest_complete_mrp_outlet
                      ? `Outlet ${basketResult.lowest_complete_mrp_outlet.outlet_code} (MRP estimate only)`
                      : "No single outlet has recorded MRP entries for all selected SKUs"
                  }
                  tone={basketResult.lowest_complete_mrp_outlet ? "navy" : "amber"}
                />
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-bold">{basketResult.message}</p>
                  <p className="mt-1 opacity-90">{basketResult.disclaimer}</p>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
                <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-700">
                  <thead className="bg-navy-900 text-white">
                    <tr>
                      <th className="px-3 py-2 text-left">Outlet</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-right">Matched</th>
                      <th className="px-3 py-2 text-right">Estimated MRP Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(basketResult.outlet_results || []).map((o) => (
                      <tr key={o.outlet_code}>
                        <td className="px-3 py-2 font-bold">{o.outlet_code}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              o.is_complete_basket
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
                            }`}
                          >
                            {o.comparison_status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {o.matched_items_count}/{basketResult.requested_skus_count}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {o.is_complete_basket
                            ? formatCurrency(o.estimated_mrp_basket_total)
                            : `Incomplete (Subset: ${formatCurrency(o.matched_subset_mrp_total)})`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
