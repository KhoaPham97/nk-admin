import React, { useRef, useState } from "react";
import {
  Alert, Box, Button, Card, CardContent, CircularProgress, Divider, Stack, Typography,
} from "@mui/material";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import { read, utils, writeFile } from "xlsx";
import apiClient from "../../../../services/apiClient.js";

type ProductRow = Record<string, any> & { _id: string; title?: string };

const SHEET_NAME = "Products";
const HEADERS = [
  "ID sản phẩm", "Tên sản phẩm", "Thương hiệu", "Loại (1/2/3)", "Giá bán", "Giá gốc",
  "ID danh mục", "Tên danh mục", "Chi tiết", "Mô tả", "Hiển thị (Có/Không)",
  "Xe tương thích (ngăn cách dấu phẩy)",
];

const getProductList = (payload: any): ProductRow[] => {
  const data = payload?.data ?? payload;
  if (Array.isArray(data)) return data;
  return data?.products ?? data?.items ?? data?.results ?? [];
};

const toExcelRow = (product: ProductRow) => ({
  [HEADERS[0]]: String(product._id ?? product.id ?? ""),
  [HEADERS[1]]: product.title ?? product.name ?? "",
  [HEADERS[2]]: product.brand ?? "",
  [HEADERS[3]]: String(product.type ?? ""),
  [HEADERS[4]]: Number(product.price) || 0,
  [HEADERS[5]]: Number(product.originalPrice) || 0,
  [HEADERS[6]]: product.categoryId ? String(product.categoryId) : "",
  [HEADERS[7]]: product.category ?? "",
  [HEADERS[8]]: product.detail ?? "",
  [HEADERS[9]]: product.description ?? "",
  [HEADERS[10]]: product.isVisible === false ? "Không" : "Có",
  [HEADERS[11]]: Array.isArray(product.compatibleVehicles)
    ? product.compatibleVehicles.join(", ")
    : String(product.compatibleVehicles ?? ""),
});

const ProductsExcel = () => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");

  const loadAllProducts = async () => {
    const all: ProductRow[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const response = await apiClient.get("/products", { params: { page, limit: 100, type: "all" } });
      const products = getProductList(response.data);
      all.push(...products);
      const pagination = response.data?.pagination ?? response.data?.data?.pagination ?? {};
      totalPages = Number(pagination.totalPages) || (products.length < 100 ? page : page + 1);
      page += 1;
      if (page > 1000) throw new Error("Dừng tải vì số trang vượt ngưỡng an toàn.");
    } while (page <= totalPages);
    return all;
  };

  const exportExcel = async () => {
    setExporting(true); setMessage(""); setError(""); setSummary("");
    try {
      const products = await loadAllProducts();
      const worksheet = utils.json_to_sheet(products.map(toExcelRow), { header: HEADERS });
      worksheet["!cols"] = [
        { wch: 26 }, { wch: 45 }, { wch: 20 }, { wch: 14 }, { wch: 16 }, { wch: 16 },
        { wch: 26 }, { wch: 30 }, { wch: 45 }, { wch: 45 }, { wch: 16 }, { wch: 42 },
      ];
      worksheet["!freeze"] = { xSplit: 0, ySplit: 1 };
      worksheet["!autofilter"] = { ref: worksheet["!ref"] };
      const guide = utils.aoa_to_sheet([
        ["HƯỚNG DẪN CHỈNH SỬA VÀ IMPORT SẢN PHẨM"],
        ["Chỉnh dữ liệu ở sheet Products, giữ nguyên cột ID sản phẩm để hệ thống tìm đúng mặt hàng."],
        ["Có thể chỉnh tên, thương hiệu, loại, giá bán/giá gốc, danh mục, chi tiết, mô tả, hiển thị và xe tương thích."],
        ["Không sửa/xóa ID, không tạo dòng trùng ID. Loại sản phẩm chỉ nhận 1, 2 hoặc 3."],
        ["Import không thay đổi tồn kho, biến thể/SKU, hàng đang giữ, lô nhập hoặc đơn hàng."],
        ["Hiển thị nhận Có/Không, TRUE/FALSE hoặc 1/0. Xe tương thích phân tách bằng dấu phẩy."],
        ["Nên giữ bản Excel gốc trước khi chỉnh sửa để đối chiếu."],
      ]);
      guide["!cols"] = [{ wch: 115 }];
      const workbook = utils.book_new();
      utils.book_append_sheet(workbook, worksheet, SHEET_NAME);
      utils.book_append_sheet(workbook, guide, "HuongDan");
      writeFile(workbook, `Nhat-Khang-Bike-Tat-Ca-San-Pham-${new Date().toLocaleDateString("sv-SE")}.xlsx`);
      setMessage(`Đã xuất ${products.length.toLocaleString("vi-VN")} sản phẩm ra Excel.`);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Xuất Excel thất bại.");
    } finally { setExporting(false); }
  };

  const parseVisibility = (value: any) => {
    const normalized = String(value ?? "Có").trim().toLowerCase();
    if (["không", "khong", "false", "0", "no", "ẩn", "an"].includes(normalized)) return false;
    if (["có", "co", "true", "1", "yes", "hiện", "hien"].includes(normalized)) return true;
    throw new Error(`Giá trị Hiển thị không hợp lệ: "${value}". Dùng Có/Không.`);
  };

  const importExcel = async (file: File) => {
    setImporting(true); setMessage(""); setError(""); setSummary("");
    try {
      const workbook = read(await file.arrayBuffer(), { cellDates: false });
      const sheet = workbook.Sheets[SHEET_NAME] ?? workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("File Excel không có sheet dữ liệu sản phẩm.");
      const rows = utils.sheet_to_json<Record<string, any>>(sheet, { defval: "" });
      if (!rows.length) throw new Error("Sheet Excel không có dòng sản phẩm.");
      const updates: ProductRow[] = [];
      const seen = new Set<string>();
      const errors: string[] = [];
      rows.forEach((row, index) => {
        const line = index + 2;
        const id = String(row[HEADERS[0]] ?? "").trim();
        if (!id) { errors.push(`Dòng ${line}: thiếu ID sản phẩm.`); return; }
        if (seen.has(id)) { errors.push(`Dòng ${line}: ID ${id} bị trùng.`); return; }
        seen.add(id);
        const type = String(row[HEADERS[3]] ?? "").trim();
        if (!["1", "2", "3"].includes(type)) { errors.push(`Dòng ${line}: loại sản phẩm phải là 1, 2 hoặc 3.`); return; }
        const price = Number(row[HEADERS[4]]);
        const originalPrice = Number(row[HEADERS[5]]);
        if (!Number.isFinite(price) || price < 0 || !Number.isFinite(originalPrice) || originalPrice < 0) {
          errors.push(`Dòng ${line}: giá bán/giá gốc phải là số không âm.`); return;
        }
        try {
          updates.push({
            _id: id,
            title: String(row[HEADERS[1]] ?? "").trim(),
            brand: String(row[HEADERS[2]] ?? "").trim(),
            type,
            price: String(Math.round(price)),
            originalPrice: String(Math.round(originalPrice)),
            categoryId: String(row[HEADERS[6]] ?? "").trim() || null,
            category: String(row[HEADERS[7]] ?? "").trim(),
            detail: String(row[HEADERS[8]] ?? ""),
            description: String(row[HEADERS[9]] ?? ""),
            isVisible: parseVisibility(row[HEADERS[10]]),
            compatibleVehicles: String(row[HEADERS[11]] ?? "").split(",").map((v) => v.trim()).filter(Boolean),
          });
        } catch (e: any) { errors.push(`Dòng ${line}: ${e.message}`); }
      });
      if (errors.length) {
        setSummary(`Đã kiểm tra ${rows.length} dòng; có ${errors.length} lỗi. Chưa cập nhật dữ liệu.`);
        setError(errors.slice(0, 20).join("\n") + (errors.length > 20 ? `\n… và ${errors.length - 20} lỗi khác.` : ""));
        return;
      }
      const currentProducts = await loadAllProducts();
      const knownIds = new Set(currentProducts.map((product) => String(product._id ?? product.id ?? "")));
      const missingIds = updates.filter((product) => !knownIds.has(String(product._id))).map((product) => String(product._id));
      if (missingIds.length) {
        setSummary(`Có ${missingIds.length} ID không tồn tại trong hệ thống. Chưa cập nhật dữ liệu.`);
        setError(missingIds.slice(0, 20).join("\n") + (missingIds.length > 20 ? `\n… và ${missingIds.length - 20} ID khác.` : ""));
        return;
      }
      if (!window.confirm(`Bạn sắp cập nhật ${updates.length} sản phẩm từ Excel.\n\nChỉ cập nhật thông tin và giá; không thay đổi tồn kho, SKU/biến thể, đơn hàng hay hàng giữ. Tiếp tục?`)) return;
      let success = 0;
      for (let start = 0; start < updates.length; start += 50) {
        const chunk = updates.slice(start, start + 50);
        await apiClient.patch("/products", chunk);
        success += chunk.length;
        setSummary(`Đã cập nhật ${success}/${updates.length} sản phẩm…`);
      }
      setMessage(`Import thành công ${success.toLocaleString("vi-VN")} sản phẩm.`);
      setSummary("");
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Import Excel thất bại. Nếu lỗi giữa các lô, một phần sản phẩm có thể đã được cập nhật.");
    } finally {
      setImporting(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <Box sx={{ maxWidth: 1000, mx: "auto" }}>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h5" fontWeight={800}>Xuất / Import Excel sản phẩm</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>Xuất danh sách tất cả sản phẩm, chỉnh sửa trên Excel rồi nhập lại để cập nhật hàng loạt.</Typography>
        </Box>
        <Alert severity="info">Import chỉ cập nhật tên, thương hiệu, nhóm, giá, danh mục, mô tả, trạng thái hiển thị và xe tương thích. Tồn kho, SKU/biến thể, lô hàng, đơn hàng và hàng đang giữ được bảo toàn.</Alert>
        <Card variant="outlined"><CardContent><Stack spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center"><FileDownloadOutlinedIcon color="success" /><Box>
            <Typography fontWeight={700}>1. Xuất Excel toàn bộ sản phẩm</Typography>
            <Typography variant="body2" color="text.secondary">Tải tất cả trang dữ liệu từ API, không chỉ sản phẩm đang hiện trên màn hình.</Typography>
          </Box></Stack>
          <Button variant="contained" color="success" startIcon={exporting ? <CircularProgress size={18} color="inherit" /> : <FileDownloadOutlinedIcon />} onClick={exportExcel} disabled={exporting || importing}>{exporting ? "Đang tải và tạo file…" : "Xuất tất cả sản phẩm"}</Button>
        </Stack></CardContent></Card>
        <Card variant="outlined"><CardContent><Stack spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center"><UploadFileOutlinedIcon color="primary" /><Box>
            <Typography fontWeight={700}>2. Import Excel đã chỉnh sửa</Typography>
            <Typography variant="body2" color="text.secondary">Chọn file Excel đã xuất, kiểm tra lỗi và xác nhận cập nhật.</Typography>
          </Box></Stack>
          <input ref={fileInput} type="file" accept=".xlsx,.xls" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importExcel(file); }} />
          <Button variant="outlined" startIcon={importing ? <CircularProgress size={18} /> : <UploadFileOutlinedIcon />} onClick={() => fileInput.current?.click()} disabled={importing || exporting}>{importing ? "Đang import…" : "Chọn file Excel để import"}</Button>
        </Stack></CardContent></Card>
        {summary && <Alert severity="info" sx={{ whiteSpace: "pre-line" }}>{summary}</Alert>}
        {message && <Alert severity="success">{message}</Alert>}
        {error && <Alert severity="error" sx={{ whiteSpace: "pre-line" }}>{error}</Alert>}
        <Divider />
        <Typography variant="body2" color="text.secondary">Hệ thống đối chiếu theo ID sản phẩm, từ chối dòng thiếu ID, ID trùng hoặc dữ liệu không hợp lệ. Giữ nguyên tiêu đề cột và ID khi chỉnh Excel.</Typography>
      </Stack>
    </Box>
  );
};

export default ProductsExcel;
