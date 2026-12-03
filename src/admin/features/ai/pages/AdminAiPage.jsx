import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../../services/apiClient.js";
import { API_ENDPOINTS } from "../../../../api";
import {
  Alert, Avatar, Box, Button, Chip, CircularProgress, Divider, IconButton,
  Paper, Stack, TextField, Tooltip, Typography,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import AttachMoneyRoundedIcon from "@mui/icons-material/AttachMoneyRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";

const AI_URL = "https://nkbike-ai.phamdangkhoa0403.workers.dev";
const LOW_STOCK = 5;
const TYPE_NAMES = { 1: "Xe đạp", 2: "Xe điện", 3: "Xe ba gác" };
const n = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const idOf = (value) => String(value?._id || value?.id || value || "");
const getToken = () => localStorage.getItem("adminToken") || localStorage.getItem("accessToken") || "";
const auth = () => ({ headers: { Authorization: `Bearer ${getToken()}` } });
const getRows = (data, key) => {
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.data?.[key])) return data.data[key];
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data)) return data;
  return [];
};
const getProductQty = (product) => {
  const variants = Array.isArray(product?.variants) ? product.variants : [];
  return variants.length ? variants.reduce((sum, variant) => sum + n(variant.qty), 0) : n(product?.qty);
};
const getDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
const money = (value) => `${Math.round(n(value)).toLocaleString("vi-VN")} đ`;
const getRevenue = (order) => {
  if (order.totalAmount != null) return n(order.totalAmount);
  if (order.total != null) return n(order.total);
  return (Array.isArray(order.items) ? order.items : []).reduce((sum, item) => {
    if (item.total != null) return sum + n(item.total);
    return sum + n(item.price) * Math.abs(n(item.qty));
  }, 0);
};

async function loadAllPages(url, params, key) {
  const first = await axios.get(url, { ...auth(), params: { ...params, page: 1, limit: 100 } });
  const rows = getRows(first.data, key);
  const pages = Math.max(1, Number(
    first.data?.pagination?.totalPages ||
    first.data?.totalPages ||
    first.data?.data?.pagination?.totalPages || 1
  ));
  for (let page = 2; page <= Math.min(pages, 200); page += 1) {
    const response = await axios.get(url, { ...auth(), params: { ...params, page, limit: 100 } });
    rows.push(...getRows(response.data, key));
  }
  return { rows, complete: pages <= 200 };
}

function buildBusinessContext(dataset) {
  const { products, orders, batches, histories, loadedAt, sources } = dataset;
  const productRows = products.map((product) => ({
    id: idOf(product), name: product.title || product.name || "Chưa đặt tên",
    code: product.code || "", brand: product.brand || "",
    type: TYPE_NAMES[product.type] || String(product.type || "Khác"),
    stock: getProductQty(product),
    variants: (Array.isArray(product.variants) ? product.variants : []).map((variant) => ({
      name: variant.name || variant.variantName || "",
      code: variant.variantCode || variant.sku || "",
      stock: n(variant.qty),
    })),
  }));
  const lowStock = productRows.filter((product) => product.stock > 0 && product.stock <= LOW_STOCK);
  const outOfStock = productRows.filter((product) => product.stock <= 0);
  const typeSummary = Object.keys(TYPE_NAMES).map((type) => {
    const rows = productRows.filter((product) => product.type === TYPE_NAMES[type]);
    return { type: TYPE_NAMES[type], productCount: rows.length, totalStock: rows.reduce((sum, p) => sum + p.stock, 0) };
  });

  const completed = orders.filter((order) => order.status === "completed" && order.stockDeducted === true);
  const revenue = completed.reduce((sum, order) => sum + getRevenue(order), 0);
  const cnyRate = n(localStorage.getItem("CNY_VND_RATE")) || 3650;
  let exactProfit = 0;
  let exactProfitRevenue = 0;
  let exactCostOrders = 0;
  let unresolvedCostOrders = 0;
  completed.forEach((order) => {
    let orderCost = 0;
    let orderComplete = Array.isArray(order.items) && order.items.length > 0;
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const qty = Math.abs(n(item.qty));
      if (qty <= 0) return;
      const allocations = Array.isArray(item.batchAllocations) ? item.batchAllocations : [];
      const allocatedQty = allocations.reduce((sum, allocation) => sum + Math.abs(n(allocation.qty)), 0);
      const completeAllocations = allocations.length > 0 &&
        allocatedQty === qty &&
        allocations.every((allocation) => n(allocation.unitCost) > 0);
      if (!completeAllocations) {
        orderComplete = false;
        return;
      }
      orderCost += allocations.reduce((sum, allocation) =>
        sum + Math.abs(n(allocation.qty)) * n(allocation.unitCost) * cnyRate, 0);
    });
    if (orderComplete) {
      exactProfit += getRevenue(order) - orderCost;
      exactProfitRevenue += getRevenue(order);
      exactCostOrders += 1;
    } else {
      unresolvedCostOrders += 1;
    }
  });
  const now = new Date();
  const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const currentMonth = monthKey(now);
  const previousDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousMonth = monthKey(previousDate);
  const monthly = new Map();
  completed.forEach((order) => {
    const date = getDate(order.completedAt || order.completed_at || order.updated_at || order.created_at || order.createdAt);
    if (!date) return;
    const key = monthKey(date);
    monthly.set(key, (monthly.get(key) || 0) + getRevenue(order));
  });

  const currentMonthRevenue = monthly.get(currentMonth) || 0;
  const previousMonthRevenue = monthly.get(previousMonth) || 0;
  const statusCounts = orders.reduce((result, order) => {
    const status = String(order.status || "unknown").toLowerCase();
    result[status] = (result[status] || 0) + 1;
    return result;
  }, {});
  const topProducts = new Map();
  completed.forEach((order) => (order.items || []).forEach((item) => {
    const key = idOf(item.productId) || item.productTitle || item.title || "unknown";
    const row = topProducts.get(key) || { product: item.productTitle || item.title || key, qty: 0, revenue: 0 };
    row.qty += Math.abs(n(item.qty));
    row.revenue += item.total != null ? n(item.total) : n(item.price) * Math.abs(n(item.qty));
    topProducts.set(key, row);
  }));
  const bestSellers = [...topProducts.values()].sort((a, b) => b.qty - a.qty).slice(0, 15);

  const importBatches = batches.filter((batch) => {
    const source = String(batch.source || "").toUpperCase();
    return source === "IMPORT" || source === "RECEIPT" || Boolean(batch.importReceiptId);
  });
  const currentMonthImports = importBatches.filter((batch) => {
    const date = getDate(batch.importDate || batch.createdAt);
    return date && monthKey(date) === currentMonth;
  });
  const remainingBatchQty = batches.reduce((sum, batch) => sum + n(batch.remainingQty), 0);
  const batchImportQty = currentMonthImports.reduce((sum, batch) => sum + n(batch.importQty), 0);
  const batchRemainingQty = currentMonthImports.reduce((sum, batch) => sum + n(batch.remainingQty), 0);

  const stockList = [...productRows].sort((a, b) => a.stock - b.stock).slice(0, 80);
  const recentMonthly = [...monthly.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
  const context = {
    instructions: "Bạn là AI phân tích nội bộ Nhật Khang Bike. Chỉ sử dụng dữ liệu được cung cấp bên dưới để trả lời câu hỏi về hệ thống. Không tự bịa số liệu. Nếu thiếu dữ liệu hoặc nguồn API không tải được, nói rõ. Phân biệt doanh thu đơn hoàn thành đã trừ kho với đơn đang xử lý. Tồn kho lấy từ số lượng qty của sản phẩm/biến thể. Hàng sắp hết là tồn từ 1 đến 5; hết hàng là 0 hoặc thấp hơn. Không đưa thông tin cá nhân khách hàng.",
    dataSnapshot: {
      loadedAt: loadedAt.toISOString(),
      sources,
      productCount: productRows.length,
      totalStockUnits: productRows.reduce((sum, product) => sum + product.stock, 0),
      lowStockProductCount: lowStock.length,
      outOfStockProductCount: outOfStock.length,
      lowStockProducts: lowStock.slice(0, 60),
      outOfStockProducts: outOfStock.slice(0, 60),
      stockByCategory: typeSummary,
      stockLowestFirst: stockList,
      totalOrders: orders.length,
      orderStatusCounts: statusCounts,
      completedDeductedOrders: completed.length,
      completedRevenueAllTime: revenue,
      profitFromOrdersWithCompleteBatchCostsOnly: exactProfit,
      revenueCoveredByCompleteBatchCosts: exactProfitRevenue,
      completedOrdersWithCompleteBatchCosts: exactCostOrders,
      completedOrdersWithMissingOrIncompleteBatchCosts: unresolvedCostOrders,
      cnyToVndRateUsed: cnyRate,
      profitCalculationNote: "Lợi nhuận ở trên chỉ tính các đơn hoàn thành có phân bổ đủ số lượng vào lô và có unitCost đầy đủ; không đại diện toàn bộ lợi nhuận nếu còn đơn thiếu giá vốn.",
      currentMonth,
      currentMonthCompletedRevenue: currentMonthRevenue,
      previousMonth,
      previousMonthCompletedRevenue: previousMonthRevenue,
      completedRevenueByMonth: recentMonthly.map(([month, amount]) => ({ month, revenue: amount })),
      bestSellingProductsByQuantity: bestSellers,
      inventoryBatchCount: batches.length,
      currentMonthImportBatchCount: currentMonthImports.length,
      currentMonthImportQty: batchImportQty,
      currentMonthImportRemainingQty: batchRemainingQty,
      allBatchRemainingQty: remainingBatchQty,
      inventoryHistoryRecordsLoaded: histories.length,
    },
  };
  return JSON.stringify(context);
}

const SUGGESTIONS = [
  { icon: <Inventory2OutlinedIcon />, label: "Kiểm tra tồn kho", prompt: "Tổng hợp tồn kho hiện tại, số sản phẩm sắp hết và hết hàng. Liệt kê những mặt hàng cần nhập trước." },
  { icon: <WarningAmberRoundedIcon />, label: "Hàng sắp hết", prompt: "Liệt kê các sản phẩm có tồn kho từ 1 đến 5, sắp xếp từ ít đến nhiều." },
  { icon: <AttachMoneyRoundedIcon />, label: "Doanh thu tháng này", prompt: "Doanh thu các đơn đã hoàn thành và trừ kho trong tháng hiện tại là bao nhiêu? So sánh với tháng trước." },
  { icon: <TrendingUpRoundedIcon />, label: "Sản phẩm bán chạy", prompt: "Top 10 sản phẩm bán chạy nhất theo số lượng trong các đơn đã hoàn thành." },
];

export default function AdminAiPage() {
  const [dataset, setDataset] = useState(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState("");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  const loadRelevantData = useCallback(async (question) => {
    const q = String(question || "").toLowerCase();
    const wantsProducts = /(tồn kho|hàng|sản phẩm|mã hàng|biến thể|sắp hết|hết hàng|phụ tùng)/i.test(q);
    const wantsOrders = /(doanh thu|đơn hàng|đơn bán|bán chạy|hủy|huỷ|trả hàng|giao hàng|lợi nhuận|tiền lãi|thống kê bán|so sánh doanh thu)/i.test(q);
    const wantsBatches = /(lô hàng|lô nhập|giá vốn|nhập kho|tồn lô|batch)/i.test(q);
    const wantsHistories = /(lịch sử kho|lịch sử nhập|lịch sử xuất|biến động kho|điều chỉnh kho)/i.test(q);
    const wantsProfit = /(lợi nhuận|tiền lãi|lãi gộp|giá vốn)/i.test(q);

    const tasks = [];
    const labels = [];
    if (wantsProducts) {
      labels.push("Sản phẩm / tồn kho");
      tasks.push(loadAllPages(API_ENDPOINTS.PRODUCTS, { type: "all" }, "products"));
    }
    if (wantsOrders || wantsProfit) {
      labels.push("Đơn hàng / doanh thu");
      tasks.push(loadAllPages(API_ENDPOINTS.ORDER, {}, "orders"));
    }
    if (wantsBatches || wantsProfit) {
      labels.push("Lô hàng / giá vốn");
      tasks.push(loadAllPages(API_ENDPOINTS.INVENTORY_BATCHES, { sort: "created_at", order: "desc" }, "batches"));
    }
    if (wantsHistories) {
      labels.push("Lịch sử kho");
      tasks.push(loadAllPages(API_ENDPOINTS.INVENTORY_HISTORY, {}, "histories"));
    }

    if (!tasks.length) {
      const empty = {
        products: [], orders: [], batches: [], histories: [],
        sources: { "API hệ thống": "Câu hỏi chưa yêu cầu dữ liệu nghiệp vụ; chưa gọi API." },
        loadedAt: new Date(),
      };
      setDataset(empty);
      setDataError("");
      return empty;
    }

    const results = await Promise.allSettled(tasks);
    const next = {
      products: [], orders: [], batches: [], histories: [],
      sources: {}, loadedAt: new Date(),
    };
    const targetKeys = labels.map((label) => (
      label === "Sản phẩm / tồn kho" ? "products"
        : label === "Đơn hàng / doanh thu" ? "orders"
          : label === "Lô hàng / giá vốn" ? "batches" : "histories"
    ));
    results.forEach((result, index) => {
      const label = labels[index];
      const key = targetKeys[index];
      if (result.status === "fulfilled") {
        next[key] = result.value.rows;
        next.sources[label] = result.value.complete
          ? `Đã truy vấn ${result.value.rows.length} bản ghi từ API`
          : `Đã truy vấn một phần: ${result.value.rows.length} bản ghi`;
      } else {
        next.sources[label] = `Không truy vấn được: ${result.reason?.response?.data?.message || result.reason?.message || "lỗi không xác định"}`;
      }
    });
    setDataset(next);
    const failures = results.filter((result) => result.status === "rejected").length;
    setDataError(failures ? `Có ${failures}/${results.length} API không phản hồi. AI sẽ nêu rõ giới hạn dữ liệu.` : "");
    return next;
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, sending]);

  const context = useMemo(() => dataset ? buildBusinessContext(dataset) : "", [dataset]);

  const startNewChat = () => {
    setMessages([]);
    setInput("");
  };

  const sendMessage = async (raw) => {
    const question = String(raw || input).trim();
    if (!question || sending) return;
    if (question.length > 2000) {
      setMessages((current) => [...current, {
        role: "assistant",
        content: "Câu hỏi tối đa 2.000 ký tự. Vui lòng rút gọn câu hỏi rồi gửi lại.",
      }]);
      return;
    }
    const next = [...messages, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setSending(true);
    try {
      const dataContext = [
        "SNAPSHOT DỮ LIỆU HỆ THỐNG NHẬT KHANG BIKE MỚI NHẤT:",
        context,
        "Chỉ sử dụng snapshot này để trả lời; không tự bịa số liệu. Phân biệt đơn hoàn thành đã trừ kho. Nếu thiếu dữ liệu, nêu rõ.",
      ].join("\n");
      const response = await fetch(`${AI_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Worker giới hạn message 2.000 ký tự: chỉ gửi câu hỏi ở đây.
          // Snapshot dữ liệu được truyền riêng trong history.
          message: question,
          history: [
            { role: "user", content: dataContext },
            { role: "assistant", content: "Tôi đã nhận snapshot dữ liệu mới nhất của Nhật Khang Bike và sẽ dùng snapshot này để phân tích." },
            ...messages.slice(-10).map((item) => ({ role: item.role, content: item.content })),
          ],
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || data?.message || `AI lỗi HTTP ${response.status}`);
      const answer = data?.answer ?? data?.response ?? data?.result?.answer ?? data?.text ?? data?.message;
      if (typeof answer !== "string" || !answer.trim()) throw new Error("AI không trả về nội dung hợp lệ.");
      setMessages((current) => [...current, { role: "assistant", content: answer.trim() }]);
    } catch (error) {
      setMessages((current) => [...current, {
        role: "assistant",
        content: `Mình chưa thể phân tích lúc này: ${error instanceof Error ? error.message : "Lỗi kết nối"}. Hãy thử lại sau.`,
      }]);
    } finally {
      setDataLoading(false);
      setSending(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 1500, mx: "auto", height: { xs: "calc(100vh - 105px)", md: "calc(100vh - 112px)" }, minHeight: 560, display: "flex", flexDirection: "column" }}>
      <Paper elevation={0} sx={{ flex: 1, minHeight: 0, border: "1px solid #e2e8f0", borderRadius: 3, overflow: "hidden", display: "flex", flexDirection: "column", bgcolor: "#fff" }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: { xs: 1.5, md: 2.5 }, py: 1.5, borderBottom: "1px solid #e2e8f0" }}>
          <Stack direction="row" spacing={1.2} alignItems="center">
            <Avatar sx={{ width: 38, height: 38, bgcolor: "#0f172a" }}><AutoAwesomeRoundedIcon /></Avatar>
            <Box>
              <Typography fontWeight={800}>AI Nhật Khang</Typography>
              <Typography variant="caption" color="text.secondary">Trợ lý phân tích kho hàng & kinh doanh</Typography>
            </Box>
            <Chip size="small" color={dataLoading ? "default" : dataError ? "warning" : "success"} label={dataLoading ? "Đang truy vấn API" : dataError ? "API thiếu dữ liệu" : "Sẵn sàng truy vấn API"} />
          </Stack>
          <Stack direction="row" spacing={0.5}>
            <Tooltip title="Cuộc trò chuyện mới"><IconButton onClick={startNewChat}><AddRoundedIcon /></IconButton></Tooltip>
          </Stack>
        </Stack>

        {dataError && <Alert severity="warning" sx={{ borderRadius: 0 }}>{dataError}</Alert>}

        <Box sx={{ flex: 1, overflowY: "auto", px: { xs: 1.5, md: 3 }, py: 2.5, bgcolor: "#f8fafc" }}>
          {messages.length === 0 ? (
            <Box sx={{ maxWidth: 850, mx: "auto", pt: { xs: 2, md: 7 } }}>
              <Stack alignItems="center" spacing={1.2} sx={{ mb: 4 }}>
                <Avatar sx={{ width: 58, height: 58, bgcolor: "#0f172a" }}><AutoAwesomeRoundedIcon fontSize="large" /></Avatar>
                <Typography variant="h5" fontWeight={850} textAlign="center">Chào bạn, hôm nay cần phân tích gì?</Typography>
                <Typography color="text.secondary" textAlign="center" variant="body2">AI có thể đọc dữ liệu sản phẩm, tồn kho, đơn hàng và lô nhập đã tải từ hệ thống.</Typography>
              </Stack>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.2 }}>
                {SUGGESTIONS.map((item) => (
                  <Paper key={item.label} variant="outlined" onClick={() => sendMessage(item.prompt)} sx={{ p: 1.8, borderRadius: 2.5, cursor: "pointer", "&:hover": { borderColor: "#2563eb", bgcolor: "#eff6ff" } }}>
                    <Stack direction="row" spacing={1} alignItems="center" color="#2563eb"><Box sx={{ display: "flex" }}>{item.icon}</Box><Typography fontWeight={750} color="text.primary" variant="body2">{item.label}</Typography></Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.8 }}>{item.prompt}</Typography>
                  </Paper>
                ))}
              </Box>
              <Typography variant="caption" color="text.secondary" textAlign="center" sx={{ display: "block", mt: 2 }}>Dữ liệu sẽ được truy vấn trực tiếp từ API phù hợp sau khi bạn đặt câu hỏi.</Typography>
            </Box>
          ) : (
            <Stack spacing={2.5} sx={{ maxWidth: 920, mx: "auto" }}>
              {messages.map((message, index) => (
                <Stack key={index} direction="row" spacing={1.2} justifyContent={message.role === "user" ? "flex-end" : "flex-start"} alignItems="flex-start">
                  {message.role === "assistant" && <Avatar sx={{ width: 32, height: 32, bgcolor: "#0f172a" }}><AutoAwesomeRoundedIcon sx={{ fontSize: 18 }} /></Avatar>}
                  <Paper elevation={0} sx={{ maxWidth: "min(88%, 780px)", px: 2, py: 1.5, borderRadius: 3, bgcolor: message.role === "user" ? "#2563eb" : "#fff", color: message.role === "user" ? "#fff" : "#1e293b", border: message.role === "assistant" ? "1px solid #e2e8f0" : "none", whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.7 }}>
                    <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.7 }}>{message.content}</Typography>
                  </Paper>
                  {message.role === "user" && <Avatar sx={{ width: 32, height: 32, bgcolor: "#dbeafe", color: "#1d4ed8" }}><PersonRoundedIcon sx={{ fontSize: 18 }} /></Avatar>}
                </Stack>
              ))}
              {sending && <Stack direction="row" spacing={1.2} alignItems="center"><Avatar sx={{ width: 32, height: 32, bgcolor: "#0f172a" }}><AutoAwesomeRoundedIcon sx={{ fontSize: 18 }} /></Avatar><Paper variant="outlined" sx={{ px: 2, py: 1.2, borderRadius: 3 }}><Stack direction="row" spacing={1} alignItems="center"><CircularProgress size={14} /><Typography variant="body2" color="text.secondary">Đang phân tích dữ liệu...</Typography></Stack></Paper></Stack>}
              <div ref={bottomRef} />
            </Stack>
          )}
        </Box>

        <Box sx={{ p: { xs: 1.2, md: 2 }, borderTop: "1px solid #e2e8f0", bgcolor: "#fff" }}>
          <Box sx={{ maxWidth: 920, mx: "auto" }}>
            <Stack direction="row" spacing={1} alignItems="flex-end" sx={{ border: "1px solid #cbd5e1", borderRadius: 3, p: 0.8, "&:focus-within": { borderColor: "#2563eb", boxShadow: "0 0 0 2px rgba(37,99,235,.10)" } }}>
              <TextField fullWidth multiline maxRows={5} variant="standard" inputProps={{ maxLength: 2000 }} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} placeholder="Hỏi về tồn kho, doanh thu, lợi nhuận, đơn hàng..." InputProps={{ disableUnderline: true, sx: { px: 1, py: 0.6, fontSize: 14 } }} />
              <Tooltip title="Gửi câu hỏi"><span><IconButton color="primary" onClick={() => void sendMessage()} disabled={!input.trim() || sending || dataLoading} sx={{ bgcolor: "#2563eb", color: "#fff", borderRadius: 2, "&:hover": { bgcolor: "#1d4ed8" }, "&.Mui-disabled": { bgcolor: "#cbd5e1", color: "#fff" } }}><SendRoundedIcon /></IconButton></span></Tooltip>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", mt: 0.8 }}>AI tự truy vấn API phù hợp để phân tích; chỉ có quyền đọc, không thể sửa sản phẩm, tồn kho hoặc đơn hàng. {input.length.toLocaleString("vi-VN")}/2.000 ký tự · Enter để gửi · Shift + Enter xuống dòng.</Typography>
          </Box>
        </Box>
      </Paper>
    </Box>
  );
}
