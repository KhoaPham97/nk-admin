import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress,
  MenuItem, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { BarChart3, CalendarDays, Package, RefreshCw, ShoppingCart, TrendingUp } from "lucide-react";
import shopeeApi from "../services/shopeeApi";

const money = (value) => new Intl.NumberFormat("vi-VN", {
  style: "currency", currency: "VND", maximumFractionDigits: 0,
}).format(Number(value || 0));
const number = (value) => new Intl.NumberFormat("vi-VN").format(Number(value || 0));
const localDate = (date) => {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
};
const today = () => localDate(new Date());
const daysAgo = (days) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return localDate(date);
};
const unwrap = (response) => response?.data?.success ? response.data : response;

function StatCard({ title, value, caption, icon: Icon, tint }) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 3, height: "100%" }}>
      <CardContent sx={{ display: "flex", alignItems: "center", gap: 2, p: 2.2, "&:last-child": { pb: 2.2 } }}>
        <Box sx={{ width: 44, height: 44, borderRadius: 2, display: "grid", placeItems: "center", bgcolor: tint }}>
          <Icon size={21} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" color="text.secondary">{title}</Typography>
          <Typography variant="h5" fontWeight={800} sx={{ mt: .4 }}>{value}</Typography>
          <Typography variant="caption" color="text.secondary">{caption}</Typography>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function ShopeeProductAnalytics({ selectedShopId = "", refreshKey = 0 }) {
  const [preset, setPreset] = useState("30");
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(today());
  const [data, setData] = useState({ summary: {}, products: [], daily: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!selectedShopId) {
      setData({ summary: {}, products: [], daily: [] });
      setError("Vui lòng chọn gian hàng Shopee.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await shopeeApi.getProductSalesAnalytics({
        shop_id: selectedShopId, from, to, limit: 100,
      });
      const result = unwrap(response);
      setData({
        summary: result?.summary || {},
        products: Array.isArray(result?.products) ? result.products : [],
        daily: Array.isArray(result?.daily) ? result.daily : [],
      });
    } catch (err) {
      setError(err?.message || "Không tải được thống kê sản phẩm Shopee.");
    } finally {
      setLoading(false);
    }
  }, [selectedShopId, from, to]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const maxRevenue = useMemo(
    () => Math.max(1, ...data.products.map((item) => Number(item.revenue || 0))),
    [data.products],
  );
  const maxDailyRevenue = useMemo(
    () => Math.max(1, ...data.daily.map((item) => Number(item.revenue || 0))),
    [data.daily],
  );

  const applyPreset = (value) => {
    setPreset(value);
    const end = today();
    setTo(end);
    if (value === "today") setFrom(end);
    else if (value === "7") setFrom(daysAgo(6));
    else if (value === "30") setFrom(daysAgo(29));
    else if (value === "month") setFrom(`${end.slice(0, 8)}01`);
  };

  const productList = data.products || [];
  const revenueRank = [...productList].sort((a, b) =>
    Number(b.revenue || 0) - Number(a.revenue || 0)
  );

  return (
    <Stack spacing={2.2}>
      <Stack direction={{ xs: "column", md: "row" }} alignItems={{ xs: "stretch", md: "center" }} justifyContent="space-between" spacing={1}>
        <Box>
          <Typography variant="h6" fontWeight={800}>Hiệu quả bán hàng theo sản phẩm</Typography>
          <Typography variant="body2" color="text.secondary">
            Chỉ tính đơn COMPLETED của gian hàng đang chọn
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={loading ? <CircularProgress size={16} /> : <RefreshCw size={16} />} onClick={load} disabled={loading}>
          Làm mới
        </Button>
      </Stack>

      <Card variant="outlined" sx={{ borderRadius: 3 }}>
        <CardContent>
          <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} alignItems={{ xs: "stretch", md: "center" }}>
            <TextField select size="small" label="Khoảng thời gian" value={preset} onChange={(e) => applyPreset(e.target.value)} sx={{ minWidth: 180 }}>
              <MenuItem value="today">Hôm nay</MenuItem>
              <MenuItem value="7">7 ngày gần nhất</MenuItem>
              <MenuItem value="30">30 ngày gần nhất</MenuItem>
              <MenuItem value="month">Tháng này</MenuItem>
              <MenuItem value="custom">Tùy chọn</MenuItem>
            </TextField>
            <TextField size="small" type="date" label="Từ ngày" value={from} onChange={(e) => { setPreset("custom"); setFrom(e.target.value); }} InputLabelProps={{ shrink: true }} />
            <TextField size="small" type="date" label="Đến ngày" value={to} onChange={(e) => { setPreset("custom"); setTo(e.target.value); }} InputLabelProps={{ shrink: true }} />
            <Button variant="contained" startIcon={<CalendarDays size={16} />} onClick={load} disabled={loading || !from || !to || from > to}>Áp dụng</Button>
          </Stack>
        </CardContent>
      </Card>

      {error && <Alert severity="warning" action={<Button color="inherit" size="small" onClick={load}>Thử lại</Button>}>{error}</Alert>}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" }, gap: 1.5 }}>
        <StatCard title="Doanh thu hàng bán" value={money(data.summary?.revenue)} caption="Trước phí Shopee và vận chuyển" icon={TrendingUp} tint="#e8f7ee" />
        <StatCard title="Số lượng đã bán" value={number(data.summary?.soldQuantity)} caption="Đã trừ số lượng hoàn được ghi nhận" icon={Package} tint="#eaf2ff" />
        <StatCard title="Đơn hoàn thành" value={number(data.summary?.orderCount)} caption="Đơn có trạng thái COMPLETED" icon={ShoppingCart} tint="#fff3e5" />
      </Box>

      <Card variant="outlined" sx={{ borderRadius: 3 }}>
        <CardContent>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
            <BarChart3 size={19} />
            <Typography variant="h6" fontWeight={800}>Doanh thu theo ngày</Typography>
          </Stack>
          {loading ? <Box sx={{ py: 5, textAlign: "center" }}><CircularProgress /></Box> : data.daily.length ? (
            <Stack spacing={1.1}>
              {data.daily.map((day) => (
                <Box key={day.date} sx={{ display: "grid", gridTemplateColumns: { xs: "72px minmax(0,1fr)", sm: "100px minmax(0,1fr) 150px" }, gap: 1, alignItems: "center" }}>
                  <Typography variant="caption" color="text.secondary">{new Date(`${day.date}T12:00:00`).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}</Typography>
                  <Box sx={{ height: 12, borderRadius: 10, bgcolor: "#eef2f6", overflow: "hidden" }}>
                    <Box sx={{ width: `${Math.max(1, Number(day.revenue || 0) / maxDailyRevenue * 100)}%`, height: "100%", borderRadius: 10, bgcolor: "#2563eb" }} />
                  </Box>
                  <Typography variant="caption" fontWeight={700} textAlign="right" sx={{ display: { xs: "none", sm: "block" } }}>{money(day.revenue)}</Typography>
                </Box>
              ))}
            </Stack>
          ) : <Typography color="text.secondary" variant="body2">Chưa có dữ liệu trong khoảng thời gian này.</Typography>}
        </CardContent>
      </Card>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", xl: "1fr 1fr" }, gap: 1.5 }}>
        <Card variant="outlined" sx={{ borderRadius: 3, minWidth: 0 }}>
          <CardContent>
            <Typography variant="h6" fontWeight={800} sx={{ mb: 1 }}>Top sản phẩm bán chạy</Typography>
            <Typography variant="caption" color="text.secondary">Xếp theo số lượng bán giảm dần</Typography>
            <TableContainer sx={{ mt: 1, maxHeight: 520 }}>
              <Table size="small" stickyHeader>
                <TableHead><TableRow><TableCell>#</TableCell><TableCell>Sản phẩm</TableCell><TableCell align="right">Đã bán</TableCell></TableRow></TableHead>
                <TableBody>
                  {productList.map((item, index) => (
                    <TableRow key={`${item.itemId}-qty-${index}`} hover>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell sx={{ minWidth: 170 }}>
                        <Typography variant="body2" fontWeight={700}>{item.itemName || "Sản phẩm Shopee"}</Typography>
                        <Typography variant="caption" color="text.secondary">{item.itemSku || item.itemId || ""}</Typography>
                      </TableCell>
                      <TableCell align="right"><Chip size="small" color={index === 0 ? "success" : "default"} label={number(item.soldQuantity)} /></TableCell>
                    </TableRow>
                  ))}
                  {!productList.length && <TableRow><TableCell colSpan={3} align="center">Chưa có dữ liệu</TableCell></TableRow>}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        <Card variant="outlined" sx={{ borderRadius: 3, minWidth: 0 }}>
          <CardContent>
            <Typography variant="h6" fontWeight={800} sx={{ mb: 1 }}>Top sản phẩm doanh thu</Typography>
            <Typography variant="caption" color="text.secondary">Xếp theo doanh thu hàng bán giảm dần</Typography>
            <TableContainer sx={{ mt: 1, maxHeight: 520 }}>
              <Table size="small" stickyHeader>
                <TableHead><TableRow><TableCell>#</TableCell><TableCell>Sản phẩm</TableCell><TableCell align="right">Doanh thu</TableCell></TableRow></TableHead>
                <TableBody>
                  {revenueRank.map((item, index) => (
                    <TableRow key={`${item.itemId}-rev-${index}`} hover>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell sx={{ minWidth: 170 }}>
                        <Typography variant="body2" fontWeight={700}>{item.itemName || "Sản phẩm Shopee"}</Typography>
                        <Box sx={{ mt: .6, height: 5, borderRadius: 5, bgcolor: "#eef2f6", overflow: "hidden" }}>
                          <Box sx={{ width: `${Math.max(0, Number(item.revenue || 0) / maxRevenue * 100)}%`, height: "100%", bgcolor: "#16a34a" }} />
                        </Box>
                      </TableCell>
                      <TableCell align="right"><Typography variant="body2" fontWeight={700}>{money(item.revenue)}</Typography></TableCell>
                    </TableRow>
                  ))}
                  {!revenueRank.length && <TableRow><TableCell colSpan={3} align="center">Chưa có dữ liệu</TableCell></TableRow>}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      </Box>

      <Typography variant="caption" color="text.secondary">
        Lưu ý: doanh thu ở đây được tính từ giá bán từng mặt hàng trong đơn COMPLETED, đã trừ số lượng hoàn đã được ghi nhận trên đơn; chưa trừ phí sàn, phí vận chuyển, voucher và các khoản điều chỉnh quyết toán. Dữ liệu phụ thuộc vào lịch sử đơn đã đồng bộ về hệ thống.
      </Typography>
    </Stack>
  );
}
