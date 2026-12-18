import React from "react";
import { Route, Routes } from "react-router-dom";

import AdminLayout from "./layouts/AdminLayout";
import AdminProtectedRoute from "./AdminProtectedRoute";

import AdminLogin from "./features/settings/pages/AdminLogin";

import Dashboard from "./features/dashboard/pages/Dashboard";
import AdminAiPage from "./features/ai/pages/AdminAiPage";
import Products from "./features/products/pages/Products";
import ProductsExcel from "./features/products/pages/ProductsExcel";
import Categories from "./features/catalog/pages/Categories";
import CreateProduct from "./features/products/pages/CreateProduct";

import Customers from "./features/customers/pages/Customers";
import CustomerDetail from "./features/customers/pages/CustomerDetail";

import CreateOrder from "./features/orders/pages/CreateOrder";
import Orders from "./features/orders/pages/Orders";
import InvoiceDetail from "./features/orders/pages/InvoiceDetail";
import Inventory from "./features/inventory/pages/Inventory";
import InventoryImport from "./features/inventory/pages/InventoryImport";
import AdminSettings from "./features/settings/pages/AdminSettings";
import InventoryHistory from "./features/inventory/pages/InventoryHistory";
import InventoryReceipts from "./features/inventory/pages/InventoryReceipts";
import AdminChat from "./features/chat/pages/AdminChat";
import ProductPricing from "./features/products/pages/ProductPricing";

import Images from "./features/catalog/pages/Images";
import CloudinarySync from "./features/catalog/pages/CloudinarySync";
import Vehicles from "./features/catalog/pages/Vehicles";
import CustomerPurchaseStats from "./features/customers/pages/CustomerPurchaseStats";
import ProductQuotePage from "../quotes/QuoteImage";
import BestSellingProducts from "./features/products/pages/BestSellingProducts";
import InventoryBatchPage from "./features/inventory/pages/InventoryBatchPage";
import CostManagement from "./features/inventory/pages/CostManagement";
import ImportDrafts from "./features/inventory/pages/ImportDrafts";
import ShopeeManagement from "./features/shopee/pages/ShopeeManagement";
import TikTokManagement from "./features/tiktok/pages/TikTokManagement";
import SkuManagement from "./features/products/pages/SkuManagement";
import InventoryReservations from "./features/inventory/pages/InventoryReservations";
import StockAlertSettings from "./features/inventory/pages/StockAlertSettings";
import TaxManagement from "./features/tax/pages/TaxManagement";
import PackagingVideoPage from "./features/packaging/pages/PackagingVideoPage";
import CronManagementPage from "./features/system/pages/CronManagementPage";

export default function BasicExample() {
  return (
    <Routes>
      {/* ==========================================
          LOGIN
          Không cần đăng nhập
      ========================================== */}

      <Route path="/admin/login" element={<AdminLogin />} />

      {/* ==========================================
          ADMIN
          BẮT BUỘC ĐĂNG NHẬP
      ========================================== */}

      <Route element={<AdminProtectedRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          {/* DASHBOARD */}
          <Route index element={<Dashboard />} />
          <Route path="ai" element={<AdminAiPage />} />
          {/* ========================================
              PRODUCTS
          ======================================== */}
          <Route path="products" element={<Products />} />
          <Route path="products-excel" element={<ProductsExcel />} />
          <Route path="products/bicycle" element={<Products />} />
          <Route path="products/electric" element={<Products />} />
          <Route path="products/tricycle" element={<Products />} />
          <Route path="products/create" element={<CreateProduct />} />
          <Route path="products-pricing" element={<ProductPricing />} />
          {/* ========================================
              VEHICLES
          ======================================== */}
          <Route path="vehicles" element={<Vehicles />} />
          {/* ========================================
              CATEGORY
          ======================================== */}
          <Route path="categories" element={<Categories />} />
          {/* ========================================
              CUSTOMERS
          ======================================== */}
          <Route path="customers" element={<Customers />} />
          <Route path="customers/:id" element={<CustomerDetail />} />
          {/* ========================================
              ORDERS
          ======================================== */}
          <Route path="orders" element={<Orders />} />
          <Route path="packaging-videos" element={<PackagingVideoPage />} />
          <Route path="orders/create" element={<CreateOrder />} />
          {/* ========================================
              INVOICE
          ======================================== */}
          <Route path="invoices/:id" element={<InvoiceDetail />} />
          {/* ========================================
              INVENTORY
          ======================================== */}
          <Route path="inventory" element={<Inventory />} />
          <Route path="inventory-alerts" element={<StockAlertSettings />} />
          <Route path="inventory/import" element={<InventoryImport />} />
          <Route path="inventory-history" element={<InventoryHistory />} />
          <Route path="inventory-receipts" element={<InventoryReceipts />} />
          {/* ========================================
              SETTINGS
          ======================================== */}
          <Route path="settings" element={<AdminSettings />} />
          <Route path="cron" element={<CronManagementPage />} />
          <Route path="tax" element={<TaxManagement />} />
          {/* ========================================
              CHAT
          ======================================== */}
          <Route path="chat" element={<AdminChat />} />
          {/* ========================================
              IMAGES
          ======================================== */}
          <Route path="images" element={<Images />} />
          <Route path="images/cloudinary-sync" element={<CloudinarySync />} />
          <Route
            path="customer-purchase-stats"
            element={<CustomerPurchaseStats />}
          />
          <Route
            path="best-selling-products"
            element={<BestSellingProducts />}
          />
          <Route
            path="/admin/inventory-batches"
            element={<InventoryBatchPage />}
          />
          <Route path="/admin/inventory-drafts" element={<ImportDrafts />} />
          <Route path="cost-management" element={<CostManagement />} />
          // Bên trong Routes
          <Route path="/admin/product-quote" element={<ProductQuotePage />} />
          <Route path="/admin/shopee" element={<ShopeeManagement />} />
          <Route path="/admin/tiktok" element={<TikTokManagement />} />
          <Route path="/admin/sku" element={<SkuManagement />} />
          <Route
            path="inventory/reservations"
            element={<InventoryReservations />}
          />
        </Route>
      </Route>
    </Routes>
  );
}
