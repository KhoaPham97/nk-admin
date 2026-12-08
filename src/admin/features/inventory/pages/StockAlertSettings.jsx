import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Divider,
  Grid, Stack, Switch, TextField, Typography,
} from "@mui/material";
import { Refresh, Save, NotificationsActive, WarningAmber } from "@mui/icons-material";
import apiClient from "../../../../services/apiClient";
import { API_ENDPOINTS } from "../../../../api";

const typeNames = { 1: "Xe đạp", 2: "Xe điện", 3: "Xe ba gác" };
const getRows = (products) => products.flatMap((product) => {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (!variants.length) return [{
    key: `${product._id}::PRODUCT`, productId: product._id, variantCode: "PRODUCT",
    title: product.title || "Chưa đặt tên", productCode: product.code || "",
    type: product.type, variantName: "Tồn kho tổng", qty: Number(product.qty || 0),
    reserved: Number(product.reservedQty || 0),
  }];
  return variants.map((variant) => {
    const variantCode = String(variant.variantCode || variant.sku || variant.name || "PRODUCT");
    return {
      key: `${product._id}::${variantCode}`, productId: product._id, variantCode,
      title: product.title || "Chưa đặt tên", productCode: product.code || "",
      type: product.type, variantName: variant.name || variantCode,
      qty: Number(variant.qty || 0), reserved: Number(variant.reservedQty || 0),
    };
  });
});

export default function StockAlertSettings() {
  const [rows, setRows] = useState([]);
  const [configs, setConfigs] = useState({});
  const [events, setEvents] = useState([]);
  const [zalo, setZalo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({});
  const [error, setError] = useState("");
  const [preview, setPreview] = useState([]);
  const [filter, setFilter] = useState("all");
  const [testingZalo, setTestingZalo] = useState(false);
  const [testResult, setTestResult] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [overview, allProducts] = await Promise.all([
        apiClient.get("/stock-alerts"),
        (async () => {
          const all = [];
          for (let page = 1; page <= 200; page += 1) {
            const response = await apiClient.get(API_ENDPOINTS.PRODUCTS, { params: { type: "all", page, limit: 100 } });
            const data = response?.data?.data ?? response?.data;
            const batch = Array.isArray(data) ? data : Array.isArray(data?.products) ? data.products : [];
            all.push(...batch);
            const pagination = data?.pagination;
            if (!batch.length || (pagination?.totalPages && page >= Number(pagination.totalPages)) || pagination?.hasMore === false || (!pagination && batch.length < 100)) break;
          }
          return all;
        })(),
      ]);
      const payload = overview?.data?.data || {};
      const configMap = {};
      (payload.configs || []).forEach((config) => { configMap[`${config.productId}::${config.variantCode}`] = config; });
      setConfigs(configMap);
      setEvents(payload.events || []);
      setZalo(payload.zalo || null);
      setRows(getRows([...new Map(allProducts.map((p) => [String(p._id), p])).values()]));
    } catch (e) {
      setError(e?.response?.data?.message || "Không thể tải cấu hình cảnh báo tồn kho.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const visibleRows = useMemo(() => rows.filter((row) => {
    const config = configs[row.key];
    if (filter === "configured") return Boolean(config);
    if (filter === "low") return row.qty - row.reserved <= Number(config?.threshold ?? 50);
    return true;
  }), [rows, configs, filter]);

  const updateConfig = (key, patch) => setConfigs((current) => ({
    ...current,
    [key]: { ...(current[key] || {}), ...patch },
  }));

  const save = async (row) => {
    const config = configs[row.key] || {};
    const threshold = Number(config.threshold ?? 50);
    if (!Number.isInteger(threshold) || threshold < 0) {
      setError(`Vui lòng nhập ngưỡng là số nguyên không âm cho ${row.title}.`);
      return;
    }
    setSaving((current) => ({ ...current, [row.key]: true }));
    setError("");
    try {
      const response = await apiClient.put("/stock-alerts/config", {
        productId: row.productId, variantCode: row.variantCode,
        threshold, enabled: config.enabled !== false,
      });
      const saved = response?.data?.data;
      if (saved) updateConfig(row.key, saved);
    } catch (e) {
      setError(e?.response?.data?.message || "Không thể lưu ngưỡng cảnh báo.");
    } finally { setSaving((current) => ({ ...current, [row.key]: false })); }
  };

  const runPreview = async () => {
    try {
      const response = await apiClient.get("/stock-alerts/preview");
      setPreview(response?.data?.data || []);
    } catch (e) { setError(e?.response?.data?.message || "Không thể kiểm tra tồn kho."); }
  };

  const testZalo = async () => {
    setTestingZalo(true); setTestResult(""); setError("");
    try {
      const response = await apiClient.post("/stock-alerts/test-zalo");
      setTestResult(response?.data?.message || "Đã gửi tin nhắn thử tới nhóm Zalo.");
    } catch (e) {
      setError(e?.response?.data?.message || "Gửi tin thử thất bại. Kiểm tra cấu hình Zalo OA trên backend.");
    } finally { setTestingZalo(false); }
  };

  return (
    <Box sx={{ maxWidth: 1500, mx: "auto", pb: 5 }}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={850}>Cảnh báo tồn kho thấp</Typography>
          <Typography color="text.secondary" variant="body2">Mặc định báo khi tồn khả dụng còn từ 50 trở xuống; có thể chỉnh ngưỡng riêng cho từng sản phẩm hoặc biến thể.</Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<WarningAmber />} onClick={runPreview}>Kiểm tra ngay</Button>
          <Button variant="outlined" startIcon={<NotificationsActive />} onClick={testZalo} disabled={testingZalo || !zalo?.configured}>{testingZalo ? "Đang gửi..." : "Gửi tin Zalo thử"}</Button>
          <Button variant="contained" startIcon={<Refresh />} onClick={load} disabled={loading}>Làm mới</Button>
        </Stack>
      </Stack>

      {zalo && !zalo.configured && <Alert severity="warning" sx={{ mb: 2 }}>
        <strong>Zalo chưa sẵn sàng:</strong> Cần tạo Zalo OA, bật Nhóm chat GMF, cấp quyền gửi tin nhóm cho ứng dụng và khai báo ZALO_OA_ACCESS_TOKEN cùng ZALO_GROUP_ID trên backend. Khi chưa đủ cấu hình, cảnh báo sẽ được lưu ở trạng thái chờ, không giả lập đã gửi.
      </Alert>}
      {zalo?.configured && <Alert severity="success" sx={{ mb: 2 }}>Đã khai báo token OA và ID nhóm GMF trên backend. Hệ thống sẽ gửi cảnh báo khi tồn khả dụng chạm ngưỡng.</Alert>}\n      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {testResult && <Alert severity="success" sx={{ mb: 2 }}>{testResult}</Alert>}

      <Grid container spacing={1.5} sx={{ mb: 2 }}>
        <Grid item xs={12} md={4}>
          <Card variant="outlined"><CardContent>
            <Typography color="text.secondary" variant="body2">Sản phẩm / biến thể</Typography>
            <Typography variant="h4" fontWeight={800}>{rows.length.toLocaleString("vi-VN")}</Typography>
          </CardContent></Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card variant="outlined"><CardContent>
            <Typography color="text.secondary" variant="body2">Đã cấu hình ngưỡng</Typography>
            <Typography variant="h4" fontWeight={800}>{Object.keys(configs).length.toLocaleString("vi-VN")}</Typography>
          </CardContent></Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card variant="outlined"><CardContent>
            <Typography color="text.secondary" variant="body2">Cảnh báo chờ kết nối Zalo</Typography>
            <Typography variant="h4" fontWeight={800}>{events.filter((event) => event.deliveryStatus === "pending_setup").length.toLocaleString("vi-VN")}</Typography>
          </CardContent></Card>
        </Grid>
      </Grid>

      <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap">
        <Chip label="Tất cả" color={filter === "all" ? "primary" : "default"} onClick={() => setFilter("all")} />
        <Chip label="Đã cấu hình" color={filter === "configured" ? "primary" : "default"} onClick={() => setFilter("configured")} />
        <Chip label="Đang dưới ngưỡng" color={filter === "low" ? "warning" : "default"} onClick={() => setFilter("low")} />
      </Stack>

      {loading ? <Box sx={{ py: 8, textAlign: "center" }}><CircularProgress /><Typography mt={2}>Đang tải sản phẩm và cấu hình...</Typography></Box> : (
        <Stack spacing={1.2}>
          {visibleRows.map((row) => {
            const config = configs[row.key] || {};
            const available = Math.max(0, row.qty - row.reserved);
            const effectiveThreshold = Number(config.threshold ?? 50);
            const isLow = available <= effectiveThreshold;
            return <Card key={row.key} variant="outlined" sx={{ borderColor: isLow ? "warning.main" : "divider" }}>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: 2 } }}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography fontWeight={750}>{row.title}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {typeNames[String(row.type)] || "Khác"} · {row.productCode || "Chưa có mã"} · {row.variantName}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 0.8 }} flexWrap="wrap">
                      <Chip size="small" label={`Tồn: ${row.qty}`} />
                      <Chip size="small" label={`Đang giữ: ${row.reserved}`} />
                      <Chip size="small" color={isLow ? "warning" : "default"} label={`Khả dụng: ${available}`} />
                    </Stack>
                  </Box>
                  <TextField size="small" type="number" label="Báo khi còn ≤" value={config.threshold ?? 50} onChange={(e) => updateConfig(row.key, { threshold: e.target.value })} inputProps={{ min: 0, step: 1 }} sx={{ width: { xs: "100%", sm: 135 } }} />
                  <Stack direction="row" alignItems="center" spacing={0.5}>
                    <Typography variant="caption" color="text.secondary">Bật</Typography>
                    <Switch checked={config.enabled !== false} onChange={(e) => updateConfig(row.key, { enabled: e.target.checked })} />
                  </Stack>
                  <Button variant="contained" size="small" startIcon={<Save />} onClick={() => save(row)} disabled={Boolean(saving[row.key])}>
                    {saving[row.key] ? "Đang lưu" : "Lưu"}
                  </Button>
                </Stack>
              </CardContent>
            </Card>;
          })}
          {!visibleRows.length && <Alert severity="info">Không có dòng sản phẩm phù hợp bộ lọc.</Alert>}
        </Stack>
      )}

      {preview.length > 0 && <Box sx={{ mt: 3 }}>
        <Divider sx={{ mb: 2 }} />
        <Typography variant="h6" fontWeight={800} sx={{ mb: 1 }}>Kết quả kiểm tra hiện tại</Typography>
        {preview.map((item, index) => <Alert key={`${item.productId}-${item.variantCode}-${index}`} severity={item.status === "low" ? "warning" : "success"} sx={{ mb: 1 }}>
          {item.title} · {item.variantName || "Tổng kho"}: còn khả dụng {item.availableQty}, ngưỡng {item.threshold}
        </Alert>)}
      </Box>}

      <Box sx={{ mt: 3 }}>
        <Divider sx={{ mb: 2 }} />
        <Typography variant="h6" fontWeight={800} sx={{ mb: 1 }}><NotificationsActive sx={{ verticalAlign: "middle", mr: 1 }} />Lịch sử cảnh báo gần đây</Typography>
        {events.length ? events.slice(0, 30).map((event) => <Alert key={event._id} severity="warning" sx={{ mb: 1 }}>
          <strong>{event.productTitle}</strong> · {event.variantName || "Tổng kho"} · Khả dụng {event.availableQty} / ngưỡng {event.threshold}
          <Typography variant="caption" display="block">{new Date(event.createdAt).toLocaleString("vi-VN")} · {event.deliveryStatus === "pending_setup" ? "Chờ cấu hình Zalo" : event.deliveryStatus}</Typography>
        </Alert>) : <Typography color="text.secondary" variant="body2">Chưa có cảnh báo nào.</Typography>}
      </Box>
    </Box>
  );
}
