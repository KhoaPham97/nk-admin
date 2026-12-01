import Axios from "axios";
import toast from "react-hot-toast";
import { BASE_URL } from "../api";

const apiClient = Axios.create({
  baseURL: BASE_URL,
  timeout: 120000,
});

export const baseURL = BASE_URL;

let logoutTimer = null;
let isLoggingOut = false;

const getToken = () =>
  localStorage.getItem("adminToken") || localStorage.getItem("accessToken");

const getTokenPayload = (token) => {
  try {
    const payload = token?.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
};

const isTokenExpired = (token) => {
  if (!token) return true;
  const payload = getTokenPayload(token);
  if (!payload?.exp) return true;
  return Date.now() >= payload.exp * 1000;
};

const isAuthEndpoint = (url = "") =>
  /\/(signin|signup|customers\/login)(\?|$)/i.test(String(url));

export const logoutAdmin = () => {
  if (isLoggingOut) return;
  isLoggingOut = true;

  if (logoutTimer) {
    clearTimeout(logoutTimer);
    logoutTimer = null;
  }

  localStorage.removeItem("adminToken");
  localStorage.removeItem("accessToken");

  if (window.location.pathname.startsWith("/admin")) {
    toast.error("Phiên đăng nhập đã hết hạn!");
    setTimeout(() => window.location.replace("/admin/login"), 500);
  } else {
    isLoggingOut = false;
  }
};

export const startAuthSession = () => {
  if (logoutTimer) {
    clearTimeout(logoutTimer);
    logoutTimer = null;
  }

  const token = getToken();
  if (!token) return;

  if (isTokenExpired(token)) {
    logoutAdmin();
    return;
  }

  const payload = getTokenPayload(token);
  const remainingTime = payload.exp * 1000 - Date.now();

  logoutTimer = setTimeout(logoutAdmin, Math.min(remainingTime, 2147483647));
};

const checkAuthSession = () => {
  if (!window.location.pathname.startsWith("/admin")) return;
  if (window.location.pathname === "/admin/login") return;

  const token = getToken();
  if (!token || isTokenExpired(token)) {
    logoutAdmin();
    return;
  }

  startAuthSession();
};

apiClient.interceptors.request.use(
  (config) => {
    const token = getToken();
    config.headers = config.headers || {};

    if (isAuthEndpoint(config.url)) {
      delete config.headers.Authorization;
    } else if (token) {
      if (isTokenExpired(token)) {
        if (window.location.pathname.startsWith("/admin")) logoutAdmin();
        return Promise.reject(new Error("Phiên đăng nhập đã hết hạn"));
      }
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      delete config.headers.Authorization;
    }

    // Để trình duyệt/Axios tự thêm boundary cho FormData.
    if (typeof FormData !== "undefined" && config.data instanceof FormData) {
      delete config.headers["Content-Type"];
    } else if (!config.headers["Content-Type"]) {
      config.headers["Content-Type"] = "application/json";
    }

    return config;
  },
  (error) => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => {
    toast.dismiss();
    return response;
  },
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || "";

    if (status === 401 && getToken() && !isAuthEndpoint(url)) {
      if (window.location.pathname.startsWith("/admin")) logoutAdmin();
    }

    if (status === 403) {
      console.warn("Không có quyền truy cập API:", url);
    }

    return Promise.reject(error);
  },
);

if (typeof window !== "undefined") {
  window.addEventListener("focus", checkAuthSession);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkAuthSession();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === "adminToken" || event.key === "accessToken") {
      checkAuthSession();
    }
  });

  if (
    window.location.pathname.startsWith("/admin") &&
    window.location.pathname !== "/admin/login"
  ) {
    checkAuthSession();
  }
}

export default apiClient;
