import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../../../services/apiClient.js";
import {
  Alert, Box, Button, Card, CardContent, Grid, Stack, TextField, Typography,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper,
  Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TablePagination, Chip
} from "@mui/material";
import { Refresh } from "@mui/icons-material";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend
} from "recharts";
import { BASE_URL } from "../../../../api";

const API_URL = `${BASE_URL}/admin/order-outcomes`;
const getToken = () => localStorage.getItem("adminToken") || localStorage.getItem("accessToken") || "";
const number = (value) => new Intl.NumberFormat("vi-VN").format(Number(value) || 0);
const percent = (value) => `${(Number(value) || 0).toFixed(1)}%`;

const toInput = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const StatCard = ({ label, value, sub, accent }) => (
  <Card elevation={0} sx={{ border: "1px solid #e5eaf2", borderRadius: 2.5, height: "100%" }}>
    <CardContent sx={{ p: "14px !important" }}>
      <Typography color="text.secondary" fontSize={12} fontWeight={600}>{label}</Typography>
      <Typography fontSize={{ xs: 23, sm: 27 }} fontWeight={800} color={accent || "#172033"} sx={{ mt: .4 }}>
        {value}
      </Typography>
      <Typography color="text.secondary" fontSize={11}>{sub}</Typography>
    </CardContent>
  </Card>
);

const ChartCard = ({ title, subtitle, children }) => (
  <Card elevation={0} sx={{ border: "1px solid #e5eaf2", borderRadius: 2.5, height: "100%" }}>
    <CardContent sx={{ p: { xs: 1.5, sm: 2 } }}>
      <Typography fontWeight={800} fontSize={17} color="#172033">{title}</Typography>
      <Typography color="text.secondary" fontSize={11} sx={{ mb: 1.5 }}>{subtitle}</Typography>
      {children}
    </CardContent>
  </Card>
);

export default function OrderOutcomeStats({ selectedShopId }) {
  const today = new Date();
  const firstDay = new Date(today.getFullYear(), 0, 1);
  const [fromDate, setFromDate] = useState(toInput(firstDay));
  const [toDate, setToDate] = useState(toInput(today));
  const [data, setData] = useState({
    totals: {}, provinceStats: [], productStats: [], cancellationRate: 0, returnRate: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chartLimit, setChartLimit] = useState("ALL");

  // Product -> order detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [detailRows, setDetailRows] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailPage, setDetailPage] = useState(0);
  const [detailTotal, setDetailTotal] = useState(0);
  const [detailStatus, setDetailStatus] = useState("ALL");
  const [detailSearchInput, setDetailSearchInput] = useState("");
  const [detailKeyword, setDetailKeyword] = useState("");
  const detailPageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(API_URL, {
        params: { fromDate, toDate, shopId: selectedShopId },
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      setData(response.data?.data || {
        totals: {}, provinceStats: [], productStats: [], cancellationRate: 0, returnRate: 0,
      });
    } catch (err) {
      setError(err?.response?.data?.message || "Không thể tải thống kê hủy/trả hàng.");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, selectedShopId]);

  useEffect(() => { if (selectedShopId) load(); }, [load, selectedShopId]);

  const loadProductOrderDetails = useCallback(async (
    product,
    { page = detailPage, status = detailStatus, keyword = detailKeyword } = {},
  ) => {
    if (!product || !selectedShopId) return;
    setDetailLoading(true);
    try {
      const response = await axios.get(`${API_URL}/products/orders`, {
        params: {
          shopId: selectedShopId,
          fromDate,
          toDate,
          itemId: product.itemId || undefined,
          modelId: product.modelId || undefined,
          productId: product.productId || undefined,
          itemSku: product.itemSku || undefined,
          status: status === "ALL" ? undefined : status,
          keyword: keyword || undefined,
          page: page + 1,
          limit: detailPageSize,
        },
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      setDetailRows(response.data?.data || []);
      setDetailTotal(Number(response.data?.pagination?.total || 0));
    } catch (err) {
      setDetailRows([]);
      setDetailTotal(0);
      setError(err?.response?.data?.message || "Không thể tải chi tiết đơn hàng của sản phẩm.");
    } finally {
      setDetailLoading(false);
    }
  }, [selectedShopId, fromDate, toDate, detailPage, detailStatus, detailKeyword]);

  useEffect(() => {
    if (detailOpen && selectedProduct) loadProductOrderDetails(selectedProduct);
  }, [detailOpen, selectedProduct, detailPage, detailStatus, detailKeyword, loadProductOrderDetails]);

  const openProductOrders = (product, status = "ALL") => {
    setSelectedProduct(product);
    setDetailStatus(status);
    setDetailPage(0);
    setDetailSearchInput("");
    setDetailKeyword("");
    setDetailRows([]);
    setDetailTotal(0);
    setDetailOpen(true);
  };

  const submitDetailSearch = () => {
    setDetailPage(0);
    setDetailKeyword(detailSearchInput.trim());
  };

  const closeProductOrders = () => {
    setDetailOpen(false);
    setSelectedProduct(null);
    setDetailRows([]);
  };

  const provinceChart = useMemo(() => (data.provinceStats || [])
    .map((row) => ({
      name: row.province || "Không xác định",
      cancelled: Number(row.cancelledOrders) || 0,
      returned: Number(row.returnedOrders) || 0,
      successful: Number(row.successfulOrders) || 0,
      deliveryFailed: Number(row.deliveryFailedOrders ?? row.deliveryFailedCases) || 0,
      rate: Number(row.outcomeRate) || 0,
      total: Number(row.totalOrders) || 0,
    }))
    .sort((a, b) => (b.cancelled + b.returned + b.successful + b.deliveryFailed) - (a.cancelled + a.returned + a.successful + a.deliveryFailed))
    .slice(0, chartLimit === "ALL" ? undefined : Number(chartLimit)), [data.provinceStats, chartLimit]);

  const productChart = useMemo(() => (data.productStats || [])
    .map((row) => ({
      name: row.productName || "Sản phẩm chưa có tên",
      cancelledQty: Number(row.cancelledQty) || 0,
      returnedRequestedQty: Number(row.returnedRequestedQty) || 0,
      successfulQty: Number(row.successfulQty) || 0,
      returnedReceivedQty: Number(row.returnedReceivedQty) || 0,
      deliveryFailedQty: Number(row.deliveryFailedQty) || 0,
      returnRate: Number(row.returnRate) || 0,
      netSoldQty: Number(row.netSoldQty) || 0,
    }))
    .sort((a, b) => (b.cancelledQty + b.returnedRequestedQty + b.successfulQty + b.deliveryFailedQty) - (a.cancelledQty + a.returnedRequestedQty + a.successfulQty + a.deliveryFailedQty))
    .slice(0, chartLimit === "ALL" ? undefined : Number(chartLimit)), [data.productStats, chartLimit]);

  const totals = data.totals || {};

  return (
    <Box sx={{ p: { xs: 1.25, sm: 2.25 }, bgcolor: "#f6f8fc", minHeight: "100%" }}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={1} sx={{ mb: 1.5 }}>
        <Box>
          <Typography variant="h6" fontWeight={800} color="#172033">Thống kê kết quả đơn hàng</Typography>
          <Typography color="text.secondary" fontSize={12}>Theo dõi đơn giao thành công, đơn hủy, đơn trả và giao thất bại theo thời gian và sản phẩm</Typography>
        </Box>
        <Button size="small" startIcon={<Refresh />} variant="outlined" onClick={load} disabled={loading}>Làm mới</Button>
      </Stack>

      <Card elevation={0} sx={{ border: "1px solid #e5eaf2", borderRadius: 2.5, mb: 1.5 }}>
        <CardContent sx={{ p: "12px !important" }}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
            <TextField size="small" label="Từ ngày" type="date" value={fromDate}
              onChange={(e) => setFromDate(e.target.value)} InputLabelProps={{ shrink: true }} fullWidth />
            <TextField size="small" label="Đến ngày" type="date" value={toDate}
              onChange={(e) => setToDate(e.target.value)} InputLabelProps={{ shrink: true }} fullWidth />
            <Button size="medium" variant="contained" onClick={load} disabled={loading} sx={{ minWidth: 100 }}>Áp dụng</Button>
          </Stack>
        </CardContent>
      </Card>

      {!selectedShopId && <Alert severity="info" sx={{ mb: 1.5 }}>Vui lòng chọn gian hàng Shopee.</Alert>}
      {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}

      <Grid container spacing={1.25} sx={{ mb: 1.5 }}>
        <Grid item xs={6} md={3}>
          <StatCard label="Tổng đơn" value={number(totals.totalOrders)} sub="Trong thời gian lọc" />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard label="Đơn hủy" value={number(totals.cancelledOrders)} sub={`Tỷ lệ ${percent(data.cancellationRate)}`} accent="#d45b35" />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard label="Đơn trả hàng" value={number(totals.returnedOrders)} sub={`Tỷ lệ ${percent(data.returnRate)}`} accent="#7651c9" />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard label="Đơn giao thành công" value={number(totals.successfulOrders)} sub={`SL sản phẩm: ${number(totals.deliveredSuccessfullyQty)}`} accent="#13866c" />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard label="SL sản phẩm bị hủy" value={number(totals.cancelledQty)} sub={`Đặt ${number(totals.orderedQty)} sản phẩm`} accent="#d45b35" />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard label="SL yêu cầu trả" value={number(totals.returnedRequestedQty)} sub={`Đã nhận ${number(totals.returnedReceivedQty)} sản phẩm`} accent="#13866c" />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard label="Đơn giao thất bại" value={number(totals.deliveryFailedOrders ?? totals.deliveryFailedCases)} sub={`Kiện: ${number(totals.deliveryFailedPackages ?? totals.deliveryFailedCases)}`} accent="#a66a24" />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard label="Kiện giao thất bại" value={number(totals.deliveryFailedCases)} sub={`SL sản phẩm: ${number(totals.deliveryFailedQty)}`} accent="#a66a24" />
        </Grid>
      </Grid>

      {Number(totals.receivedPendingInspectionCases || 0) > 0 && (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          Có {number(totals.receivedButZeroQtyCases)} phiếu đã xác nhận nhận kiện nhưng chưa kiểm đếm số lượng thực nhận. Vào mục Hàng hoàn → Kiểm tra để nhập số lượng thực nhận và phân loại hàng tốt/hỏng. Số lượng đã nhận thực tế chỉ được tính sau bước kiểm tra.
          <Box component="ul" sx={{ mt: 0.5, mb: 0, pl: 2 }}>
            {(data.receivedPendingInspectionDetails || []).map((row) => (
              <li key={row.returnSn}>
                Phiếu {row.returnSn} · Đơn {row.orderSn} · Yêu cầu {number(row.requestedQty)} · Shopee: {row.shopeeReturnStatus || "Không rõ"}
              </li>
            ))}
          </Box>
        </Alert>
      )}
      {loading && <Typography color="text.secondary" fontSize={12} sx={{ mb: 1 }}>Đang cập nhật dữ liệu...</Typography>}

      <Card elevation={0} sx={{ border: "1px solid #e5eaf2", borderRadius: 2.5, mb: 1.5 }}>
        <CardContent sx={{ p: "10px 12px !important" }}>
          <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" spacing={1}>
            <Typography fontWeight={700} fontSize={13}>Số lượng hiển thị trên mỗi biểu đồ</Typography>
            <TextField select size="small" value={chartLimit} onChange={(event) => setChartLimit(event.target.value)} sx={{ minWidth: 150 }}>
              <MenuItem value="ALL">Tất cả</MenuItem>
              <MenuItem value="10">10 mục</MenuItem>
              <MenuItem value="25">25 mục</MenuItem>
              <MenuItem value="50">50 mục</MenuItem>
              <MenuItem value="100">100 mục</MenuItem>
            </TextField>
          </Stack>
        </CardContent>
      </Card>

      <Grid container spacing={1.5}>
        <Grid item xs={12}>
          <ChartCard title="Kết quả đơn hàng theo tỉnh/thành" subtitle={`So sánh số đơn giao thành công, hủy, trả và giao thất bại · ${provinceChart.length} tỉnh/thành đang hiển thị`}>
            {provinceChart.length ? (
              <Box sx={{ width: "100%", height: Math.max(560, provinceChart.length * 68) }}>
                <ResponsiveContainer>
                  <BarChart data={provinceChart} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                    <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value, name) => [number(value), name === "cancelled" ? "Đơn hủy" : name === "returned" ? "Đơn trả" : name === "successful" ? "Giao thành công" : "Giao thất bại"]} />
                    <Legend formatter={(value) => value === "cancelled" ? "Đơn hủy" : value === "returned" ? "Đơn trả" : value === "successful" ? "Giao thành công" : "Giao thất bại"} wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="cancelled" name="cancelled" fill="#e2764b" radius={[0, 3, 3, 0]} />
                    <Bar dataKey="returned" name="returned" fill="#8064c8" radius={[0, 3, 3, 0]} />
                    <Bar dataKey="deliveryFailed" name="deliveryFailed" fill="#d69a35" radius={[0, 3, 3, 0]} />
                    <Bar dataKey="successful" name="successful" fill="#249b75" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            ) : (
              <Typography color="text.secondary" textAlign="center" py={6} fontSize={13}>Chưa có dữ liệu tỉnh/thành.</Typography>
            )}
            {provinceChart.length > 0 && (
              <Typography color="text.secondary" fontSize={10} sx={{ mt: .5 }}>
                Các nhóm là số liệu độc lập; đơn giao thành công vẫn có thể phát sinh yêu cầu trả hàng sau đó.
              </Typography>
            )}
          </ChartCard>
        </Grid>

        <Grid item xs={12}>
          <ChartCard title="Kết quả theo sản phẩm" subtitle={`So sánh số lượng sản phẩm giao thành công, bị hủy, yêu cầu trả và giao thất bại · ${productChart.length} sản phẩm đang hiển thị`}>
            {productChart.length ? (
              <Box sx={{ width: "100%", height: Math.max(600, productChart.length * 72) }}>
                <ResponsiveContainer>
                  <BarChart data={productChart} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                    <YAxis type="category" dataKey="name" width={220} tick={{ fontSize: 12 }} tickFormatter={(value) => value.length > 36 ? `${value.slice(0, 36)}…` : value} />
                    <Tooltip formatter={(value, name) => [number(value), name === "cancelledQty" ? "SL hủy" : name === "returnedRequestedQty" ? "SL yêu cầu trả" : name === "successfulQty" ? "SL giao thành công" : "SL giao thất bại"]} labelFormatter={(label) => label} />
                    <Legend formatter={(value) => value === "cancelledQty" ? "SL hủy" : value === "returnedRequestedQty" ? "SL yêu cầu trả" : value === "successfulQty" ? "SL giao thành công" : "SL giao thất bại"} wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="cancelledQty" name="cancelledQty" fill="#e2764b" radius={[0, 3, 3, 0]} />
                    <Bar dataKey="returnedRequestedQty" name="returnedRequestedQty" fill="#3987c9" radius={[0, 3, 3, 0]} />
                    <Bar dataKey="deliveryFailedQty" name="deliveryFailedQty" fill="#d69a35" radius={[0, 3, 3, 0]} />
                    <Bar dataKey="successfulQty" name="successfulQty" fill="#249b75" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            ) : (
              <Typography color="text.secondary" textAlign="center" py={6} fontSize={13}>Chưa có dữ liệu sản phẩm.</Typography>
            )}
          </ChartCard>
        </Grid>
      </Grid>

      <Card elevation={0} sx={{ border: "1px solid #e5eaf2", borderRadius: 2.5, mt: 1.5 }}>
        <CardContent sx={{ p: { xs: 1, sm: 2 } }}>
          <Typography fontWeight={800} fontSize={15} sx={{ mb: 1 }}>Đối chiếu số lượng theo sản phẩm</Typography>
          <Typography color="text.secondary" fontSize={11} sx={{ mb: 1 }}>
            Nhấn tên sản phẩm hoặc số lượng để xem các đơn hàng cấu thành số liệu. Sản phẩm có trả/hoàn/hủy nhiều được ưu tiên hiển thị trước.
          </Typography>
          <TableContainer component={Paper} elevation={0} sx={{ maxHeight: 440 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Sản phẩm</TableCell>
                  <TableCell align="right">Đã đặt</TableCell>
                  <TableCell align="right">Giao thành công</TableCell>
                  <TableCell align="right">Bị hủy</TableCell>
                  <TableCell align="right">Yêu cầu trả/hoàn</TableCell>
                  <TableCell align="right">Đã nhận</TableCell>
                  <TableCell align="right">Giao thất bại</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(data.productStats || []).slice().sort((a, b) => {
                  const totalA = Number(a.cancelledQty || 0) + Number(a.returnedRequestedQty || 0);
                  const totalB = Number(b.cancelledQty || 0) + Number(b.returnedRequestedQty || 0);
                  return totalB - totalA ||
                    Number(b.returnedRequestedQty || 0) - Number(a.returnedRequestedQty || 0) ||
                    Number(b.cancelledQty || 0) - Number(a.cancelledQty || 0);
                }).map((row) => (
                  <TableRow
                    key={row.key || `${row.itemId}-${row.modelId}`}
                    hover
                    sx={{ cursor: "pointer" }}
                    onClick={() => openProductOrders(row)}
                  >
                    <TableCell sx={{ minWidth: 190 }}>
                      <Button
                        variant="text"
                        size="small"
                        onClick={(event) => { event.stopPropagation(); openProductOrders(row); }}
                        sx={{ p: 0, minWidth: 0, justifyContent: "flex-start", textAlign: "left", textTransform: "none", fontWeight: 700 }}
                      >
                        {row.productName || "Sản phẩm chưa có tên"}
                      </Button>
                      <Typography fontSize={10} color="text.secondary">{row.modelName || row.itemSku || row.itemId}</Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" onClick={(event) => { event.stopPropagation(); openProductOrders(row, "ALL"); }}>{number(row.orderedQty)}</Button>
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" color="success" onClick={(event) => { event.stopPropagation(); openProductOrders(row, "COMPLETED"); }}>{number(row.successfulQty)}</Button>
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" color="error" onClick={(event) => { event.stopPropagation(); openProductOrders(row, "CANCELLED"); }}>{number(row.cancelledQty)}</Button>
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" color="warning" onClick={(event) => { event.stopPropagation(); openProductOrders(row, "RETURNED"); }}>{number(row.returnedRequestedQty)}</Button>
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" color="success" onClick={(event) => { event.stopPropagation(); openProductOrders(row, "RETURN_RECEIVED"); }}>{number(row.returnedReceivedQty)}</Button>
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" color="warning" onClick={(event) => { event.stopPropagation(); openProductOrders(row, "DELIVERY_FAILED"); }}>{number(row.deliveryFailedQty)}</Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!(data.productStats || []).length && (
                  <TableRow><TableCell colSpan={7} align="center">Không có dữ liệu sản phẩm.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Typography color="text.secondary" fontSize={10} sx={{ mt: 1 }}>
            Đơn giao thành công được tính theo trạng thái COMPLETED/DELIVERED. Đơn hủy theo CANCELLED. Hàng trả tách số lượng yêu cầu và thực nhận. Giao thất bại lấy từ phiếu DELIVERY_FAILED, không cộng trùng vào đơn hủy/trả.
          </Typography>
        </CardContent>
      </Card>

      <Dialog open={detailOpen} onClose={closeProductOrders} fullWidth maxWidth="lg">
        <DialogTitle sx={{ pb: 1 }}>
          <Typography fontWeight={800}>Chi tiết đơn hàng theo sản phẩm</Typography>
          <Typography fontSize={12} color="text.secondary">
            {selectedProduct?.productName || "Sản phẩm"} · {selectedProduct?.modelName || selectedProduct?.itemSku || selectedProduct?.itemId || ""}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mb: 1.5 }}>
            <TextField
              size="small"
              label="Tìm mã đơn hàng"
              value={detailSearchInput}
              onChange={(event) => setDetailSearchInput(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") submitDetailSearch(); }}
              fullWidth
            />
            <Button variant="contained" onClick={submitDetailSearch}>Tìm</Button>
            <TextField
              select
              size="small"
              label="Trạng thái"
              value={detailStatus}
              onChange={(event) => { setDetailPage(0); setDetailStatus(event.target.value); }}
              sx={{ minWidth: { sm: 190 } }}
            >
              <MenuItem value="ALL">Tất cả đơn</MenuItem>
              <MenuItem value="COMPLETED">Đơn giao thành công</MenuItem>
              <MenuItem value="CANCELLED">Đơn hủy</MenuItem>
              <MenuItem value="RETURNED">Yêu cầu trả hàng</MenuItem>
              <MenuItem value="RETURN_RECEIVED">Đã nhận hàng hoàn</MenuItem>
              <MenuItem value="REFUNDED">Hoàn tiền</MenuItem>
              <MenuItem value="DELIVERY_FAILED">Giao thất bại</MenuItem>
            </TextField>
          </Stack>
          {detailLoading && <Typography color="text.secondary" fontSize={12} sx={{ mb: 1 }}>Đang tải đơn hàng...</Typography>}
          <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 480 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Mã đơn / Ngày đặt</TableCell>
                  <TableCell>Phân loại / SKU</TableCell>
                  <TableCell align="right">SL đặt</TableCell>
                  <TableCell align="right">Đơn giá</TableCell>
                  <TableCell align="right">Thành tiền</TableCell>
                  <TableCell align="right">SL yêu cầu trả</TableCell>
                  <TableCell align="right">SL thực nhận</TableCell>
                  <TableCell align="right">SL hủy</TableCell>
                  <TableCell align="right">SL giao thất bại</TableCell>
                  <TableCell>Trạng thái</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {detailRows.map((order) => (
                  <TableRow key={order.orderSn}>
                    <TableCell sx={{ minWidth: 150 }}>
                      <Typography fontSize={12} fontWeight={700}>{order.orderSn}</Typography>
                      <Typography fontSize={10} color="text.secondary">
                        {order.createTime ? new Date(order.createTime).toLocaleString("vi-VN") : "—"}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ minWidth: 130 }}>
                      <Typography fontSize={11}>{order.modelName || "Mặc định"}</Typography>
                      <Typography fontSize={10} color="text.secondary">{order.itemSku || "Không có SKU"}</Typography>
                    </TableCell>
                    <TableCell align="right">{number(order.quantity)}</TableCell>
                    <TableCell align="right">{number(order.unitPrice)} ₫</TableCell>
                    <TableCell align="right">{number(order.totalPrice)} ₫</TableCell>
                    <TableCell align="right">
                      <Typography fontSize={12}>{number(order.returnedRequestedQty)}</Typography>
                      {order.refundAmount > 0 && <Typography fontSize={10} color="success.main">Hoàn {number(order.refundAmount)} ₫</Typography>}
                    </TableCell>
                    <TableCell align="right">{number(order.returnedReceivedQty)}</TableCell>
                    <TableCell align="right">{number(order.cancelledQty)}</TableCell>
                    <TableCell align="right">{number(order.deliveryFailedQty)}</TableCell>
                    <TableCell sx={{ minWidth: 130 }}>
                      <Chip
                        size="small"
                        color={order.status === "CANCELLED" ? "error" : order.status === "REFUNDED" ? "success" : order.status === "RETURNED" ? "warning" : order.status === "DELIVERY_FAILED" ? "warning" : "default"}
                        label={order.status}
                      />
                      {order.returnSns?.length > 0 && (
                        <Typography fontSize={9} color="text.secondary" sx={{ mt: .25 }}>{order.returnSns.join(", ")}</Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {!detailLoading && !detailRows.length && (
                  <TableRow><TableCell colSpan={10} align="center">Không tìm thấy đơn hàng phù hợp.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={detailTotal}
            page={detailPage}
            onPageChange={(_event, page) => setDetailPage(page)}
            rowsPerPage={detailPageSize}
            rowsPerPageOptions={[detailPageSize]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeProductOrders}>Đóng</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
