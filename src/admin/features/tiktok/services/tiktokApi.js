import { BASE_URL } from "../../../../api";

const API_URL = `${String(BASE_URL || "").replace(/\/+$/, "")}/tiktok`;

function getToken() {
  return localStorage.getItem("adminToken") || localStorage.getItem("accessToken") || "";
}

async function request(path, options = {}) {
  const token = getToken();
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body && typeof options.body !== "string" && !isFormData
      ? JSON.stringify(options.body)
      : options.body,
  });
  let data = null;
  try { data = await response.json(); } catch {}
  if (!response.ok || data?.success === false) {
    const error = new Error(data?.message || `TikTok API lỗi (${response.status})`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

const get = (path) => request(path);
const post = (path, body = {}) => request(path, { method: "POST", body });
const del = (path) => request(path, { method: "DELETE" });

export const tiktokApi = {
  getAuthUrl: () => get("/auth/url"),
  getShops: () => get("/shops"),
  disconnectShop: (shopId) => del(`/shops/${encodeURIComponent(shopId)}`),
  getOrders: (params = {}) => get(`/orders?${new URLSearchParams(params)}`),
  syncOrders: (body) => post("/orders/sync", body),
  getProducts: (params = {}) => get(`/products?${new URLSearchParams(params)}`),
  syncProducts: (body) => post("/products/sync", body),
  getReturns: (params = {}) => get(`/returns?${new URLSearchParams(params)}`),
  syncReturns: (body) => post("/returns/sync", body),
  getMappings: (params = {}) => get(`/sku-mappings?${new URLSearchParams(params)}`),
  saveMapping: (body) => post("/sku-mappings", body),
  getInternalProducts: () => get("/internal-products"),
  syncStock: (body) => post("/stock-sync/run", body),
  getAnalytics: (params = {}) => get(`/analytics?${new URLSearchParams(params)}`),
};
