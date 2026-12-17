import React, { useEffect, useMemo, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";

import {
  Add,
  ArrowBack,
  DeleteOutline,
  PersonOutline,
  Remove,
  Save,
  ShoppingCartOutlined,
} from "@mui/icons-material";

import axios from "../../../../services/apiClient.js";
import { useNavigate } from "react-router-dom";

import { API_ENDPOINTS } from "../../../../api";

const getProductImageUrl = (value) => {
  const image = String(value || "").trim();
  if (!image) return "/images/no-image.png";
  if (/^(https?:|data:|blob:)/i.test(image) || image.startsWith("/")) return image;
  return image.startsWith("images/") ? `/${image}` : `/images/${image}`;
};

const formatMoney = (value) => {
  return Number(value || 0).toLocaleString("vi-VN") + " đ";
};

const getNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const getBatchAvailableQty = (batch) =>
  Math.max(0, getNumber(batch?.remainingQty) - getNumber(batch?.reservedQty));

const buildFifoBatchPreview = (batches, quantity) => {
  let remaining = Math.max(0, getNumber(quantity));
  const sorted = [...(Array.isArray(batches) ? batches : [])].sort((a, b) => {
    const dateA = new Date(a.importDate || a.created_at || a.createdAt || 0).getTime();
    const dateB = new Date(b.importDate || b.created_at || b.createdAt || 0).getTime();
    return dateA - dateB;
  });
  const allocations = [];
  for (const batch of sorted) {
    if (remaining <= 0) break;
    const availableQty = getBatchAvailableQty(batch);
    const take = Math.min(availableQty, remaining);
    if (take <= 0) continue;
    allocations.push({ batchId: batch._id, batchCode: batch.batchCode || "Chưa có mã lô", qty: take, availableQty, unitCost: getNumber(batch.unitCost) });
    remaining -= take;
  }
  return { allocations, unallocatedQty: remaining };
};

const CreateOrder = () => {
  const navigate = useNavigate();

  // =========================================================
  // DATA
  // =========================================================
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedBatches, setSelectedBatches] = useState([]);
  const [loadingBatches, setLoadingBatches] = useState(false);

  // Search sản phẩm trực tiếp từ API
  const [productSearch, setProductSearch] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(false);

  const [loadingData, setLoadingData] = useState(true);
  const [loadingOrder, setLoadingOrder] = useState(false);

  // =========================================================
  // CUSTOMER
  // =========================================================
  const [customer, setCustomer] = useState(null);
  const [guestCustomerName, setGuestCustomerName] = useState("");
  const [guestCustomerPhone, setGuestCustomerPhone] = useState("");
  const [guestCustomerAddress, setGuestCustomerAddress] = useState("");

  // =========================================================
  // PRODUCT
  // =========================================================
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState("");
  const [quantity, setQuantity] = useState(0);

  // =========================================================
  // ORDER ITEMS
  // =========================================================
  const [items, setItems] = useState([]);

  // =========================================================
  // PAYMENT
  // =========================================================
  const [discount, setDiscount] = useState(0);
  const [shippingFee, setShippingFee] = useState(0);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [paidAmount, setPaidAmount] = useState(0);
  const [paidAmountTouched, setPaidAmountTouched] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("cash");

  const [note, setNote] = useState("");

  // =========================================================
  // LOAD DATA
  // =========================================================
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoadingData(true);

        const customerRes = await axios.get(API_ENDPOINTS.CUSTOMERS, {
          params: {
            page: 1,
            limit: 100,
          },
        });

        const customerData =
          customerRes?.data?.customers || customerRes?.data?.data || [];

        setCustomers(Array.isArray(customerData) ? customerData : []);
        setProducts([]);
      } catch (error) {
        console.error("Load create order data:", error);

        alert(
          error?.response?.data?.message ||
            "Không thể tải dữ liệu khách hàng hoặc sản phẩm",
        );
      } finally {
        setLoadingData(false);
      }
    };

    loadData();
  }, []);

  // =========================================================
  // SEARCH PRODUCTS
  // =========================================================
  useEffect(() => {
    const keyword = productSearch.trim();

    // Chưa nhập gì thì không gọi API
    if (!keyword) {
      setProducts([]);
      setLoadingProducts(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoadingProducts(true);

        const response = await axios.get(API_ENDPOINTS.PRODUCTS, {
          params: {
            search: keyword,
            type: "all",
            page: 1,
            limit: 20,
          },
        });

        const productData =
          response?.data?.products || response?.data?.data || [];

        setProducts(Array.isArray(productData) ? productData : []);
      } catch (error) {
        console.error("Search products:", error);
        setProducts([]);
      } finally {
        setLoadingProducts(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [productSearch]);

  // =========================================================
  // VARIANTS
  // =========================================================
  const variants = useMemo(() => {
    if (!selectedProduct?.variants) return [];

    return Array.isArray(selectedProduct.variants)
      ? selectedProduct.variants
      : [];
  }, [selectedProduct]);

  const selectedVariantData = useMemo(
    () =>
      variants.find(
        (item) =>
          String(item.variantCode || "").trim() === String(selectedVariant || "").trim() ||
          String(item.name || "").trim() === String(selectedVariant || "").trim(),
      ) || null,
    [variants, selectedVariant],
  );

  // Quy cách đóng kiện của phân loại đang chọn.
  const currentPackageQuantity = useMemo(() => {
    const count = Number(selectedVariantData?.packageQuantity);
    return Number.isInteger(count) && count > 0 ? count : 1;
  }, [selectedVariantData]);

  useEffect(() => {
    let active = true;
    const loadBatches = async () => {
      if (!selectedProduct?._id) {
        setSelectedBatches([]);
        return;
      }
      try {
        setLoadingBatches(true);
        const params = { productId: selectedProduct._id, page: 1, limit: 100, onlyRemaining: true, sort: "oldest" };
        if (selectedVariantData?.variantCode) {
          params.variantCode = selectedVariantData.variantCode;
          params.variantName = selectedVariantData.name || "";
        } else if (selectedVariantData?.name) params.variantName = selectedVariantData.name;
        else params.variantCode = "";
        const response = await axios.get(API_ENDPOINTS.INVENTORY_BATCHES, { params });
        const rows = response?.data?.batches || response?.data?.data || [];
        if (active) setSelectedBatches(Array.isArray(rows) ? rows : []);
      } catch (error) {
        console.error("Load order inventory batches:", error);
        if (active) setSelectedBatches([]);
      } finally {
        if (active) setLoadingBatches(false);
      }
    };
    loadBatches();
    return () => { active = false; };
  }, [selectedProduct?._id, selectedVariantData?.variantCode, selectedVariantData?.name]);

  // =========================================================
  // CURRENT PRODUCT PRICE
  // =========================================================
  const currentPrice = useMemo(() => {
    if (!selectedProduct) return 0;

    if (selectedVariant) {
      if (selectedVariantData) return getNumber(selectedVariantData.price);
    }

    return getNumber(selectedProduct.price);
  }, [selectedProduct, selectedVariant, selectedVariantData]);

  // =========================================================
  // CURRENT STOCK
  // =========================================================
  const currentStock = useMemo(() => {
    if (!selectedProduct) return 0;

    let productAvailable = 0;
    if (selectedVariant && selectedVariantData) {
      productAvailable = Number.isFinite(Number(selectedVariantData.availableQty))
        ? Math.max(0, getNumber(selectedVariantData.availableQty))
        : Math.max(0, getNumber(selectedVariantData.qty) - getNumber(selectedVariantData.reservedQty));
    } else {
      productAvailable = Number.isFinite(Number(selectedProduct.availableQty))
        ? Math.max(0, getNumber(selectedProduct.availableQty))
        : Math.max(0, getNumber(selectedProduct.qty) - getNumber(selectedProduct.reservedQty));
    }
    if (loadingBatches) return productAvailable;
    const batchAvailable = selectedBatches.reduce((sum, batch) => sum + getBatchAvailableQty(batch), 0);
    return Math.min(productAvailable, batchAvailable);
  }, [selectedProduct, selectedVariant, selectedVariantData, selectedBatches, loadingBatches]);

  // =========================================================
  // SELECT PRODUCT
  // =========================================================
  const handleSelectProduct = (_, value) => {
    setSelectedProduct(value);
    setQuantity(0);

    // Tự động chọn phân loại đầu tiên
    if (
      value?.variants &&
      Array.isArray(value.variants) &&
      value.variants.length > 0
    ) {
      const firstVariant = value.variants[0];

      setSelectedVariant(firstVariant?.variantCode || firstVariant?.name || "");
    } else {
      setSelectedVariant("");
    }

    // Giữ ô search gọn sau khi chọn
    setProductSearch("");
  };

  // Cộng thêm đúng 1 kiện vào số lượng đang chọn.
  const handleAddOnePackage = () => {
    if (!selectedProduct || variants.length === 0) return;
    const nextQty = getNumber(quantity) + currentPackageQuantity;
    if (nextQty > currentStock) {
      alert(
        `Không đủ số lượng khả dụng: 1 kiện có ${currentPackageQuantity} cái, hiện chỉ còn ${currentStock} cái.`,
      );
      return;
    }
    setQuantity(nextQty);
  };

  // =========================================================
  // ADD PRODUCT
  // =========================================================
  const handleAddProduct = async () => {
    if (!selectedProduct) {
      alert("Vui lòng chọn sản phẩm");
      return;
    }

    const qty = getNumber(quantity);
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      alert("Số lượng phải là số nguyên lớn hơn 0");
      return;
    }

    try {
      // Đọc lại tồn khả dụng ngay trước khi thêm vào đơn để tránh dùng số tồn cũ.
      const keyword = selectedProduct.code || selectedProduct.title || "";
      const latestResponse = await axios.get(API_ENDPOINTS.PRODUCTS, {
        params: { search: keyword, type: "all", page: 1, limit: 100 },
      });
      const latestProducts = latestResponse?.data?.products || [];
      const freshProduct = latestProducts.find(
        (product) => String(product._id) === String(selectedProduct._id),
      );
      if (!freshProduct) {
        alert("Không tải được tồn kho mới nhất của sản phẩm. Vui lòng tìm lại sản phẩm.");
        return;
      }

      const variant = (freshProduct.variants || []).find(
        (item) =>
          String(item.variantCode || "").trim() === String(selectedVariant || "").trim() ||
          String(item.name || "").trim() === String(selectedVariant || "").trim(),
      );
      if (selectedVariant && !variant) {
        alert("Biến thể vừa thay đổi hoặc không còn tồn tại. Vui lòng chọn lại.");
        return;
      }
      const productAvailable = selectedVariant
        ? getNumber(variant?.availableQty ?? (getNumber(variant?.qty) - getNumber(variant?.reservedQty)))
        : getNumber(freshProduct.availableQty ?? (getNumber(freshProduct.qty) - getNumber(freshProduct.reservedQty)));
      const batchResponse = await axios.get(API_ENDPOINTS.INVENTORY_BATCHES, {
        params: {
          productId: freshProduct._id, page: 1, limit: 100, onlyRemaining: true, sort: "oldest",
          ...(variant?.variantCode ? { variantCode: variant.variantCode, variantName: variant.name || "" } : variant?.name ? { variantName: variant.name } : { variantCode: "" }),
        },
      });
      const freshBatches = batchResponse?.data?.batches || [];
      const batchAvailable = freshBatches.reduce((sum, batch) => sum + getBatchAvailableQty(batch), 0);
      const freshStock = Math.min(productAvailable, batchAvailable);
      if (qty > freshStock) {
        setSelectedProduct(freshProduct);
        setSelectedBatches(freshBatches);
        alert("Tồn khả dụng theo lô hiện tại: chỉ còn " + Math.max(0, freshStock) + " cái.");
        return;
      }
      const batchPreview = buildFifoBatchPreview(freshBatches, qty);
      if (batchPreview.unallocatedQty > 0) {
        alert("Các lô chưa đủ số lượng. Còn thiếu " + batchPreview.unallocatedQty + " cái.");
        return;
      }

      const variantCode = String(variant?.variantCode || "").trim();
      const variantName = String(variant?.name || selectedVariant || "").trim();
      const price = variant ? getNumber(variant.price) : getNumber(freshProduct.price);
      const existingIndex = items.findIndex((item) =>
        String(item.productId) === String(freshProduct._id) &&
        (variantCode
          ? String(item.variantCode || "") === variantCode
          : String(item.variantName || "") === variantName),
      );

      if (existingIndex >= 0) {
        const newItems = [...items];
        const newQty = getNumber(newItems[existingIndex].qty) + qty;
        if (newQty > freshStock) {
          alert("Sản phẩm chỉ còn " + freshStock + " cái khả dụng.");
          return;
        }
        newItems[existingIndex] = {
          ...newItems[existingIndex],
          qty: newQty,
          stock: freshStock,
          batchLots: freshBatches,
          batchPreview: buildFifoBatchPreview(freshBatches, newQty).allocations,
          total: newQty * newItems[existingIndex].price,
        };
        setItems(newItems);
      } else {
        setItems((prev) => [...prev, {
          productId: freshProduct._id,
          productTitle: freshProduct.title || "",
          productCode: freshProduct.code || freshProduct.productCode || freshProduct.sku || "",
          variantName,
          variantCode,
          price,
          unitCost: getNumber(variant?.unitCost ?? freshProduct.unitCost),
          qty,
          stock: freshStock,
          batchLots: freshBatches,
          batchPreview: batchPreview.allocations,
          thumbnail: freshProduct.thumbnail || "",
          total: price * qty,
        }]);
      }

      setSelectedProduct(null);
      setSelectedVariant("");
      setQuantity(0);
    } catch (error) {
      console.error("Refresh product stock:", error);
      alert(error?.response?.data?.message || "Không thể lấy tồn kho mới nhất. Vui lòng thử lại.");
    }
  };

  // =========================================================
  // UPDATE ITEM QTY
  // =========================================================
  const handleChangeItemQty = (index, change) => {
    setItems((prev) => {
      const newItems = [...prev];
      const item = newItems[index];

      const newQty = item.qty + change;

      if (newQty <= 0) {
        newItems.splice(index, 1);
        return newItems;
      }

      if (newQty > item.stock) {
        alert(`Sản phẩm chỉ còn ${item.stock} cái khả dụng.`);
        return prev;
      }

      const batchPreview = buildFifoBatchPreview(item.batchLots || [], newQty);
      if (batchPreview.unallocatedQty > 0) {
        alert("Các lô hiện có chỉ đủ " + (newQty - batchPreview.unallocatedQty) + " cái.");
        return prev;
      }
      newItems[index] = {
        ...item,
        qty: newQty,
        batchPreview: batchPreview.allocations,
        total: newQty * item.price,
      };

      return newItems;
    });
  };

  // =========================================================
  // REMOVE ITEM
  // =========================================================
  const handleRemoveItem = (index) => {
    setItems((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
  };

  // =========================================================
  // CALCULATE
  // =========================================================
  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => sum + getNumber(item.total), 0);
  }, [items]);

  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal - getNumber(discount) + getNumber(shippingFee));
  }, [subtotal, discount, shippingFee]);
  // Tự động cập nhật số tiền đã thanh toán bằng tổng tiền
  useEffect(() => {
    if (!paidAmountTouched) setPaidAmount(totalAmount);
  }, [totalAmount, paidAmountTouched]);
  const debt = useMemo(() => {
    return Math.max(0, totalAmount - getNumber(paidAmount));
  }, [totalAmount, paidAmount]);

  // =========================================================
  // CREATE ORDER
  // =========================================================
  const handleCreateOrder = async () => {
    if (items.length === 0) {
      alert("Vui lòng thêm ít nhất một sản phẩm");
      return;
    }

    if (!customer && (!guestCustomerName.trim() || !guestCustomerPhone.trim() || !guestCustomerAddress.trim())) {
      alert("Vui lòng nhập tên, số điện thoại và địa chỉ nhận hàng cho khách lẻ.");
      return;
    }

    const paid = getNumber(paidAmount);
    if (!Number.isFinite(paid) || paid < 0 || paid > totalAmount) {
      alert("Số tiền thanh toán phải từ 0 đến tổng tiền đơn hàng.");
      return;
    }

    try {
      setLoadingOrder(true);

      const payload = {
        customerId: customer?._id || null,
        customerName: customer ? customer.name : guestCustomerName.trim(),
        customerPhone: customer ? customer.phone : guestCustomerPhone.trim(),
        customerAddress: customer ? customer.address : guestCustomerAddress.trim(),

        items: items.map((item) => ({
          productId: item.productId,
          variantName: item.variantName || "",
          variantCode: item.variantCode || "",

          // Giá vốn variant
          unitCost: getNumber(item.unitCost),

          qty: Number(item.qty),

        })),

        discount: getNumber(discount),
        shippingFee: getNumber(shippingFee),
        trackingNumber: trackingNumber.trim(),
        paidAmount: paid,

        paymentMethod,

        note: note?.trim() || "",
      };

      const response = await axios.post(API_ENDPOINTS.ORDER, payload);

      const order = response?.data?.order;

      if (!order?._id) {
        throw new Error("Không nhận được thông tin hóa đơn");
      }

      navigate(`/admin/invoices/${order._id}`);
    } catch (error) {
      console.error("Create order:", error);

      alert(
        error?.response?.data?.message ||
          error?.message ||
          "Không thể tạo hóa đơn",
      );
    } finally {
      setLoadingOrder(false);
    }
  };

  // =========================================================
  // LOADING
  // =========================================================
  if (loadingData) {
    return (
      <Box
        sx={{
          minHeight: "70vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Stack spacing={2} alignItems="center">
          <CircularProgress />
          <Typography color="text.secondary">Đang tải dữ liệu...</Typography>
        </Stack>
      </Box>
    );
  }

  // =========================================================
  // UI
  // =========================================================
  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: "1600px",
        mx: "auto",
        px: {
          xs: 1,
          sm: 2,
          md: 3,
        },
        pb: { xs: 12, sm: 4 },
        minWidth: 0,
        "& .MuiCard-root": {
          borderRadius: { xs: 2.5, sm: 3 },
          borderColor: "#e2e8f0",
          backgroundImage: "none",
          boxShadow: "0 2px 12px rgba(15, 23, 42, 0.035)",
          overflow: "hidden",
        },
        "& .MuiCardContent-root": {
          p: { xs: 1.5, sm: 2.5 },
          "&:last-child": { pb: { xs: 1.5, sm: 2.5 } },
        },
        "& .MuiOutlinedInput-root": {
          borderRadius: 2,
          backgroundColor: "#fff",
        },
        "& .MuiButton-root": {
          borderRadius: 2,
          textTransform: "none",
          fontWeight: 700,
        },
      }}
    >
      {/* =====================================================
          HEADER
      ===================================================== */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          mb: 2,
          flexWrap: "wrap",
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <IconButton onClick={() => navigate(-1)}>
            <ArrowBack />
          </IconButton>

          <Box>
            <Typography
              variant="h5"
              fontWeight={800}
              sx={{ fontSize: { xs: 21, sm: 25 }, letterSpacing: "-0.4px", color: "#0f172a" }}
            >
              Tạo đơn hàng
            </Typography>

            <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12.5 }}>
              Chọn khách hàng, thêm sản phẩm và xác nhận thanh toán
            </Typography>
          </Box>
        </Stack>

        <Button
          variant="contained"
          size="large"
          startIcon={
            loadingOrder ? (
              <CircularProgress size={18} color="inherit" />
            ) : (
              <Save />
            )
          }
          disabled={loadingOrder || items.length === 0}
          onClick={handleCreateOrder}
          sx={{
            minWidth: { xs: 128, sm: 160 },
            minHeight: 42,
            fontWeight: 800,
            borderRadius: 2,
            boxShadow: "0 5px 14px rgba(25, 118, 210, 0.2)",
            display: { xs: "none", sm: "inline-flex" },
          }}
        >
          {loadingOrder ? "Đang lưu..." : "Tạo hóa đơn"}
        </Button>
      </Box>

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          flexWrap: "wrap",
          mb: 2,
          px: 1.5,
          py: 1.25,
          borderRadius: 2.5,
          background: "linear-gradient(110deg, #eff6ff 0%, #f8fbff 100%)",
          border: "1px solid #dbeafe",
        }}
      >
        <Chip size="small" color="primary" label={`${items.length} mặt hàng`} />
        <Typography variant="body2" color="text.secondary">
          {items.reduce((sum, item) => sum + getNumber(item.qty), 0)} sản phẩm
        </Typography>
        <Box sx={{ flex: 1 }} />
        <Typography variant="body2" fontWeight={700} color="primary.main">
          {formatMoney(totalAmount)}
        </Typography>
      </Box>

      <Grid container spacing={{ xs: 1.5, sm: 2 }} alignItems="flex-start">
        {/* ===================================================
            LEFT
        =================================================== */}
        <Grid item xs={12} lg={8}>
          <Stack spacing={{ xs: 1.25, sm: 1.75 }}>
            {/* CUSTOMER */}
            <Card
              elevation={0}
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <CardContent sx={{ p: { xs: 1.25, sm: 1.75 }, "&:last-child": { pb: { xs: 1.25, sm: 1.75 } } }}>
                <Stack direction="row" alignItems="center" spacing={0.75} mb={1}>
                  <PersonOutline sx={{ fontSize: 19 }} />

                  <Typography fontWeight={700} fontSize={14.5}>
                    Khách hàng
                  </Typography>
                </Stack>

                <Autocomplete
                  fullWidth
                  options={customers}
                  value={customer}
                  onChange={(_, value) => setCustomer(value)}
                  getOptionLabel={(option) => {
                    if (!option) return "";

                    const name = option.name || "";
                    const phone = option.phone || "";

                    return phone ? `${name} - ${phone}` : name;
                  }}
                  isOptionEqualToValue={(option, value) =>
                    option?._id === value?._id
                  }
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Tìm khách hàng"
                      placeholder="Nhập tên hoặc số điện thoại"
                      fullWidth
                    />
                  )}
                />

                {!customer && (
                  <Grid container spacing={1.25} sx={{ mt: 0.25 }}>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth required size="small" label="Tên khách hàng" value={guestCustomerName} onChange={(e) => setGuestCustomerName(e.target.value)} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth required size="small" label="Số điện thoại" value={guestCustomerPhone} onChange={(e) => setGuestCustomerPhone(e.target.value)} inputProps={{ maxLength: 20 }} />
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <TextField fullWidth required size="small" label="Địa chỉ nhận hàng" value={guestCustomerAddress} onChange={(e) => setGuestCustomerAddress(e.target.value)} />
                    </Grid>
                    <Grid item xs={12}>
                      <Typography variant="caption" color="text.secondary">Khách lẻ không cần tạo hồ sơ khách hàng. Thông tin này sẽ được lưu trực tiếp trên đơn.</Typography>
                    </Grid>
                  </Grid>
                )}

                {customer && (
                  <Paper
                    variant="outlined"
                    sx={{
                      mt: 1.5,
                      p: 1.5,
                      borderRadius: 2,
                      backgroundColor: "background.default",
                    }}
                  >
                    <Grid container spacing={1}>
                      <Grid item xs={12} sm={4}>
                        <Typography variant="caption" color="text.secondary">
                          Khách hàng
                        </Typography>

                        <Typography fontWeight={600}>
                          {customer.name || "-"}
                        </Typography>
                      </Grid>

                      <Grid item xs={12} sm={4}>
                        <Typography variant="caption" color="text.secondary">
                          Điện thoại
                        </Typography>

                        <Typography fontWeight={600}>
                          {customer.phone || "-"}
                        </Typography>
                      </Grid>

                      <Grid item xs={12} sm={4}>
                        <Typography variant="caption" color="text.secondary">
                          Địa chỉ
                        </Typography>

                        <Typography fontWeight={600}>
                          {customer.address || "-"}
                        </Typography>
                      </Grid>
                    </Grid>
                  </Paper>
                )}
              </CardContent>
            </Card>

            {/* PRODUCT */}
            <Card
              elevation={0}
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <CardContent>
                <Stack direction="row" alignItems="center" spacing={1} mb={2}>
                  <ShoppingCartOutlined />

                  <Typography fontWeight={700} fontSize={17}>
                    Sản phẩm
                  </Typography>
                </Stack>

                {/* SEARCH PRODUCT */}
                <Autocomplete
                  fullWidth
                  options={products}
                  value={selectedProduct}
                  loading={loadingProducts}
                  onChange={handleSelectProduct}
                  onInputChange={(_, value) => {
                    setProductSearch(value);
                  }}
                  // BE đã search nên không lọc lại ở MUI
                  filterOptions={(options) => options}
                  getOptionLabel={(option) => {
                    if (!option) return "";

                    return option.title || option.name || option.code || "";
                  }}
                  isOptionEqualToValue={(option, value) =>
                    option?._id === value?._id
                  }
                  noOptionsText={
                    productSearch.trim()
                      ? "Không tìm thấy sản phẩm"
                      : "Nhập tên hoặc mã sản phẩm để tìm"
                  }
                  loadingText="Đang tìm sản phẩm..."
                  renderOption={(props, option) => (
                    <Box
                      component="li"
                      {...props}
                      key={option._id}
                      sx={{
                        display: "flex",
                        gap: 1.5,
                        alignItems: "center",
                      }}
                    >
                      {option.thumbnail ? (
                        <Box
                          component="img"
                          src={getProductImageUrl(option.thumbnail)}
                          alt={option.title || option.name || ""}
                          sx={{
                            width: 45,
                            height: 45,
                            objectFit: "contain",
                            borderRadius: 1,
                            border: "1px solid",
                            borderColor: "divider",
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <Box
                          sx={{
                            width: 45,
                            height: 45,
                            borderRadius: 1,
                            backgroundColor: "grey.100",
                            flexShrink: 0,
                          }}
                        />
                      )}

                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography fontWeight={600} noWrap>
                          {option.title || option.name || "-"}
                        </Typography>

                        {option.code && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            display="block"
                          >
                            Mã: {option.code}
                          </Typography>
                        )}

                        <Typography variant="caption" color="text.secondary">
                          {formatMoney(
                            option?.variants?.length > 0
                              ? option.variants[0]?.price
                              : option.price,
                          )}
                          {" · "}
                          Khả dụng {getNumber(option.availableQty ?? option.qty)}
                        </Typography>
                      </Box>
                    </Box>
                  )}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Tìm sản phẩm"
                      placeholder="Nhập tên, mã, thương hiệu, phân loại..."
                      fullWidth
                      InputProps={{
                        ...params.InputProps,
                        endAdornment: (
                          <>
                            {loadingProducts ? (
                              <CircularProgress color="inherit" size={20} />
                            ) : null}

                            {params.InputProps.endAdornment}
                          </>
                        ),
                      }}
                    />
                  )}
                />

                {/* VARIANT + QTY + ADD */}
                <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
                  <Grid item xs={12} md={9}>
                    <TextField
                      select
                      fullWidth
                      label="Phân loại"
                      value={selectedVariant}
                      onChange={(e) => {
                        setSelectedVariant(e.target.value);
                        setQuantity(0);
                      }}
                      disabled={!selectedProduct || variants.length === 0}
                    >
                      {variants.length === 0 ? (
                        <MenuItem value="">Không có phân loại</MenuItem>
                      ) : (
                        variants.map((variant, index) => (
                          <MenuItem
                            key={`${variant.name}-${index}`}
                            value={variant.variantCode || variant.name}
                          >
                            <Box
                              sx={{
                                width: "100%",
                                display: "flex",
                                justifyContent: "space-between",
                                gap: 2,
                              }}
                            >
                              <span>{variant.name}</span>

                              <Typography
                                component="span"
                                variant="body2"
                                color="text.secondary"
                              >
                                {formatMoney(variant.price)} · Khả dụng{" "}
                                {getNumber(variant.availableQty ?? variant.qty)} ·{" "}
                                {Math.max(
                                  1,
                                  Number(variant.packageQuantity) || 1,
                                )}{" "}
                                cái/kiện
                              </Typography>
                            </Box>
                          </MenuItem>
                        ))
                      )}
                    </TextField>
                  </Grid>

                  <Grid item xs={6} sm={3} md={1.5}>
                    <TextField
                      fullWidth
                      type="number"
                      label="SL"
                      value={quantity}
                      onChange={(e) => {
                        const value = e.target.value;

                        // Cho phép xóa hết số
                        if (value === "") {
                          setQuantity("");
                          return;
                        }

                        let number = Number(value);

                        // Không cho số âm
                        if (number < 0) {
                          number = 0;
                        }

                        // Không vượt quá số lượng khả dụng
                        if (currentStock > 0) {
                          number = Math.min(number, currentStock);
                        }

                        setQuantity(number);
                      }}
                      inputProps={{
                        min: 0,
                        max: currentStock > 0 ? currentStock : undefined,
                      }}
                      disabled={!selectedProduct}
                    />
                  </Grid>

                  <Grid item xs={6} sm={3} md={1.5}>
                    <Button
                      fullWidth
                      variant="contained"
                      startIcon={<Add />}
                      onClick={handleAddProduct}
                      disabled={!selectedProduct}
                      sx={{
                        height: "56px",
                        borderRadius: 1.5,
                        fontWeight: 700,
                      }}
                    >
                      Thêm
                    </Button>
                  </Grid>
                </Grid>

                {/* NÚT CỘNG 1 KIỆN VÀ THÀNH TIỀN DỰ KIẾN */}
                {selectedProduct && variants.length > 0 && (
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1.5}
                    alignItems={{ xs: "stretch", sm: "center" }}
                    sx={{ mt: 1.5 }}
                  >
                    <Button
                      variant="outlined"
                      startIcon={<Add />}
                      onClick={handleAddOnePackage}
                      disabled={
                        currentStock <= 0 ||
                        getNumber(quantity) + currentPackageQuantity >
                          currentStock
                      }
                    >
                      +1 kiện ({currentPackageQuantity} cái)
                    </Button>
                    <Typography variant="body2" color="text.secondary">
                      Số lượng mua: {getNumber(quantity)} cái
                    </Typography>
                    <Typography
                      fontWeight={700}
                      sx={{ ml: { sm: "auto !important" } }}
                    >
                      Thành tiền:{" "}
                      {formatMoney(currentPrice * getNumber(quantity))}
                    </Typography>
                  </Stack>
                )}

                {/* CURRENT PRODUCT INFO */}
                {selectedProduct && (
                  <Paper
                    variant="outlined"
                    sx={{
                      mt: 1.5,
                      p: 1.5,
                      borderRadius: 2,
                    }}
                  >
                    <Stack
                      direction={{
                        xs: "column",
                        sm: "row",
                      }}
                      justifyContent="space-between"
                      spacing={1}
                    >
                      <Box>
                        <Typography fontWeight={600}>
                          {selectedProduct.title}
                        </Typography>

                        {selectedVariant && (
                          <Typography variant="body2" color="text.secondary">
                            Phân loại: {selectedVariant}
                          </Typography>
                        )}
                      </Box>

                      <Stack direction="row" spacing={2}>
                        <Typography fontWeight={700}>
                          {formatMoney(currentPrice)}
                        </Typography>

                        <Chip
                          size="small"
                          label={`Khả dụng ${currentStock}`}
                          color={currentStock > 0 ? "success" : "error"}
                        />
                      </Stack>
                    </Stack>
                  </Paper>
                )}
                {selectedProduct && (
                  <Paper variant="outlined" sx={{ mt: 1, p: 1.25, borderRadius: 2 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                      <Typography fontWeight={700} variant="body2">Lô hàng trong kho</Typography>
                      <Chip size="small" label={loadingBatches ? "Đang tải..." : selectedBatches.length + " lô"} />
                    </Stack>
                    {loadingBatches ? (
                      <Typography variant="caption" color="text.secondary">Đang tải mã lô...</Typography>
                    ) : selectedBatches.length ? (
                      <Stack spacing={0.5}>
                        {[...selectedBatches].sort((a,b) => new Date(a.importDate || a.created_at || a.createdAt || 0) - new Date(b.importDate || b.created_at || b.createdAt || 0)).map((batch) => (
                          <Stack key={batch._id} direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={0.5} sx={{ py: 0.5, borderBottom: "1px solid", borderColor: "divider" }}>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" fontWeight={700}>{batch.batchCode || "Chưa có mã lô"}</Typography>
                              <Typography variant="caption" color="text.secondary">{batch.importDate ? new Date(batch.importDate).toLocaleDateString("vi-VN") : "Ngày nhập chưa rõ"}</Typography>
                            </Box>
                            <Typography variant="body2">Còn {getBatchAvailableQty(batch)} / {getNumber(batch.remainingQty)} cái</Typography>
                          </Stack>
                        ))}
                      </Stack>
                    ) : (
                      <Typography variant="caption" color="error">Không tìm thấy lô còn hàng cho phân loại này.</Typography>
                    )}
                  </Paper>
                )}
              </CardContent>
            </Card>

            {/* ITEMS */}
            <Card
              elevation={0}
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <CardContent sx={{ p: 0 }}>
                <Box sx={{ p: 2 }}>
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                  >
                    <Typography fontWeight={700} fontSize={17}>
                      Danh sách sản phẩm
                    </Typography>

                    <Chip label={`${items.length} sản phẩm`} size="small" />
                  </Stack>
                </Box>

                <Divider />
                {items.length === 0 ? (
                  <Box
                    sx={{
                      py: 8,
                      textAlign: "center",
                      color: "text.secondary",
                    }}
                  >
                    <ShoppingCartOutlined
                      sx={{
                        fontSize: 48,
                        opacity: 0.35,
                        mb: 1,
                      }}
                    />

                    <Typography>Chưa có sản phẩm trong hóa đơn</Typography>

                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      Tìm và thêm sản phẩm ở phía trên
                    </Typography>
                  </Box>
                ) : (
                  <Stack divider={<Divider />}>
                    {items.map((item, index) => (
                      <Box
                        key={`${item.productId}-${item.variantName}-${index}`}
                        sx={{
                          p: 1.5,
                          "&:hover": {
                            backgroundColor: "action.hover",
                          },
                        }}
                      >
                        <Stack
                          direction={{
                            xs: "column",
                            sm: "row",
                          }}
                          spacing={1.5}
                          alignItems={{
                            xs: "stretch",
                            sm: "center",
                          }}
                        >
                          {/* IMAGE */}
                          {item.thumbnail ? (
                            <Box
                              component="img"
                              src={getProductImageUrl(item.thumbnail)}
                              alt={item.productTitle}
                              sx={{
                                width: 60,
                                height: 60,
                                objectFit: "contain",
                                borderRadius: 1.5,
                                border: "1px solid",
                                borderColor: "divider",
                                flexShrink: 0,
                              }}
                            />
                          ) : (
                            <Box
                              sx={{
                                width: 60,
                                height: 60,
                                borderRadius: 1.5,
                                backgroundColor: "grey.100",
                                flexShrink: 0,
                              }}
                            />
                          )}

                          {/* PRODUCT */}
                          <Box
                            sx={{
                              flex: 1,
                              minWidth: 0,
                            }}
                          >
                            <Typography fontWeight={600} noWrap>
                              {item.productTitle}
                            </Typography>

                            {item.variantName && (
                              <Typography
                                variant="body2"
                                color="text.secondary"
                              >
                                Phân loại: {item.variantName}
                              </Typography>
                            )}

                            <Box sx={{ mt: 0.5, display: "flex", gap: 0.5, flexWrap: "wrap", alignItems: "center" }}>
                              <Typography variant="caption" color="text.secondary">Lô FIFO:</Typography>
                              {(item.batchPreview || []).map((allocation) => (
                                <Chip key={allocation.batchId} size="small" variant="outlined" color="info" label={allocation.batchCode + " · " + allocation.qty} />
                              ))}
                              {!(item.batchPreview || []).length && <Typography variant="caption" color="error">Chưa có lô phân bổ</Typography>}
                            </Box>
                            <Typography variant="body2" color="text.secondary">
                              {formatMoney(item.price)}
                            </Typography>
                          </Box>

                          <Chip
                            size="small"
                            variant="outlined"
                            label={`Tồn khả dụng lúc thêm: ${item.stock}`}
                            color={item.stock > 0 ? "success" : "error"}
                          />

                          {/* QTY */}
                          <Stack
                            direction="row"
                            alignItems="center"
                            sx={{
                              border: "1px solid",
                              borderColor: "divider",
                              borderRadius: 1.5,
                              width: "fit-content",
                            }}
                          >
                            <IconButton
                              size="small"
                              onClick={() => handleChangeItemQty(index, -1)}
                            >
                              <Remove fontSize="small" />
                            </IconButton>

                            <Typography
                              sx={{
                                minWidth: 35,
                                textAlign: "center",
                                fontWeight: 700,
                              }}
                            >
                              {item.qty}
                            </Typography>

                            <IconButton
                              size="small"
                              onClick={() => handleChangeItemQty(index, 1)}
                            >
                              <Add fontSize="small" />
                            </IconButton>
                          </Stack>

                          {/* TOTAL */}
                          <Typography
                            sx={{
                              minWidth: {
                                sm: 110,
                              },
                              textAlign: {
                                xs: "left",
                                sm: "right",
                              },
                              fontWeight: 700,
                            }}
                          >
                            {formatMoney(item.total)}
                          </Typography>

                          {/* DELETE */}
                          <IconButton
                            color="error"
                            onClick={() => handleRemoveItem(index)}
                          >
                            <DeleteOutline />
                          </IconButton>
                        </Stack>
                      </Box>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>

            {/* NOTE */}
            <Card
              elevation={0}
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <CardContent sx={{ p: { xs: 1.25, sm: 1.75 }, "&:last-child": { pb: { xs: 1.25, sm: 1.75 } } }}>
                <Typography fontWeight={700} fontSize={14} mb={0.75}>
                  Ghi chú
                </Typography>

                <TextField
                  fullWidth
                  multiline
                  minRows={2}
                  size="small"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi chú cho đơn hàng..."
                />
              </CardContent>
            </Card>
          </Stack>
        </Grid>

        {/* ===================================================
            RIGHT - PAYMENT
        =================================================== */}
        <Grid item xs={12} lg={4}>
          <Box
            sx={{
              position: {
                lg: "sticky",
              },
              top: {
                lg: 16,
              },
            }}
          >
            <Card
              elevation={0}
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <CardContent sx={{ p: { xs: 1.25, sm: 1.75 }, "&:last-child": { pb: { xs: 1.25, sm: 1.75 } } }}>
                <Typography variant="subtitle1" fontWeight={800} fontSize={15} mb={1.25}>
                  Thanh toán
                </Typography>

                {/* SUBTOTAL */}
                <Stack direction="row" justifyContent="space-between" mb={1}>
                  <Typography color="text.secondary">Tạm tính</Typography>

                  <Typography fontWeight={600}>
                    {formatMoney(subtotal)}
                  </Typography>
                </Stack>

                {/* DISCOUNT */}
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Giảm giá"
                  value={discount}
                  onChange={(e) =>
                    setDiscount(Math.max(0, Number(e.target.value) || 0))
                  }
                  inputProps={{ min: 0 }}
                  size="small"
                  sx={{ mb: 1 }}
                />

                <TextField
                  fullWidth
                  size="small"
                  label="Mã vận đơn (nếu đã có)"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="Nhập hoặc dán mã vận đơn"
                  sx={{ mb: 1.25 }}
                />

                {/* SHIPPING */}
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Phí giao hàng"
                  value={shippingFee}
                  onChange={(e) =>
                    setShippingFee(Math.max(0, Number(e.target.value) || 0))
                  }
                  inputProps={{ min: 0 }}
                  size="small"
                  sx={{ mb: 1.25 }}
                />

                <Divider sx={{ mb: 1.25 }} />

                {/* TOTAL */}
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  mb={1.25}
                >
                  <Typography fontWeight={700} fontSize={14}>
                    Tổng tiền
                  </Typography>

                  <Typography fontWeight={800} fontSize={18}>
                    {formatMoney(totalAmount)}
                  </Typography>
                </Stack>

                {/* PAID */}
                <TextField
                  fullWidth
                  type="number"
                  label="Đã thanh toán"
                  value={paidAmount}
                  onChange={(e) => {
                    setPaidAmountTouched(true);
                    setPaidAmount(Math.max(0, Number(e.target.value) || 0));
                  }}
                  inputProps={{
                    min: 0,
                    max: totalAmount,
                  }}
                  size="small"
                  sx={{ mb: 1.25 }}
                />

                {/* DEBT */}
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1,
                    mb: 1.25,
                    borderRadius: 2,
                  }}
                >
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                  >
                    <Typography color="text.secondary">Còn nợ</Typography>

                    <Typography fontWeight={800} fontSize={16}>
                      {formatMoney(debt)}
                    </Typography>
                  </Stack>
                </Paper>

                {/* PAYMENT METHOD */}
                <TextField
                  select
                  fullWidth
                  label="Phương thức thanh toán"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  size="small"
                  sx={{ mb: 1.25 }}
                >
                  <MenuItem value="cash">💵 Tiền mặt</MenuItem>

                  <MenuItem value="transfer">🏦 Chuyển khoản</MenuItem>

                  <MenuItem value="cod">🚚 COD</MenuItem>

                  <MenuItem value="debt">📒 Công nợ</MenuItem>
                </TextField>

                <Divider sx={{ mb: 2 }} />

                {/* ITEM SUMMARY */}
                <Stack spacing={0.6} mb={1.25}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" color="text.secondary">
                      Số mặt hàng
                    </Typography>

                    <Typography variant="body2">{items.length}</Typography>
                  </Stack>

                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" color="text.secondary">
                      Tổng số lượng
                    </Typography>

                    <Typography variant="body2">
                      {items.reduce(
                        (sum, item) => sum + getNumber(item.qty),
                        0,
                      )}
                    </Typography>
                  </Stack>
                </Stack>

                {/* CREATE */}
                <Button
                  fullWidth
                  size="large"
                  variant="contained"
                  startIcon={
                    loadingOrder ? (
                      <CircularProgress size={20} color="inherit" />
                    ) : (
                      <Save />
                    )
                  }
                  disabled={loadingOrder || items.length === 0}
                  onClick={handleCreateOrder}
                  sx={{
                    height: 44,
                    borderRadius: 2,
                    fontSize: 16,
                    fontWeight: 800,
                  }}
                >
                  {loadingOrder ? "Đang tạo hóa đơn..." : "Tạo hóa đơn"}
                </Button>
              </CardContent>
            </Card>
          </Box>
        </Grid>
      </Grid>

      {/* Thanh thao tác cố định trên mobile */}
      <Box
        sx={{
          display: { xs: "flex", sm: "none" },
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 1200,
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1.5,
          px: 2,
          py: 1.25,
          bgcolor: "rgba(255,255,255,0.97)",
          borderTop: "1px solid #e2e8f0",
          boxShadow: "0 -6px 20px rgba(15,23,42,0.08)",
          backdropFilter: "blur(12px)",
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary">Tổng thanh toán</Typography>
          <Typography fontWeight={800} color="primary.main" sx={{ fontSize: 17, lineHeight: 1.25 }}>
            {formatMoney(totalAmount)}
          </Typography>
        </Box>
        <Button
          variant="contained"
          disabled={loadingOrder || items.length === 0}
          onClick={handleCreateOrder}
          startIcon={loadingOrder ? <CircularProgress size={17} color="inherit" /> : <Save />}
          sx={{ minWidth: 145, minHeight: 44, boxShadow: "0 5px 14px rgba(25,118,210,.22)" }}
        >
          {loadingOrder ? "Đang lưu..." : "Tạo đơn hàng"}
        </Button>
      </Box>
    </Box>
  );
};

export default CreateOrder;
