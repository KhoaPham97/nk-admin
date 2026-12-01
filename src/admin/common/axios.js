// Backward-compatible export. New API requests should import from src/services/apiClient.js.
export {
  baseURL,
  logoutAdmin,
  startAuthSession,
} from "../../services/apiClient.js";

export { default } from "../../services/apiClient.js";
