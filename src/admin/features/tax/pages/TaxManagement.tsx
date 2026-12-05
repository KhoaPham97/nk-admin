import React from "react";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Divider,
  FormControl, Grid, InputLabel, MenuItem, Select, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { Refresh, Person, Business, Save } from "@mui/icons-material";
import apiClient from "../../../../services/apiClient";

type ProfileType = "individual" | "company" | "unassigned";
type TaxEntry = {
  _id: string; source: string; sourceId: string; orderCode: string;
  occurredAt: string; grossRevenue: number; refundAmount: number;
  platformWithheldVat: number; platformWithheldPit: number; platformFees: number;
  profileType: ProfileType; status: "needs_review" | "reconciled" | "excluded";
  notes?: string;
};
type Profile = {
  profileType: "individual" | "company"; displayName: string; taxCode: string;
  legalName: string; taxMethod: string; vatRatePercent: number | null;
  pitRatePercent: number | null; citRatePercent: number | null;
  isConfigured: boolean;
  summary: { transactionCount: number; grossRevenue: number; refundAmount: number;
    netRevenue: number; withheldVat: number; withheldPit: number;
    platformFees: number; otherExpenses: number; needsReview: number; };
};
type Overview = { profiles: Profile[]; entries: TaxEntry[]; unassigned: number; notice: string; };

const money = (value: number) => new Intl.NumberFormat("vi-VN", {
  style: "currency", currency: "VND", maximumFractionDigits: 0,
}).format(Number(value || 0));
const sourceLabel: Record<string, string> = {
  website: "Website", shopee: "Shopee", tiktok: "TikTok Shop", other: "Sàn khác",
};

export default function TaxManagement() {
  const [data, setData] = React.useState<Overview | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);
  const [error, setError] = React.useState("");
  const [from, setFrom] = React.useState(() => {
    const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  });
  const [to, setTo] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [filter, setFilter] = React.useState<ProfileType | "all">("all");
  const [drafts, setDrafts] = React.useState<Record<string, Partial<TaxEntry>>>({});
  const [profileDrafts, setProfileDrafts] = React.useState<Record<string, Partial<Profile>>>({});
  const [misaStatus, setMisaStatus] = React.useState<any>(null);
  const [misaStatusError, setMisaStatusError] = React.useState("");

  React.useEffect(() => {
    let active = true;
    apiClient.get("/tax/misa/status")
      .then((response) => { if (active) setMisaStatus(response.data); })
      .catch((error: unknown) => {
        if (active) setMisaStatusError(error instanceof Error ? error.message : "Không tải được trạng thái MISA.");
      });
    return () => { active = false; };
  }, []);

  const load = React.useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await apiClient.get("/tax/overview", { params: { from, to } });
      setData(response.data);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Không tải được dữ liệu thuế.";
      setError(message);
    } finally { setLoading(false); }
  }, [from, to]);

  React.useEffect(() => { load(); }, [load]);

  const sync = async () => {
    setSyncing(true); setError("");
    try {
      await apiClient.post("/tax/sync");
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Đồng bộ nguồn dữ liệu thất bại.");
    } finally { setSyncing(false); }
  };

  const saveEntry = async (entry: TaxEntry) => {
    const draft = drafts[entry._id] || {};
    try {
      await apiClient.patch(`/tax/entries/${entry._id}`, {
        profileType: draft.profileType ?? entry.profileType,
        status: draft.status ?? entry.status,
        refundAmount: draft.refundAmount ?? entry.refundAmount,
        platformWithheldVat: draft.platformWithheldVat ?? entry.platformWithheldVat,
        platformWithheldPit: draft.platformWithheldPit ?? entry.platformWithheldPit,
        platformFees: draft.platformFees ?? entry.platformFees,
        notes: draft.notes ?? entry.notes,
      });
      setDrafts((current) => { const next = { ...current }; delete next[entry._id]; return next; });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Không lưu được giao dịch.");
    }
  };

  const updateDraft = (id: string, values: Partial<TaxEntry>) =>
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...values } }));

  const updateProfileDraft = (type: string, values: Partial<Profile>) =>
    setProfileDrafts((current) => ({ ...current, [type]: { ...current[type], ...values } }));

  const saveProfile = async (profile: Profile) => {
    const draft = profileDrafts[profile.profileType] || {};
    try {
      const taxMethod = draft.taxMethod ?? profile.taxMethod;
      const taxCode = draft.taxCode ?? profile.taxCode;
      await apiClient.put(`/tax/profiles/${profile.profileType}`, {
        displayName: draft.displayName ?? profile.displayName,
        taxCode,
        legalName: draft.legalName ?? profile.legalName,
        taxMethod,
        vatRatePercent: draft.vatRatePercent ?? profile.vatRatePercent,
        pitRatePercent: draft.pitRatePercent ?? profile.pitRatePercent,
        citRatePercent: draft.citRatePercent ?? profile.citRatePercent,
        isConfigured: Boolean(taxCode && taxMethod !== "unconfigured"),
      });
      setProfileDrafts((current) => {
        const next = { ...current };
        delete next[profile.profileType];
        return next;
      });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Không lưu được cấu hình hồ sơ thuế.");
    }
  };

  const entries = (data?.entries || []).filter((entry) =>
    filter === "all" ? true : entry.profileType === filter
  );

  return (
    <Box sx={{ maxWidth: 1600, mx: "auto" }}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2} mb={2}>
        <Box>
          <Typography variant="h4" fontWeight={800}>Tự động hóa kê khai thuế</Typography>
          <Typography color="text.secondary">Quản lý riêng nghĩa vụ thuế cá nhân và doanh nghiệp</Typography>
        </Box>
        <Button variant="contained" startIcon={syncing ? <CircularProgress size={18} color="inherit" /> : <Refresh />}
          onClick={sync} disabled={syncing || loading}>Đồng bộ nguồn bán hàng</Button>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {misaStatusError && <Alert severity="warning" sx={{ mb: 2 }}>Không đọc được trạng thái kết nối MISA: {misaStatusError}</Alert>}
      {misaStatus && (
        <Card sx={{ mb: 2, borderRadius: 3 }}>
          <CardContent>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems={{ md: "center" }} justifyContent="space-between">
              <Box>
                <Typography variant="h6" fontWeight={800}>Tích hợp MISA</Typography>
                <Typography color="text.secondary" variant="body2">meInvoice và mTax · chữ ký số USB Token</Typography>
              </Box>
              <Stack direction="row" spacing={1} flexWrap="wrap">
                <Chip color={misaStatus.meInvoice?.configured ? "success" : "warning"}
                  label={misaStatus.meInvoice?.configured ? "Đã có cấu hình API" : "Thiếu thông tin API meInvoice"} />
                <Chip color="info" label="mTax: ký tại máy tính bằng USB Token" />
              </Stack>
            </Stack>
            <Grid container spacing={2} mt={0.5}>
              <Grid item xs={12} md={6}>
                <Alert severity={misaStatus.meInvoice?.configured ? "success" : "warning"}>
                  <Typography fontWeight={700}>MISA meInvoice</Typography>
                  {misaStatus.meInvoice?.configured
                    ? "Đã khai báo đủ biến môi trường. Chưa xác thực kết nối MISA và chưa bật phát hành hóa đơn."
                    : <>Còn thiếu: {(misaStatus.meInvoice?.missingConfiguration || []).map((item: any) => item.label).join(", ") || "cấu hình Backend"}.</>}
                  <Typography variant="caption" display="block">Môi trường: {misaStatus.meInvoice?.environment || "chưa xác định"} · Phát hành thật đang khóa.</Typography>
                </Alert>
              </Grid>
              <Grid item xs={12} md={6}>
                <Alert severity="info">
                  <Typography fontWeight={700}>MISA mTax</Typography>
                  Tờ khai sẽ được chuẩn bị tại nk-admin; người có thẩm quyền mở mTax trên máy Windows, cắm USB Token, ký bằng MISA KYSO và gửi. Sau đó cập nhật biên nhận vào nk-admin.
                  <Typography variant="caption" display="block">Chưa bật tự động ký hoặc gửi tờ khai từ máy chủ.</Typography>
                </Alert>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}
      {data?.notice && <Alert severity="info" sx={{ mb: 2 }}>{data.notice}</Alert>}

      <Card sx={{ mb: 2, borderRadius: 3 }}>
        <CardContent>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }}>
            <TextField label="Từ ngày" type="date" size="small" value={from} onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
            <TextField label="Đến ngày" type="date" size="small" value={to} onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
            <Chip color={data?.unassigned ? "warning" : "success"} label={`${data?.unassigned || 0} giao dịch chưa phân loại`} />
          </Stack>
        </CardContent>
      </Card>

      {loading && !data ? <Box py={8} textAlign="center"><CircularProgress /></Box> : (
        <Grid container spacing={2} mb={2}>
          {(data?.profiles || []).map((profile) => {
            const isIndividual = profile.profileType === "individual";
            const Icon = isIndividual ? Person : Business;
            return (
              <Grid item xs={12} md={6} key={profile.profileType}>
                <Card sx={{ height: "100%", borderRadius: 3, borderTop: "4px solid", borderTopColor: isIndividual ? "primary.main" : "success.main" }}>
                  <CardContent>
                    <Stack direction="row" alignItems="center" spacing={1} mb={2}>
                      <Icon color={isIndividual ? "primary" : "success"} />
                      <Typography variant="h6" fontWeight={800}>{profile.displayName}</Typography>
                      <Box flex={1} />
                      <Chip size="small" label={profile.isConfigured ? "Đã cấu hình" : "Chưa cấu hình thuế"} color={profile.isConfigured ? "success" : "warning"} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">Doanh thu thuần tạm tính</Typography>
                    <Typography variant="h4" fontWeight={800} my={0.5}>{money(profile.summary.netRevenue)}</Typography>
                    <Divider sx={{ my: 1.5 }} />
                    <Grid container spacing={1.5}>
                      <Grid item xs={6}><Typography variant="caption" color="text.secondary">Doanh thu gộp</Typography><Typography fontWeight={700}>{money(profile.summary.grossRevenue)}</Typography></Grid>
                      <Grid item xs={6}><Typography variant="caption" color="text.secondary">Hàng hoàn</Typography><Typography fontWeight={700}>{money(profile.summary.refundAmount)}</Typography></Grid>
                      <Grid item xs={6}><Typography variant="caption" color="text.secondary">Thuế GTGT sàn đã khấu trừ</Typography><Typography fontWeight={700}>{money(profile.summary.withheldVat)}</Typography></Grid>
                      <Grid item xs={6}><Typography variant="caption" color="text.secondary">Thuế TNCN sàn đã khấu trừ</Typography><Typography fontWeight={700}>{money(profile.summary.withheldPit)}</Typography></Grid>
                    </Grid>
                    <Divider sx={{ my: 2 }} />
                    <Typography fontWeight={700} mb={1}>Thông tin hồ sơ và phương pháp tính</Typography>
                    {(() => {
                      const draft = profileDrafts[profile.profileType] || {};
                      const value = (key: keyof Profile) => draft[key] ?? profile[key];
                      return <Grid container spacing={1.5}>
                        <Grid item xs={12} sm={6}>
                          <TextField fullWidth size="small" label="Mã số thuế" value={String(value("taxCode") || "")}
                            onChange={(e) => updateProfileDraft(profile.profileType, { taxCode: e.target.value })} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <FormControl fullWidth size="small">
                            <InputLabel>Phương pháp tính</InputLabel>
                            <Select label="Phương pháp tính" value={String(value("taxMethod") || "unconfigured")}
                              onChange={(e) => updateProfileDraft(profile.profileType, { taxMethod: e.target.value })}>
                              <MenuItem value="unconfigured">Chưa cấu hình</MenuItem>
                              {isIndividual ? <MenuItem value="individual_revenue">Cá nhân – theo doanh thu</MenuItem> : null}
                              {isIndividual ? <MenuItem value="individual_profit">Cá nhân – theo thu nhập</MenuItem> : null}
                              {!isIndividual ? <MenuItem value="corporate">Doanh nghiệp – theo thu nhập chịu thuế</MenuItem> : null}
                            </Select>
                          </FormControl>
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField fullWidth size="small" type="number" label="Thuế GTGT (%)" value={value("vatRatePercent") ?? ""}
                            onChange={(e) => updateProfileDraft(profile.profileType, { vatRatePercent: e.target.value === "" ? null : Number(e.target.value) })} />
                        </Grid>
                        {isIndividual ? <Grid item xs={12} sm={4}>
                          <TextField fullWidth size="small" type="number" label="Thuế TNCN (%)" value={value("pitRatePercent") ?? ""}
                            onChange={(e) => updateProfileDraft(profile.profileType, { pitRatePercent: e.target.value === "" ? null : Number(e.target.value) })} />
                        </Grid> : <Grid item xs={12} sm={4}>
                          <TextField fullWidth size="small" type="number" label="Thuế TNDN (%)" value={value("citRatePercent") ?? ""}
                            onChange={(e) => updateProfileDraft(profile.profileType, { citRatePercent: e.target.value === "" ? null : Number(e.target.value) })} />
                        </Grid>}
                        <Grid item xs={12} sm={4} display="flex" alignItems="center">
                          <Button fullWidth variant="outlined" startIcon={<Save />} onClick={() => saveProfile(profile)}>Lưu cấu hình</Button>
                        </Grid>
                      </Grid>;
                    })()}
                    <Alert severity="warning" sx={{ mt: 2 }}>
                      {profile.summary.needsReview} giao dịch cần đối soát. Thuế suất do người quản trị khai báo theo hồ sơ pháp lý; hệ thống chưa tự suy đoán mức thuế.
                    </Alert>
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      <Card sx={{ borderRadius: 3 }}>
        <CardContent>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={1} mb={2}>
            <Typography variant="h6" fontWeight={800}>Sổ giao dịch phục vụ kê khai</Typography>
            <FormControl size="small" sx={{ minWidth: 190 }}>
              <InputLabel>Hồ sơ</InputLabel>
              <Select label="Hồ sơ" value={filter} onChange={(e) => setFilter(e.target.value as ProfileType | "all")}>
                <MenuItem value="all">Tất cả hồ sơ</MenuItem>
                <MenuItem value="unassigned">Chưa phân loại</MenuItem>
                <MenuItem value="individual">Cá nhân</MenuItem>
                <MenuItem value="company">Công ty</MenuItem>
              </Select>
            </FormControl>
          </Stack>
          <TableContainer sx={{ maxHeight: 620 }}>
            <Table stickyHeader size="small">
              <TableHead><TableRow>
                <TableCell>Ngày / Mã đơn</TableCell><TableCell>Nguồn</TableCell><TableCell align="right">Doanh thu gộp</TableCell>
                <TableCell>Chủ thể kê khai</TableCell><TableCell>Đối soát</TableCell><TableCell align="right">Lưu</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {entries.map((entry) => {
                  const draft = drafts[entry._id] || {};
                  return <TableRow key={entry._id} hover>
                    <TableCell><Typography fontWeight={700}>{entry.orderCode || entry.sourceId}</Typography><Typography variant="caption" color="text.secondary">{new Date(entry.occurredAt).toLocaleDateString("vi-VN")}</Typography></TableCell>
                    <TableCell><Chip size="small" label={sourceLabel[entry.source] || entry.source} /></TableCell>
                    <TableCell align="right">{money(entry.grossRevenue)}</TableCell>
                    <TableCell>
                      <Select size="small" variant="standard" value={draft.profileType ?? entry.profileType} onChange={(e) => updateDraft(entry._id, { profileType: e.target.value as ProfileType })}>
                        <MenuItem value="unassigned">Chưa phân loại</MenuItem><MenuItem value="individual">Cá nhân</MenuItem><MenuItem value="company">Công ty</MenuItem>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Select size="small" variant="standard" value={draft.status ?? entry.status} onChange={(e) => updateDraft(entry._id, { status: e.target.value as TaxEntry["status"] })}>
                        <MenuItem value="needs_review">Cần đối soát</MenuItem><MenuItem value="reconciled">Đã đối soát</MenuItem><MenuItem value="excluded">Loại khỏi kê khai</MenuItem>
                      </Select>
                    </TableCell>
                    <TableCell align="right"><Button size="small" onClick={() => saveEntry(entry)} startIcon={<Save />}>Lưu</Button></TableCell>
                  </TableRow>;
                })}
                {!entries.length && <TableRow><TableCell colSpan={6} align="center">Chưa có giao dịch. Hãy đồng bộ nguồn bán hàng.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="caption" color="text.secondary" display="block" mt={2}>
            Hiện đang quét đơn website, Shopee và TikTok Shop có trạng thái hoàn tất. Các sàn khác cần kết nối API hoặc nhập dữ liệu đối soát trước khi được đưa vào sổ thuế.
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}
