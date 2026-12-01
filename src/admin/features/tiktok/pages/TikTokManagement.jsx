import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, BarChart3, Link2, Package, RefreshCw, ShoppingCart, Store, Truck, Unplug } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { tiktokApi } from "../services/tiktokApi";
import "../styles/tiktok-management.css";

const money = (value) => Number(value || 0).toLocaleString("vi-VN") + " ₫";
const getError = (error) => error?.message || "Không thể tải dữ liệu TikTok Shop.";

export default function TikTokManagement() {
  const [shops, setShops] = useState([]);
  const [shopId, setShopId] = useState("");
  const [tab, setTab] = useState("overview");
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [returns, setReturns] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [internalProducts, setInternalProducts] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mapping, setMapping] = useState({ productId: "", skuId: "", sellerSku: "", internalProductId: "", variantCode: "", warehouseId: "", quantityMultiplier: 1, allowStockSync: false });

  const selectedShop = shops.find((shop) => String(shop.shopId) === String(shopId));

  const loadShops = useCallback(async () => {
    const result = await tiktokApi.getShops();
    const list = result.shops || [];
    setShops(list);
    if (!list.some((shop) => String(shop.shopId) === String(shopId))) setShopId(list[0]?.shopId || "");
  }, [shopId]);

  const loadData = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const [orderData, productData, returnData, mappingData, statsData] = await Promise.all([
        tiktokApi.getOrders({ shopId, page: 1, limit: 100 }),
        tiktokApi.getProducts({ shopId, page: 1, limit: 100 }),
        tiktokApi.getReturns({ shopId }),
        tiktokApi.getMappings({ shopId }),
        tiktokApi.getAnalytics({ shopId, year: new Date().getFullYear() }),
      ]);
      setOrders(orderData.orders || []);
      setProducts(productData.products || []);
      setReturns(returnData.returns || []);
      setMappings(mappingData.mappings || []);
      setAnalytics(statsData);
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadShops().catch((err) => setError(getError(err)));
    tiktokApi.getInternalProducts().then((data) => setInternalProducts(data.products || [])).catch(() => {});
  }, [loadShops]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tiktok") === "connected") {
      setNotice("Đã kết nối TikTok Shop thành công.");
      params.delete("tiktok");
      window.history.replaceState({}, "", window.location.pathname + (params.toString() ? "?" + params : ""));
      loadShops().catch((err) => setError(getError(err)));
    } else if (params.get("tiktok") === "error") {
      setError(params.get("message") || "Kết nối TikTok Shop không thành công.");
    }
  }, [loadShops]);

  const syncAllPages = async (syncFunction, label) => {
    let pageToken = "";
    let totalSaved = 0;
    let pages = 0;
    do {
      const result = await syncFunction({ shopId, pageToken: pageToken || undefined, pageSize: 100 });
      totalSaved += Number(result.saved || result.fetched || 0);
      pageToken = result.nextPageToken || "";
      pages += 1;
      setNotice(`Đang đồng bộ ${label}: ${totalSaved.toLocaleString("vi-VN")} bản ghi (trang ${pages})…`);
    } while (pageToken && pages < 50);
    return {
      message: pageToken
        ? `Đã đồng bộ ${totalSaved.toLocaleString("vi-VN")} ${label}; còn dữ liệu ở trang tiếp theo, hãy chạy đồng bộ lại.`
        : `Đã đồng bộ ${totalSaved.toLocaleString("vi-VN")} ${label}.`,
    };
  };

  const runAction = async (key, action) => {
    setBusy(key); setError(""); setNotice("");
    try {
      const result = await action();
      setNotice(result?.message || "Đồng bộ hoàn tất.");
      await loadData();
    } catch (err) { setError(getError(err)); }
    finally { setBusy(""); }
  };

  const connect = async () => {
    setBusy("connect"); setError("");
    try {
      const result = await tiktokApi.getAuthUrl();
      window.location.assign(result.authUrl);
    } catch (err) { setError(getError(err)); setBusy(""); }
  };

  const chartData = useMemo(() => (analytics?.monthly || []).map((item) => ({
    month: "T" + item.month, revenue: item.revenue || 0,
  })), [analytics]);

  const selectedProduct = internalProducts.find((item) => String(item._id) === String(mapping.internalProductId));
  const variants = selectedProduct?.variants || [];

  const saveSkuMapping = async (event) => {
    event.preventDefault();
    await runAction("mapping", () => tiktokApi.saveMapping({ ...mapping, shopId }));
    setMapping((current) => ({ ...current, productId: "", skuId: "", sellerSku: "", variantCode: "", warehouseId: "", allowStockSync: false }));
  };

  const tabs = [
    ["overview", "Tổng quan", BarChart3],
    ["orders", "Đơn hàng", ShoppingCart],
    ["products", "Sản phẩm", Package],
    ["returns", "Hàng hoàn", Truck],
    ["mappings", "Ánh xạ SKU & kho", Link2],
  ];

  return (
    <div className="tiktok-page">
      <header className="tiktok-header">
        <div className="tiktok-brand">
          <div className="tiktok-brand-mark">♪</div>
          <div><h1>TIKTOK SHOP</h1><p>NHẬT KHANG BIKE · QUẢN LÝ KÊNH BÁN HÀNG</p></div>
        </div>
        <div className="tiktok-header-actions">
          <button className="tt-button tt-secondary" onClick={() => runAction("refresh", loadShops)} disabled={!!busy}><RefreshCw size={16}/> Làm mới</button>
          <button className="tt-button tt-primary" onClick={connect} disabled={!!busy}><Store size={16}/> Kết nối gian hàng</button>
        </div>
      </header>

      <section className="tiktok-shopbar">
        <label htmlFor="tiktok-shop">Gian hàng đang làm việc</label>
        <select id="tiktok-shop" value={shopId} onChange={(event) => setShopId(event.target.value)}>
          {!shops.length && <option value="">Chưa kết nối gian hàng</option>}
          {shops.map((shop) => <option key={shop.shopId} value={shop.shopId}>{shop.shopName || shop.shopId} · {shop.region || "VN"}</option>)}
        </select>
        {selectedShop && <span className="tt-connected"><i/> Đã kết nối</span>}
        {selectedShop && <button className="tt-text-button" onClick={() => runAction("disconnect", async () => { await tiktokApi.disconnectShop(shopId); await loadShops(); return { message: "Đã ngắt kết nối gian hàng." }; })}><Unplug size={15}/> Ngắt kết nối</button>}
      </section>

      {error && <div className="tt-alert tt-error">{error}</div>}
      {notice && <div className="tt-alert tt-success">{notice}</div>}
      {!shops.length && <div className="tt-empty"><Store size={34}/><h3>Chưa có gian hàng TikTok Shop</h3><p>Kết nối bằng tài khoản chủ shop đã được cấp quyền trong TikTok Shop Partner Center.</p><button className="tt-button tt-primary" onClick={connect} disabled={!!busy}>Kết nối TikTok Shop</button></div>}

      {!!shops.length && <>
        <nav className="tiktok-tabs">{tabs.map(([id, label, Icon]) => <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}><Icon size={17}/>{label}</button>)}</nav>
        {loading && <div className="tt-loading">Đang tải dữ liệu TikTok Shop…</div>}

        {tab === "overview" && <>
          <section className="tt-stats">
            <article><span>Tổng đơn hàng</span><strong>{analytics?.totalOrders || 0}</strong><small>Đơn đã đồng bộ</small></article>
            <article><span>Đơn hoàn tất</span><strong>{analytics?.completedOrders || 0}</strong><small>Trạng thái COMPLETED</small></article>
            <article><span>Đơn đã hủy</span><strong>{analytics?.cancelledOrders || 0}</strong><small>Trạng thái CANCELLED</small></article>
            <article><span>Doanh thu đơn hoàn tất</span><strong>{money(analytics?.revenue)}</strong><small>Chưa gồm đối soát phí sàn</small></article>
          </section>
          <section className="tt-panel"><div className="tt-panel-title"><div><h2>Doanh thu theo tháng</h2><p>Năm {analytics?.year || new Date().getFullYear()} · tính từ đơn COMPLETED đã đồng bộ</p></div><button className="tt-button tt-secondary" onClick={() => runAction("orders", () => syncAllPages(tiktokApi.syncOrders, "đơn hàng"))} disabled={!!busy}><RefreshCw size={15}/> Đồng bộ đơn</button></div>
            <div className="tt-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month"/><YAxis tickFormatter={(value) => new Intl.NumberFormat("vi-VN", { notation: "compact" }).format(value)}/><Tooltip formatter={(value) => money(value)}/><Bar dataKey="revenue" name="Doanh thu" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div>
          </section>
          <section className="tt-sync-actions"><button className="tt-button tt-secondary" onClick={() => runAction("products", () => syncAllPages(tiktokApi.syncProducts, "sản phẩm"))} disabled={!!busy}><Package size={16}/> Đồng bộ sản phẩm</button><button className="tt-button tt-secondary" onClick={() => runAction("returns", () => syncAllPages(tiktokApi.syncReturns, "yêu cầu hoàn"))} disabled={!!busy}><Truck size={16}/> Đồng bộ hàng hoàn</button><button className="tt-button tt-secondary" onClick={() => runAction("stock", () => tiktokApi.syncStock({ shopId }))} disabled={!!busy}><Activity size={16}/> Đồng bộ tồn kho đã ánh xạ</button></section>
        </>}

        {tab === "orders" && <section className="tt-panel"><div className="tt-panel-title"><div><h2>Đơn hàng TikTok Shop</h2><p>{orders.length} đơn trong dữ liệu đã đồng bộ</p></div><button className="tt-button tt-primary" onClick={() => runAction("orders", () => tiktokApi.syncOrders({ shopId }))} disabled={!!busy}><RefreshCw size={15}/> Đồng bộ đơn hàng</button></div>
          <div className="tt-table-wrap"><table><thead><tr><th>Mã đơn</th><th>Ngày tạo</th><th>Khách hàng</th><th>Sản phẩm</th><th>Trạng thái</th><th>Tổng tiền</th></tr></thead><tbody>{orders.map((order) => <tr key={order._id}><td>{order.orderId}</td><td>{order.createTime ? new Date(order.createTime).toLocaleString("vi-VN") : "—"}</td><td>{order.recipientName || "Thông tin bị ẩn"}</td><td>{order.items?.map((item) => item.productName).filter(Boolean).join(", ") || "—"}</td><td><span className="tt-status">{order.status}</span></td><td>{money(order.totalAmount)}</td></tr>)}{!orders.length && <tr><td colSpan="6" className="tt-no-data">Chưa có đơn hàng. Hãy đồng bộ từ TikTok Shop.</td></tr>}</tbody></table></div>
        </section>}

        {tab === "products" && <section className="tt-panel"><div className="tt-panel-title"><div><h2>Sản phẩm TikTok Shop</h2><p>{products.length} sản phẩm trong dữ liệu đã đồng bộ</p></div><button className="tt-button tt-primary" onClick={() => runAction("products", () => tiktokApi.syncProducts({ shopId }))} disabled={!!busy}><RefreshCw size={15}/> Đồng bộ sản phẩm</button></div>
          <div className="tt-table-wrap"><table><thead><tr><th>Sản phẩm</th><th>Mã TikTok</th><th>SKU</th><th>Giá</th><th>Tồn TikTok</th><th>Trạng thái</th></tr></thead><tbody>{products.flatMap((product) => (product.skus?.length ? product.skus : [{}]).map((sku) => <tr key={product.productId + sku.skuId}><td>{product.title}</td><td>{product.productId}</td><td>{sku.sellerSku || sku.skuId || "—"}</td><td>{money(sku.price)}</td><td>{sku.inventory ?? "—"}</td><td><span className="tt-status">{product.status}</span></td></tr>))}{!products.length && <tr><td colSpan="6" className="tt-no-data">Chưa có sản phẩm đã đồng bộ.</td></tr>}</tbody></table></div>
        </section>}

        {tab === "returns" && <section className="tt-panel"><div className="tt-panel-title"><div><h2>Hàng hoàn & hoàn tiền</h2><p>{returns.length} yêu cầu đã đồng bộ</p></div><button className="tt-button tt-primary" onClick={() => runAction("returns", () => tiktokApi.syncReturns({ shopId }))} disabled={!!busy}><RefreshCw size={15}/> Đồng bộ hàng hoàn</button></div>
          <div className="tt-table-wrap"><table><thead><tr><th>Mã yêu cầu</th><th>Mã đơn</th><th>Loại</th><th>Trạng thái</th><th>Ngày cập nhật</th></tr></thead><tbody>{returns.map((item) => <tr key={item.returnId}><td>{item.returnId}</td><td>{item.orderId}</td><td>{item.returnType}</td><td><span className="tt-status">{item.returnStatus}</span></td><td>{item.updatedAt ? new Date(item.updatedAt).toLocaleString("vi-VN") : "—"}</td></tr>)}{!returns.length && <tr><td colSpan="5" className="tt-no-data">Chưa có yêu cầu hoàn đã đồng bộ.</td></tr>}</tbody></table></div>
        </section>}

        {tab === "mappings" && <div className="tt-mapping-layout">
          <section className="tt-panel"><div className="tt-panel-title"><div><h2>Ánh xạ SKU TikTok với kho Nhật Khang</h2><p>Chỉ SKU bật đồng bộ mới được cập nhật tồn kho lên TikTok.</p></div></div>
            <form className="tt-mapping-form" onSubmit={saveSkuMapping}>
              <label>Sản phẩm TikTok<select required value={mapping.productId} onChange={(e) => { const p = products.find((x) => x.productId === e.target.value); setMapping((v) => ({ ...v, productId: e.target.value, skuId: "", sellerSku: "" })); }}><option value="">Chọn sản phẩm</option>{products.map((p) => <option key={p.productId} value={p.productId}>{p.title}</option>)}</select></label>
              <label>SKU TikTok<select required value={mapping.skuId} onChange={(e) => { const sku = products.find((p) => p.productId === mapping.productId)?.skus?.find((x) => x.skuId === e.target.value); setMapping((v) => ({ ...v, skuId: e.target.value, sellerSku: sku?.sellerSku || "" })); }}><option value="">Chọn SKU</option>{(products.find((p) => p.productId === mapping.productId)?.skus || []).map((sku) => <option key={sku.skuId} value={sku.skuId}>{sku.sellerSku || sku.skuName || sku.skuId}</option>)}</select></label>
              <label>Sản phẩm kho<select required value={mapping.internalProductId} onChange={(e) => setMapping((v) => ({ ...v, internalProductId: e.target.value, variantCode: "" }))}><option value="">Chọn sản phẩm kho</option>{internalProducts.map((p) => <option key={p._id} value={p._id}>{p.title}</option>)}</select></label>
              <label>Biến thể kho<select required value={mapping.variantCode} onChange={(e) => setMapping((v) => ({ ...v, variantCode: e.target.value }))}><option value="">Chọn mã NK</option>{variants.map((v) => <option key={v.variantCode} value={v.variantCode}>{v.name} · {v.variantCode}</option>)}</select></label>
              <label>Warehouse ID<input required value={mapping.warehouseId} onChange={(e) => setMapping((v) => ({ ...v, warehouseId: e.target.value }))} placeholder="Lấy từ TikTok Shop warehouse"/></label>
              <label>Hệ số quy đổi<input type="number" min="1" value={mapping.quantityMultiplier} onChange={(e) => setMapping((v) => ({ ...v, quantityMultiplier: Number(e.target.value) }))}/></label>
              <label className="tt-checkbox"><input type="checkbox" checked={mapping.allowStockSync} onChange={(e) => setMapping((v) => ({ ...v, allowStockSync: e.target.checked }))}/> Cho phép đồng bộ tồn kho</label>
              <button className="tt-button tt-primary" type="submit" disabled={!!busy}>Lưu ánh xạ SKU</button>
            </form>
          </section>
          <section className="tt-panel"><h2>SKU đã ánh xạ ({mappings.length})</h2><div className="tt-table-wrap"><table><thead><tr><th>SKU TikTok</th><th>Sản phẩm kho</th><th>Mã NK</th><th>Đồng bộ kho</th></tr></thead><tbody>{mappings.map((m) => <tr key={m._id}><td>{m.sellerSku || m.skuId}</td><td>{m.internalProductId?.title || "—"}</td><td>{m.variantCode}</td><td>{m.allowStockSync ? "Đang bật" : "Tắt"}</td></tr>)}{!mappings.length && <tr><td colSpan="4" className="tt-no-data">Chưa có ánh xạ SKU.</td></tr>}</tbody></table></div><button className="tt-button tt-secondary" onClick={() => runAction("stock", () => tiktokApi.syncStock({ shopId }))} disabled={!!busy}>Đồng bộ tồn kho đã bật</button></section>
        </div>}
      </>}
    </div>
  );
}
