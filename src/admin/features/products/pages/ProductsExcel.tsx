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
const VARIANTS_SHEET_NAME = "PhanLoai";
const VARIANT_HEADERS = ["ID sản phẩm","Tên sản phẩm","ID phân loại","Mã phân loại (không sửa)","SKU (không sửa)","Tên phân loại","Giá bán","Giá vốn (CNY)","Cân nặng (g)","Số lượng/kiện","Tồn thực tế (chỉ xem)","Đang giữ (chỉ xem)"];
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
      worksheet["!cols"] = [{ wch: 26 },{ wch: 45 },{ wch: 20 },{ wch: 14 },{ wch: 16 },{ wch: 16 },{ wch: 26 },{ wch: 30 },{ wch: 45 },{ wch: 45 },{ wch: 16 },{ wch: 42 }];
      worksheet["!freeze"] = { xSplit: 0, ySplit: 1 };
      worksheet["!autofilter"] = { ref: worksheet["!ref"] };
      const variantRows = products.flatMap((product) => (Array.isArray(product.variants) ? product.variants : []).map((variant: any) => ({
        [VARIANT_HEADERS[0]]: String(product._id ?? product.id ?? ""),
        [VARIANT_HEADERS[1]]: product.title ?? product.name ?? "",
        [VARIANT_HEADERS[2]]: String(variant._id ?? ""),
        [VARIANT_HEADERS[3]]: String(variant.variantCode ?? ""),
        [VARIANT_HEADERS[4]]: String(variant.sku ?? ""),
        [VARIANT_HEADERS[5]]: variant.name ?? "",
        [VARIANT_HEADERS[6]]: Number(variant.price) || 0,
        [VARIANT_HEADERS[7]]: Number(variant.unitCost) || 0,
        [VARIANT_HEADERS[8]]: Number(variant.weight) || 0,
        [VARIANT_HEADERS[9]]: Number(variant.packageQuantity ?? 1) || 1,
        [VARIANT_HEADERS[10]]: Number(variant.qty) || 0,
        [VARIANT_HEADERS[11]]: Number(variant.reservedQty) || 0,
      })));
      const variantsWorksheet = utils.json_to_sheet(variantRows, { header: VARIANT_HEADERS });
      variantsWorksheet["!cols"] = [{ wch: 26 },{ wch: 42 },{ wch: 26 },{ wch: 22 },{ wch: 22 },{ wch: 32 },{ wch: 16 },{ wch: 18 },{ wch: 16 },{ wch: 18 },{ wch: 20 },{ wch: 18 }];
      variantsWorksheet["!freeze"] = { xSplit: 0, ySplit: 1 };
      if (variantsWorksheet["!ref"]) variantsWorksheet["!autofilter"] = { ref: variantsWorksheet["!ref"] };
      const mapping = utils.aoa_to_sheet([
        ["MAPPING - ÁNH XẠ CỘT EXCEL VỚI FIELD DATABASE"],
        ["Sheet", "Tên cột Excel", "Field database", "Quyền import", "Ghi chú"],
        ["Products", HEADERS[0], "_id", "Khóa đối chiếu", "Không sửa; dùng xác định sản phẩm"],
        ["Products", HEADERS[1], "title", "Cập nhật", "Ô trống bỏ qua"],
        ["Products", HEADERS[2], "brand", "Cập nhật", "Ô trống bỏ qua"],
        ["Products", HEADERS[3], "type", "Cập nhật", "Chỉ nhận 1, 2 hoặc 3"],
        ["Products", HEADERS[4], "price", "Cập nhật", "Số không âm; ô trống bỏ qua"],
        ["Products", HEADERS[5], "originalPrice", "Cập nhật", "Số không âm; ô trống bỏ qua"],
        ["Products", HEADERS[6], "categoryId", "Cập nhật", "Ô trống bỏ qua"],
        ["Products", HEADERS[7], "category", "Cập nhật", "Ô trống bỏ qua"],
        ["Products", HEADERS[8], "detail", "Cập nhật", "Ô trống bỏ qua"],
        ["Products", HEADERS[9], "description", "Cập nhật", "Ô trống bỏ qua"],
        ["Products", HEADERS[10], "isVisible", "Cập nhật", "Có/Không; ô trống bỏ qua"],
        ["Products", HEADERS[11], "compatibleVehicles", "Cập nhật", "Danh sách cách nhau dấu phẩy"],
        ["PhanLoai", VARIANT_HEADERS[0], "productId", "Khóa đối chiếu", "Không sửa"],
        ["PhanLoai", VARIANT_HEADERS[2], "variantId", "Khóa đối chiếu", "Không sửa"],
        ["PhanLoai", VARIANT_HEADERS[3], "variantCode", "Khóa bảo vệ", "Không sửa"],
        ["PhanLoai", VARIANT_HEADERS[4], "sku", "Khóa bảo vệ", "Không sửa"],
        ["PhanLoai", VARIANT_HEADERS[5], "variants.name", "Cập nhật", "Không để trống"],
        ["PhanLoai", VARIANT_HEADERS[6], "variants.price", "Cập nhật", "Số không âm"],
        ["PhanLoai", VARIANT_HEADERS[7], "variants.unitCost", "Cập nhật", "Giá vốn CNY; số không âm"],
        ["PhanLoai", VARIANT_HEADERS[8], "variants.weight", "Cập nhật", "Gram; số không âm"],
        ["PhanLoai", VARIANT_HEADERS[9], "variants.packageQuantity", "Cập nhật", "Số nguyên >= 1"],
        ["PhanLoai", VARIANT_HEADERS[10], "variants.qty", "Chỉ xem", "Tồn thực tế được bảo toàn"],
        ["PhanLoai", VARIANT_HEADERS[11], "variants.reservedQty", "Chỉ xem", "Hàng giữ được bảo toàn"],
      ]);
      mapping["!cols"] = [{ wch: 18 }, { wch: 48 }, { wch: 30 }, { wch: 20 }, { wch: 42 }];
      mapping["!freeze"] = { xSplit: 0, ySplit: 2 };
      const guide = utils.aoa_to_sheet([
        ["HƯỚNG DẪN CHỈNH SỬA VÀ IMPORT SẢN PHẨM"],
        ["Sheet Products: chỉnh thông tin chung của sản phẩm; giữ nguyên ID sản phẩm."],
        ["Sheet PhanLoai: mỗi dòng là một phân loại. Được chỉnh Tên phân loại, Giá bán, Giá vốn (CNY), Cân nặng và Số lượng/kiện."],
        ["Không sửa/xóa ID sản phẩm, ID phân loại, Mã phân loại hoặc SKU. Không thêm/xóa dòng phân loại."],
        ["Tồn thực tế và Đang giữ chỉ để xem. Import giữ nguyên tồn, hàng đang giữ, SKU, mã phân loại, lô nhập và đơn hàng."],
        ["Phải giữ đủ tất cả dòng phân loại có trong file xuất. Không xóa dòng hoặc tạo dòng trùng."],
        ["Có thể import đồng thời sheet Products và PhanLoai. Nên giữ bản Excel gốc trước khi chỉnh sửa."],
      ]);
      guide["!cols"] = [{ wch: 125 }];
      const workbook = utils.book_new();
      utils.book_append_sheet(workbook, worksheet, SHEET_NAME);
      utils.book_append_sheet(workbook, variantsWorksheet, VARIANTS_SHEET_NAME);
      utils.book_append_sheet(workbook, mapping, "Mapping");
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
      const variantsSheet = workbook.Sheets[VARIANTS_SHEET_NAME];
      const variantRows = variantsSheet ? utils.sheet_to_json<Record<string, any>>(variantsSheet, { defval: "" }) : [];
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
        const update: ProductRow = { _id: id };
        const putText = (header: string, field: string, trim = true) => {
          const raw = row[header];
          if (raw === undefined || raw === null || String(raw) === "") return;
          update[field] = trim ? String(raw).trim() : String(raw);
        };
        putText(HEADERS[1], "title");
        putText(HEADERS[2], "brand");
        putText(HEADERS[6], "categoryId");
        putText(HEADERS[7], "category");
        putText(HEADERS[8], "detail", false);
        putText(HEADERS[9], "description", false);
        const typeRaw = String(row[HEADERS[3]] ?? "").trim();
        if (typeRaw) {
          if (!["1", "2", "3"].includes(typeRaw)) { errors.push(`Dòng ${line}: loại sản phẩm phải là 1, 2 hoặc 3.`); return; }
          update.type = typeRaw;
        }
        for (const [header, field] of [[HEADERS[4], "price"], [HEADERS[5], "originalPrice"]] as const) {
          const raw = row[header];
          if (raw === undefined || raw === null || String(raw).trim() === "") continue;
          const value = Number(raw);
          if (!Number.isFinite(value) || value < 0) { errors.push(`Dòng ${line}: ${header} phải là số không âm.`); return; }
          update[field] = String(Math.round(value));
        }
        const visibility = row[HEADERS[10]];
        if (visibility !== undefined && String(visibility).trim() !== "") {
          try { update.isVisible = parseVisibility(visibility); }
          catch (e: any) { errors.push(`Dòng ${line}: ${e.message}`); return; }
        }
        const vehicles = row[HEADERS[11]];
        if (vehicles !== undefined && String(vehicles).trim() !== "") {
          update.compatibleVehicles = String(vehicles).split(",").map((v) => v.trim()).filter(Boolean);
        }
        updates.push(update);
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
      const currentById = new Map(currentProducts.map((product) => [String(product._id ?? product.id ?? ""), product]));
      const variantUpdates = new Map<string, Map<string, Record<string, any>>>();
      const variantErrors: string[] = [];
      const seenVariantKeys = new Set<string>();
      variantRows.forEach((row, index) => {
        const line = index + 2;
        const productId = String(row[VARIANT_HEADERS[0]] ?? "").trim();
        const variantId = String(row[VARIANT_HEADERS[2]] ?? "").trim();
        const variantCode = String(row[VARIANT_HEADERS[3]] ?? "").trim();
        const sku = String(row[VARIANT_HEADERS[4]] ?? "").trim();
        const product = currentById.get(productId);
        if (!product) { variantErrors.push(`PhanLoai dòng ${line}: ID sản phẩm không tồn tại.`); return; }
        const variants = Array.isArray(product.variants) ? product.variants : [];
        const variant = variants.find((item: any) =>
          (variantId && String(item._id ?? "") === variantId) ||
          (!variantId && variantCode && String(item.variantCode ?? "") === variantCode) ||
          (!variantId && !variantCode && sku && String(item.sku ?? "") === sku)
        );
        if (!variant) { variantErrors.push(`PhanLoai dòng ${line}: không tìm thấy phân loại.`); return; }
        const key = `${productId}::${String(variant._id ?? variant.variantCode ?? variant.sku ?? "")}`;
        if (seenVariantKeys.has(key)) { variantErrors.push(`PhanLoai dòng ${line}: phân loại bị trùng.`); return; }
        seenVariantKeys.add(key);
        if (variantCode !== String(variant.variantCode ?? "") || sku !== String(variant.sku ?? "")) {
          variantErrors.push(`PhanLoai dòng ${line}: không được sửa Mã phân loại hoặc SKU.`); return;
        }
        const price = Number(row[VARIANT_HEADERS[6]]);
        const unitCost = Number(row[VARIANT_HEADERS[7]]);
        const weight = Number(row[VARIANT_HEADERS[8]]);
        const packageQuantity = Number(row[VARIANT_HEADERS[9]]);
        if (!String(row[VARIANT_HEADERS[5]] ?? "").trim()) { variantErrors.push(`PhanLoai dòng ${line}: tên phân loại không được để trống.`); return; }
        if (![price, unitCost, weight].every((v) => Number.isFinite(v) && v >= 0)) { variantErrors.push(`PhanLoai dòng ${line}: giá/cân nặng phải là số không âm.`); return; }
        if (!Number.isSafeInteger(packageQuantity) || packageQuantity < 1) { variantErrors.push(`PhanLoai dòng ${line}: số lượng/kiện phải là số nguyên từ 1 trở lên.`); return; }
        if (!variantUpdates.has(productId)) variantUpdates.set(productId, new Map());
        variantUpdates.get(productId)!.set(key, {
          name: String(row[VARIANT_HEADERS[5]]).trim(),
          price: String(Math.round(price)),
          unitCost,
          weight,
          packageQuantity,
        });
      });
      for (const productUpdate of updates) {
        const product = currentById.get(String(productUpdate._id));
        const variants = Array.isArray(product?.variants) ? product!.variants : [];
        for (const variant of variants) {
          const key = `${productUpdate._id}::${String(variant._id ?? variant.variantCode ?? variant.sku ?? "")}`;
          if (!seenVariantKeys.has(key)) variantErrors.push(`Thiếu phân loại "${variant.name || key}" của sản phẩm ${productUpdate._id} trong sheet PhanLoai.`);
        }
      }
      if (variantErrors.length) {
        setSummary(`Có ${variantErrors.length} lỗi phân loại. Chưa cập nhật dữ liệu.`);
        setError(variantErrors.slice(0, 20).join("\\n") + (variantErrors.length > 20 ? `\\n… và ${variantErrors.length - 20} lỗi khác.` : ""));
        return;
      }
      const payloads = updates.map((update) => {
        const current = currentById.get(String(update._id))!;
        const originalVariants = Array.isArray(current.variants) ? current.variants : [];
        const changes = variantUpdates.get(String(update._id)) ?? new Map();
        const mergedVariants = originalVariants.map((variant: any) => {
          const key = `${update._id}::${String(variant._id ?? variant.variantCode ?? variant.sku ?? "")}`;
          return changes.has(key) ? { ...variant, ...changes.get(key) } : variant;
        });
        return { ...current, ...update, variants: mergedVariants, qty: current.qty, stock: current.stock };
      });
      if (!window.confirm(`Bạn sắp cập nhật ${updates.length} sản phẩm và ${variantRows.length} phân loại.\\n\\nKhông thay đổi tồn thực tế, hàng đang giữ, mã/SKU, lô nhập và đơn hàng. Tiếp tục?`)) return;
      let success = 0;
      for (const product of payloads) {
        await apiClient.patch("/products", [product]);
        success += 1;
        setSummary(`Đã cập nhật ${success}/${payloads.length} sản phẩm…`);
      }
      setMessage(`Import thành công ${success.toLocaleString("vi-VN")} sản phẩm và ${variantRows.length.toLocaleString("vi-VN")} phân loại.`);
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
        <Alert severity="info">Import cập nhật thông tin sản phẩm và các trường được phép sửa của phân loại; tồn kho, hàng đang giữ, mã/SKU, lô hàng và đơn hàng được bảo toàn.</Alert>
        <Card variant="outlined"><CardContent><Stack spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center"><FileDownloadOutlinedIcon color="success" /><Box>
            <Typography fontWeight={700}>1. Xuất Excel toàn bộ sản phẩm</Typography>
            <Typography variant="body2" color="text.secondary">Tải toàn bộ sản phẩm; có sheet PhanLoai và Mapping giải thích cột Excel tương ứng field database.</Typography>
          </Box></Stack>
          <Button variant="contained" color="success" startIcon={exporting ? <CircularProgress size={18} color="inherit" /> : <FileDownloadOutlinedIcon />} onClick={exportExcel} disabled={exporting || importing}>{exporting ? "Đang tải và tạo file…" : "Xuất tất cả sản phẩm"}</Button>
        </Stack></CardContent></Card>
        <Card variant="outlined"><CardContent><Stack spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center"><UploadFileOutlinedIcon color="primary" /><Box>
            <Typography fontWeight={700}>2. Import Excel đã chỉnh sửa</Typography>
            <Typography variant="body2" color="text.secondary">Chọn file có đủ sheet Products và PhanLoai; hệ thống kiểm tra ID và toàn bộ phân loại trước khi cập nhật.</Typography>
          </Box></Stack>
          <input ref={fileInput} type="file" accept=".xlsx,.xls" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importExcel(file); }} />
          <Button variant="outlined" startIcon={importing ? <CircularProgress size={18} /> : <UploadFileOutlinedIcon />} onClick={() => fileInput.current?.click()} disabled={importing || exporting}>{importing ? "Đang import…" : "Chọn file Excel để import"}</Button>
        </Stack></CardContent></Card>
        {summary && <Alert severity="info" sx={{ whiteSpace: "pre-line" }}>{summary}</Alert>}
        {message && <Alert severity="success">{message}</Alert>}
        {error && <Alert severity="error" sx={{ whiteSpace: "pre-line" }}>{error}</Alert>}
        <Divider />
        <Typography variant="body2" color="text.secondary">Hệ thống đối chiếu theo ID sản phẩm, từ chối dòng thiếu ID, ID trùng hoặc dữ liệu không hợp lệ. Giữ nguyên tiêu đề cột và ID khi chỉnh Excel. Ô trống được xem là không cập nhật; muốn xóa nội dung phải dùng chức năng sửa trực tiếp.</Typography>
      </Stack>
    </Box>
  );
};

export default ProductsExcel;
